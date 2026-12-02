import { z } from "zod";

/** Public request form. `website` is a honeypot: people never see or fill it. */
export const publicRequestSchema = z.object({
  name: z.string().trim().min(1, "Gib deinen Namen ein.").max(200, "Der Name darf höchstens 200 Zeichen haben."),
  company: z.string().trim().max(200, "Die Firma darf höchstens 200 Zeichen haben.").optional().default(""),
  email: z.email("Die E-Mail-Adresse sieht nicht gültig aus.").max(320),
  phone: z.string().trim().max(60, "Die Telefonnummer darf höchstens 60 Zeichen haben.").optional().default(""),
  category: z.string().trim().max(40).optional().default(""),
  message: z.string().trim().min(10, "Schreib bitte mindestens 10 Zeichen.").max(5000, "Die Nachricht darf höchstens 5.000 Zeichen haben."),
  website: z.string().max(500).optional().default(""),
  consent: z.literal(true, "Bitte stimm der Verarbeitung deiner Angaben zu."),
});
export type PublicRequestInput = z.infer<typeof publicRequestSchema>;

export const webFormSchema = z.object({
  active: z.boolean(),
  defaultTeamId: z.uuid().nullable(),
  intro: z.string().trim().max(600, "Der Einleitungstext darf höchstens 600 Zeichen haben.").default(""),
  categories: z
    .array(z.string().trim().min(1).max(40, "Eine Kategorie darf höchstens 40 Zeichen haben."))
    .min(1, "Mindestens eine Kategorie.")
    .max(8, "Höchstens 8 Kategorien."),
  newToken: z.boolean().default(false),
});
