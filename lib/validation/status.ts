import { z } from "zod";

/** Settings of the Statusrunde for one team (local time Europe/Berlin). */
export const statusCheckSchema = z.object({
  questions: z
    .array(z.string().trim().min(3, "Jede Frage braucht mindestens 3 Zeichen.").max(300, "Eine Frage darf höchstens 300 Zeichen haben."))
    .min(1, "Mindestens eine Frage.")
    .max(5, "Höchstens 5 Fragen."),
  weekday: z.number().int().min(1).max(7),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Uhrzeit im Format 09:00."),
  durationHours: z.number().int().min(1, "Offen für 1 bis 72 Stunden.").max(72, "Offen für 1 bis 72 Stunden."),
  active: z.boolean(),
  startNow: z.boolean().default(false),
});
export type StatusCheckInput = z.infer<typeof statusCheckSchema>;
