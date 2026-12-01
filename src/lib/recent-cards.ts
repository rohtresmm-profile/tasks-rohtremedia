// Cards this person opened recently, kept in this browser only (never sent
// anywhere). The Attach popup lists them under "Recently viewed" so a card
// can be linked from another card in one click, like Trello.
export type RecentCard = { id: string; href: string; code: string; title: string; where: string; at: number };

const KEY = "rt-recent-cards";
const MAX = 20;

export function readRecentCards(): RecentCard[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.href === "string" && typeof x.title === "string") : [];
  } catch { return []; }
}

export function rememberCard(c: Omit<RecentCard, "at">) {
  try {
    const list = [{ ...c, at: Date.now() }, ...readRecentCards().filter((x) => x.id !== c.id)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch { /* private mode */ }
}

/** A deleted card leaves nothing behind in this browser either (recent list, description draft). */
export function forgetCard(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(readRecentCards().filter((x) => x.id !== id)));
    localStorage.removeItem(`rt-desc-draft:${id}`);
  } catch { /* private mode */ }
}
