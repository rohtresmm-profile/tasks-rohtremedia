import "server-only";

// "Download card (ZIP)" (Phase 6, docs/history/PROJECT_DEVELOPMENT.md section 5, point 8):
// every stored file of a card plus a text file of every field, so a card can
// be kept outside Rohtrello before the 15-day rule deletes it.
//
// ZIP layout (CODE is the card code, e.g. ABC-012):
//   CODE/card.txt                     every field, checklist and comment
//   CODE/script.txt                   the current script (newest version)
//   CODE/script versions/...          every saved script version
//   CODE/thumbnails/A - name.jpg      thumbnails A, B, C
//   CODE/voice-over/name.mp3          voice-over files, in part order
//   CODE/copyright/...                copyright screenshots
//   CODE/files/...                    other attachments
//   CODE/to sort/...                  files waiting to be sorted
// Reads run as the signed-in person (row-level security), so only people who
// can open the card can download it.
import { cardCode } from "./card-code";
import { fmtDateTime } from "./format";
import { EXPIRY_REASON } from "./expiry";
import { r2Ready, signR2 } from "./r2";
import { safeZipName, ZIP_MAX_BYTES, ZIP_MAX_FILES, type ZipEntry } from "./zip";
import type { supabaseServer } from "./supabase/server";

type Client = Awaited<ReturnType<typeof supabaseServer>>;
type Person = { name: string; email: string } | null;
type Abc = "a" | "b" | "c";

const SELECT = `id, number, title_a, title_b, title_c, title_chosen, thumbnail_chosen, description, script, final_render_url, render_extra, published_url,
  due_at, completed_at, archived_at, created_at, done_at, expires_at, expiry_reason, keep_count,
  boards(code, name), lists(name),
  author:profiles!cards_created_by_fkey(name, email),
  attachments(slot, is_current, deleted_at, storage_key, file_name, mime, bytes, uploaded_at),
  card_labels(board_labels(name, position)),
  card_members(user:profiles!card_members_user_id_fkey(name, email)),
  card_links(kind, title, url, position),
  script_versions(body, source, file_name, created_at),
  checklists(title, position, checklist_items(text, done, position, due_at, assignee:profiles!checklist_items_assignee_id_fkey(name, email))),
  card_field_values(value_text, value_number, value_date, value_bool, custom_fields(name, type, position), custom_field_options(name), member:profiles!card_field_values_member_id_fkey(name, email)),
  comments(body, created_at, edited_at, author:profiles!comments_author_id_fkey(name, email))`;

export type ExportFile = { path: string; key: string; bytes: number; at: string };
export type CardExport = { zipName: string; folder: string; files: ExportFile[]; bytes: number; text: (by: string, origin: string) => string; script: string; versions: { path: string; body: string; at: string }[] };

const SLOT_FOLDER: Record<string, string> = {
  thumb_a: "thumbnails", thumb_b: "thumbnails", thumb_c: "thumbnails",
  audio: "voice-over", copyright: "copyright", file: "files", to_sort: "to sort",
};
const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const who = (p: Person) => (p ? p.name || p.email : "someone");
const mb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const stampName = (iso: string) => fmtDateTime(iso).replace(/[,:]/g, "").replace(/\s+/g, " ");

/** Loads a card for export, or explains why it cannot be exported. */
export async function loadCardExport(supabase: Client, cardId: string): Promise<{ ok: true; card: CardExport } | { ok: false; error: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(cardId)) return { ok: false, error: "Card not found." };
  const { data: c, error } = await supabase.from("cards").select(SELECT).eq("id", cardId)
    .order("created_at", { referencedTable: "script_versions", ascending: false })
    .order("created_at", { referencedTable: "comments", ascending: true })
    .maybeSingle();
  if (error || !c) return { ok: false, error: "Card not found, or you cannot open it." };

  const board = c.boards as unknown as { code: string; name: string } | null;
  const code = cardCode(board?.code ?? "CARD", c.number);
  const folder = safeZipName(code);

  // Stored files that are still on the card.
  const live = (c.attachments ?? []).filter((a) => !a.deleted_at && a.is_current);
  const files: ExportFile[] = [];
  const used = new Set<string>();
  const place = (dir: string, name: string) => {
    let path = safeZipName(`${folder}/${dir}/${name}`);
    for (let i = 2; used.has(path.toLowerCase()); i++) path = safeZipName(`${folder}/${dir}/${name.replace(/(\.[^.]*)?$/, ` (${i})$1`)}`);
    used.add(path.toLowerCase());
    return path;
  };
  const order = ["thumb_a", "thumb_b", "thumb_c", "audio", "copyright", "file", "to_sort"];
  for (const slot of order) {
    const list = live.filter((a) => a.slot === slot).sort((x, y) => byName.compare(x.file_name, y.file_name));
    for (const a of list) {
      const name = slot.startsWith("thumb_") ? `${slot.slice(-1).toUpperCase()} - ${a.file_name}` : a.file_name;
      files.push({ path: place(SLOT_FOLDER[slot] ?? "files", name), key: a.storage_key, bytes: Number(a.bytes) || 0, at: a.uploaded_at });
    }
  }
  const bytes = files.reduce((n, f) => n + f.bytes, 0);
  if (files.length && !r2Ready()) return { ok: false, error: "File storage is not connected, so the card's files cannot be downloaded." };
  if (bytes > ZIP_MAX_BYTES || files.length > ZIP_MAX_FILES) {
    return { ok: false, error: `This card holds ${mb(bytes)} in ${files.length} files, more than one ZIP can carry (3.5 GB). Download the largest files one by one first.` };
  }

  // Scripts: the newest version is the current script; the card's own text only when there are no versions.
  const versionsRaw = c.script_versions ?? [];
  const script = (versionsRaw[0]?.body ?? c.script ?? "").trim();
  const versions = versionsRaw.map((v, i) => ({
    path: place("script versions", `${String(versionsRaw.length - i).padStart(2, "0")} - ${stampName(v.created_at)}${v.file_name ? ` - ${v.file_name.replace(/\.txt$/i, "")}` : ""}.txt`),
    body: v.body,
    at: v.created_at,
  }));

  const titles: Record<Abc, string | null> = { a: c.title_a, b: c.title_b, c: c.title_c };
  const chosen = (c.title_chosen ?? "a") as Abc;
  const shipTitle = titles[chosen] || c.title_a || c.title_b || c.title_c || "Untitled";
  const zipName = `${code} ${shipTitle}`.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 90).trim() + ".zip";

  const text = (by: string, origin: string) => {
    const L: string[] = [];
    const head = (t: string) => { L.push("", t.toUpperCase(), "-".repeat(t.length)); };
    L.push(`${code}  ${shipTitle}`);
    L.push(`Board: ${board?.name ?? ""} (${board?.code ?? ""})`);
    L.push(`List: ${(c.lists as unknown as { name: string } | null)?.name ?? ""}`);
    L.push(`Link: ${origin}/b/${board?.code ?? ""}?card=${c.number}`);
    L.push(`Downloaded: ${fmtDateTime(new Date().toISOString())} (India time) by ${by}`);

    head("Status");
    L.push(`Created: ${fmtDateTime(c.created_at)} by ${who(c.author as unknown as Person)}`);
    L.push(`Due: ${c.due_at ? fmtDateTime(c.due_at) : "none"}`);
    L.push(`Complete: ${c.completed_at ? `yes, ${fmtDateTime(c.completed_at)}` : "no"}`);
    if (c.archived_at) L.push(`Archived: ${fmtDateTime(c.archived_at)}`);
    L.push(c.expires_at
      ? `Deleted by the 15-day rule on: ${fmtDateTime(c.expires_at)}, because ${EXPIRY_REASON[c.expiry_reason ?? ""] ?? "of the 15-day rule"}${c.keep_count ? ` (kept ${c.keep_count} time${c.keep_count === 1 ? "" : "s"})` : ""}`
      : "15-day rule: not running");

    head("Titles and thumbnails (A/B test)");
    for (const k of ["a", "b", "c"] as Abc[]) {
      const thumb = files.find((f) => f.path.startsWith(`${folder}/thumbnails/${k.toUpperCase()} - `));
      const marks = [c.title_chosen === k ? "title ships" : "", c.thumbnail_chosen === k ? "thumbnail ships" : ""].filter(Boolean).join(", ");
      L.push(`${k.toUpperCase()}: ${titles[k] ?? "(no title)"}${marks ? `  [${marks}]` : ""}`);
      L.push(`   Thumbnail: ${thumb ? thumb.path.slice(folder.length + 1) : "none"}`);
    }

    head("Description");
    L.push(c.description?.trim() || "(empty)");

    const labels = (c.card_labels ?? []).map((l) => l.board_labels as unknown as { name: string; position: number } | null)
      .filter((l): l is { name: string; position: number } => Boolean(l)).sort((x, y) => x.position - y.position).map((l) => l.name || "(unnamed colour)");
    const members = (c.card_members ?? []).map((m) => m.user as unknown as Person).filter(Boolean).map((p) => `${p!.name || p!.email} <${p!.email}>`);
    head("People and labels");
    L.push(`Members: ${members.join(", ") || "none"}`);
    L.push(`Labels: ${labels.join(", ") || "none"}`);

    head("Links");
    const links = [...(c.card_links ?? [])].sort((x, y) => x.position - y.position);
    L.push(`Final render: ${c.final_render_url ?? "none"}`);
    for (const u of c.render_extra ?? []) L.push(`Final render (more): ${u}`);
    L.push(`Published: ${c.published_url ?? "none"}`);
    for (const l of links) L.push(`- ${l.title ? `${l.title}: ` : ""}${l.url}${l.kind ? `  (${l.kind})` : ""}`);

    const fields = (c.card_field_values ?? []).map((v) => {
      const f = v.custom_fields as unknown as { name: string; type: string; position: number } | null;
      const opt = v.custom_field_options as unknown as { name: string } | null;
      const person = v.member as unknown as Person;
      const value = v.value_text ?? (v.value_number !== null ? String(v.value_number) : null)
        ?? (v.value_date ? fmtDateTime(v.value_date) : null) ?? (v.value_bool !== null ? (v.value_bool ? "yes" : "no") : null)
        ?? opt?.name ?? (person ? who(person) : null);
      return f && value !== null ? { name: f.name, position: f.position, value } : null;
    }).filter((x): x is { name: string; position: number; value: string } => Boolean(x)).sort((x, y) => x.position - y.position);
    if (fields.length) {
      head("Custom fields");
      for (const f of fields) L.push(`${f.name}: ${f.value}`);
    }

    const lists = [...(c.checklists ?? [])].sort((x, y) => x.position - y.position);
    if (lists.length) {
      head("Checklists");
      for (const cl of lists) {
        const items = [...(cl.checklist_items ?? [])].sort((x, y) => x.position - y.position);
        L.push(`${cl.title} (${items.filter((i) => i.done).length}/${items.length})`);
        for (const i of items) {
          const extra = [i.due_at ? `due ${fmtDateTime(i.due_at)}` : "", i.assignee ? who(i.assignee as unknown as Person) : ""].filter(Boolean).join(", ");
          L.push(`  [${i.done ? "x" : " "}] ${i.text}${extra ? `  (${extra})` : ""}`);
        }
      }
    }

    head("Files in this ZIP");
    L.push(`script.txt${script ? "" : " (no script on this card)"}`);
    for (const v of versions) L.push(v.path.slice(folder.length + 1));
    for (const f of files) L.push(`${f.path.slice(folder.length + 1)}  (${mb(f.bytes)})`);
    L.push("Videos are not stored in Rohtrello; they are on Frame.io (see Links).");

    const comments = c.comments ?? [];
    head(`Comments (${comments.length}, oldest first)`);
    if (!comments.length) L.push("(none)");
    for (const m of comments) {
      L.push(`${fmtDateTime(m.created_at)}, ${who(m.author as unknown as Person)}${m.edited_at ? " (edited)" : ""}:`);
      L.push(...m.body.split(/\r?\n/).map((s) => `  ${s}`), "");
    }
    return L.join("\r\n") + "\r\n";
  };

  return { ok: true, card: { zipName, folder, files, bytes, text, script, versions } };
}

const enc = new TextEncoder();
const textFile = (s: string) => enc.encode(s.replace(/\r?\n/g, "\r\n"));

/** The ZIP entries for an export: card.txt, scripts, then the stored files streamed from R2. */
export function exportEntries(card: CardExport, by: string, origin: string): { entries: ZipEntry[]; missingNote: (names: string[]) => ZipEntry } {
  const now = new Date();
  const entries: ZipEntry[] = [
    { name: `${card.folder}/card.txt`, date: now, body: textFile(card.text(by, origin)) },
    { name: `${card.folder}/script.txt`, date: now, body: textFile(card.script || "(no script on this card)") },
    ...card.versions.map((v) => ({ name: v.path, date: new Date(v.at), body: textFile(v.body) })),
    ...card.files.map((f) => ({
      name: f.path,
      date: new Date(f.at),
      body: async () => {
        const res = await fetch(signR2("GET", f.key, { expires: 3600 }), { cache: "no-store" });
        return res.ok && res.body ? res.body : null;
      },
    })),
  ];
  const missingNote = (names: string[]): ZipEntry => ({
    name: `${card.folder}/MISSING FILES.txt`,
    date: now,
    body: textFile(["These files are listed on the card but could not be read from storage, so they are not in this ZIP:", "",
      ...names.map((n) => `- ${n.slice(card.folder.length + 1)}`), "", "Try the download again; if they are still missing, download them from the card one by one."].join("\n")),
  });
  return { entries, missingNote };
}
