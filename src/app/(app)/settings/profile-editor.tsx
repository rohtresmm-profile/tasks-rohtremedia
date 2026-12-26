"use client";

// Settings → Profile (owner, 2026-12-26): only things about the person. The
// form is on the left; beside it hangs the crew pass, a studio ID badge that
// fills in while you type. It is what teammates see when they click your
// picture on a board. Styles: src/styles/studio.css.
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveProfile } from "./actions";
import { useMessage } from "@/components/board/use-message";
import { Avatar, LogoMark } from "@/components/brand";
import {
  IconAudio, IconBoards, IconCheckBox, IconClock, IconFilm, IconImage, IconLock, IconPeople, IconScript, IconSearch, IconShort, IconSpark,
  IconTitle, IconUpload, IconVolume,
} from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Select } from "@/components/ui/core/select";
import { RoleTag } from "@/components/ui/core/setting";
import { LIMIT, MAX_SKILLS, PASS_COLORS, PASS_NAME, SKILLS, SKILL_NAME, type CrewProfile, type PassColor } from "@/lib/crew";

const ICON: Record<string, React.ReactNode> = {
  research: <IconSearch size={16} />, script: <IconScript size={16} />, voice: <IconAudio size={16} />, edit: <IconFilm size={16} />, motion: <IconSpark size={16} />,
  sound: <IconVolume size={16} />, thumbnail: <IconImage size={16} />, titles: <IconTitle size={16} />, shorts: <IconShort size={16} />, review: <IconCheckBox size={16} />,
  publish: <IconUpload size={16} />, manage: <IconBoards size={16} />,
};

export function ProfileEditor({ saved, email, role, studio, since, ready }: {
  saved: CrewProfile; email: string; role: "admin" | "member"; studio: string; since: string;
  /** False until the database has the profile tables: then only the name can be saved. */
  ready: boolean;
}) {
  const router = useRouter();
  const [p, setP] = useState(saved);
  const [base, setBase] = useState(saved);
  const [say, message] = useMessage();
  const [pending, start] = useTransition();
  const set = <K extends keyof CrewProfile>(key: K, value: CrewProfile[K]) => setP((old) => ({ ...old, [key]: value }));
  const dirty = useMemo(() => JSON.stringify(p) !== JSON.stringify(base), [p, base]);
  const full = p.skills.length >= MAX_SKILLS;
  const skill = (key: string) => set("skills", p.skills.includes(key) ? p.skills.filter((s) => s !== key) : [...p.skills, key]);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await saveProfile(p);
      if (!r.ok) { say(false, r.error); return; }
      setP(r.profile);
      setBase(r.profile);
      say(true, "Profile saved.");
      router.refresh();
    });
  };

  return (
    <div className="vs-profile">
      <form className="vs-sheet" onSubmit={save}>
        <section>
          <h2>You</h2>
          <div className="vs-fields">
            <label className="ui-field"><span>Name</span>
              <input className="ui-input" value={p.name} maxLength={LIMIT.name} required autoComplete="name" onChange={(e) => set("name", e.target.value)} />
            </label>
            <label className="ui-field"><span>Role in the studio</span>
              <input className="ui-input" value={p.job} maxLength={LIMIT.job} disabled={!ready} placeholder="Video editor" onChange={(e) => set("job", e.target.value)} />
            </label>
            <label className="ui-field" data-wide=""><span>About you</span>
              <textarea className="ui-input" rows={3} value={p.about} maxLength={LIMIT.about} disabled={!ready} placeholder="What you work on, and what people can ask you." onChange={(e) => set("about", e.target.value)} />
              <small>{p.about.length} of {LIMIT.about} characters</small>
            </label>
          </div>
        </section>

        <section>
          <h2>What you do <small>{p.skills.length} of {MAX_SKILLS}</small></h2>
          <p className="ui-help">Pick up to {MAX_SKILLS}, so the team knows who to ask.</p>
          <div className="vs-skills" role="group" aria-label="What you do">
            {SKILLS.map(([key, name]) => {
              const on = p.skills.includes(key);
              return <button key={key} type="button" className="vs-skill" aria-pressed={on} disabled={!ready || (!on && full)} onClick={() => skill(key)}>{ICON[key]}{name}</button>;
            })}
          </div>
        </section>

        <section>
          <h2>How to reach you</h2>
          <div className="vs-reach">
            <div className="ui-field"><span>Email</span><input className="ui-input" value={email} readOnly disabled aria-label="Email" /></div>
            <p><IconPeople size={16} /> People on your boards</p>
            <label className="ui-field"><span>Phone or WhatsApp</span>
              <input className="ui-input" type="tel" value={p.phone} maxLength={LIMIT.phone} disabled={!ready} autoComplete="tel" placeholder="+91 98765 43210" onChange={(e) => set("phone", e.target.value)} />
            </label>
            <Select ariaLabel="Who can see your phone" value={p.shared ? "team" : "admins"} disabled={!ready} onChange={(v) => set("shared", v === "team")}
              options={[{ value: "admins", label: "Only admins" }, { value: "team", label: "People on your boards" }]} />
            <label className="ui-field"><span>Working hours</span>
              <input className="ui-input" value={p.hours} maxLength={LIMIT.hours} disabled={!ready} placeholder="Mon to Sat, 10:00 to 19:00" onChange={(e) => set("hours", e.target.value)} />
            </label>
            <p><IconPeople size={16} /> People on your boards</p>
          </div>
          <p className="ui-help">Admins always see everything here. An admin can change your email.</p>
        </section>

        <footer>
          <span>{!ready ? "Only your name can be saved until the database update is applied." : dirty ? "You have unsaved changes." : "Everything is saved."}</span>
          <Button size="md" disabled={!dirty || pending} onClick={() => setP(base)}>Discard</Button>
          <Button kind="primary" size="md" type="submit" loading={pending} disabled={!dirty || !p.name.trim()}>Save profile</Button>
        </footer>
      </form>

      <aside className="vs-side" aria-label="Your crew pass">
        <div className="vs-hang" style={{ "--pass": PASS_COLORS[p.color] } as React.CSSProperties}>
          <i className="vs-strap" aria-hidden="true" />
          <div className="vs-pass">
            <div className="vs-pass-top"><i aria-hidden="true" /><p><LogoMark size={20} /> {studio}</p></div>
            <span className="vs-face"><Avatar name={p.name || email} size={88} /></span>
            <div className="vs-pass-body">
              <h3>{p.name || "Your name"}</h3>
              <p data-empty={!p.job || undefined}>{p.job || "Your role"}</p>
              {p.about && <p className="vs-about">{p.about}</p>}
              {p.skills.length > 0 && <ul>{p.skills.map((s) => <li key={s} className="ui-tag">{SKILL_NAME[s]}</li>)}</ul>}
              <dl>
                {p.hours && <div><dt><IconClock size={16} /></dt><dd>{p.hours}</dd></div>}
                {p.phone && <div><dt>{p.shared ? <IconPeople size={16} /> : <IconLock size={16} />}</dt><dd>{p.shared ? p.phone : "Phone: only admins"}</dd></div>}
              </dl>
            </div>
            <footer><RoleTag role={role} /><span>Crew since {since}</span></footer>
          </div>
        </div>
        <div className="vs-colors" role="radiogroup" aria-label="Colour of your pass">
          {(Object.keys(PASS_COLORS) as PassColor[]).map((c) => (
            <button key={c} type="button" role="radio" aria-checked={p.color === c} aria-label={PASS_NAME[c]} title={PASS_NAME[c]} disabled={!ready} style={{ background: PASS_COLORS[c] }} onClick={() => set("color", c)} />
          ))}
        </div>
        <p className="ui-help">Your crew pass. Teammates see these details when they click your picture on a board.</p>
      </aside>
      {message}
    </div>
  );
}
