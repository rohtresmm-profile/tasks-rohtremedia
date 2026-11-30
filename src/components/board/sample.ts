// Made-up sample board used only by the /design preview and the landing page.
// No real client data.
import type { CardFaceData, ListData } from "./board";

const s = (n: number) => Array.from({ length: 7 }, (_, i) => i < n);

const CARDS: Record<string, CardFaceData> = {
  "TFV-051": { code: "TFV-051", title: "Patch notes in 8 minutes", labels: [{ text: "Short", color: "teal" }], slots: s(0) },
  "TFV-050": { code: "TFV-050", title: "Ranking every carry item, worst to best", slots: s(1), people: ["Aman Verma"] },
  "TFV-048": {
    code: "TFV-048", title: "I played only 1-cost units for a week",
    labels: [{ text: "Long form", color: "violet" }], slots: s(2), people: ["Riya Shah"], editingBy: "Riya Shah",
  },
  "TFV-046": {
    code: "TFV-046", title: "The comp nobody is playing (yet)",
    thumb: { bg: "#ffc23d", fg: "#1b1722", text: "NOBODY PLAYS THIS" }, slots: s(4), people: ["Kabir Das"],
  },
  "TFV-044": {
    code: "TFV-044", title: "Best 5 comps after the patch",
    labels: [{ text: "Sponsor", color: "amber" }, { text: "Long form", color: "violet" }],
    thumb: { bg: "#1f4685", fg: "#ffffff", text: "TOP 5 COMPS" }, slots: s(5), people: ["Riya Shah", "Kabir Das"], hasRender: true,
  },
  "TFV-042": {
    code: "TFV-042", title: "Why everyone is losing with this item",
    labels: [{ text: "Client review", color: "blue" }],
    thumb: { bg: "#9d1621", fg: "#ffffff", text: "STOP BUILDING THIS" }, slots: s(6), people: ["Aman Verma"], hasRender: true,
  },
  "TFV-040": {
    code: "TFV-040", title: "Climbing from Iron to Master, part 3",
    thumb: { bg: "#25603f", fg: "#ffffff", text: "IRON → MASTER" }, slots: s(7), people: ["Kabir Das"], hasRender: true,
  },
  "TFV-037": {
    code: "TFV-037", title: "Five mistakes that lose games",
    thumb: { bg: "#2c2833", fg: "#ffc23d", text: "5 MISTAKES" }, slots: s(7), daysLeft: 3, hasRender: true,
  },
  "TFV-035": {
    code: "TFV-035", title: "Hidden augment combos",
    thumb: { bg: "#4a2f86", fg: "#ffffff", text: "SECRET COMBOS" }, slots: s(7), daysLeft: 11, hasRender: true,
  },
};

export const SAMPLE_LISTS: ListData[] = [
  { id: "ideas", name: "Ideas", kind: "normal", cards: [CARDS["TFV-051"], CARDS["TFV-050"]] },
  { id: "script", name: "Scripting", kind: "normal", cards: [CARDS["TFV-048"]] },
  { id: "vo", name: "Voice-over", kind: "normal", cards: [CARDS["TFV-046"]] },
  { id: "edit", name: "Editing", kind: "normal", cards: [CARDS["TFV-044"]] },
  { id: "review", name: "Review", kind: "normal", cards: [CARDS["TFV-042"]] },
  { id: "ready", name: "Ready to publish", kind: "ready", cards: [CARDS["TFV-040"]] },
  { id: "done", name: "Published", kind: "done", cards: [CARDS["TFV-037"], CARDS["TFV-035"]] },
];

export const SAMPLE_PEOPLE = ["Aman Verma", "Riya Shah", "Kabir Das", "Neha Rao"];

export function sampleCard(code: string): { card: CardFaceData; list: ListData } | null {
  for (const list of SAMPLE_LISTS) {
    const card = list.cards.find((c) => c.code === code);
    if (card) return { card, list };
  }
  return null;
}
