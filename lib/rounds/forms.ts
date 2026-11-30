import type { Database } from "@/lib/db/types";

/** The four forms of a round (ADR 014) and how votes are explained. Server and client safe. */

export type RoundForm = Database["public"]["Enums"]["round_form"];
export type AnswerType = Database["public"]["Enums"]["answer_type"];
export type MajorityRule = Database["public"]["Enums"]["majority_rule"];

export const FORM_LABELS: Record<RoundForm, string> = {
  question: "Frage",
  exchange: "Austausch",
  poll: "Abfrage",
  vote: "Abstimmung",
};

/** Start page: what the person wants to achieve, the form follows from it. */
export const FORM_CHOICES: { form: RoundForm; goal: string; description: string; example: string }[] = [
  {
    form: "question",
    goal: "Auskunft holen",
    description: "Frag einzelne Personen. Nur ihr seht die Antworten, dafür sofort.",
    example: "Tom, wann ist das Angebot fertig?",
  },
  {
    form: "exchange",
    goal: "Meinungen sammeln",
    description: "Alle antworten frei, AsyncMeet fasst mit Quellen zusammen.",
    example: "Wie soll unser Homeoffice aussehen?",
  },
  {
    form: "poll",
    goal: "Bild abfragen",
    description: "Alle wählen aus Antworten, das Ergebnis wird gezählt.",
    example: "Welcher Tag passt euch?",
  },
  {
    form: "vote",
    goal: "Gemeinsam entscheiden",
    description: "Das Team stimmt über einen Vorschlag ab, das Ergebnis gilt.",
    example: "Wir führen zwei feste Bürotage ein.",
  },
];

export function parseForm(value: unknown): RoundForm | null {
  return typeof value === "string" && Object.hasOwn(FORM_LABELS, value) ? (value as RoundForm) : null;
}

export const MAJORITY_LABELS: Record<MajorityRule, string> = {
  simple: "Einfache Mehrheit",
  two_thirds: "Zwei-Drittel-Mehrheit",
  unanimous: "Einstimmig",
};
export const MAJORITY_HINTS: Record<MajorityRule, string> = {
  simple: "Mehr Ja- als Nein-Stimmen.",
  two_thirds: "Mindestens zwei Drittel der Ja- und Nein-Stimmen sind Ja.",
  unanimous: "Mindestens ein Ja und kein Nein.",
};

export const POLL_TYPE_LABELS = {
  yes_no: "Ja oder Nein",
  single: "Eine Antwort auswählen",
  multiple: "Mehrere Antworten auswählen",
  scale: "Skala von 1 bis 5",
} as const;
export type PollType = keyof typeof POLL_TYPE_LABELS;

/** Form-specific status: a closed question is settled, a closed vote has a result. */
export function statusLabel(status: "open" | "closed" | "decided", form: RoundForm, accepted: boolean | null = null): string {
  if (status === "open") return "Offen";
  if (form === "question") return "Geklärt";
  if (status === "decided") return "Entschieden";
  if (form === "vote" && accepted !== null) return accepted ? "Angenommen" : "Nicht angenommen";
  return "Geschlossen";
}

/** "8 von 10 haben mitgemacht". Rounds from before ADR 014 have no stored number of people asked. */
export function participationText(answered: number, asked: number | null): string {
  if (asked === null) return answered === 1 ? "1 Person hat geantwortet" : `${answered} Personen haben geantwortet`;
  return `${answered} von ${asked} ${asked === 1 ? "hat" : "haben"} mitgemacht`;
}

export const percentOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export type VoteNumbers = { yes: number; no: number; abstain: number; asked: number; majority: MajorityRule; quorumPercent: number };

/**
 * Explains a vote. Same rules as vote_is_accepted() in the database, which stores the binding result;
 * the page shows that one and uses this only to say which condition was met.
 */
export function voteOutcome(v: VoteNumbers) {
  const answered = v.yes + v.no + v.abstain;
  const decisive = v.yes + v.no;
  const quorumNeeded = Math.ceil((v.quorumPercent * v.asked) / 100);
  const quorumMet = v.asked > 0 && answered * 100 >= v.quorumPercent * v.asked;
  const majorityMet =
    v.yes > 0 &&
    (v.majority === "simple" ? v.yes > v.no : v.majority === "two_thirds" ? v.yes * 3 >= decisive * 2 : v.no === 0);
  return { answered, decisive, quorumNeeded, quorumMet, majorityMet, accepted: quorumMet && majorityMet };
}
