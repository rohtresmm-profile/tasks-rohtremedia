import { redirect } from "next/navigation";

// Account moved into Settings (Profile). Old links and bookmarks land there.
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function AccountPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const q = new URLSearchParams({ tab: "profile" });
  for (const k of ["ok", "error"]) if (typeof sp[k] === "string") q.set(k, sp[k] as string);
  redirect(`/settings?${q.toString()}`);
}
