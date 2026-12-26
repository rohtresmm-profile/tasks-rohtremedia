"use client";

// A button that opens a form in a window, like the "New key" button on
// OpenRouter's keys page. Used on Admin > Developers so the page shows tables
// first and the make/add forms only when asked for. The window stays until the
// server has answered, then closes and the page shows the result.
import { useState } from "react";
import { IconPlus } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Dialog } from "@/components/ui/core/dialog";

export function FormDialog({ label, title, note, action, children }: {
  label: string; title: string; note?: string; action: (data: FormData) => Promise<void>; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button kind="primary" size="md" icon={<IconPlus size={16} />} aria-haspopup="dialog" onClick={() => setOpen(true)}>{label}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} description={note}>
        {/* the action ends in a redirect, which React has to receive: close, never catch */}
        <form className="ad-form" action={async (data) => { try { await action(data); } finally { setOpen(false); } }}>{children}</form>
      </Dialog>
    </>
  );
}
