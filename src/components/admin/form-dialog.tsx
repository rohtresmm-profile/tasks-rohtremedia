"use client";

// A button that opens a form in a centred popup (native <dialog>), like the
// "New key" button on OpenRouter's keys page. Used on Admin > Developers so
// the page shows tables first and the make/add forms only when asked for.
// Closes on the X, Esc, a click outside, or when its form is sent (the page
// then reloads with the result).
import { useRef } from "react";
import { IconClose, IconPlus } from "@/components/icons";

export function FormDialog({ label, title, note, children }: {
  label: string; title: string; note?: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const close = () => ref.current?.close();

  return (
    <>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => ref.current?.showModal()}>
        <IconPlus size={15} /> {label}
      </button>
      <dialog
        ref={ref}
        className="fd"
        aria-label={title}
        onClick={(e) => { if (e.target === ref.current) close(); }}
        onSubmit={() => window.setTimeout(close, 0)}
      >
        <div className="fd-box">
          <header className="fd-head">
            <div>
              <h2>{title}</h2>
              {note && <p>{note}</p>}
            </div>
            <button type="button" className="icon-btn" aria-label="Close" onClick={close}><IconClose size={18} /></button>
          </header>
          <div className="fd-body">{children}</div>
        </div>
      </dialog>
    </>
  );
}
