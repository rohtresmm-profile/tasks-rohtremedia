"use client";

// Your picture at the right end of the top bar: name, Settings, Sign out.
import { useTransition } from "react";
import { signOut } from "@/app/actions";
import { Avatar } from "@/components/brand";
import { IconLogout, IconUser } from "@/components/icons";
import { Menu, MenuItem, MenuLine } from "@/components/ui/core/menu";

export function AccountMenu({ name, email }: { name: string | null; email: string }) {
  const [leaving, start] = useTransition();
  const display = name || email;
  return (
    <Menu label="Account" align="end" trigger={<button type="button" className="sh-me-btn" aria-label="Account menu"><Avatar name={display} size={32} /></button>}>
      <div className="sh-me" role="presentation">
        <Avatar name={display} size={36} />
        <div><strong>{name || "No name yet"}</strong><span title={email}>{email}</span></div>
      </div>
      <MenuLine />
      <MenuItem icon={<IconUser size={18} />} href="/settings">Settings</MenuItem>
      <MenuItem icon={<IconLogout size={18} />} disabled={leaving} keepOpen onSelect={() => start(() => signOut())}>Sign out</MenuItem>
    </Menu>
  );
}
