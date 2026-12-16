"use client";

// A code block with a Copy button, for the API docs (/developers).
import { useState } from "react";

export function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked: the text can still be selected */ }
  }
  return (
    <div className="docs-code">
      <div className="docs-code-bar">
        <span>{lang}</span>
        <button type="button" onClick={copy} className={copied ? "is-done" : undefined}>{copied ? "Copied" : "Copy"}</button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

/** A small Copy button for one value (the base URL in the header). */
export function CopyText({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={`docs-copy${copied ? " is-done" : ""}`}
      onClick={async () => { try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* blocked */ } }}>
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/** Code sample with language tabs (curl, Node.js, Python), like Trello's reference. */
export function CodeTabs({ title, method, samples }: { title: string; method: string; samples: { lang: string; code: string }[] }) {
  const [tab, setTab] = useState(0);
  const [copied, setCopied] = useState(false);
  const cur = samples[tab] ?? samples[0];
  async function copy() {
    try { await navigator.clipboard.writeText(cur.code); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* blocked */ }
  }
  return (
    <div className="docs-sample">
      <div className="docs-sample-head">
        <span className={`docs-m docs-m-${method}`}>{method === "delete" ? "DEL" : method.toUpperCase()}</span>
        <code>{title}</code>
        <button type="button" onClick={copy} className={`docs-sample-copy${copied ? " is-done" : ""}`} aria-label="Copy code">{copied ? "Copied" : "Copy"}</button>
      </div>
      <div className="docs-sample-tabs" role="tablist">
        {samples.map((s, i) => (
          <button key={s.lang} type="button" role="tab" aria-selected={i === tab} className={i === tab ? "is-on" : undefined} onClick={() => setTab(i)}>{s.lang}</button>
        ))}
      </div>
      <pre><code>{cur.code.split("\n").map((line, i) => <span key={i} className="docs-line"><span className="docs-ln">{i + 1}</span>{line}{"\n"}</span>)}</code></pre>
    </div>
  );
}
