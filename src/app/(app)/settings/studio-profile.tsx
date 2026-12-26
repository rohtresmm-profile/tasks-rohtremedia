// Settings → Profile, as a page of our own video studio (owner, 2026-12-26):
// a slate with who you are, the production line with every open video at its
// stage, what is next, what you made, and your work rhythm drawn like the sound
// track of a video. All real data; row-level security decides what is visible.
// Admins run the studio, so they see every video on the boards they can open;
// everyone else sees the videos they are on or made. Styles: src/styles/studio.css.
import Link from "next/link";
import { Avatar } from "@/components/brand";
import { IconAudio, IconChevron, IconFilm, IconImage, IconPlay, IconScript, IconTitle, IconUpload } from "@/components/icons";
import { CountUp } from "@/components/ui/count-up";
import { Group, RoleTag } from "@/components/ui/core/setting";
import type { Me } from "@/lib/auth";
import { cardCode } from "@/lib/card-code";
import { previewCover } from "@/lib/cover";
import { dueShort, dueState, istParts } from "@/lib/due";
import { fmtDate } from "@/lib/format";
import { r2Ready, viewR2 } from "@/lib/r2";
import { supabaseServer } from "@/lib/supabase/server";

const DAY = 86_400_000;
const WEEKS = 53;
const NEXT = 4;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

type Stage = { name: string; kind: "normal" | "ready" | "done"; order: number; n: number };
type Video = {
  id: string; number: number; title: string; due: string | null; complete: boolean; chosen: string | null; url: string | null;
  code: string; board: string; stage: string; kind: Stage["kind"];
};
type Act = { action: string; at: string; data: unknown };

/** Everything this person did in the last year. The database gives at most 1,000 rows at a time. */
async function yearOfWork(supabase: Awaited<ReturnType<typeof supabaseServer>>, id: string): Promise<Act[]> {
  const since = new Date(Date.now() - (WEEKS * 7 + 1) * DAY).toISOString();
  const all: Act[] = [];
  for (let page = 0; page < 20; page++) {
    const { data } = await supabase.from("activity").select("action, at, data").eq("actor_id", id).gte("at", since)
      .order("at", { ascending: false }).order("id", { ascending: false }).range(page * 1000, page * 1000 + 999);
    all.push(...(data ?? []));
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
  const [{ data: cards }, { data: lists }, { data: boards }, acts, { data: profile }] = await Promise.all([
    q,
    supabase.from("lists").select("id, board_id, name, kind, position").is("archived_at", null),
    supabase.from("boards").select("id, code, name").is("archived_at", null).eq("is_template", false),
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
      <header className="vs-slate">
        <div className="vs-clap" aria-hidden="true"><i /><i /></div>
        <div className="vs-slate-body">
          <Avatar name={me.name || me.email} size={64} />
          <div className="vs-who">
            <h1>{me.name || "No name yet"}</h1>
            <p>{me.email} <RoleTag role={me.isOwner ? "admin" : "member"} /></p>
          </div>
          <dl className="ad-facts">
            <div><dt>Boards</dt><dd>{(boards ?? []).length}</dd></div>
            <div><dt>Open videos</dt><dd>{open.length}</dd></div>
            <div><dt>In the studio since</dt><dd>{fmtDate(profile?.created_at)}</dd></div>
          </dl>
        </div>
      </header>

      <Group title={me.isOwner ? "Studio production line" : "Your production line"}
        text={me.isOwner ? "Every video on your boards, at the stage it is in now." : "The videos you are on or made, at the stage they are in now."}>
        {line.length === 0 ? <div className="ad-box"><p className="ad-none">No boards yet. The stages of your first board show up here.</p></div> : (
          <ol className="ad-box vs-line">
            {line.map((s) => (
              <li key={s.name} data-kind={s.kind} data-on={s.n > 0 || undefined} aria-label={`${s.name}: ${plural(s.n, "video")}`}>
                <span>{s.name}</span>
                <strong><CountUp value={s.n} /></strong>
              </li>
            ))}
          </ol>
        )}
      </Group>

      <div className="vs-two">
        <Group title="Next up" text="Videos that are not finished, the soonest due first.">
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
        <Made acts={acts} />
      </div>

      <Rhythm acts={acts} />
    </>
  );
}

/** What this person produced in the last 12 months, counted from the activity log. */
function Made({ acts }: { acts: Act[] }) {
  const d = (a: Act) => (a.data && typeof a.data === "object" ? a.data : {}) as Record<string, unknown>;
  const file = (a: Act, slot: string) => (a.action === "file.add" || a.action === "file.replaced") && String(d(a).slot ?? "").startsWith(slot);
  const count = (is: (a: Act) => boolean) => acts.reduce((n, a) => n + (is(a) ? 1 : 0), 0);
  const items: [string, number, React.ReactNode][] = [
    ["Titles", count((a) => a.action === "card.titles" || a.action === "card.rename"), <IconTitle key="i" size={18} />],
    ["Scripts", count((a) => a.action === "card.script_add"), <IconScript key="i" size={18} />],
    ["Thumbnails", count((a) => file(a, "thumb")), <IconImage key="i" size={18} />],
    ["Voice-overs", count((a) => file(a, "audio") || a.action === "card.voiceover"), <IconAudio key="i" size={18} />],
    ["Final renders", count((a) => a.action === "card.render" && Boolean(d(a).host)), <IconFilm key="i" size={18} />],
    ["Published", count((a) => a.action === "card.published" && Boolean(d(a).host)), <IconUpload key="i" size={18} />],
  ];
  return (
    <Group title="What you made" text="Added by you in the last 12 months.">
      <dl className="ad-box vs-made">
        {items.map(([name, n, icon]) => <div key={name} data-on={n > 0 || undefined}>{icon}<dt>{name}</dt><dd><CountUp value={n} /></dd></div>)}
      </dl>
    </Group>
  );
}

/** A year of work as a sound track: one bar a week, taller = busier, and a playhead at today. Days follow India time. */
function Rhythm({ acts }: { acts: Act[] }) {
  const perDay = new Map<string, number>();
  for (const a of acts) { const k = istParts(a.at).date; perDay.set(k, (perDay.get(k) ?? 0) + 1); }
  const today = new Date(`${istParts(new Date().toISOString()).date}T00:00:00Z`);
  const start = today.getTime() - ((WEEKS - 1) * 7 + ((today.getUTCDay() + 6) % 7)) * DAY; // a Monday

  const weeks = Array.from({ length: WEEKS }, (_, i) => ({ from: new Date(start + i * 7 * DAY), n: 0 }));
  let best = 0, run = 0, total = 0, active = 0, last7 = 0;
  for (let t = start; t <= today.getTime(); t += DAY) {
    const n = perDay.get(new Date(t).toISOString().slice(0, 10)) ?? 0;
    weeks[Math.floor((t - start) / (7 * DAY))].n += n;
    run = n ? run + 1 : 0;
    best = Math.max(best, run);
    total += n;
    if (n) active++;
    if (today.getTime() - t < 7 * DAY) last7 += n;
  }
  const max = Math.max(1, ...weeks.map((w) => w.n));
  const day = (d: Date) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  const months = weeks.flatMap((w, i) => (i === 0 || w.from.getUTCMonth() !== weeks[i - 1].from.getUTCMonth() ? [{ col: i + 1, name: MONTHS[w.from.getUTCMonth()] }] : []));
  if (months.length > 1 && months[1].col - months[0].col < 3) months.shift();
  if (months.length && WEEKS - months[months.length - 1].col < 2) months.pop(); // no room before the edge

  const facts: [string, number, string][] = [
    ["Last 7 days", last7, last7 === 1 ? "action" : "actions"],
    ["Longest streak", best, best === 1 ? "day" : "days"],
    ["Active days", active, "in 12 months"],
    ["Total", total, total === 1 ? "action" : "actions"],
  ];
  return (
    <Group title="Your work rhythm" text="A year of your work, one bar a week. The taller the bar, the busier the week."
      end={<Link href="/settings?tab=activity" className="ad-more" transitionTypes={["nav-forward"]}>View full activity <IconChevron size={16} /></Link>}>
      <div className="ad-box ad-pad vs-rhythm">
        <dl className="ad-facts" data-big="">
          {facts.map(([label, n, unit]) => <div key={label}><dt>{label}</dt><dd><CountUp value={n} /> <small>{unit}</small></dd></div>)}
        </dl>
        <div className="vs-wave" role="img" aria-label={`${plural(total, "action")} on ${plural(active, "day")} in the last 12 months`}>
          {weeks.map((w) => (
            <span key={w.from.getTime()} data-on={w.n > 0 || undefined} title={`Week of ${day(w.from)}: ${plural(w.n, "action")}`}>
              <i style={{ height: w.n ? `${Math.max(12, Math.round((w.n / max) * 100))}%` : undefined }} />
            </span>
          ))}
        </div>
        <div className="vs-months" aria-hidden="true">{months.map((m) => <span key={m.col} style={{ gridColumn: `${m.col} / span 3` }}>{m.name}</span>)}<b>Today</b></div>
      </div>
    </Group>
  );
}
