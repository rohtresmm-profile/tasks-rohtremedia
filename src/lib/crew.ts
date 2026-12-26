// Crew profiles (Settings > Profile): what people can say about themselves.
// The same keys are checked by the database (20261226150000_crew_profiles.sql).
export const SKILLS = [
  ["research", "Research"], ["script", "Scriptwriting"], ["voice", "Voice-over"], ["edit", "Video editing"], ["motion", "Motion graphics"],
  ["sound", "Sound design"], ["thumbnail", "Thumbnails"], ["titles", "Titles and SEO"], ["shorts", "Shorts"], ["review", "Review"],
  ["publish", "Publishing"], ["manage", "Channel management"],
] as const;
export const SKILL_NAME: Record<string, string> = Object.fromEntries(SKILLS);
export const MAX_SKILLS = 5;

/** Colours of the crew pass: deep tones that carry white text. */
export const PASS_COLORS = { ink: "#232326", red: "#d6202a", navy: "#1f4685", forest: "#25603f", plum: "#4a2f86", teal: "#0f6461" } as const;
export type PassColor = keyof typeof PASS_COLORS;
export const PASS_NAME: Record<PassColor, string> = { ink: "Graphite", red: "Rohtrello red", navy: "Navy", forest: "Forest", plum: "Plum", teal: "Teal" };
export const passColor = (c: string | null | undefined): PassColor => (c && c in PASS_COLORS ? (c as PassColor) : "ink");

export const LIMIT = { name: 80, job: 60, about: 240, hours: 60, phone: 30 } as const;
export const PHONE = /^[0-9+() .-]{0,30}$/;

export type CrewProfile = { name: string; job: string; skills: string[]; about: string; hours: string; color: PassColor; phone: string; shared: boolean };
/** What a teammate may see; phone is empty when it is not shared with them. */
export type CrewCard = Pick<CrewProfile, "job" | "skills" | "about" | "hours" | "phone">;
