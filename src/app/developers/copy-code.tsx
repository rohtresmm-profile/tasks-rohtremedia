"use client";

// Code for the API docs (/developers): one dark box with its name, a copy
// button and, for the reference, tabs for curl, Node.js and Python.
import { useState } from "react";
import { IconCheck, IconCopy } from "@/components/icons";
import { IconButton } from "@/components/ui/core/icon-button";
import { MorphIcon } from "@/components/ui/morph-icon";

/** Copies one value; the icon turns into a tick for a moment. */
export function CopyCode({ value, label = "Copy code" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <IconButton label={copied ? "Copied" : label} icon={<MorphIcon on={copied} off={<IconCopy size={16} />} onIcon={<IconCheck size={16} />} />}
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1800); }
        catch { /* clipboard blocked: the text can still be selected */ }
      }} />
  );
}

/** GET, POST, PATCH, PUT, DEL in its colour. */
export function Method({ name }: { name: string }) {
  return <span className="pb-m" data-m={name}>{name === "delete" ? "DEL" : name.toUpperCase()}</span>;
}

export function CodeBlock({ code, lang }: { code: string; lang: string }) {
  return (
    <div className="pb-codebox">
      <div className="pb-codebox-head"><span>{lang}</span><CopyCode value={code} /></div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

/** Code sample with language tabs (curl, Node.js, Python), like Trello's reference. */
export function CodeTabs({ title, method, samples }: { title: string; method: string; samples: { lang: string; code: string }[] }) {
  const [tab, setTab] = useState(0);
  const cur = samples[tab] ?? samples[0];
  return (
    <div className="pb-codebox">
      <div className="pb-codebox-head"><Method name={method} /><code>{title}</code><CopyCode key={tab} value={cur.code} /></div>
      <div className="pb-langs" role="tablist" aria-label="Language">
        {samples.map((s, i) => (
          <button key={s.lang} type="button" role="tab" aria-selected={i === tab} onClick={() => setTab(i)}>{s.lang}</button>
        ))}
      </div>
      <pre><code>{cur.code.split("\n").map((line, i) => <span key={i}><i>{i + 1}</i>{line}{"\n"}</span>)}</code></pre>
    </div>
  );
}
