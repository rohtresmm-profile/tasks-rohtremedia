"use client";

// A password box with an eye that shows or hides what is typed. A normal
// <input name=…> underneath, so it works in every form.
import { useState } from "react";
import { MorphIcon } from "@/components/ui/morph-icon";
import { IconEye, IconEyeOff } from "@/components/icons";
import { IconButton } from "./icon-button";

export function PasswordField(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  const [shown, setShown] = useState(false);
  return (
    <span className="ui-secret">
      <input {...props} className="ui-input" type={shown ? "text" : "password"} autoCapitalize="none" spellCheck={false} />
      <IconButton label={shown ? "Hide password" : "Show password"} aria-pressed={shown} data-no-loader="" onClick={() => setShown((v) => !v)}
        icon={<MorphIcon on={shown} off={<IconEye size={16} />} onIcon={<IconEyeOff size={16} />} />} />
    </span>
  );
}
