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
