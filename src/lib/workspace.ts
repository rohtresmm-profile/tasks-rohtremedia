import "server-only";

// Workspaces (2026-12-17): RohTre Media (company), each person's Personal one,
// and any team workspaces people create. The one you are in is remembered in
// the "rt-ws" cookie; boards pages and new boards use it.
import { cookies } from "next/headers";
import { cache } from "react";
import { supabaseServer } from "./supabase/server";

export type Workspace = { id: string; name: string; kind: "company" | "team" | "personal"; role: "owner" | "member" | null };
export const WS_COOKIE = "rt-ws";

const ORDER = { company: 0, personal: 1, team: 2 } as const;

/** Workspaces I belong to (admins also see every team workspace in the admin panel, not here). */
export const myWorkspaces = cache(async function myWorkspaces(userId: string): Promise<Workspace[]> {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("workspace_members").select("role, workspaces(id, name, kind)").eq("user_id", userId);
  return (data ?? [])
    .flatMap((r) => (r.workspaces ? [{ id: r.workspaces.id, name: r.workspaces.name, kind: r.workspaces.kind as Workspace["kind"], role: r.role as Workspace["role"] }] : []))
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.name.localeCompare(b.name));
});

/** The workspace you are in now: the remembered one if you still belong to it, else the first. */
export async function currentWorkspace(userId: string): Promise<{ current: Workspace | null; all: Workspace[] }> {
  const all = await myWorkspaces(userId);
  const want = (await cookies()).get(WS_COOKIE)?.value;
  return { current: all.find((w) => w.id === want) ?? all[0] ?? null, all };
}
