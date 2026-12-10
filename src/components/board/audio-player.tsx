"use client";

// Rohtrello's own audio player (voice-over parts and audio attachments):
// ink play button, time, a seek bar, speed (1x to 2x) and mute. Only one
// player plays at a time: starting one pauses the others on the page.
import { useEffect, useId, useRef, useState } from "react";
import { fmtDuration } from "@/lib/file-rules";
import { IconPause, IconPlay, IconVolume, IconVolumeOff } from "@/components/icons";

const SPEEDS = [1, 1.25, 1.5, 2];
const PLAY_EVENT = "rt-audio-play";

export function AudioPlayer({ src, name, duration }: { src: string; name: string; duration?: number | null }) {
  const ref = useRef<HTMLAudioElement>(null);
  const id = useId();
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [at, setAt] = useState(0);
  const [len, setLen] = useState(duration && duration > 0 ? duration : 0);
  const [speed, setSpeed] = useState(1);
  const [muted, setMuted] = useState(false);

  // Another player started: pause this one.
  useEffect(() => {
    const other = (e: Event) => { if ((e as CustomEvent<string>).detail !== id) ref.current?.pause(); };
    window.addEventListener(PLAY_EVENT, other);
    return () => window.removeEventListener(PLAY_EVENT, other);
  }, [id]);

  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) {
      window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: id }));
      setWaiting(true);
      a.play().catch(() => setWaiting(false));
    } else a.pause();
  };
  const seek = (v: number) => { const a = ref.current; if (a && Number.isFinite(v)) { a.currentTime = v; setAt(v); } };
  const nextSpeed = () => {
    const s = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(s);
    if (ref.current) ref.current.playbackRate = s;
  };
  const toggleMute = () => { const m = !muted; setMuted(m); if (ref.current) ref.current.muted = m; };

  const pct = len > 0 ? Math.min(100, (at / len) * 100) : 0;
  return (
    <div className={`ap-player${playing ? " is-playing" : ""}`}>
      <audio
        ref={ref} src={src} preload="none"
        onPlay={() => setPlaying(true)}
        onPlaying={() => setWaiting(false)}
        onPause={() => { setPlaying(false); setWaiting(false); }}
        onWaiting={() => setWaiting(true)}
        onEnded={() => { setPlaying(false); setAt(0); if (ref.current) ref.current.currentTime = 0; }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setLen(d); e.currentTarget.playbackRate = speed; }}
        onError={() => { setPlaying(false); setWaiting(false); }}
      />
      <button type="button" className={`ap-play${waiting ? " is-waiting" : ""}`} onClick={toggle}
        aria-label={`${playing ? "Pause" : "Play"} ${name}`} title={playing ? "Pause" : "Play"}>
        {playing ? <IconPause size={16} /> : <IconPlay size={16} />}
      </button>
      <span className="ap-time">{fmtDuration(at)}</span>
      <input
        type="range" className="ap-seek" min={0} max={len || 0} step={0.1} value={Math.min(at, len || 0)} disabled={!len}
        style={{ "--p": `${pct}%` } as React.CSSProperties}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label={`Position in ${name}`} aria-valuetext={`${fmtDuration(at)} of ${fmtDuration(len)}`}
      />
      <span className="ap-time ap-len">{len ? fmtDuration(len) : "--:--"}</span>
      <button type="button" className="ap-speed" onClick={nextSpeed} title="Playback speed" aria-label={`Playback speed ${speed}x`}>{speed}x</button>
      <button type="button" className="ap-mute" onClick={toggleMute} title={muted ? "Unmute" : "Mute"} aria-label={muted ? "Unmute" : "Mute"} aria-pressed={muted}>
        {muted ? <IconVolumeOff size={16} /> : <IconVolume size={16} />}
      </button>
    </div>
  );
}
