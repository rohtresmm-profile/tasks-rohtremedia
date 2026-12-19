"use server";

// Workspace switching and set-up (2026-12-17). Creating, renaming and deleting
// go through database functions that check who may do it.
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { drainStorageQueue } from "@/lib/file-store";
import { supabaseServer } from "@/lib/supabase/server";
import { myWorkspaces, WS_COOKIE } from "@/lib/workspace";

type Result = { ok: true; id?: string } | { ok: false; error: string };
const YEAR = 60 * 60 * 24 * 365;

async function remember(id: string) {
  (await cookies()).set(WS_COOKIE, id, { path: "/", maxAge: YEAR, sameSite: "lax" });
}

export async function switchWorkspace(id: string): Promise<Result> {
  const me = await requireMe();
  if (!(await myWorkspaces(me.id)).some((w) => w.id === id)) return { ok: false, error: "You are not in that workspace." };
  await remember(id);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createWorkspace(name: string): Promise<Result> {
  await requireMe();
  const clean = String(name ?? "").replace(/\s+/g, " ").trim();
  if (clean.length < 1 || clean.length > 60) return { ok: false, error: "Give the workspace a name (up to 60 characters)." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("create_workspace", { p_name: clean });
  if (error || !data) return { ok: false, error: error?.message ?? "Could not create the workspace." };
  await remember(data);
  revalidatePath("/", "layout");
  return { ok: true, id: data };
}

export async function renameWorkspace(id: string, name: string): Promise<Result> {
  await requireMe();
  const clean = String(name ?? "").replace(/\s+/g, " ").trim();
  if (clean.length < 1 || clean.length > 60) return { ok: false, error: "Give the workspace a name (up to 60 characters)." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("rename_workspace", { p_ws: id, p_name: clean });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Deletes a team workspace with all its boards. Its owner or an admin types the name to confirm. */
export async function deleteWorkspace(id: string, typedName: string): Promise<Result & { boards?: number }> {
  await requireMe();
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("delete_workspace", { p_ws: id, p_name: String(typedName ?? "") });
  if (error) return { ok: false, error: ["42501", "22023", "P0001"].includes(error.code ?? "") ? error.message : "Could not delete the workspace." };
  // every board's files were queued by delete_workspace; remove them from Cloudflare now
  await drainStorageQueue(2000);
  (await cookies()).delete(WS_COOKIE);
  revalidatePath("/", "layout");
  return { ok: true, boards: data ?? 0 };
}
