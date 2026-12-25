"use client";

// One integration (Admin → Integrations → service): key, options, Test, Save,
// Remove, as settings rows (text left, control right).
import { useRouter } from "next/navigation";
import { MorphIcon } from "@/components/ui/morph-icon";
import { useEffect, useState, useTransition } from "react";
import { listOpenAIModels, removeIntegration, saveIntegration, testIntegration } from "./actions";
import { ModelPicker } from "./model-picker";
import { IconEye, IconEyeOff, IconTrash } from "@/components/icons";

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
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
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
    <div className="prs">
      <div className="prs-box">
        <label className="prs-row">
          <span className="prs-text">
            <b>API key</b>
            <small>{info.source === "panel" ? `Saved key ends in …${info.hint}. Paste a new one to replace it.` : info.source === "server" ? `Now using the server setting ${info.envKey}. Paste a key to manage it here.` : "Paste the key to switch this service on."}</small>
            <small className="ig-where">Get one: {info.where}</small>
          </span>
          <span className="ig-key prs-field">
            {/* Not a password field: browsers would fill in the saved login here. Masked with CSS instead. */}
            <input type="text" name={`api-key-${info.provider}`} className={`prs-input${show ? "" : " ig-masked"}`} value={key} onChange={(e) => setKey(e.target.value)}
              readOnly={!armed} onFocus={() => setArmed(true)} onPointerDown={() => setArmed(true)}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"
              placeholder={info.source === "panel" ? `…${info.hint}` : "Paste the key"} />
            <button type="button" className="ig-eye" data-no-loader aria-label={show ? "Hide the key" : "Show the key"} title={show ? "Hide" : "Show"} onClick={() => setShow((v) => !v)}>
              <MorphIcon on={show} off={<IconEye size={16} />} onIcon={<IconEyeOff size={16} />} />
            </button>
          </span>
        </label>
        {info.options.map((o) => (
          <div key={o.name} className="prs-row">
            <span className="prs-text">
              <b>{o.label}</b>
              <small>{info.provider === "openai" && o.name === "model"
                ? (models ? `${models.length} text models available to this key. The chosen one writes the A/B titles and descriptions.` : modelsNote || "Save or test a key to pick from the models it can use.")
                : o.env ? `Empty: uses the server setting ${o.env}, else the default.` : ""}
                {info.provider === "openai" && o.name === "model" && !models && key.trim() && <> · <button type="button" className="btn-text btn-text-plain ig-link" onClick={() => loadModels(key)}>List models for this key</button></>}
              </small>
            </span>
            <span className="prs-field">
              {info.provider === "openai" && o.name === "model" && models
                ? <ModelPicker value={opts.model ?? ""} models={models} fallback={o.placeholder} onChange={(v) => setOpts((all) => ({ ...all, model: v }))} />
                : <input className="prs-input" aria-label={o.label} value={opts[o.name] ?? ""} onChange={(e) => setOpts((all) => ({ ...all, [o.name]: e.target.value }))} placeholder={o.placeholder} />}
            </span>
          </div>
        ))}
        {msg && <div className="prs-row prs-msg"><p className={msg.ok ? "flash flash-ok" : "field-error"} role="status">{msg.text}</p></div>}
        {confirm ? (
          <div className="prs-row prs-foot" role="alert">
            <span className="prs-text"><b>Remove the saved {info.name} key?</b><small>Rohtrello then uses the server setting ({info.envKey}) if there is one; otherwise {info.name} features stop working.</small></span>
            <button type="button" className="btn btn-light" disabled={pending} onClick={() => setConfirm(false)}>Cancel</button>
            <button type="button" className="btn btn-danger" data-magnetic disabled={pending}
              onClick={() => start(async () => {
                const r = await removeIntegration(info.provider);
                setConfirm(false);
                setMsg(r.ok ? { ok: true, text: "Removed." } : { ok: false, text: r.error });
                router.refresh();
              })}>
              Remove key
            </button>
          </div>
        ) : (
          <div className="prs-row prs-foot">
            {info.source === "panel" && (
              <button type="button" className="btn btn-light adm-remove" data-no-loader data-magnetic disabled={pending} onClick={() => { setMsg(null); setConfirm(true); }}>
                <IconTrash size={14} /> Remove key
              </button>
            )}
            <span className="pu-grow" />
            <button type="button" className="btn btn-light" data-magnetic disabled={pending || (info.source === "none" && !key.trim())}
              onClick={() => start(async () => {
                setMsg(null);
                const r = await testIntegration(info.provider, key);
                setMsg(r.ok ? { ok: true, text: r.note ?? "Works." } : { ok: false, text: r.error });
              })}>
              Test connection
            </button>
            <button type="button" className="btn btn-primary" data-magnetic disabled={pending || !dirty}
              onClick={() => start(async () => {
                setMsg(null);
                const r = await saveIntegration(info.provider, key, opts);
                if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
                setKey("");
                setMsg({ ok: true, text: key.trim() ? "Key saved. It is used from now on." : "Saved." });
                router.refresh();
              })}>
              Save
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Status pill for an integration (list and detail pages). */
export function IntegrationStatus({ info, short }: { info: IntegrationInfo; short?: boolean }) {
  if (info.source === "panel") return <span className="status status-ok">{short ? "Connected" : `Connected · key …${info.hint}`}</span>;
  if (info.source === "server") return <span className="status status-wait">{short ? "Server setting" : `Using the server setting (${info.envKey})`}</span>;
  return <span className="status status-bad">Not set</span>;
}
