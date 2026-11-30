// Made-up sample board used only by the /design preview and the landing page.
// No real client data.
import type { CardFaceData, ListData } from "./board";

const s = (n: number) => Array.from({ length: 7 }, (_, i) => i < n);

const CARDS: Record<string, CardFaceData> = {
  "TFT-051": { code: "TFT-051", title: "Patch notes in 8 minutes", labels: [{ text: "Short", color: "teal" }], slots: s(0) },
  "TFT-050": { code: "TFT-050", title: "Ranking every carry item, worst to best", slots: s(1), people: ["Aman Verma"] },
  "TFT-048": {
    code: "TFT-048", title: "I played only 1-cost units for a week",
    labels: [{ text: "Long form", color: "violet" }], slots: s(2), people: ["Riya Shah"], editingBy: "Riya Shah",
  },
  "TFT-046": {
    code: "TFT-046", title: "The comp nobody is playing (yet)",
    thumb: { bg: "#ffc23d", fg: "#1b1722", text: "NOBODY PLAYS THIS" }, slots: s(4), people: ["Kabir Das"],
  },
  "TFT-044": {
    code: "TFT-044", title: "Best 5 comps after the patch",
    labels: [{ text: "Sponsor", color: "amber" }, { text: "Long form", color: "violet" }],
    thumb: { bg: "#1f4685", fg: "#ffffff", text: "TOP 5 COMPS" }, slots: s(5), people: ["Riya Shah", "Kabir Das"], hasRender: true,
  },
  "TFT-042": {
    code: "TFT-042", title: "Why everyone is losing with this item",
    labels: [{ text: "Client review", color: "blue" }],
    thumb: { bg: "#9d1621", fg: "#ffffff", text: "STOP BUILDING THIS" }, slots: s(6), people: ["Aman Verma"], hasRender: true,
  },
  "TFT-040": {
    code: "TFT-040", title: "Climbing from Iron to Master, part 3",
    thumb: { bg: "#25603f", fg: "#ffffff", text: "IRON → MASTER" }, slots: s(7), people: ["Kabir Das"], hasRender: true,
  },
  "TFT-037": {
    code: "TFT-037", title: "Five mistakes that lose games",
    thumb: { bg: "#2c2833", fg: "#ffc23d", text: "5 MISTAKES" }, slots: s(7), daysLeft: 3, hasRender: true,
  },
  "TFT-035": {
    code: "TFT-035", title: "Hidden augment combos",
    thumb: { bg: "#4a2f86", fg: "#ffffff", text: "SECRET COMBOS" }, slots: s(7), daysLeft: 11, hasRender: true,
  },
};

export const SAMPLE_LISTS: ListData[] = [
  { id: "ideas", name: "Ideas", kind: "normal", cards: [CARDS["TFT-051"], CARDS["TFT-050"]] },
  { id: "script", name: "Scripting", kind: "normal", cards: [CARDS["TFT-048"]] },
  { id: "vo", name: "Voice-over", kind: "normal", cards: [CARDS["TFT-046"]] },
  { id: "edit", name: "Editing", kind: "normal", cards: [CARDS["TFT-044"]] },
  { id: "review", name: "Review", kind: "normal", cards: [CARDS["TFT-042"]] },
  { id: "ready", name: "Ready to publish", kind: "ready", cards: [CARDS["TFT-040"]] },
  { id: "done", name: "Published", kind: "done", cards: [CARDS["TFT-037"], CARDS["TFT-035"]] },
];

export const SAMPLE_PEOPLE = ["Aman Verma", "Riya Shah", "Kabir Das", "Neha Rao"];

export function sampleCard(code: string): { card: CardFaceData; list: ListData } | null {
  for (const list of SAMPLE_LISTS) {
    const card = list.cards.find((c) => c.code === code);
    if (card) return { card, list };
  }
  return null;
}
