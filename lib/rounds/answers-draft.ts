import { z } from "zod";

const mappedSchema = z.object({
  answers: z.array(z.object({ questionId: z.string(), text: z.string() })),
  unassigned: z.string(),
});

const join = (a: string, b: string) => (a.trim() ? `${a.trim()}\n\n${b.trim()}` : b.trim());

/**
 * Applies a spoken answer to the answer cards.
 * - "replace": each question the recording answers gets the new answer, all other cards stay as they are.
 * - "merge": each assigned part is appended to what the card already says.
 * A recording never removes an answer: the cards are saved right away and an empty card deletes its answer.
 * If nothing could be assigned, the cards stay unchanged (`assigned` is 0) and the transcript stays visible.
 */
export function applySpokenAnswers(
  current: Record<string, string>,
  result: { text: string; structured?: unknown },
  mode: "replace" | "merge",
  questionIds: string[],
): { answers: Record<string, string>; unassigned: string; note: string; assigned: number } {
  const parsed = mappedSchema.safeParse(result.structured);
  if (!parsed.success) {
    return {
      answers: current,
      unassigned: result.text.trim(),
      note: "AsyncMeet konnte die Aufnahme nicht den Fragen zuordnen. Der Text steht unter „Nicht zugeordnet“, übernimm ihn in die passenden Karten.",
      assigned: 0,
    };
  }
  const allowed = new Set(questionIds);
  // Collect the new parts first, so "replace" drops the old answer but keeps several parts for one question.
  const spoken: Record<string, string> = {};
  for (const a of parsed.data.answers) {
    if (!allowed.has(a.questionId) || !a.text.trim()) continue;
    spoken[a.questionId] = join(spoken[a.questionId] ?? "", a.text);
  }
  const assigned = Object.keys(spoken).length;
  const unassigned = parsed.data.unassigned.trim();
  if (assigned === 0) {
    return {
      answers: current,
      unassigned: unassigned || result.text.trim(),
      note: "AsyncMeet hat in der Aufnahme keine Antwort auf deine Fragen gefunden. Deine bisherigen Antworten bleiben unverändert.",
      assigned,
    };
  }

  const next = { ...current };
  for (const [id, text] of Object.entries(spoken)) next[id] = mode === "replace" ? text : join(current[id] ?? "", text);
  const kept = Object.entries(current).some(([id, text]) => !(id in spoken) && text.trim());
  const note = `AsyncMeet hat deine Aufnahme ${assigned === 1 ? "1 Frage" : `${assigned} Fragen`} zugeordnet.${
    mode === "replace" && kept ? " Die anderen Antworten bleiben unverändert." : ""
  } Prüf jede Karte und korrigier sie bei Bedarf.`;
  return { answers: next, unassigned, note, assigned };
}

/** Appends a spoken supplement to one card. */
export function appendToAnswer(current: Record<string, string>, questionId: string, text: string): Record<string, string> {
  return { ...current, [questionId]: join(current[questionId] ?? "", text) };
}
