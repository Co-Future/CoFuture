import type { Database } from "@/lib/db/types";

export type ChatFindingKind = Database["public"]["Enums"]["chat_finding_kind"];

/** Labels and category colors (fixed order of the design language) for findings from chat channels. */
export const CHAT_KIND_LABELS: Record<ChatFindingKind, string> = {
  decision: "Entscheidung",
  task: "Aufgabe",
  question: "Offene Frage",
  problem: "Problem",
};

export const CHAT_KIND_DOTS: Record<ChatFindingKind, string> = {
  decision: "bg-cat-blau",
  task: "bg-cat-orange",
  question: "bg-cat-teal",
  problem: "bg-cat-pflaume",
};

export const CHAT_KIND_ORDER: ChatFindingKind[] = ["decision", "task", "question", "problem"];
