import { notFound } from "next/navigation";
import { CardPanel, type PanelList } from "@/components/board/card-panel";
import { LiveBoard, type LBCard, type LBList } from "@/components/board/live-board";
import { cardCode } from "@/lib/card-code";
import { BoardMenu } from "@/components/board/board-menu";
import { LabelPrefs } from "@/components/board/card-labels";
import type { FeedItem } from "@/components/board/comments-panel";
import type { CustomField, FieldType } from "@/lib/custom-fields";
import { dueShort } from "@/lib/due";

type ValueRow = {
  card_id: string; field_id: string; value_text: string | null; value_number: number | null; value_date: string | null;
  value_bool: boolean | null; option_id: string | null; member_id: string | null;
};
import { BoardStar } from "@/components/board/board-star";
import { BoardVisit } from "@/components/board/board-visit";
import { BottomDock } from "@/components/shell/bottom-dock";
import { InboxPanel } from "@/components/shell/inbox-panel";
import type { BoardLabel, LabelColor } from "@/lib/labels";
import { BoardShare, type ShareMember, type SharePerson } from "@/components/board/board-share";
import { Avatar } from "@/components/brand";
import { boardBg } from "@/lib/board-bg";
import { requireMe } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";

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
  const me = await requireMe();
  const { code: raw } = await params;
  const sp = await searchParams;
  const code = raw.toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(code)) notFound();
  const supabase = await supabaseServer();

  const { data: board } = await supabase.from("boards").select("id, name, code, client_name, archived_at, background, description, is_template").eq("code", code).maybeSingle();
  if (!board) notFound();

  const [{ data: lists }, { data: cards }, { data: members }] = await Promise.all([
    supabase.from("lists").select("id, name, kind, position, color, pinned").eq("board_id", board.id).is("archived_at", null).order("position"),
    supabase
      .from("cards")
      .select("id, number, list_id, position, title_a, title_b, title_c, title_chosen, thumbnail_chosen, description, script, final_render_url, due_at, completed_at, is_template")
      .eq("board_id", board.id)
      .is("archived_at", null)
      .order("position"),
    supabase.from("board_members").select("user_id, role").eq("board_id", board.id),
  ]);

  const cardIds = (cards ?? []).map((c) => c.id);
  const none = <T,>() => Promise.resolve({ data: [] as T[] });
  const [{ data: files }, { data: cardLabelRows }, { data: cardMemberRows }, { data: labelRows }, { data: linkRows }, { data: checklistRows }, { data: scriptRows }] = await Promise.all([
    cardIds.length
      ? supabase.from("attachments").select("card_id, slot").in("card_id", cardIds).eq("is_current", true).is("deleted_at", null)
      : none<{ card_id: string; slot: string }>(),
    cardIds.length ? supabase.from("card_labels").select("card_id, label_id").in("card_id", cardIds) : none<{ card_id: string; label_id: string }>(),
    cardIds.length ? supabase.from("card_members").select("card_id, user_id").in("card_id", cardIds) : none<{ card_id: string; user_id: string }>(),
    supabase.from("board_labels").select("id, name, color").eq("board_id", board.id).order("position"),
    cardIds.length ? supabase.from("card_links").select("card_id, kind").in("card_id", cardIds) : none<{ card_id: string; kind: string }>(),
    cardIds.length ? supabase.from("checklists").select("id, card_id").in("card_id", cardIds) : none<{ id: string; card_id: string }>(),
    cardIds.length ? supabase.from("script_versions").select("card_id").in("card_id", cardIds) : none<{ card_id: string }>(),
  ]);
  const checklistIds = (checklistRows ?? []).map((c) => c.id);
  const { data: itemRows } = checklistIds.length
    ? await supabase.from("checklist_items").select("checklist_id, done").in("checklist_id", checklistIds)
    : { data: [] as { checklist_id: string; done: boolean }[] };
  const cardOfChecklist = new Map((checklistRows ?? []).map((c) => [c.id, c.card_id]));
  const checksOf = (cardId: string): [number, number] => {
    const mine = (itemRows ?? []).filter((i) => cardOfChecklist.get(i.checklist_id) === cardId);
    return [mine.filter((i) => i.done).length, mine.length];
  };
  const attachmentsOf = (cardId: string) =>
    (linkRows ?? []).filter((l) => l.card_id === cardId).length + (scriptRows ?? []).filter((v) => v.card_id === cardId).length;
  const boardLabels: BoardLabel[] = (labelRows ?? []).map((l) => ({ id: l.id, name: l.name, color: l.color as LabelColor }));
  const labelsOf = (cardId: string) => (cardLabelRows ?? []).filter((r) => r.card_id === cardId).map((r) => r.label_id);
  const membersOf = (cardId: string) => (cardMemberRows ?? []).filter((r) => r.card_id === cardId).map((r) => r.user_id);

  const myRole = (members ?? []).find((m) => m.user_id === me.id)?.role;
  const canManage = me.isOwner || myRole === "manager";
  const canEdit = canManage || myRole === "editor";

  const memberIds = (members ?? []).map((m) => m.user_id);
  const [{ data: people }, { data: visiblePeople }, { data: link }, { data: myStar }, { data: myPrefs }] = await Promise.all([
    supabase.from("profiles").select("id, name, email").in("id", memberIds),
    // Who the Share dialog can suggest: admins see everyone; managers see the
    // people they already share a board with (row-level security decides).
    canManage
      ? supabase.from("profiles").select("id, name, email, is_owner, suspended_at").order("name")
      : Promise.resolve({ data: [] as { id: string; name: string; email: string; is_owner: boolean; suspended_at: string | null }[] }),
    canManage
      ? supabase.from("board_links").select("token, role").eq("board_id", board.id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("board_stars").select("board_id").eq("board_id", board.id).eq("user_id", me.id).maybeSingle(),
    // Phase 4.7A: colourblind friendly mode for labels (per person).
    supabase.from("profiles").select("label_patterns").eq("id", me.id).maybeSingle(),
  ]);
  const roleOf = new Map((members ?? []).map((m) => [m.user_id, m.role]));
  const shareMembers: ShareMember[] = (people ?? [])
    .map((p) => ({ id: p.id, name: p.name, email: p.email, role: roleOf.get(p.id) ?? "client" }))
    .sort((a, b) => ["manager", "editor", "client"].indexOf(a.role) - ["manager", "editor", "client"].indexOf(b.role) || a.name.localeCompare(b.name));
  const sharePeople: SharePerson[] = (visiblePeople ?? [])
    .filter((p) => !roleOf.has(p.id) && !p.suspended_at)
    .map((p) => ({ id: p.id, name: p.name, email: p.email, isAdmin: p.is_owner }));

  // Seven section dots per card: titles, thumbnails, description, script, voice-over, render, copyright.
  const has = (cardId: string, slots: string[]) => (files ?? []).some((f) => f.card_id === cardId && slots.includes(f.slot));
  // ---------------------------------------------------------------- phase 4.7: custom fields, comment counts
  const VALUE_COLS = "card_id, field_id, value_text, value_number, value_date, value_bool, option_id, member_id";
  const [{ data: fieldRows }, { data: commentRows }] = await Promise.all([
    supabase.from("custom_fields").select("id, name, type, show_on_front, required, position, custom_field_options(id, name, color, position)")
      .eq("board_id", board.id).order("position"),
    cardIds.length ? supabase.from("comments").select("card_id").in("card_id", cardIds) : none<{ card_id: string }>(),
  ]);
  const boardFields: CustomField[] = (fieldRows ?? []).map((f) => ({
    id: f.id, name: f.name, type: f.type as FieldType, showOnFront: f.show_on_front, required: f.required,
    options: [...(f.custom_field_options ?? [])].sort((a, b) => a.position - b.position).map((o) => ({ id: o.id, name: o.name, color: o.color as LabelColor })),
  }));
  const frontFields = boardFields.filter((f) => f.showOnFront);
  const { data: frontValueRows } = frontFields.length && cardIds.length
    ? await supabase.from("card_field_values").select(VALUE_COLS).in("field_id", frontFields.map((f) => f.id))
    : { data: [] as ValueRow[] };
  const nameOfPerson = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));
  const clip = (t: string, n = 28) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
  const frontOf = (cardId: string) => frontFields.flatMap((f) => {
    const v = (frontValueRows ?? []).find((r) => r.card_id === cardId && r.field_id === f.id);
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
  const commentsOf = (cardId: string) => (commentRows ?? []).filter((r) => r.card_id === cardId).length;

  const lbCards: LBCard[] = (cards ?? []).map((c) => {
    const chosen = c.title_chosen === "b" ? c.title_b : c.title_chosen === "c" ? c.title_c : c.title_a;
    return {
      id: c.id,
      number: c.number,
      title: chosen || c.title_a || "Untitled",
      titleA: c.title_a ?? "",
      labelIds: labelsOf(c.id),
      memberIds: membersOf(c.id),
      due: c.due_at,
      cover: c.thumbnail_chosen,
      complete: Boolean(c.completed_at),
      template: c.is_template,
      counts: { attachments: attachmentsOf(c.id), checks: checksOf(c.id), comments: commentsOf(c.id) },
      fields: frontOf(c.id),
      listId: c.list_id,
      position: c.position,
      hasRender: Boolean(c.final_render_url),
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
  const lbLists: LBList[] = (lists ?? []).map((l) => ({ id: l.id, name: l.name, kind: l.kind, position: l.position, color: l.color, pinned: l.pinned }));
  // People who can be put on a card: the board's members, plus you if you are an admin.
  const cardPeople = [
    ...(people ?? []).map((p) => ({ id: p.id, name: p.name || p.email })),
    ...(me.isOwner && !(people ?? []).some((p) => p.id === me.id) ? [{ id: me.id, name: me.name || me.email }] : []),
  ];

  // ---------------------------------------------------------------- opened card
  const openNum = typeof sp.card === "string" ? Number.parseInt(sp.card, 10) : NaN;
  let panel: React.ReactNode = null;
  if (Number.isInteger(openNum) && openNum > 0) {
    const { data: card } = await supabase
      .from("cards")
      .select("id, number, list_id, title_a, title_b, title_c, title_chosen, thumbnail_chosen, description, script, final_render_url, published_url, due_at, completed_at, is_template, archived_at, created_at, created_by")
      .eq("board_id", board.id)
      .eq("number", openNum)
      .maybeSingle();
    if (card) {
      const [{ data: author }, { data: cardFiles }, { data: openLabels }, { data: openMembers }, { data: openLinks }, { data: openScripts }, { data: openChecklists }] = await Promise.all([
        card.created_by ? supabase.from("profiles").select("name, email").eq("id", card.created_by).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from("attachments").select("slot").eq("card_id", card.id).eq("is_current", true).is("deleted_at", null),
        supabase.from("card_labels").select("label_id").eq("card_id", card.id),
        supabase.from("card_members").select("user_id").eq("card_id", card.id),
        supabase.from("card_links").select("id, kind, title, url, created_at").eq("card_id", card.id).order("position"),
        supabase.from("script_versions").select("id, body, source, file_name, created_at, created_by").eq("card_id", card.id).order("created_at", { ascending: false }),
        supabase.from("checklists").select("id, title, hide_checked, position").eq("card_id", card.id).order("position"),
      ]);
      // phase 4.7: this card's field values, comments and activity
      const [{ data: openValues }, { data: openComments }, { data: openActivity }] = await Promise.all([
        supabase.from("card_field_values").select(VALUE_COLS).eq("card_id", card.id),
        supabase.from("comments").select("id, author_id, body, created_at, edited_at").eq("card_id", card.id).order("created_at", { ascending: false }).limit(200),
        supabase.from("activity").select("id, actor_id, action, data, at").eq("card_id", card.id).order("at", { ascending: false }).limit(200),
      ]);
      const feedIds = [...new Set([
        ...(openComments ?? []).map((c) => c.author_id), ...(openActivity ?? []).map((a) => a.actor_id),
      ].filter((x): x is string => Boolean(x)))];
      const { data: feedPeople } = feedIds.length
        ? await supabase.from("profiles").select("id, name, email").in("id", feedIds)
        : { data: [] as { id: string; name: string; email: string }[] };
      const feedName = new Map((feedPeople ?? []).map((p) => [p.id, p.name || p.email]));
      const whoIs = (id: string | null) => (id ? feedName.get(id) ?? "A former member" : "Rohtrello");
      const feed: FeedItem[] = [
        ...(openComments ?? []).map((c) => ({ kind: "comment" as const, id: c.id, at: c.created_at, who: whoIs(c.author_id), authorId: c.author_id, body: c.body, editedAt: c.edited_at })),
        ...(openActivity ?? []).map((a) => ({ kind: "activity" as const, id: String(a.id), at: a.at, who: whoIs(a.actor_id), action: a.action, data: a.data })),
      ].sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0));
      const openChecklistIds = (openChecklists ?? []).map((c) => c.id);
      const { data: openItems } = openChecklistIds.length
        ? await supabase.from("checklist_items").select("id, checklist_id, text, done, position, due_at, assignee_id").in("checklist_id", openChecklistIds).order("position")
        : { data: [] as { id: string; checklist_id: string; text: string; done: boolean; position: number; due_at: string | null; assignee_id: string | null }[] };
      const scriptAuthorIds = [...new Set((openScripts ?? []).map((v) => v.created_by).filter((x): x is string => Boolean(x)))];
      const { data: scriptAuthors } = scriptAuthorIds.length
        ? await supabase.from("profiles").select("id, name, email").in("id", scriptAuthorIds)
        : { data: [] as { id: string; name: string; email: string }[] };
      const authorName = new Map((scriptAuthors ?? []).map((p) => [p.id, p.name || p.email]));
      const slotsHere = new Set<string>((cardFiles ?? []).map((f) => f.slot));
      const listOfCard = lbLists.find((l) => l.id === card.list_id);
      const panelLists: PanelList[] = lbLists.map((l) => ({
        id: l.id,
        name: l.name,
        kind: l.kind,
        lastPosition: Math.max(0, ...lbCards.filter((c) => c.listId === l.id).map((c) => c.position)),
      }));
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
            publishedUrl: card.published_url ?? "",
            files: {
              thumbChosen: Boolean(card.thumbnail_chosen && slotsHere.has(`thumb_${card.thumbnail_chosen}`)),
              audio: slotsHere.has("audio"),
              copyright: slotsHere.has("copyright"),
            },
            listId: card.list_id,
            listName: listOfCard?.name ?? "an archived list",
            listKind: listOfCard?.kind ?? "normal",
            archived: Boolean(card.archived_at),
            createdBy: author?.name || author?.email || "Someone",
            createdAt: fmtDateTime(card.created_at),
            number: card.number,
            labelIds: (openLabels ?? []).map((r) => r.label_id),
            memberIds: (openMembers ?? []).map((r) => r.user_id),
            due: card.due_at,
            cover: card.thumbnail_chosen,
            complete: Boolean(card.completed_at),
            template: card.is_template,
            links: (openLinks ?? []).map((l) => ({ id: l.id, kind: l.kind as "video" | "short" | "link", title: l.title, url: l.url, createdAt: l.created_at })),
            scripts: (openScripts ?? []).map((v) => ({
              id: v.id, body: v.body, source: v.source as "paste" | "upload", fileName: v.file_name,
              createdAt: v.created_at, by: (v.created_by && authorName.get(v.created_by)) || "Someone",
            })),
            checklists: (openChecklists ?? []).map((cl) => ({
              id: cl.id, title: cl.title, hideChecked: cl.hide_checked,
              items: (openItems ?? []).filter((i) => i.checklist_id === cl.id).map((i) => ({ id: i.id, text: i.text, done: i.done, position: i.position, due: i.due_at, assignee: i.assignee_id })),
            })),
            fieldValues: (openValues ?? []).map((v) => ({
              fieldId: v.field_id, text: v.value_text, number: v.value_number === null ? null : Number(v.value_number),
              date: v.value_date, bool: v.value_bool, optionId: v.option_id, memberId: v.member_id,
            })),
            feed,
          }}
          boardCode={board.code}
          meId={me.id}
          boardId={board.id}
          labels={boardLabels}
          people={cardPeople}
          lists={panelLists}
          closeHref={`/b/${board.code}`}
          canEdit={canEdit}
          canManage={canManage}
          fields={boardFields}
        />
      );
    }
  }

  return (
    <div className="board-page" style={{ "--board": boardBg(board.background, board.code) } as React.CSSProperties}>
      <LabelPrefs patterns={Boolean(myPrefs?.label_patterns)} />
      {board.archived_at && <div className="preview-note">This board is closed: nobody can change it. A manager can reopen it from the board menu.</div>}
      <header className="board-bar">
        <h1>{board.name}</h1>
        <span className="board-code">{board.code}</span>
        <BoardStar boardId={board.id} starred={Boolean(myStar)} />
        {board.client_name && <span className="board-client">{board.client_name}</span>}
        <span className="board-bar-sep" />
        <div className="avatar-stack">
          {(people ?? []).slice(0, 6).map((p) => <Avatar key={p.id} name={p.name || p.email} size={28} />)}
          {(people ?? []).length > 6 && <span className="avatar-more">+{(people ?? []).length - 6}</span>}
        </div>
        <div className="board-bar-end">
          <span className="board-role">{me.isOwner ? "Admin" : myRole ? myRole[0].toUpperCase() + myRole.slice(1) : ""}</span>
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
          />
        </div>
      </header>

      <div className="board-main">
        <InboxPanel />
        <LiveBoard
          boardId={board.id}
          code={board.code}
          lists={lbLists}
          cards={lbCards}
          canEdit={canEdit && !board.archived_at}
          canManage={canManage && !board.archived_at}
          labels={boardLabels}
          people={cardPeople}
        />
      </div>

      {panel}
      <BoardVisit boardId={board.id} />
      <BottomDock active="board" boardHref={`/b/${board.code}`} />
    </div>
  );
}
