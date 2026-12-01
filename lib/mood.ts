import type { MOOD_CADENCES } from "@/lib/validation/mood";

export type MoodCadence = (typeof MOOD_CADENCES)[number];

export const CADENCE_LABELS: Record<MoodCadence, string> = {
  weekly: "jede Woche",
  biweekly: "alle zwei Wochen",
  monthly: "jeden Monat",
};

export const PAUSE_REASONS: Record<string, string> = {
  too_few: "Pausiert: Im Team sind weniger als 5 Personen ohne Gäste. Ein anonymes Stimmungsbild braucht mindestens 5.",
  starter_left: "Pausiert: Die Person, die das Stimmungsbild eingerichtet hat, ist nicht mehr im Team. Die Teamleitung kann es neu einschalten.",
  failed: "Pausiert: Das letzte Stimmungsbild konnte nicht gestartet werden. Die Teamleitung kann es neu einschalten.",
};

/** One closed mood check. `counts` is null when the database hides the result (fewer than 5 answers). */
export type MoodPoint = {
  roundId: string;
  closedAt: string;
  answered: number;
  asked: number;
  counts: number[] | null;
};

/** Average on the 1-to-5 scale, one decimal, or null when hidden or empty. */
export function moodAverage(counts: number[] | null): number | null {
  if (!counts) return null;
  const total = counts.reduce((sum, c) => sum + c, 0);
  if (total === 0) return null;
  const sum = counts.reduce((acc, c, i) => acc + c * (i + 1), 0);
  return Math.round((sum / total) * 10) / 10;
}

/** "3,8" with a decimal comma, as in the design language. */
export function formatAverage(value: number): string {
  return value.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
