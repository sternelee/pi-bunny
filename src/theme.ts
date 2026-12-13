// The look of Ledger: four AI personas, their colours and copy, and the
// type and surface tokens the screens share.

export type PersonaId = "saver" | "coach" | "chill" | "planner";

export type Mood = "happy" | "firm" | "calm" | "plan";

export interface Persona {
  id: PersonaId;
  name: string;
  /** The home screen's subtitle for this persona. */
  blurb: string;
  /** The mascot's body colour. */
  color: string;
  /** The darker end of its shading. */
  deep: string;
  /** The haze the top gradient fades through. */
  soft: string;
  /** The first stop of the ambience gradient at the top of the screen. */
  top: string;
  mood: Mood;
}

export const PERSONAS: readonly Persona[] = [
  {
    id: "saver",
    name: "Saver",
    blurb: "You've spent 12% less than last week. Want to keep that streak going?",
    color: "#4BA3FF",
    deep: "#1E6FD0",
    soft: "#CFE7FF",
    top: "#38A2FF",
    mood: "happy",
  },
  {
    id: "coach",
    name: "Coach",
    blurb: "Three more days without takeout and you hit your goal. Let's go.",
    color: "#FF6B6B",
    deep: "#D64545",
    soft: "#FFD9D6",
    top: "#FF7A6E",
    mood: "firm",
  },
  {
    id: "chill",
    name: "Chill",
    blurb: "Nothing urgent today. Bills are paid and you're right on track.",
    color: "#FFA94D",
    deep: "#E07A1F",
    soft: "#FFE6C7",
    top: "#FFB25C",
    mood: "calm",
  },
  {
    id: "planner",
    name: "Planner",
    blurb: "Lisbon is 14 weeks out. Want me to map it out, week by week?",
    color: "#7C8CF8",
    deep: "#4C5BD4",
    soft: "#D8DCFF",
    top: "#8C9BFF",
    mood: "plan",
  },
];

export function personaOf(id: PersonaId): Persona {
  return PERSONAS.find((p) => p.id === id) ?? PERSONAS[0];
}

// Ink.
export const ink = "#101625";
export const inkSoft = "#9AA3B2";
export const inkFaint = "#B9C1CE";
export const surface = "#FFFFFF";
export const bubble = "#F2F4F7";
export const line = "#EBEEF3";
export const positive = "#0F9D58";
export const positiveBg = "#E8F7EE";

export const PHONE_W = 390;
export const PHONE_H = 844;

/** The chrome of a sheet of white over the ambience. */
export const cardShadow = [
  { x: 0, y: 1, blur: 2, color: "#0B12201A" },
  { x: 0, y: 10, blur: 30, color: "#0B122014" },
];
