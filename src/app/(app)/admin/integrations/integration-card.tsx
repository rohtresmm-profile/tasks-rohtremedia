"use client";

// One integration (Admin → Integrations → service): key, options, Test, Save,
// Remove, as settings rows (text left, control right).
import { useRouter } from "next/navigation";
import { MorphIcon } from "@/components/ui/morph-icon";
import { useEffect, useState, useTransition } from "react";
import { listOpenAIModels, removeIntegration, saveIntegration, testIntegration } from "./actions";
import { ModelPicker } from "./model-picker";
import { IconEye, IconEyeOff, IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { IconButton } from "@/components/ui/core/icon-button";
import { Setting } from "@/components/ui/core/setting";

export type IntegrationInfo = {
  provider: string; name: string; what: string; where: string;
  source: "panel" | "server" | "none"; hint: string | null; envKey: string;
  updatedAt: string | null; updatedBy: string | null;
  options: { name: string; label: string; placeholder: string; value: string; env: string }[];
};

export function IntegrationCard({ info }: { info: IntegrationInfo }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  // read-only until clicked: browsers never auto-fill a read-only box
  const [armed, setArmed] = useState(false);
  const [opts, setOpts] = useState<Record<string, string>>(Object.fromEntries(info.options.map((o) => [o.name, o.value])));
  // stays until the next try: a test result can be long
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const say = (ok: boolean, text: string) => setMsg({ ok, text });
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  // OpenAI: the Model dropdown lists the models the key can use
  const [models, setModels] = useState<string[] | null>(null);
  const [modelsNote, setModelsNote] = useState("");
  const loadModels = (typed = "") => {
    setModelsNote("Loading models…");
    void listOpenAIModels(typed).then((r) => {
      if (r.ok) { setModels(r.models); setModelsNote(r.models.length ? "" : "No text models found for this key."); }
      else { setModels(null); setModelsNote(r.error); }
    });
  };
  useEffect(() => { if (info.provider === "openai" && info.source !== "none") loadModels(); }, [info.provider, info.source]);
  const changedOpts = info.options.some((o) => (opts[o.name] ?? "") !== o.value);
  const dirty = Boolean(key.trim()) || changedOpts;

  return (
    <div className="ad-box">
      <Setting as="label" title="API key" text={<>
        {info.source === "panel" ? `Saved key ends in …${info.hint}. Paste a new one to replace it.` : info.source === "server" ? `Now using the server setting ${info.envKey}. Paste a key to manage it here.` : "Paste the key to switch this service on."}
        <br />Get one: {info.where}
      </>}>
        <span className="ad-input ui-secret">
          {/* Not a password field: browsers would fill in the saved login here. Masked with CSS instead. */}
          <input type="text" name={`api-key-${info.provider}`} className={`ui-input${show || !key ? "" : " ad-masked"}`} value={key} onChange={(e) => setKey(e.target.value)}
            readOnly={!armed} onFocus={() => setArmed(true)} onPointerDown={() => setArmed(true)}
            autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"
            placeholder={info.source === "panel" ? `…${info.hint}` : "Paste the key"} />
          <IconButton label={show ? "Hide the key" : "Show the key"} data-no-loader="" onClick={() => setShow((v) => !v)}
            icon={<MorphIcon on={show} off={<IconEye size={16} />} onIcon={<IconEyeOff size={16} />} />} />
        </span>
      </Setting>
      {info.options.map((o) => {
        const isModel = info.provider === "openai" && o.name === "model";
        return (
          <Setting key={o.name} title={o.label} text={<>
            {isModel
              ? (models ? `${models.length} text models available to this key. The chosen one writes the A/B titles and descriptions.` : modelsNote || "Save or test a key to pick from the models it can use.")
              : o.env ? `Empty: uses the server setting ${o.env}, else the default.` : ""}
            {isModel && !models && key.trim() && <> · <button type="button" className="ad-textlink" onClick={() => loadModels(key)}>List models for this key</button></>}
          </>}>
            <span className="ad-input">
              {isModel && models
                ? <ModelPicker value={opts.model ?? ""} models={models} fallback={o.placeholder} onChange={(v) => setOpts((all) => ({ ...all, model: v }))} />
                : <input className="ui-input" aria-label={o.label} value={opts[o.name] ?? ""} onChange={(e) => setOpts((all) => ({ ...all, [o.name]: e.target.value }))} placeholder={o.placeholder} />}
            </span>
          </Setting>
        );
      })}
      {msg && <p className="ad-text" role="status"><span className={msg.ok ? "ui-ok" : "ui-error"}>{msg.text}</span></p>}
      {confirm ? (
        <Setting title={`Remove the saved ${info.name} key?`} text={`Rohtrello then uses the server setting (${info.envKey}) if there is one; otherwise ${info.name} features stop working.`}>
          <span className="ad-ctl" role="alert">
            <Button size="md" disabled={pending} onClick={() => setConfirm(false)}>Cancel</Button>
            <Button kind="danger" size="md" loading={pending} onClick={() => start(async () => {
              const r = await removeIntegration(info.provider);
              setConfirm(false);
              say(r.ok, r.ok ? "Removed." : r.error);
              router.refresh();
            })}>Remove key</Button>
          </span>
        </Setting>
      ) : (
        <div className="ad-set" data-end="">
          {info.source === "panel" && <Button size="md" risky icon={<IconTrash size={16} />} disabled={pending} onClick={() => { setMsg(null); setConfirm(true); }}>Remove key</Button>}
          <span className="ad-line" />
          <Button size="md" disabled={pending || (info.source === "none" && !key.trim())} onClick={() => start(async () => {
            setMsg(null);
            const r = await testIntegration(info.provider, key);
            say(r.ok, r.ok ? r.note ?? "Works." : r.error);
          })}>Test connection</Button>
          <Button kind="primary" size="md" disabled={pending || !dirty} onClick={() => start(async () => {
            setMsg(null);
            const r = await saveIntegration(info.provider, key, opts);
            if (!r.ok) { say(false, r.error); return; }
            setKey("");
            say(true, key.trim() ? "Key saved. It is used from now on." : "Saved.");
            router.refresh();
          })}>Save</Button>
        </div>
      )}
    </div>
  );
}

/** Where an integration's key comes from (list and detail pages). A server setting works too, so it is grey, not red. */
export function IntegrationStatus({ info }: { info: IntegrationInfo }) {
  if (info.source === "panel") return <span className="ui-tag" data-tone="ok">Connected</span>;
  if (info.source === "server") return <span className="ui-tag">Server setting</span>;
  return <span className="ui-tag" data-tone="bad">Not set</span>;
}
