import { z } from "zod";

/** A pasted thread or the text of an .eml file, and an optional hint for the reply. */
export const emailDigestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(20, "Füg einen E-Mail-Verlauf mit mindestens 20 Zeichen ein.")
    .max(300_000, "Der Verlauf ist zu lang. Füg nur die letzten Nachrichten ein."),
  intent: z.string().trim().max(300, "Der Hinweis darf höchstens 300 Zeichen haben.").optional(),
});
