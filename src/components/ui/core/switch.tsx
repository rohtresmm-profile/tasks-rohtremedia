"use client";

// On/off switch (PRODUCTION_UI.md section 6). A real checkbox underneath, so it
// works in forms (`name`) and with the keyboard. Flip `checked` at once in
// onChange and set it back if the server says no.
export function Switch({ checked, defaultChecked, onChange, name, label, hideLabel = false, showState = false, disabled = false, className }: {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (on: boolean) => void;
  name?: string;
  /** What it switches, e.g. "Email digest". */
  label: string;
  /** The row already shows the name: keep it for screen readers only. */
  hideLabel?: boolean;
  /** Shows "On" or "Off" next to it instead of the label (needs `checked`). */
  showState?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={`ui-switch${className ? ` ${className}` : ""}`}>
      <input type="checkbox" role="switch" name={name} checked={checked} defaultChecked={defaultChecked} disabled={disabled}
        aria-label={hideLabel || showState ? label : undefined} onChange={(e) => onChange?.(e.target.checked)} />
      <span className="ui-switch-track" aria-hidden="true"><i /></span>
      {showState ? <span className="ui-switch-state" aria-hidden="true">{checked ? "On" : "Off"}</span> : !hideLabel && <span>{label}</span>}
    </label>
  );
}
