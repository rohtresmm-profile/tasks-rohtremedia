import { TemplateGallery } from "@/components/templates/gallery";
import { requireMe } from "@/lib/auth";
import { boardBgThumb } from "@/lib/board-bg";
import { TEMPLATE_CATEGORIES, TEMPLATES } from "@/lib/templates";

// Template gallery (2026-12-16): categories on the left, featured categories,
// featured templates, then every category. Anyone can browse; admins can
// start a board from a template (same rule as "Create board").
export const metadata = { title: "Templates" };

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const me = await requireMe();
  const { c } = await searchParams;
  const categories = TEMPLATE_CATEGORIES.map((cat) => ({ ...cat, thumb: boardBgThumb(cat.cover, cat.id) }));
  const templates = TEMPLATES.map((t) => ({ ...t, thumb: boardBgThumb(t.cover, t.id) }));
  const initial = categories.some((cat) => cat.id === c) ? c! : "";
  return <TemplateGallery categories={categories} templates={templates} canCreate={me.isOwner} initialCategory={initial} />;
}
