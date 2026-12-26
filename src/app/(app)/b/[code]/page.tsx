import { ViewSwitch, TableView, TimelineView, DashboardView, type ViewCard } from "@/components/board/board-views";
import { isView, type BoardView } from "@/lib/board-view";
import { notFound } from "next/navigation";
import { CardPanel, type PanelList } from "@/components/board/card-panel";
import { LiveBoard, type LBCard, type LBList } from "@/components/board/live-board";
import { cardCode } from "@/lib/card-code";
import { BoardMenu } from "@/components/board/board-menu";
import { LabelPrefs } from "@/components/board/card-labels";
import type { FeedItem } from "@/components/board/comments-panel";
import type { CustomField, FieldType } from "@/lib/custom-fields";
import { dueShort } from "@/lib/due";
import { previewCover } from "@/lib/cover";
import { r2Ready, viewR2 } from "@/lib/r2";
import { aiReady } from "@/lib/ai-rewrite";
import { DUB_LANGS } from "@/lib/dub-langs";
import type { Repeat } from "@/lib/due";
import type { StoredFile, UploadSlot } from "@/lib/file-rules";

import { BoardStar } from "@/components/board/board-star";
import { TooltipGroup } from "@/components/ui/core/tooltip";
import { BoardVisit } from "@/components/board/board-visit";
import { BottomDock } from "@/components/shell/bottom-dock";
import { InboxPanel } from "@/components/shell/inbox-panel";
import type { BoardLabel, LabelColor } from "@/lib/labels";
import { BoardShare, type ShareMember, type SharePerson } from "@/components/board/board-share";
import { BoardAvatars, type BoardPerson } from "@/components/board/board-avatars";
import { AutomationButton } from "@/components/board/automation-center";
import { NotificationBell } from "@/components/board/notification-bell";
import { PowerupsButton } from "@/components/board/powerups-button";
import { DubbingButton } from "@/components/board/dubbing-button";
import { BoardFilterButton } from "@/components/board/board-filter";
import { BoardButtons } from "@/components/board/automation-buttons";
import { boardBg, boardBgIsLight } from "@/lib/board-bg";
import { requireMe } from "@/lib/auth";
import { after } from "next/server";
import { NO_POWERUPS, repeatText, type BoardPowerups, type RepeatEvery } from "@/lib/powerups";
import { refreshYoutubeStats, youtubeReady } from "@/lib/youtube-stats";
import { fmtDateTime } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import { BoardVisibility } from "@/components/board/board-visibility";
import type { Visibility } from "@/app/(app)/b/visibility-actions";

type ValueRow = {
  card_id: string; field_id: string; value_text: string | null; value_number: number | null; value_date: string | null;
  value_bool: boolean | null; option_id: string | null; member_id: string | null;
};

// Voice-overs (ElevenLabs) for long scripts, and saving finished dubs, can take a few minutes.
export const maxDuration = 300;

type Params = Promise<{ code: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }) {
  const { code } = await params;
  return { title: code.toUpperCase() };
}


// One board: lists and cards (live), plus the opened card when ?card=N is set.
// Row-level security decides what this person may see; a board they are not
// on simply is not found.
export default async function BoardPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { code: raw } = await params;
  const sp = await searchParams;
  const code = raw.toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(code)) notFound();
  const supabase = await supabaseServer();
  const openNum = typeof sp.card === "string" ? Number.parseInt(sp.card, 10) : NaN;
  const wantCard = Number.isInteger(openNum) && openNum > 0;
  const view: BoardView = isView(sp.view) ? sp.view : "board";

  // Speed pass: the page loads in 3 rounds of parallel queries instead of ~14
  // one after another. Round 1: who I am and the board.
  const [me, { data: board }] = await Promise.all([
    requireMe(),
    supabase.from("boards").select("id, name, code, client_name, archived_at, background, description, is_template, visibility, workspaces(name)").eq("code", code).maybeSingle(),
  ]);
  if (!board) notFound();

  // Round 2: everything on the board at once. Rows of cards are filtered by
  // their card's board (inner join), so nothing waits for the card ids.
  const VALUE_COLS = "card_id, field_id, value_text, value_number, value_date, value_bool, option_id, member_id";
  const [
    { data: lists }, { data: cards }, { data: members }, { data: labelRows }, { data: fieldRows },
    { data: files }, { data: cardLabelRows }, { data: cardMemberRows }, { data: linkRows }, { data: scriptRows },
    { data: itemRows }, { data: commentRows }, { data: frontValueRows },
    { data: myStar }, { data: myPrefs }, { data: openCard },
    { data: powerupRows }, { data: ytRows }, { data: repeatRows },
  ] = await Promise.all([
    supabase.from("lists").select("id, name, kind, position, color, pinned").eq("board_id", board.id).is("archived_at", null).order("position"),
    supabase
      .from("cards")
      .select("id, number, list_id, position, title_a, title_b, title_c, title_chosen, thumbnail_chosen, description, script, final_render_url, published_url, due_at, start_at, completed_at, is_template, expires_at, updated_at")
      .eq("board_id", board.id)
      .is("archived_at", null)
      .order("position"),
    supabase.from("board_members").select("user_id, role").eq("board_id", board.id),
    supabase.from("board_labels").select("id, name, color").eq("board_id", board.id).order("position"),
    supabase.from("custom_fields").select("id, name, type, show_on_front, required, position, custom_field_options(id, name, color, position)")
      .eq("board_id", board.id).order("position"),
    supabase.from("attachments").select("card_id, slot, storage_key, file_name, cards!inner(board_id)").eq("cards.board_id", board.id).eq("is_current", true).is("deleted_at", null),
    supabase.from("card_labels").select("card_id, label_id, cards!inner(board_id)").eq("cards.board_id", board.id),
    supabase.from("card_members").select("card_id, user_id, cards!inner(board_id)").eq("cards.board_id", board.id),
    supabase.from("card_links").select("card_id, kind, url, position, cards!inner(board_id)").eq("cards.board_id", board.id).order("position"),
    supabase.from("script_versions").select("card_id, cards!inner(board_id)").eq("cards.board_id", board.id),
    supabase.from("checklist_items").select("done, checklists!inner(card_id, cards!inner(board_id))").eq("checklists.cards.board_id", board.id),
    supabase.from("comments").select("card_id, cards!inner(board_id)").eq("cards.board_id", board.id),
    supabase.from("card_field_values").select(`${VALUE_COLS}, custom_fields!inner(board_id, show_on_front)`)
      .eq("custom_fields.board_id", board.id).eq("custom_fields.show_on_front", true),
    supabase.from("board_stars").select("board_id").eq("board_id", board.id).eq("user_id", me.id).maybeSingle(),
    // Phase 4.7A: colourblind friendly mode for labels (per person).
    supabase.from("profiles").select("label_patterns").eq("id", me.id).maybeSingle(),
    // The opened card (?card=N) with all its sections in one query.
    wantCard
      ? supabase
        .from("cards")
        .select(`id, number, list_id, title_a, title_b, title_c, title_chosen, thumbnail_chosen, description, script, final_render_url, render_extra, published_url,
          due_at, start_at, due_repeat, due_reminder, completed_at, is_template, archived_at, created_at, expires_at, expiry_reason, keep_count,
          author:profiles!cards_created_by_fkey(name, email),
          attachments(id, slot, is_current, deleted_at, storage_key, file_name, mime, bytes, width, height, duration_s, uploaded_at, by:profiles!attachments_uploaded_by_fkey(name, email)),
          card_labels(label_id),
          card_members(user_id),
          card_links(id, kind, title, url, created_at, position),
          script_versions(id, body, source, file_name, created_at, by:profiles!script_versions_created_by_fkey(name, email)),
          checklists(id, title, hide_checked, position, checklist_items(id, text, done, position, due_at, assignee_id)),
          card_field_values(${VALUE_COLS}),
          comments(id, author_id, body, created_at, edited_at, author:profiles!comments_author_id_fkey(name, email)),
          activity(id, actor_id, action, data, at, actor:profiles!activity_actor_id_fkey(name, email)),
          ai_suggestions(id, titles, description, hashtags, model, created_at, by:profiles!ai_suggestions_created_by_fkey(name, email))`)
        .eq("board_id", board.id)
        .eq("number", openNum)
        .order("position", { referencedTable: "card_links" })
        .order("created_at", { referencedTable: "script_versions", ascending: false })
        .order("position", { referencedTable: "checklists" })
        .order("created_at", { referencedTable: "comments", ascending: false })
        .limit(200, { referencedTable: "comments" })
        .order("at", { referencedTable: "activity", ascending: false })
        .limit(200, { referencedTable: "activity" })
        .order("created_at", { referencedTable: "ai_suggestions", ascending: false })
        .limit(1, { referencedTable: "ai_suggestions" })
        .maybeSingle()
      : Promise.resolve({ data: null }),
    // Power-Ups (2026-12-23)
    supabase.from("board_powerups").select("kind, enabled, settings").eq("board_id", board.id),
    supabase.from("youtube_stats").select("card_id, views, likes, comments, fetched_at, cards!inner(board_id)").eq("cards.board_id", board.id),
    supabase.from("card_repeats").select("card_id, every, weekdays, month_day, at_hour, due_days, next_at").eq("board_id", board.id),
  ]);

  const powerups: BoardPowerups = { ...NO_POWERUPS };
  for (const r of powerupRows ?? []) {
    if (!r.enabled) continue;
    if (r.kind === "aging") powerups.aging = (r.settings as { speed?: string } | null)?.speed === "fast" ? "fast" : "normal";
    else if (r.kind === "discord" || r.kind === "youtube" || r.kind === "calendar" || r.kind === "repeater" || r.kind === "voice") powerups[r.kind] = true;
  }
  const ytByCard = new Map((powerups.youtube ? ytRows ?? [] : []).map((y) => [y.card_id, y]));
  const repeatByCard = new Map((repeatRows ?? []).map((r) => [r.card_id, r]));
  // Stats older than 3 hours are fetched after the page is sent; the next visit shows them.
  if (powerups.youtube && (await youtubeReady())) after(() => refreshYoutubeStats(board.id).catch(() => 0));

  const myRole = (members ?? []).find((m) => m.user_id === me.id)?.role;
  const canManage = me.isOwner || myRole === "manager";
  const canEdit = canManage || myRole === "editor";
  const memberIds = (members ?? []).map((m) => m.user_id);

  // Round 3: the people on the board (and, for managers, who Share can suggest and the invite link).
  const [{ data: people }, { data: visiblePeople }, { data: link }, { count: unread }, { data: buttonRows }] = await Promise.all([
    supabase.from("profiles").select("id, name, email").in("id", memberIds),
    // Admins see everyone; managers see the people they already share a board with (row-level security decides).
    canManage
      ? supabase.from("profiles").select("id, name, email, is_owner, suspended_at").order("name")
      : Promise.resolve({ data: [] as { id: string; name: string; email: string; is_owner: boolean; suspended_at: string | null }[] }),
    canManage
      ? supabase.from("board_links").select("token, role").eq("board_id", board.id).maybeSingle()
      : Promise.resolve({ data: null }),
    // the bell's unread count (the database only shows your own notifications)
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id).is("read_at", null),
    // Automation: card and board buttons that are switched on
    supabase.from("automation_rules").select("id, trigger, created_at").eq("board_id", board.id).eq("enabled", true).order("created_at"),
  ]);
  const buttonsOf = (kind: string) => (buttonRows ?? [])
    .map((r) => ({ id: r.id, t: r.trigger as unknown as { type?: string; name?: string } }))
    .filter((r) => r.t?.type === kind && r.t.name)
    .map((r) => ({ id: r.id, name: r.t.name as string }));
  const cardButtons = buttonsOf("card_button");
  const boardButtons = buttonsOf("board_button");

  // ---------------------------------------------------------------- board data, shaped for the screen
  const countBy = (rows: { card_id: string }[] | null) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(r.card_id, (m.get(r.card_id) ?? 0) + 1);
    return m;
  };
  const groupBy = <T,>(rows: T[] | null, key: (r: T) => string, val: (r: T) => string) => {
    const m = new Map<string, string[]>();
    for (const r of rows ?? []) { const k = key(r); const list = m.get(k); if (list) list.push(val(r)); else m.set(k, [val(r)]); }
    return m;
  };
  const linkCount = countBy((linkRows ?? []).filter((l) => l.kind !== "reference")); // reference videos are not attachments
  const linksByCard = groupBy(linkRows, (r) => r.card_id, (r) => r.url);
  const scriptCount = countBy(scriptRows);
  const commentCount = countBy(commentRows);
  const labelsByCard = groupBy(cardLabelRows, (r) => r.card_id, (r) => r.label_id);
  const membersByCard = groupBy(cardMemberRows, (r) => r.card_id, (r) => r.user_id);
  const slotsByCard = groupBy(files, (r) => r.card_id, (r) => r.slot);
  const checks = new Map<string, [number, number]>();
  for (const i of itemRows ?? []) {
    const cardId = (i.checklists as { card_id: string } | null)?.card_id;
    if (!cardId) continue;
    const c = checks.get(cardId) ?? [0, 0];
    checks.set(cardId, [c[0] + (i.done ? 1 : 0), c[1] + 1]);
  }
  const has = (cardId: string, slots: string[]) => (slotsByCard.get(cardId) ?? []).some((s) => slots.includes(s));
  // Phase 5: uploaded files. Signed viewing links stay the same for an hour,
  // so cover images are cached by the browser between refreshes.
  const storage = r2Ready();
  const thumbKey = new Map<string, { key: string; name: string }>();
  const uploadCount = new Map<string, number>();
  for (const f of files ?? []) {
    if (f.slot.startsWith("thumb_")) thumbKey.set(`${f.card_id}:${f.slot}`, { key: f.storage_key, name: f.file_name });
    if (f.slot === "file") uploadCount.set(f.card_id, (uploadCount.get(f.card_id) ?? 0) + 1);
  }
  const uploadedCover = (cardId: string, chosen: string | null) => {
    const t = chosen && storage ? thumbKey.get(`${cardId}:thumb_${chosen}`) : undefined;
    return t ? viewR2(t.key, t.name) : null;
  };

  const boardLabels: BoardLabel[] = (labelRows ?? []).map((l) => ({ id: l.id, name: l.name, color: l.color as LabelColor }));
  const roleOf = new Map((members ?? []).map((m) => [m.user_id, m.role]));
  const shareMembers: ShareMember[] = (people ?? [])
    .map((p) => ({ id: p.id, name: p.name, email: p.email, role: roleOf.get(p.id) ?? "client" }))
    .sort((a, b) => ["manager", "editor", "client"].indexOf(a.role) - ["manager", "editor", "client"].indexOf(b.role) || a.name.localeCompare(b.name));
  // Everyone on the board for the avatar group by Share; an admin who opens a board they are not a member of is shown too.
  const boardPeople: BoardPerson[] = [
    ...shareMembers.map((m) => ({ id: m.id, name: m.name || m.email, email: m.email, role: (m.id === me.id && me.isOwner ? "admin" : m.role) as BoardPerson["role"] })),
    ...(me.isOwner && !roleOf.has(me.id) ? [{ id: me.id, name: me.name || me.email, email: me.email, role: "admin" as const }] : []),
  ];
  const sharePeople: SharePerson[] = (visiblePeople ?? [])
    .filter((p) => !roleOf.has(p.id) && !p.suspended_at)
    .map((p) => ({ id: p.id, name: p.name, email: p.email, isAdmin: p.is_owner }));

  // ---------------------------------------------------------------- phase 4.7: custom fields on the card front
  const boardFields: CustomField[] = (fieldRows ?? []).map((f) => ({
    id: f.id, name: f.name, type: f.type as FieldType, showOnFront: f.show_on_front, required: f.required,
    options: [...(f.custom_field_options ?? [])].sort((a, b) => a.position - b.position).map((o) => ({ id: o.id, name: o.name, color: o.color as LabelColor })),
  }));
  const frontFields = boardFields.filter((f) => f.showOnFront);
  const frontValue = new Map((frontValueRows ?? []).map((r) => [`${r.card_id}:${r.field_id}`, r as ValueRow]));
  // Board members, plus you (an admin is not always a member): badges show real names, never "Someone".
  const nameOfPerson = new Map<string, string>([...(people ?? []).map((p): [string, string] => [p.id, p.name || p.email]), [me.id, me.name || me.email]]);
  const clip = (t: string, n = 28) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
  const frontOf = (cardId: string) => frontFields.flatMap((f) => {
    const v = frontValue.get(`${cardId}:${f.id}`);
    if (!v) return [];
    if (f.type === "dropdown") {
      const o = f.options.find((x) => x.id === v.option_id);
      return o ? [{ text: o.name, color: o.color, title: `${f.name}: ${o.name}` }] : [];
    }
    if (f.type === "member") {
      const who = (v.member_id && nameOfPerson.get(v.member_id)) || "Someone";
      return [{ text: who, color: "none" as LabelColor, title: `${f.name}: ${who}` }];
    }
    if (f.type === "checkbox") return v.value_bool ? [{ text: f.name, color: "none" as LabelColor, title: `${f.name}: yes` }] : [];
    const raw = f.type === "date" ? (v.value_date ? dueShort(v.value_date) : "") : f.type === "number" ? String(v.value_number ?? "") : v.value_text ?? "";
    return raw ? [{ text: `${f.name}: ${clip(raw)}`, color: "none" as LabelColor, title: `${f.name}: ${raw}` }] : [];
  });

  const lbCards: LBCard[] = (cards ?? []).map((c) => {
    const chosen = c.title_chosen === "b" ? c.title_b : c.title_chosen === "c" ? c.title_c : c.title_a;
    return {
      id: c.id,
      number: c.number,
      title: chosen || c.title_a || "Untitled",
      titleA: c.title_a ?? "",
      labelIds: labelsByCard.get(c.id) ?? [],
      memberIds: membersByCard.get(c.id) ?? [],
      due: c.due_at,
      cover: c.thumbnail_chosen,
      complete: Boolean(c.completed_at),
      template: c.is_template,
      counts: { attachments: (linkCount.get(c.id) ?? 0) + (scriptCount.get(c.id) ?? 0) + (uploadCount.get(c.id) ?? 0), checks: checks.get(c.id) ?? [0, 0], comments: commentCount.get(c.id) ?? 0 },
      fields: frontOf(c.id),
      // Temporary cover until uploads (Phase 5): the YouTube thumbnail of the card's own video.
      expiresAt: c.expires_at, // the 15-day rule (phase 6)
      activeAt: c.updated_at,
      yt: c.published_url && ytByCard.has(c.id) ? (() => { const y = ytByCard.get(c.id)!; return { views: y.views, likes: y.likes, comments: y.comments }; })() : null,
      repeat: repeatByCard.has(c.id) && powerups.repeater ? (() => { const r = repeatByCard.get(c.id)!; return repeatText({ every: r.every as RepeatEvery, weekdays: r.weekdays, monthDay: r.month_day, hour: r.at_hour }); })() : null,
      coverImg: c.thumbnail_chosen ? uploadedCover(c.id, c.thumbnail_chosen) ?? previewCover([c.published_url, ...(linksByCard.get(c.id) ?? [])]) : null,
      listId: c.list_id,
      position: c.position,
      hasRender: Boolean(c.final_render_url),
      // Seven section dots: titles, thumbnails, description, script, voice-over, render, copyright.
      slots: [
        Boolean(chosen),
        has(c.id, ["thumb_a", "thumb_b", "thumb_c"]),
        Boolean(c.description?.trim()),
        Boolean(c.script?.trim()),
        has(c.id, ["audio"]),
        Boolean(c.final_render_url),
        has(c.id, ["copyright"]),
      ],
    };
  });
  const viewCards: ViewCard[] = lbCards.map((c, i) => ({ ...c, start: (cards ?? [])[i]?.start_at ?? null }));
  const lbLists: LBList[] = (lists ?? []).map((l) => ({ id: l.id, name: l.name, kind: l.kind, position: l.position, color: l.color, pinned: l.pinned }));
  // People who can be put on a card: the board's members, plus you if you are an admin.
  const cardPeople = [
    ...(people ?? []).map((p) => ({ id: p.id, name: p.name || p.email })),
    ...(me.isOwner && !(people ?? []).some((p) => p.id === me.id) ? [{ id: me.id, name: me.name || me.email }] : []),
  ];

  const viewProps = { code: board.code, lists: lbLists, cards: viewCards, labels: boardLabels, people: cardPeople };
  // ---------------------------------------------------------------- opened card
  let panel: React.ReactNode = null;
  const card = openCard;
  if (card) {
    const nameOf = (p: { name: string; email: string } | null | undefined) => (p ? p.name || p.email : null);
    const feed: FeedItem[] = [
      ...(card.comments ?? []).map((c) => ({
        kind: "comment" as const, id: c.id, at: c.created_at, authorId: c.author_id, body: c.body, editedAt: c.edited_at,
        who: c.author_id ? nameOf(c.author) ?? "A former member" : "Rohtrello",
      })),
      ...(card.activity ?? []).map((a) => ({
        kind: "activity" as const, id: String(a.id), at: a.at, action: a.action, data: a.data,
        who: a.actor_id ? nameOf(a.actor) ?? "A former member" : "Rohtrello",
      })),
    ].sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0));
    const liveFiles = (card.attachments ?? []).filter((f) => f.is_current && !f.deleted_at);
    const slotsHere = new Set<string>(liveFiles.map((f) => f.slot));
    const stored = (f: (typeof liveFiles)[number]): StoredFile => ({
      id: f.id, slot: f.slot as UploadSlot, name: f.file_name || "file", mime: f.mime, bytes: f.bytes, width: f.width, height: f.height,
      duration: f.duration_s === null ? null : Number(f.duration_s),
      by: nameOf(f.by) ?? "Someone", at: f.uploaded_at,
      view: storage ? viewR2(f.storage_key, f.file_name) : "#",
      download: storage ? viewR2(f.storage_key, f.file_name, true) : "#",
    });
    const slotFile = (slot: string) => { const f = liveFiles.find((x) => x.slot === slot); return f ? stored(f) : undefined; };
    // Voice-over parts and copyright screenshots: many per card, in name order (1-1, 1-2, 2-1 ...).
    const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    const slotFiles = (slot: string) => liveFiles.filter((x) => x.slot === slot).map(stored).sort((a, b) => byName.compare(a.name, b.name));
    const thumbs: Partial<Record<"a" | "b" | "c", StoredFile>> = {};
    for (const o of ["a", "b", "c"] as const) { const f = slotFile(`thumb_${o}`); if (f) thumbs[o] = f; }
    const chosenThumb = card.thumbnail_chosen ? thumbs[card.thumbnail_chosen] : undefined;
    const listOfCard = lbLists.find((l) => l.id === card.list_id);
    const lastPos = new Map<string, number>();
    for (const c of lbCards) lastPos.set(c.listId, Math.max(lastPos.get(c.listId) ?? 0, c.position));
    const panelLists: PanelList[] = lbLists.map((l) => ({ id: l.id, name: l.name, kind: l.kind, lastPosition: lastPos.get(l.id) ?? 0 }));
    panel = (
      <CardPanel
        key={card.id}
        card={{
          id: card.id,
          code: cardCode(board.code, card.number),
          titleA: card.title_a ?? "",
          titleB: card.title_b ?? "",
          titleC: card.title_c ?? "",
          chosen: card.title_chosen,
          description: card.description ?? "",
          script: card.script ?? "",
          renderUrl: card.final_render_url ?? "",
          renderLinks: [card.final_render_url, ...(card.render_extra ?? [])].filter((u): u is string => Boolean(u)),
          publishedUrl: card.published_url ?? "",
          repeaterOn: powerups.repeater,
          voiceOn: true, // voice-over is on every card (no Power-Up switch since 2026-12-25)
          repeatText: powerups.repeater && repeatByCard.has(card.id) ? (() => { const r = repeatByCard.get(card.id)!; return repeatText({ every: r.every as RepeatEvery, weekdays: r.weekdays, monthDay: r.month_day, hour: r.at_hour }); })() : null,
          yt: (() => { const y = ytByCard.get(card.id); return y ? { views: y.views, likes: y.likes, comments: y.comments, fetchedAt: y.fetched_at } : null; })(),
          files: {
            thumbChosen: Boolean(card.thumbnail_chosen && slotsHere.has(`thumb_${card.thumbnail_chosen}`)),
            audio: slotsHere.has("audio"),
            copyright: slotsHere.has("copyright"),
          },
          listId: card.list_id,
          listName: listOfCard?.name ?? "an archived list",
          listKind: listOfCard?.kind ?? "normal",
          archived: Boolean(card.archived_at),
          createdBy: nameOf(card.author) ?? "Someone",
          createdAt: fmtDateTime(card.created_at),
          number: card.number,
          labelIds: (card.card_labels ?? []).map((r) => r.label_id),
          memberIds: (card.card_members ?? []).map((r) => r.user_id),
          due: card.due_at,
          start: card.start_at,
          repeat: card.due_repeat as Repeat,
          reminder: card.due_reminder,
          cover: card.thumbnail_chosen,
          complete: Boolean(card.completed_at),
          template: card.is_template,
          links: (card.card_links ?? []).filter((l) => l.kind !== "reference")
            .map((l) => ({ id: l.id, kind: l.kind as "video" | "short" | "link", title: l.title, url: l.url, createdAt: l.created_at })),
          references: (card.card_links ?? []).filter((l) => l.kind === "reference")
            .map((l) => ({ id: l.id, title: l.title, url: l.url, createdAt: l.created_at })),
          scripts: (card.script_versions ?? []).map((v) => ({
            id: v.id, body: v.body, source: v.source as "paste" | "upload", fileName: v.file_name,
            createdAt: v.created_at, by: nameOf(v.by) ?? "Someone",
          })),
          checklists: (card.checklists ?? []).map((cl) => ({
            id: cl.id, title: cl.title, hideChecked: cl.hide_checked,
            items: [...(cl.checklist_items ?? [])].sort((a, b) => a.position - b.position)
              .map((i) => ({ id: i.id, text: i.text, done: i.done, position: i.position, due: i.due_at, assignee: i.assignee_id })),
          })),
          fieldValues: (card.card_field_values ?? []).map((v) => ({
            fieldId: v.field_id, text: v.value_text, number: v.value_number === null ? null : Number(v.value_number),
            date: v.value_date, bool: v.value_bool, optionId: v.option_id, memberId: v.member_id,
          })),
          feed,
          expiry: card.expires_at ? { at: card.expires_at, reason: card.expiry_reason ?? "", keeps: card.keep_count } : null,
          uploads: {
            thumbs,
            audio: slotFiles("audio"),
            copyright: slotFiles("copyright"),
            files: liveFiles.filter((f) => f.slot === "file").sort((a, b) => (a.uploaded_at < b.uploaded_at ? 1 : -1)).map(stored),
          },
          coverIsUpload: Boolean(chosenThumb && storage),
          ai: {
            ready: (await aiReady()) && storage,
            allowed: me.aiAccess, // switched on per person by an admin
            latest: (() => {
              const s = (card.ai_suggestions ?? [])[0];
              return s ? {
                id: s.id, titles: (s.titles ?? {}) as Partial<Record<"a" | "b" | "c", string>>, description: s.description,
                hashtags: s.hashtags ?? [], model: s.model, at: s.created_at, by: nameOf(s.by) ?? "Someone",
              } : null;
            })(),
          },
          coverImg: chosenThumb && storage ? chosenThumb.view : card.thumbnail_chosen
            ? previewCover([card.published_url, ...[...(card.card_links ?? [])].sort((a, b) => a.position - b.position).map((l) => l.url)])
            : null,
        }}
        boardCode={board.code}
        meId={me.id}
        boardId={board.id}
        labels={boardLabels}
        people={cardPeople}
        lists={panelLists}
        closeHref={view === "board" ? `/b/${board.code}` : `/b/${board.code}?view=${view}`}
        canEdit={canEdit}
        canManage={canManage}
        fields={boardFields}
        buttons={cardButtons}
      />
    );
  }

  return (
    <div className={`board-page${boardBgIsLight(board.background) ? " is-light-bg" : ""}`} style={{ "--board": boardBg(board.background, board.code) } as React.CSSProperties}>
      <LabelPrefs patterns={Boolean(myPrefs?.label_patterns)} />
      {board.archived_at && <div className="preview-note">This board is closed: nobody can change it. A manager can reopen it from the board menu.</div>}
      <header className="board-bar">
        <h1 className="bd-name" title={board.name}>{board.name}</h1>
        <span className="board-code">{board.code}</span>
        {board.client_name && <span className="board-client">{board.client_name}</span>}
        <ViewSwitch code={board.code} view={view} />
        {/* Trello order (2026-12-17): people, board buttons, notifications, automation, filter, star, visibility, Share, menu */}
        <TooltipGroup><div className="board-bar-end">
          <BoardAvatars people={boardPeople} meId={me.id} boardId={board.id} code={board.code} isAdmin={me.isOwner} />
          <span className="board-role">{me.isOwner ? "Admin" : myRole ? myRole[0].toUpperCase() + myRole.slice(1) : ""}</span>
          <span className="board-bar-gap" aria-hidden="true" />
          <BoardButtons buttons={boardButtons} canEdit={canEdit && !board.archived_at} />
          <NotificationBell meId={me.id} initialUnread={unread ?? 0} />
          <PowerupsButton boardId={board.id} code={board.code} canManage={canManage && !board.archived_at} />
          <DubbingButton key={board.id} boardId={board.id} langs={DUB_LANGS.map(([c, name]) => ({ code: c, name }))} />
          <AutomationButton boardId={board.id} boardName={board.name} meId={me.id} canManage={canManage && !board.archived_at}
            labels={boardLabels} people={cardPeople} fields={boardFields.map((f) => ({ id: f.id, name: f.name }))} />
          <BoardFilterButton boardId={board.id} labels={boardLabels} people={cardPeople} meId={me.id} />
          <span className="bar-star"><BoardStar bar boardId={board.id} starred={Boolean(myStar)} /></span>
          <BoardVisibility boardId={board.id} value={board.visibility as Visibility} workspace={board.workspaces?.name ?? "RohTre Media"}
            canManage={canManage && !board.archived_at} />
          <BoardShare
            boardId={board.id}
            boardName={board.name}
            members={shareMembers}
            people={sharePeople}
            link={link ? { token: link.token, role: link.role } : null}
            isAdmin={me.isOwner}
            canManage={canManage && !board.archived_at}
            meId={me.id}
          />
          <BoardMenu
            boardId={board.id}
            code={board.code}
            name={board.name}
            description={board.description}
            background={board.background}
            labels={boardLabels}
            starred={Boolean(myStar)}
            isTemplate={board.is_template}
            closed={Boolean(board.archived_at)}
            isAdmin={me.isOwner}
            canManage={canManage}
            canEdit={canEdit}
            visibility={board.visibility as Visibility}
            workspace={board.workspaces?.name ?? "RohTre Media"}
          />
        </div></TooltipGroup>
      </header>

      <div className="board-main">
        <InboxPanel />
        {view !== "board" ? (
          <div className="bd-page">
            {view === "table" && <TableView {...viewProps} />}
            {view === "timeline" && <TimelineView {...viewProps} />}
            {view === "dashboard" && <DashboardView {...viewProps} />}
          </div>
        ) : <LiveBoard
          boardId={board.id}
          code={board.code}
          lists={lbLists}
          cards={lbCards}
          canEdit={canEdit && !board.archived_at}
          canManage={canManage && !board.archived_at}
          labels={boardLabels}
          people={cardPeople}
          openNumber={wantCard ? openNum : null}
          aging={powerups.aging}
        />}
      </div>

      {panel}
      <BoardVisit boardId={board.id} />
      <BottomDock active="board" boardHref={`/b/${board.code}`} />
    </div>
  );
}
