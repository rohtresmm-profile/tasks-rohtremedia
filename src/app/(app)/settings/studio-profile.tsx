// Settings → Profile, as a page of our own video studio (owner, 2026-12-26):
// a channel-style header with who you are, four numbers, the production line,
// what is next, what you did last, and a month of work. All real data;
// row-level security decides what is visible. Admins run the studio, so they
// see every video on the boards they can open; everyone else sees the videos
// they are on or made. Styles: src/styles/studio.css.
import Link from "next/link";
import { Avatar } from "@/components/brand";
import { Sentence } from "@/components/board/comments-panel";
import { IconAlert, IconCheck, IconChevron, IconClock, IconFilm, IconPlay } from "@/components/icons";
import { CountUp } from "@/components/ui/count-up";
import { Group, RoleTag } from "@/components/ui/core/setting";
import { activityParts, type Part } from "@/lib/activity";
import type { Me } from "@/lib/auth";
import { cardCode } from "@/lib/card-code";
import { previewCover } from "@/lib/cover";
import { dueShort, dueState, istParts } from "@/lib/due";
import { fmtAgo, fmtDate, fmtDateTime } from "@/lib/format";
import { r2Ready, viewR2 } from "@/lib/r2";
import { supabaseServer } from "@/lib/supabase/server";

const DAY = 86_400_000;
const NEXT = 4;    // videos in "Next up"
const RECENT = 5;  // rows in "Last changes"
const SPAN = 30;   // days in the chart
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

type Stage = { name: string; kind: "normal" | "ready" | "done"; order: number; n: number };
type Video = {
  id: string; number: number; title: string; due: string | null; complete: boolean; chosen: string | null; url: string | null;
  code: string; board: string; stage: string; kind: Stage["kind"];
};

/** Everything this person did in the last year. The database gives at most 1,000 rows at a time. */
async function yearOfWork(supabase: Awaited<ReturnType<typeof supabaseServer>>, id: string): Promise<string[]> {
  const since = new Date(Date.now() - 366 * DAY).toISOString();
  const all: string[] = [];
  for (let page = 0; page < 20; page++) {
    const { data } = await supabase.from("activity").select("at").eq("actor_id", id).gte("at", since)
      .order("at", { ascending: false }).order("id", { ascending: false }).range(page * 1000, page * 1000 + 999);
    all.push(...(data ?? []).map((a) => a.at));
    if ((data?.length ?? 0) < 1000) break;
  }
  return all;
}

export async function StudioProfile({ me }: { me: Me }) {
  const supabase = await supabaseServer();
  const { data: on } = me.isOwner ? { data: null } : await supabase.from("card_members").select("card_id").eq("user_id", me.id).limit(300);
  let q = supabase.from("cards")
    .select("id, number, title_a, title_b, title_c, title_chosen, thumbnail_chosen, published_url, due_at, completed_at, list_id")
    .is("archived_at", null).eq("is_template", false).order("due_at", { ascending: true, nullsFirst: false }).limit(1000);
  if (!me.isOwner) {
    const ids = (on ?? []).map((r) => r.card_id);
    q = ids.length ? q.or(`created_by.eq.${me.id},id.in.(${ids.join(",")})`) : q.eq("created_by", me.id);
  }
  const [{ data: cards }, { data: lists }, { data: boards }, { data: recent }, times, { data: profile }] = await Promise.all([
    q,
    supabase.from("lists").select("id, board_id, name, kind, position").is("archived_at", null),
    supabase.from("boards").select("id, code, name").is("archived_at", null).eq("is_template", false),
    supabase.from("activity").select("id, action, data, at, boards(code, name), cards(number)").eq("actor_id", me.id)
      .order("at", { ascending: false }).order("id", { ascending: false }).limit(RECENT),
    yearOfWork(supabase, me.id),
    supabase.from("profiles").select("created_at").eq("id", me.id).maybeSingle(),
  ]);

  // the production line: lists with the same name on different boards are one stage
  const boardOf = new Map((boards ?? []).map((b) => [b.id, b]));
  const listOf = new Map((lists ?? []).filter((l) => boardOf.has(l.board_id)).map((l) => [l.id, l]));
  const stages = new Map<string, Stage>();
  for (const l of listOf.values()) {
    const key = l.name.trim().toLowerCase();
    const s = stages.get(key);
    if (s) s.order = Math.min(s.order, l.position); else stages.set(key, { name: l.name.trim(), kind: l.kind, order: l.position, n: 0 });
  }
  const videos: Video[] = [];
  for (const c of cards ?? []) {
    const l = listOf.get(c.list_id);
    if (!l) continue; // its list or board is archived
    const b = boardOf.get(l.board_id)!;
    stages.get(l.name.trim().toLowerCase())!.n++;
    videos.push({
      id: c.id, number: c.number, due: c.due_at, complete: Boolean(c.completed_at), chosen: c.thumbnail_chosen, url: c.published_url,
      title: (c.title_chosen === "b" ? c.title_b : c.title_chosen === "c" ? c.title_c : c.title_a) || c.title_a || "Untitled",
      code: b.code, board: b.name, stage: l.name, kind: l.kind,
    });
  }
  const line = [...stages.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const open = videos.filter((v) => !v.complete && v.kind !== "done");
  const next = open.slice(0, NEXT);
  const now = Date.now();
  const due = (v: Video) => (v.due ? new Date(v.due).getTime() : Infinity);
  const numbers: [string, number, React.ReactNode, string?][] = [
    ["Open videos", open.length, <IconFilm key="i" size={16} />],
    ["Due this week", open.filter((v) => due(v) >= now && due(v) < now + 7 * DAY).length, <IconClock key="i" size={16} />],
    ["Late", open.filter((v) => due(v) < now).length, <IconAlert key="i" size={16} />, "bad"],
    ["Published", videos.filter((v) => v.kind === "done").length, <IconCheck key="i" size={16} />],
  ];

  // thumbnails: the uploaded one, else the picture of the published YouTube video
  const { data: files } = next.length && r2Ready()
    ? await supabase.from("attachments").select("card_id, slot, storage_key, file_name").in("card_id", next.map((v) => v.id)).eq("is_current", true).is("deleted_at", null).in("slot", ["thumb_a", "thumb_b", "thumb_c"])
    : { data: null };
  const picture = (v: Video) => {
    const mine = (files ?? []).filter((f) => f.card_id === v.id).sort((a, b) => a.slot.localeCompare(b.slot));
    const f = mine.find((x) => x.slot === `thumb_${v.chosen}`) ?? mine[0];
    return f ? viewR2(f.storage_key, f.file_name) : previewCover([v.url]);
  };

  return (
    <>
      <header className="vs-head">
        <div className="vs-banner" aria-hidden="true" />
        <div className="vs-head-body">
          <span className="vs-face"><Avatar name={me.name || me.email} size={88} /></span>
          <div className="vs-who">
            <h1>{me.name || "No name yet"} <RoleTag role={me.isOwner ? "admin" : "member"} /></h1>
            <p>{me.email}</p>
          </div>
          <p className="vs-since">{plural((boards ?? []).length, "board")} · In the studio since {fmtDate(profile?.created_at)}</p>
        </div>
      </header>

      <div className="vs-numbers">
        {numbers.map(([name, n, icon, tone]) => (
          <div key={name} className="ad-stat" data-tone={n > 0 ? tone : undefined}><span>{icon} {name}</span><strong><CountUp value={n} /></strong></div>
        ))}
      </div>

      <Group title={me.isOwner ? "Studio production line" : "Your production line"}
        text={me.isOwner ? "How many videos are at each stage, on all your boards." : "How many of your videos are at each stage."}>
        {line.length === 0 ? <div className="ad-box"><p className="ad-none">No boards yet. The stages of your first board show up here.</p></div> : (
          <div className="vs-line-box">
            <ol className="vs-line">
              {line.map((s) => (
                <li key={s.name} data-kind={s.kind} data-on={s.n > 0 || undefined} aria-label={`${s.name}: ${plural(s.n, "video")}`}>
                  <b>{s.n}</b>
                  <p title={s.name}>{s.name}</p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </Group>

      <div className="vs-two">
        <Group title="Next up" text="Unfinished videos, the soonest due first.">
          <div className="ad-box">
            {next.length === 0 ? <p className="ad-none">All clear. No unfinished video is waiting.</p> : (
              <ul className="vs-next">
                {next.map((v) => {
                  const img = picture(v);
                  const state = v.due ? dueState(v.due, false) : null;
                  return (
                    <li key={v.id}>
                      <Link href={`/b/${v.code}?card=${v.number}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <span className="vs-thumb">{img ? <img src={img} alt="" loading="lazy" /> : <IconPlay size={18} />}</span>
                        <span className="vs-video"><b title={v.title}>{v.title}</b><small>{cardCode(v.code, v.number)} · {v.stage}</small></span>
                        <span className="ui-tag" data-tone={state === "overdue" ? "bad" : state === "soon" ? "soon" : undefined}>
                          {!v.due ? "No date" : state === "overdue" ? `Late, ${dueShort(v.due)}` : dueShort(v.due)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Group>

        <Group title="Last changes" text="What you did most recently.">
          <div className="ad-box">
            {!recent?.length ? <p className="ad-none">Nothing yet. What you do on a board shows up here.</p> : (
              <ol className="ad-log">
                {recent.map((r) => {
                  const b = r.boards as unknown as { code: string; name: string } | null;
                  const n = (r.cards as unknown as { number: number } | null)?.number;
                  const code = b?.code ?? "";
                  const card: Part = n ? { text: cardCode(code, n), href: `/b/${code}?card=${n}` } : "a card";
                  return (
                    <li key={r.id}>
                      <i aria-hidden="true" />
                      <div><p><b>You</b> <Sentence parts={activityParts(r.action, r.data, card, code)} /></p></div>
                      <time dateTime={r.at} title={fmtDateTime(r.at)}>{fmtAgo(r.at)}</time>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </Group>
      </div>

      <Work times={times} />
    </>
  );
}

/** The last 30 days as bars, with the numbers of the whole year above. Days follow India time. */
function Work({ times }: { times: string[] }) {
  const perDay = new Map<string, number>();
  for (const t of times) { const k = istParts(t).date; perDay.set(k, (perDay.get(k) ?? 0) + 1); }
  const today = new Date(`${istParts(new Date().toISOString()).date}T00:00:00Z`).getTime();
  const on = (t: number) => perDay.get(new Date(t).toISOString().slice(0, 10)) ?? 0;

  let best = 0, run = 0, active = 0, last7 = 0;
  for (let t = today - 365 * DAY; t <= today; t += DAY) {
    const n = on(t);
    run = n ? run + 1 : 0;
    best = Math.max(best, run);
    if (n) active++;
    if (today - t < 7 * DAY) last7 += n;
  }
  const days = Array.from({ length: SPAN }, (_, i) => { const t = today - (SPAN - 1 - i) * DAY; return { t, n: on(t) }; });
  const max = Math.max(1, ...days.map((d) => d.n));
  const name = (t: number) => { const d = new Date(t); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

  const facts: [string, number, string][] = [
    ["Last 7 days", last7, last7 === 1 ? "action" : "actions"],
    ["Longest streak", best, best === 1 ? "day" : "days"],
    ["Active days", active, "in 12 months"],
    ["Total", times.length, times.length === 1 ? "action" : "actions"],
  ];
  return (
    <Group title="Your last 30 days" text="How much you did each day."
      end={<Link href="/settings?tab=activity" className="ad-more" transitionTypes={["nav-forward"]}>View full activity <IconChevron size={16} /></Link>}>
      <div className="vs-work">
        <dl className="ad-facts" data-big="">
          {facts.map(([label, n, unit]) => <div key={label}><dt>{label}</dt><dd><CountUp value={n} /> <small>{unit}</small></dd></div>)}
        </dl>
        <div className="vs-bars" role="img" aria-label={`Last 30 days: ${days.filter((d) => d.n).map((d) => `${name(d.t)} ${d.n}`).join(", ") || "nothing yet"}`}>
          {days.map((d, i) => (
            <div key={d.t} data-on={d.n > 0 || undefined} title={`${name(d.t)}: ${plural(d.n, "action")}`}>
              <p>{d.n > 0 ? d.n : ""}</p>
              <i style={{ height: d.n ? `${Math.max(6, Math.round((d.n / max) * 96))}px` : undefined }} />
              <small>{i === SPAN - 1 ? "Today" : (SPAN - 1 - i) % 5 === 0 ? name(d.t) : ""}</small>
            </div>
          ))}
        </div>
      </div>
    </Group>
  );
}
