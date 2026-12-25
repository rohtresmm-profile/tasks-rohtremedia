"use client";

// Admin → Integrations → Dubbing test (Phase 9 test, 2026-12-24). Dubs the first
// seconds of a video with ElevenLabs so the team can hear the quality and see the
// credits used before the Dub button is built for cards. Nothing is stored.
import { useEffect, useRef, useState, useTransition } from "react";
import { checkDubTest, startDubTest } from "./dub-test-actions";
import { Select } from "@/components/ui/select";

const LANGS = [
  ["hi", "Hindi"], ["es", "Spanish"], ["pt", "Portuguese"], ["ar", "Arabic"], ["id", "Indonesian"], ["fr", "French"],
  ["de", "German"], ["it", "Italian"], ["ja", "Japanese"], ["ko", "Korean"], ["ru", "Russian"], ["tr", "Turkish"],
  ["ta", "Tamil"], ["bn", "Bengali"], ["ur", "Urdu"], ["fil", "Filipino"], ["pl", "Polish"], ["nl", "Dutch"],
] as const;
const LENGTHS = [["30", "First 30 seconds"], ["60", "First 1 minute"], ["120", "First 2 minutes"]] as const;
const STORE = "rt-dub-test";

type Job = { id: string; lang: string; creditsBefore: number | null; startedAt: number; watermark?: boolean };
type State = { status: string; error: string | null; creditsUsed: number | null; duration: number | null };

export function DubTest({ ready }: { ready: boolean }) {
  const [url, setUrl] = useState("");
  const [lang, setLang] = useState("hi");
  const [secs, setSecs] = useState("30");
  const [job, setJob] = useState<Job | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const timer = useRef<number | null>(null);

  // pick up a test that was still running before a reload
  useEffect(() => {
    try { const j = JSON.parse(sessionStorage.getItem(STORE) ?? "null") as Job | null; if (j?.id) setJob(j); } catch { /* none */ }
  }, []);

  useEffect(() => {
    if (!job) return;
    let live = true;
    const tick = async () => {
      const r = await checkDubTest(job.id, job.creditsBefore);
      if (!live) return;
      if (!r.ok) { setError(r.error); }
      else {
        setState(r);
        if (r.status === "dubbed" || r.status === "failed") { sessionStorage.removeItem(STORE); return; }
      }
      timer.current = window.setTimeout(tick, 8000);
    };
    void tick();
    return () => { live = false; if (timer.current) window.clearTimeout(timer.current); };
  }, [job]);

  const busy = Boolean(job) && state?.status !== "dubbed" && state?.status !== "failed";
  const langName = LANGS.find(([v]) => v === (job?.lang ?? lang))?.[1] ?? "";
  const elapsed = job ? Math.round((Date.now() - job.startedAt) / 1000) : 0;

  return (
    <section className="prs dt">
      <div className="prs-box">
        <div className="prs-row dt-top">
          <span className="prs-text"><b>Dubbing test (ElevenLabs)</b><small>Dub the start of an English video into another language and listen to it here. Checks that the link works, the quality and the credits it uses. Nothing is saved.</small></span>
        </div>
        {!ready ? (
          <div className="prs-row"><span className="prs-text"><b>Not ready</b><small>Save the ElevenLabs key above first (it needs Dubbing: Write).</small></span></div>
        ) : (
          <>
            <label className="prs-row">
              <span className="prs-text"><b>Video link</b><small>A video from your own channel: ElevenLabs needs you to own its rights, music included.</small></span>
              <span className="prs-field"><input className="prs-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" disabled={busy} /></span>
            </label>
            <div className="prs-row">
              <span className="prs-text"><b>Dub into</b><small>The language of the test dub.</small></span>
              <span className="prs-field"><Select ariaLabel="Language" value={lang} onChange={setLang} disabled={busy} options={LANGS.map(([value, label]) => ({ value, label }))} /></span>
            </div>
            <div className="prs-row">
              <span className="prs-text"><b>Length</b><small>Dubbing is charged per minute of video, so test with a short part.</small></span>
              <span className="prs-field"><Select ariaLabel="Length" value={secs} onChange={setSecs} disabled={busy} options={LENGTHS.map(([value, label]) => ({ value, label }))} /></span>
            </div>
            {error && <div className="prs-row prs-msg"><p className="field-error" role="alert">{error}</p></div>}
            {job && (
              <div className="prs-row dt-status" role="status">
                {state?.status === "dubbed" ? (
                  <div className="dt-result">
                    <p className="dt-done"><span className="status status-ok">Ready</span> {langName} dub{state.duration ? ` · ${Math.round(state.duration)} s` : ""}{state.creditsUsed !== null ? ` · used ${state.creditsUsed.toLocaleString("en-IN")} credits` : ""}</p>
                    <audio controls preload="metadata" src={`/api/admin/dub-test/${job.id}/${job.lang}`} className="dt-audio" />
                    {job.watermark && <p className="pu-note">Made with ElevenLabs&rsquo; watermark because the account is on the free plan. Paid plans (Starter and up) dub without it.</p>}
                    <a className="ig-link" href={`/api/admin/dub-test/${job.id}/${job.lang}`} target="_blank" rel="noreferrer">Open or download the file</a>
                  </div>
                ) : state?.status === "failed" ? (
                  <p className="field-error">ElevenLabs could not dub it: {state.error ?? "no reason given"}.</p>
                ) : (
                  <div className="dt-result">
                    <span className="vo-bar" aria-hidden="true"><i /></span>
                    <p className="pu-note">Dubbing into {langName}… ElevenLabs downloads the video, separates the voice from the music, translates and re-voices it. Usually a few minutes{elapsed > 20 ? ` (running ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")})` : ""}. You can leave this page; it carries on.</p>
                  </div>
                )}
              </div>
            )}
            <div className="prs-row prs-foot">
              {job && !busy && <button type="button" className="btn btn-light" onClick={() => { setJob(null); setState(null); setError(""); }}>New test</button>}
              <span className="pu-grow" />
              <button type="button" className="btn btn-primary" data-no-loader data-magnetic disabled={pending || busy || !url.trim()}
                onClick={() => start(async () => {
                  setError(""); setState(null);
                  const r = await startDubTest(url, lang, Number(secs));
                  if (!r.ok) { setError(r.error); return; }
                  const j: Job = { id: r.id, lang, creditsBefore: r.creditsBefore, startedAt: Date.now(), watermark: r.watermark };
                  sessionStorage.setItem(STORE, JSON.stringify(j));
                  setJob(j);
                })}>
                {pending ? "Starting…" : "Start test dub"}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
