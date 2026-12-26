"use client";

// The people on a board, as overlapping avatars next to Share (like Trello).
// Built from board_members, so anyone added later (Share, invite link, Admin
// panel) shows up on its own. Managers and admins carry a small badge.
// Clicking an avatar opens that person's profile card: name, email, role on
// this board, their crew profile (Settings > Profile), their recent activity on this board, and (for admins) a link
// to manage them in the Admin panel. "+N" lists everyone who does not fit.
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { useEffect, useState } from "react";
import { loadActivity, type BoardActivity } from "@/app/(app)/b/menu-actions";
import { loadCrewCard } from "@/app/(app)/b/nav-actions";
import { Avatar } from "@/components/brand";
import { IconCheck, IconClock, IconCopy, IconShield, IconUser } from "@/components/icons";
import { MorphIcon } from "@/components/ui/morph-icon";
import { Popover } from "@/components/ui/core/popover";
import { Row } from "@/components/ui/core/row";
import { usePopup, type Steps } from "@/components/ui/core/steps";
import { Tooltip } from "@/components/ui/core/tooltip";
import { SKILL_NAME, type CrewCard } from "@/lib/crew";
import { fmtDateTime } from "@/lib/format";
import { Sentence } from "./comments-panel";

export type BoardPerson = { id: string; name: string; email: string; role: "admin" | "manager" | "editor" | "client" };

const ORDER = ["admin", "manager", "editor", "client"];
const ROLE = { admin: "Admin", manager: "Manager", editor: "Editor", client: "Client" } as const;
const ROLE_NOTE = {
  admin: "Sees and manages every board in Rohtrello.",
  manager: "Manages this board: lists, people and deleting.",
  editor: "Works on the cards of this board.",
  client: "Can view this board.",
} as const;
const SHOW = 5;

type Shared = { meId: string; boardId: string; code: string; isAdmin: boolean };
const firstName = (p: BoardPerson) => p.name.split(" ")[0];
const activityStep = (p: BoardPerson, s: Shared): Steps => ({
  activity: { title: p.id === s.meId ? "Your activity" : `${firstName(p)}'s activity`, content: <Activity key={p.id} person={p} {...s} /> },
});

export function BoardAvatars({ people, ...shared }: Shared & { people: BoardPerson[] }) {
  if (people.length === 0) return null;
  const { meId } = shared;
  const sorted = [...people].sort((a, b) =>
    Number(b.id === meId) - Number(a.id === meId) || ORDER.indexOf(a.role) - ORDER.indexOf(b.role) || a.name.localeCompare(b.name));
  const rest = sorted.slice(SHOW);
  return (
    <div className="bd-people" aria-label={`${people.length} ${people.length === 1 ? "person" : "people"} on this board`} role="group">
      {sorted.slice(0, SHOW).map((p, i) => (
        <Popover key={p.id} align="end" title={p.name} steps={activityStep(p, shared)} trigger={<PersonButton person={p} isMe={p.id === meId} layer={SHOW - i} />}>
          <Profile person={p} {...shared} />
        </Popover>
      ))}
      {rest.length > 0 && <MorePeople people={rest} {...shared} />}
    </div>
  );
}

function PersonButton({ person: p, isMe, layer, ...rest }: { person: BoardPerson; isMe: boolean; layer: number } & React.ComponentProps<"button">) {
  const label = `${p.name}${isMe ? " (you)" : ""}, ${ROLE[p.role]}`;
  return (
    <Tooltip label={label} isName>
      <button {...rest} type="button" className="bd-person" style={{ zIndex: layer }} aria-label={label}>
        <Avatar name={p.name} size={30} />
        {(p.role === "admin" || p.role === "manager") && <span className="bd-person-badge" data-role={p.role} aria-hidden="true"><IconShield size={9} /></span>}
      </button>
    </Tooltip>
  );
}

function MorePeople({ people, ...shared }: Shared & { people: BoardPerson[] }) {
  const [person, setPerson] = useState(people[0]);
  return (
    <Popover align="end" flush title="More people on this board"
      trigger={<button type="button" className="bd-person bd-more" aria-label={`${people.length} more people on this board`}>+{people.length}</button>}
      steps={{ person: { title: person.name, content: <Profile person={person} {...shared} /> }, ...activityStep(person, shared) }}>
      <PeopleList people={people} onPick={setPerson} />
    </Popover>
  );
}

function PeopleList({ people, onPick }: { people: BoardPerson[]; onPick: (p: BoardPerson) => void }) {
  const popup = usePopup();
  return people.map((p) => (
    <Row key={p.id} media={<Avatar name={p.name} />} note={ROLE[p.role]} more onClick={() => { onPick(p); popup.go("person"); }}>{p.name}</Row>
  ));
}

function Profile({ person, meId, isAdmin }: Shared & { person: BoardPerson }) {
  const popup = usePopup();
  const [copied, setCopied] = useState(false);
  const isMe = person.id === meId;
  const [crew, setCrew] = useState<CrewCard | null>(null);
  useEffect(() => {
    let live = true;
    void loadCrewCard(person.id).then((r) => { if (live) setCrew(r); });
    return () => { live = false; };
  }, [person.id]);
  return (
    <>
      <div className="bd-profile">
        <Avatar name={person.name} size={48} />
        <div>
          {crew?.job && <b>{crew.job}</b>}
          <span className="bd-profile-mail" title={person.email}>{person.email}</span>
          <span className="bd-chips">
            <span className="bd-chip" data-tone={person.role === "admin" ? "brand" : undefined}>
              {(person.role === "admin" || person.role === "manager") && <IconShield size={12} />}{ROLE[person.role]}
            </span>
            {isMe && <span className="bd-chip">You</span>}
          </span>
        </div>
      </div>
      {crew && (crew.about || crew.skills.length > 0 || crew.hours || crew.phone) && (
        <div className="bd-crew">
          {crew.about && <p>{crew.about}</p>}
          {crew.skills.length > 0 && <span className="bd-chips">{crew.skills.map((s) => <span key={s} className="ui-tag">{SKILL_NAME[s] ?? s}</span>)}</span>}
          {crew.hours && <p><IconClock size={16} /> {crew.hours}</p>}
          {crew.phone && <p><a href={`tel:${crew.phone.replace(/[^0-9+]/g, "")}`}>{crew.phone}</a></p>}
        </div>
      )}
      <p className="ui-help">{ROLE_NOTE[person.role]}</p>
      <div className="bd-rows">
        <Row icon={<IconClock size={18} />} more onClick={() => popup.go("activity")}>View {isMe ? "your" : `${firstName(person)}'s`} board activity</Row>
        <Row icon={<MorphIcon size={18} on={copied} off={<IconCopy size={18} />} onIcon={<IconCheck size={18} />} />}
          onClick={() => {
            void navigator.clipboard?.writeText(person.email).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
          }}>{copied ? "Email copied" : "Copy email"}</Row>
        {isAdmin && <Row icon={<IconUser size={18} />} href={`/admin/users/${person.id}`} more onClick={popup.close}>Manage in Admin panel</Row>}
      </div>
    </>
  );
}

function Activity({ person, meId, boardId, code }: Shared & { person: BoardPerson }) {
  const popup = usePopup();
  const [rows, setRows] = useState<BoardActivity[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadActivity(boardId, person.id).then((r) => { if (live) setRows(r); });
    return () => { live = false; };
  }, [boardId, person.id]);

  if (!rows) return <SkeletonRows rows={3} label="Loading activity" />;
  if (rows.length === 0) return <p className="ui-help">{person.id === meId ? "You have" : `${person.name} has`} not done anything on this board yet.</p>;
  return (
    <ol className="bd-log" onClick={(e) => { if ((e.target as Element).closest("a")) popup.close(); }}>
      {rows.map((r) => (
        <li key={r.id}>
          {r.parts
            ? <p><Sentence parts={r.parts} /></p>
            : <p>{r.text}{r.cardNumber ? <> · <a href={`/b/${code}?card=${r.cardNumber}`}>{code}-{String(r.cardNumber).padStart(3, "0")}</a></> : null}</p>}
          <time dateTime={r.at} title={fmtDateTime(r.at)}>{r.when}</time>
        </li>
      ))}
    </ol>
  );
}
