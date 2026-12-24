"use client";

// One integration on Admin → Integrations: status, key, options, Test, Save, Remove.
import { useRouter } from "next/navigation";
import { MorphIcon } from "@/components/ui/morph-icon";
import { useEffect, useState, useTransition } from "react";
import { listOpenAIModels, removeIntegration, saveIntegration, testIntegration } from "./actions";
import { Select } from "@/components/ui/select";
import { IconEye, IconEyeOff, IconKey, IconTrash } from "@/components/icons";
import { fmtAgo, fmtDateTime } from "@/lib/format";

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

  const status = info.source === "panel"
    ? <span className="status status-ok">Connected · key …{info.hint}</span>
    : info.source === "server"
      ? <span className="status status-wait">Using the server setting ({info.envKey})</span>
      : <span className="status status-bad">Not set</span>;

  return (
    <article className="panel ig-card">
      <header className="ig-card-head">
        <span className="ig-icon" aria-hidden="true"><IconKey size={18} /></span>
        <div className="ig-title">
          <h3>{info.name}</h3>
          <p>{info.what}</p>
          <div className="ig-status">{status}</div>
        </div>
      </header>

      <div className="ig-body">
        <label className="field">
          <span>{info.source === "panel" ? "Replace the key (leave empty to keep it)" : "API key"}</span>
          <span className="ig-key">
            {/* Not a password field: browsers would fill in the saved login here. Masked with CSS instead. */}
            <input type="text" name={`api-key-${info.provider}`} className={show ? "" : "ig-masked"} value={key} onChange={(e) => setKey(e.target.value)}
              readOnly={!armed} onFocus={() => setArmed(true)} onPointerDown={() => setArmed(true)}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"
              placeholder={info.source === "panel" ? `Saved key ends in …${info.hint}` : "Paste the key"} />
            <button type="button" className="ig-eye" data-no-loader aria-label={show ? "Hide the key" : "Show the key"} title={show ? "Hide" : "Show"} onClick={() => setShow((v) => !v)}>
              <MorphIcon on={show} off={<IconEye size={16} />} onIcon={<IconEyeOff size={16} />} />
            </button>
          </span>
          <small className="ig-where">Get one: {info.where}</small>
        </label>
        {info.options.map((o) => (info.provider === "openai" && o.name === "model" && models ? (
          <div key={o.name} className="field">
            <span>{o.label}</span>
            <Select ariaLabel="OpenAI model" value={opts.model ?? ""} onChange={(v) => setOpts((all) => ({ ...all, model: v }))}
              options={[
                { value: "", label: `Default (${o.placeholder})`, hint: o.env ? `or the server setting ${o.env}` : undefined },
                ...[...new Set([...(opts.model && !models.includes(opts.model) ? [opts.model] : []), ...models])].map((m) => ({ value: m, label: m })),
              ]} />
            <small className="ig-where">{models.length} text models available to this key. The chosen one writes the A/B titles and descriptions.</small>
          </div>
        ) : (
          <label key={o.name} className="field">
            <span>{o.label}</span>
            <input value={opts[o.name] ?? ""} onChange={(e) => setOpts((all) => ({ ...all, [o.name]: e.target.value }))} placeholder={o.placeholder} />
            {info.provider === "openai" && o.name === "model"
              ? <small className="ig-where">{modelsNote || "Save or test a key to pick from the models it can use."}{key.trim() && <> · <button type="button" className="btn-text btn-text-plain ig-link" onClick={() => loadModels(key)}>List models for this key</button></>}</small>
              : o.env && <small className="ig-where">Empty: uses the server setting {o.env}, else the default.</small>}
          </label>
        )))}
        {msg && <p className={msg.ok ? "flash flash-ok" : "field-error"} role="status">{msg.text}</p>}
        {confirm ? (
          <div className="pu-confirm" role="alert">
            <p><b>Remove the saved {info.name} key?</b> Rohtrello then uses the server setting ({info.envKey}) if there is one; otherwise {info.name} features stop working.</p>
            <div className="pu-actions">
              <span className="pu-grow" />
              <button type="button" className="btn btn-light btn-sm" disabled={pending} onClick={() => setConfirm(false)}>Cancel</button>
              <button type="button" className="btn btn-danger btn-sm" disabled={pending}
                onClick={() => start(async () => {
                  const r = await removeIntegration(info.provider);
                  setConfirm(false);
                  setMsg(r.ok ? { ok: true, text: "Removed." } : { ok: false, text: r.error });
                  router.refresh();
                })}>
                Remove key
              </button>
            </div>
          </div>
        ) : (
          <div className="ig-actions">
            {info.source === "panel" && (
              <button type="button" className="btn btn-light btn-sm pu-remove" data-no-loader disabled={pending} onClick={() => { setMsg(null); setConfirm(true); }}>
                <IconTrash size={14} /> Remove
              </button>
            )}
            <span className="pu-grow" />
            <button type="button" className="btn btn-light btn-sm" data-magnetic disabled={pending || (info.source === "none" && !key.trim())}
              onClick={() => start(async () => {
                setMsg(null);
                const r = await testIntegration(info.provider, key);
                setMsg(r.ok ? { ok: true, text: r.note ?? "Works." } : { ok: false, text: r.error });
              })}>
              Test connection
            </button>
            <button type="button" className="btn btn-primary btn-sm" data-magnetic disabled={pending || !dirty}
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
        {info.updatedAt && (
          <p className="ig-meta">Last changed by {info.updatedBy ?? "an admin"} · <time dateTime={info.updatedAt} title={fmtDateTime(info.updatedAt)}>{fmtAgo(info.updatedAt)}</time></p>
        )}
      </div>
    </article>
  );
}
