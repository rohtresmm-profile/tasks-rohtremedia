"use server";

// The notification centre: your own notifications only (the database's rules
// let nobody read or change anyone else's).
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export type Notice = {
  id: number;
  kind: "card_member" | "comment" | "checklist_assign" | "board_member" | "due_soon" | "automation_failed" | "dub_ready" | "dub_failed";
  lang: string; // dubs: the language
  actor: string | null;
  code: string | null; // board code
  number: number | null; // card number
  title: string;
  board: string;
  extra: string; // comment excerpt, checklist item, role, error
  due: string | null;
  at: string;
  read: boolean;
};

type Data = { lang?: string; code?: string; number?: number; title?: string; board?: string; excerpt?: string; item?: string; role?: string; error?: string; due?: string };

export async function loadNotices(limit = 40): Promise<{ items: Notice[]; unread: number }> {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const [{ data }, { count }] = await Promise.all([
    supabase.from("notifications").select("id, kind, actor_id, data, read_at, created_at").eq("user_id", me.id)
      .order("created_at", { ascending: false }).limit(Math.min(Math.max(limit, 1), 100)),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id).is("read_at", null),
  ]);
  const ids = [...new Set((data ?? []).map((n) => n.actor_id).filter((x): x is string => Boolean(x)))];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, name, email").in("id", ids) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));
  const items = (data ?? []).map((n) => {
    const d = (n.data ?? {}) as Data;
    return {
      id: n.id,
      kind: n.kind as Notice["kind"],
      actor: n.actor_id ? name.get(n.actor_id) ?? "Someone" : null,
      code: d.code ?? null,
      number: typeof d.number === "number" ? d.number : null,
      title: d.title ?? "",
      board: d.board ?? "",
      extra: d.excerpt ?? d.item ?? d.role ?? d.error ?? "",
      due: d.due ?? null,
      lang: d.lang ?? "",
      at: n.created_at,
      read: Boolean(n.read_at),
    };
  });
  return { items, unread: count ?? 0 };
}

export async function unreadCount(): Promise<number> {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id).is("read_at", null);
  return count ?? 0;
}

export async function markRead(ids: number[] | "all", read = true): Promise<void> {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const q = supabase.from("notifications").update({ read_at: read ? new Date().toISOString() : null }).eq("user_id", me.id);
  if (ids === "all") await q.is("read_at", null);
  else if (ids.length) await q.in("id", ids.filter((x) => Number.isInteger(x)).slice(0, 200));
}

export async function deleteNotice(id: number | "read"): Promise<void> {
  const me = await requireMe();
  const supabase = await supabaseServer();
  if (id === "read") await supabase.from("notifications").delete().eq("user_id", me.id).not("read_at", "is", null);
  else if (Number.isInteger(id)) await supabase.from("notifications").delete().eq("user_id", me.id).eq("id", id);
}
