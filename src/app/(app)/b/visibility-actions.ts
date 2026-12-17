"use server";

// Board visibility (2026-12-17): private / workspace / public, changed by the
// board's managers and admins (checked again in set_board_visibility).
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export type Visibility = "private" | "workspace" | "public";

export async function setBoardVisibility(boardId: string, visibility: Visibility): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireMe();
  if (!/^[0-9a-f-]{36}$/.test(boardId)) return { ok: false, error: "Unknown board." };
  if (!["private", "workspace", "public"].includes(visibility)) return { ok: false, error: "Pick who can see the board." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("set_board_visibility", { p_board: boardId, p_visibility: visibility });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
