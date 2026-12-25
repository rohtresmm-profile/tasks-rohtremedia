import { requireMe } from "@/lib/auth";
import { ComponentSheet } from "./sheet";
import "./sheet.css";

export const metadata = { title: "Component sheet" };

// Every shared UI part on one page, to look at and test (PRODUCTION_UI.md, P0).
// Sample content only: nothing here is saved.
export default async function ComponentSheetPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  await requireMe();
  const { view } = await searchParams;
  return <ComponentSheet view={view === "grid" ? "grid" : "list"} />;
}
