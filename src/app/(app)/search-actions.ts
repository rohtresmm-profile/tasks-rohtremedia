"use server";

// Quick card search for the top bar dropdown (owner, 2026-12-19).
import { requireMe } from "@/lib/auth";
import { searchCards, type SearchHit } from "@/lib/card-search";

export async function quickSearch(q: string): Promise<SearchHit[]> {
  await requireMe();
  if (typeof q !== "string" || q.trim().length < 2) return [];
  return searchCards({ q, limit: 10, archived: true });
}
