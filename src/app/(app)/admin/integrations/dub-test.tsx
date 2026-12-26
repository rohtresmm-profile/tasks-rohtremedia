"use client";

// Admin → Integrations → Tests (2026-12-24; a row that opens a card since
// 2026-12-26, so it matches the services above it). The dubbing test dubs the
// first seconds of a video with ElevenLabs, so the team can hear the quality and
// see the credits used. Nothing is stored. A running test carries on, and keeps
// being checked, when the card is closed.
import { useEffect, useRef, useState, useTransition } from "react";
import { checkDubTest, startDubTest } from "./dub-test-actions";
import { AudioPlayer } from "@/components/board/audio-player";
import { IconChevron, IconDownload } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Dialog } from "@/components/ui/core/dialog";
import { Select } from "@/components/ui/core/select";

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
  const [open, setOpen] = useState(false);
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

  const file = job ? `/api/admin/dub-test/${job.id}/${job.lang}` : "";
  const begin = () => start(async () => {
    setError(""); setState(null);
    const r = await startDubTest(url, lang, Number(secs));
    if (!r.ok) { setError(r.error); return; }
    const j: Job = { id: r.id, lang, creditsBefore: r.creditsBefore, startedAt: Date.now(), watermark: r.watermark };
    sessionStorage.setItem(STORE, JSON.stringify(j));
    setJob(j);
  });
  const again = () => { setJob(null); setState(null); setError(""); };

  return (
    <>
      <div className="ad-box ad-scroll">
        <table className="ad-table">
          <thead><tr><th>Test</th><th>Status</th><th>Service</th><th>Length</th><th aria-label="Open" /></tr></thead>
          <tbody>
            <tr data-link="">
              <td>
                <button type="button" className="ad-cell" aria-haspopup="dialog" aria-expanded={open} data-no-loader="" onClick={() => setOpen(true)}>
                  <span><b>Dubbing test</b><small>Dub the start of an English video and listen to it.</small></span>
                </button>
              </td>
              <td>
                {!ready ? <span className="ui-tag" data-tone="bad">Needs a key</span>
                  : busy ? <span className="ui-tag" data-tone="wait">Dubbing…</span>
                  : state?.status === "dubbed" ? <span className="ui-tag" data-tone="ok">Done</span>
                  : state?.status === "failed" ? <span className="ui-tag" data-tone="bad">Failed</span>
                  : "Not run yet"}
              </td>
              <td>ElevenLabs</td>
              <td>30 s to 2 min</td>
              <td data-end=""><span className="ad-go"><IconChevron size={16} /></span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title="Dubbing test"
        description="Checks that the link works, the quality and the credits it uses. Nothing is saved."
        footer={ready && (
          <>
            {job && !busy && <Button onClick={again}>New test</Button>}
            <Button kind="primary" loading={pending} disabled={busy || !url.trim()} onClick={begin}>Start test dub</Button>
          </>
        )}>
        {!ready ? <p className="ui-help">Save the ElevenLabs key first: open ElevenLabs in the list of services. The key needs the permission Dubbing: Write.</p> : (
          <div className="ad-form">
            <label className="ui-field">
              <span>Video link</span>
              <input className="ui-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" autoComplete="off" spellCheck={false} disabled={busy} />
              <small>A video from your own channel: ElevenLabs needs you to own its rights, music included.</small>
            </label>
            <div className="ad-pair">
              <div className="ui-field">
                <span>Dub into</span>
                <Select ariaLabel="Language" value={lang} onChange={setLang} disabled={busy} options={LANGS.map(([value, label]) => ({ value, label }))} />
              </div>
              <div className="ui-field">
                <span>Length</span>
                <Select ariaLabel="Length" value={secs} onChange={setSecs} disabled={busy} options={LENGTHS.map(([value, label]) => ({ value, label }))} />
              </div>
            </div>
            <p className="ui-help">Dubbing is charged per minute of video, so test with a short part.</p>
            {error && <p className="ui-error" role="alert">{error}</p>}
            {job && (
              <div className="ad-result" role="status">
                {state?.status === "dubbed" ? (
                  <>
                    <p className="ad-done"><span className="ui-tag" data-tone="ok">Ready</span> {langName} dub{state.duration ? ` · ${Math.round(state.duration)} s` : ""}{state.creditsUsed !== null ? ` · used ${state.creditsUsed.toLocaleString("en-IN")} credits` : ""}</p>
                    <AudioPlayer src={file} name={`${langName} test dub`} duration={state.duration} />
                    {job.watermark && <p className="ui-help">Made with ElevenLabs&rsquo; watermark because the account is on the free plan. Paid plans (Starter and up) dub without it.</p>}
                    <Button size="sm" icon={<IconDownload size={16} />} href={file} target="_blank" rel="noreferrer" prefetch={false}>Open or download the file</Button>
                  </>
                ) : state?.status === "failed" ? (
                  <p className="ui-error">ElevenLabs could not dub it: {state.error ?? "no reason given"}.</p>
                ) : (
                  <>
                    <span className="vo-bar" aria-hidden="true"><i /></span>
                    <p className="ui-help">Dubbing into {langName}… ElevenLabs downloads the video, separates the voice from the music, translates and re-voices it. Usually a few minutes{elapsed > 20 ? ` (running ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")})` : ""}. You can close this; it carries on.</p>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
