import { z } from "zod";

export const MOOD_CADENCES = ["weekly", "biweekly", "monthly"] as const;

/** Settings of the Stimmungsbild for one team. A mood check closes before the next one starts. */
export const moodCheckSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(3, "Die Frage braucht mindestens 3 Zeichen.")
      .max(200, "Die Frage darf höchstens 200 Zeichen haben."),
    cadence: z.enum(MOOD_CADENCES, "Wähl, wie oft das Stimmungsbild kommt."),
    durationDays: z.number().int().min(1, "Offen für 1 bis 7 Tage.").max(7, "Offen für 1 bis 7 Tage."),
    active: z.boolean(),
  })
  .refine((v) => v.cadence !== "weekly" || v.durationDays <= 6, {
    message: "Bei wöchentlichem Rhythmus bleibt das Stimmungsbild höchstens 6 Tage offen.",
    path: ["durationDays"],
  });
export type MoodCheckInput = z.infer<typeof moodCheckSchema>;
