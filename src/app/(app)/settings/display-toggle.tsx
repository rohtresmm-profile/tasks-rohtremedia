"use client";

// Settings > Display: colourblind friendly label patterns (saved on your profile).
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setLabelPatterns } from "@/app/(app)/b/label-actions";

export function PatternsToggle({ on }: { on: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="st-row">
      <div className="st-row-text">
        <b>Colourblind friendly labels</b>
        <span>Adds a pattern to each label colour so labels can be told apart without colour.</span>
        {err && <span className="st-err">{err}</span>}
      </div>
      <label className="au-switch">
        <input type="checkbox" role="switch" checked={value} disabled={pending} onChange={(e) => {
          const next = e.target.checked;
          setValue(next);
          setErr("");
          start(async () => {
            const r = await setLabelPatterns(next);
            if (!r.ok) { setValue(!next); setErr(r.error); return; }
            router.refresh();
          });
        }} />
        <span className="au-switch-track" aria-hidden="true"><i /></span>
        <span>{value ? "On" : "Off"}</span>
      </label>
    </div>
  );
}
