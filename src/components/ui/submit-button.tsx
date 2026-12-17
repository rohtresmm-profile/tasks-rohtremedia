"use client";

// A form's submit button that shows a spinner while its server action runs
// (useFormStatus). The label stays in place (hidden), so the button keeps its
// size. Use inside a <form action={…}> on server-rendered pages.
import { useFormStatus } from "react-dom";

export function SubmitButton({ className = "btn btn-primary", children, disabled, ...rest }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={disabled || pending} aria-busy={pending || undefined}
      data-loading={pending ? "true" : undefined} {...rest}>
      {children}
    </button>
  );
}
