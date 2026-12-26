"use client";

// Voice-over Power-Up (2026-12-24): "Generate voice-over" in the card's
// Voice-over section. A popup picks the voice and model (the board's default
// first), shows how many credits the script will use, then makes the MP3 and
// adds it to the section. Nothing is spent until Generate is pressed.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { generateVoiceover, loadVoiceSetup, type VoiceSetup } from "@/app/(app)/b/voice-actions";
import { Popover } from "@/components/ui/core/popover";
import { Select } from "@/components/ui/core/select";
import { usePopup } from "@/components/ui/core/steps";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { AiButton, type Notify } from "./card-parts";
import { VoiceSample } from "./powerups-panel";

export function VoiceButton({ cardId, boardId, script, allowed, notify }: {
  cardId: string; boardId: string; script: string; allowed: boolean; notify: Notify;
}) {
  const empty = !script.trim();
  const why = !allowed ? "AI features are not switched on for you. Ask an admin (Admin > People > Feature access)."
    : empty ? "Add the script first: the voice-over is made from it." : "Make the voice-over from the script with ElevenLabs";
  return (
    <Popover title="Generate voice-over" align="end" trigger={<AiButton disabled={!allowed || empty} title={why}>Generate voice-over</AiButton>}>
      <VoiceForm cardId={cardId} boardId={boardId} script={script} notify={notify} />
    </Popover>
  );
}

function VoiceForm({ cardId, boardId, script, notify }: { cardId: string; boardId: string; script: string; notify: Notify }) {
  const router = useRouter();
  const popup = usePopup();
  const [setup, setSetup] = useState<VoiceSetup | null>(null);
  const [error, setError] = useState("");
  const [voice, setVoice] = useState("");
  const [model, setModel] = useState("eleven_multilingual_v2");
  const [pending, start] = useTransition();
  useEffect(() => {
    let live = true;
    void loadVoiceSetup(boardId).then((r) => {
      if (!live) return;
      if (!r.ok) { setError(r.error); return; }
      setSetup(r.setup);
      setVoice(r.setup.defaults?.voiceId ?? r.setup.voices[0]?.id ?? "");
      if (r.setup.defaults) setModel(r.setup.defaults.modelId);
    });
    return () => { live = false; };
  }, [boardId]);

  if (error) return <p className="ui-error">{error}</p>;
  if (!setup) return <SkeletonRows rows={3} lines={1} label="Loading voices" />;
  if (!setup.ready) return <p className="ui-help">Voice-overs are not connected yet: the server needs ELEVENLABS_API_KEY (docs/setup.md, section 9).</p>;

  const chars = script.trim().length;
  const cost = Math.ceil(model === "eleven_flash_v2_5" ? chars / 2 : chars);
  const left = setup.credits ? setup.credits.limit - setup.credits.used : null;
  const short = left !== null && cost > left;
  const picked = setup.voices.find((v) => v.id === voice);
  return (
    <div className="bd-form">
      <div className="ui-field">
        <span>Voice</span>
        <Select ariaLabel="Voice" value={voice} onChange={setVoice}
          options={setup.voices.map((v) => ({ value: v.id, label: v.name, hint: [v.gender, v.accent, v.category].filter(Boolean).join(" · ") }))} />
      </div>
      <div className="ui-field">
        <span>Model</span>
        <Select ariaLabel="Voice model" value={model} onChange={setModel}
          options={setup.models.map((m) => ({ value: m.id, label: m.name, hint: m.note }))} />
      </div>
      <dl className="cd-sums">
        <div><dt>Script</dt><dd>{chars.toLocaleString("en-IN")} characters</dd></div>
        <div><dt>Uses about</dt><dd>{cost.toLocaleString("en-IN")} credits</dd></div>
        {left !== null && <div><dt>Left this month</dt><dd data-bad={short || undefined}>{left.toLocaleString("en-IN")} credits</dd></div>}
      </dl>
      {pending && (
        <div className="cd-working" role="status">
          <i aria-hidden="true" />
          Making the voice-over… long scripts take a minute or two. You can keep working; it is added to the card when ready.
        </div>
      )}
      <div className="cd-acts">
        {picked?.preview && <VoiceSample url={picked.preview} />}
        <AiButton busy={pending} disabled={pending || !voice || short} title={short ? "Not enough ElevenLabs credits left this month" : undefined}
          onClick={() => start(async () => {
            const r = await generateVoiceover(cardId, voice, picked?.name ?? "", model);
            if (!r.ok) { notify("bad", r.error); return; }
            notify("ok", `Voice-over added: ${r.fileName}`);
            popup.close();
            router.refresh();
          })}>
          {pending ? "Generating…" : "Generate"}
        </AiButton>
      </div>
    </div>
  );
}
