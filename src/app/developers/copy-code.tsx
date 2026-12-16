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
