import { z } from "zod";

/** Follow-up questions under one AI overview before a new search is needed. */
export const MAX_FOLLOW_UPS = 5;

export const knowledgeSearchSchema = z.object({
  q: z.string().trim().min(2, "Gib mindestens 2 Zeichen ein.").max(200, "Die Suche darf höchstens 200 Zeichen haben."),
  team: z.uuid().optional(),
});

export const knowledgeQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Stell eine Frage mit mindestens 3 Zeichen.")
    .max(300, "Die Frage darf höchstens 300 Zeichen haben."),
  team: z.uuid().optional(),
  /** Follow-up to an earlier search (step 8d): the original search and what was asked and answered so far. */
  followUp: z
    .object({
      context: z.string().trim().min(2).max(200),
      history: z
        .array(z.object({ question: z.string().trim().min(1).max(300), answer: z.string().trim().max(2000) }))
        .max(MAX_FOLLOW_UPS + 1, "Für weitere Fragen starte bitte eine neue Suche."),
    })
    .optional(),
});
