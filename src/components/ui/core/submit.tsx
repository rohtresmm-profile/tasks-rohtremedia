"use client";

// The button that sends a <form action={…}>. It shows a spinner while the
// server works (useFormStatus) and keeps its size. Same looks as <Button>.
import { useFormStatus } from "react-dom";
import { Button, type ButtonProps } from "./button";

export function Submit({ kind = "primary", ...rest }: Omit<ButtonProps, "type" | "loading">) {
  const { pending } = useFormStatus();
  return <Button {...rest} kind={kind} type="submit" loading={pending} />;
}
