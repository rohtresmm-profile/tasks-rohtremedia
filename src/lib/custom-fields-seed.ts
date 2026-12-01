// Phase 4.7B: creates fields (with their dropdown options) on a board.
// Server-only helper shared by board creation and the field manager.
import type { supabaseServer } from "./supabase/server";
import type { FieldType } from "./custom-fields";
import type { LabelColor } from "./labels";

type Seed = { name: string; type: FieldType; showOnFront?: boolean; options?: { name: string; color: LabelColor }[] };

/** Adds the fields after the board's last one. Returns how many were created. */
export async function seedFields(supabase: Awaited<ReturnType<typeof supabaseServer>>, boardId: string, seeds: Seed[]): Promise<number> {
  const { data: last } = await supabase.from("custom_fields").select("position").eq("board_id", boardId)
    .order("position", { ascending: false }).limit(1).maybeSingle();
  let pos = (last?.position ?? -1) + 1;
  let made = 0;
  for (const s of seeds) {
    const { data: f, error } = await supabase.from("custom_fields")
      .insert({ board_id: boardId, name: s.name, type: s.type, position: pos++, show_on_front: Boolean(s.showOnFront) })
      .select("id").single();
    if (error || !f) continue;
    made++;
    if (s.options?.length) {
      await supabase.from("custom_field_options").insert(s.options.map((o, i) => ({ field_id: f.id, name: o.name, color: o.color, position: i })));
    }
  }
  return made;
}
