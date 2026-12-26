// Dubbing opens in a card over the board since 2026-12-26. This old address
// (saved links, older notifications) goes to the board with the card open.
import { redirect } from "next/navigation";

export default async function DubbingPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  redirect(`/b/${encodeURIComponent(code)}?dubbing=1`);
}
