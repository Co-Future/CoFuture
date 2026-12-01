import { z } from "zod";

const optional = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((v) => (v ? v : null));

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Gib einen Namen ein.").max(200, "Der Name darf höchstens 200 Zeichen haben."),
  contactName: optional(200, "Die Ansprechperson darf höchstens 200 Zeichen haben."),
  email: z
    .string()
    .trim()
    .max(320)
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || z.email().safeParse(v).success, "Die E-Mail-Adresse sieht nicht gültig aus."),
  phone: optional(60, "Die Telefonnummer darf höchstens 60 Zeichen haben."),
  notes: optional(4000, "Die Notiz darf höchstens 4.000 Zeichen haben."),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const REQUEST_STATUSES = ["new", "in_progress", "waiting", "done"] as const;
export const REQUEST_URGENCIES = ["low", "normal", "high"] as const;

export const customerRequestSchema = z.object({
  title: z.string().trim().min(1, "Gib einen Titel ein.").max(200, "Der Titel darf höchstens 200 Zeichen haben."),
  body: z.string().trim().max(8000, "Der Text darf höchstens 8.000 Zeichen haben.").default(""),
  category: optional(60, "Die Kategorie darf höchstens 60 Zeichen haben."),
  urgency: z.enum(REQUEST_URGENCIES).default("normal"),
  teamId: z.uuid().nullable().optional(),
});

export const customerRequestUpdateSchema = z
  .object({ status: z.enum(REQUEST_STATUSES).optional(), teamId: z.uuid().nullable().optional() })
  .refine((v) => v.status !== undefined || v.teamId !== undefined, "Nichts zu ändern.");

export const customerEventSchema = z.object({
  kind: z.enum(["note", "email"]).default("note"),
  title: z.string().trim().min(1, "Gib einen Titel ein.").max(300, "Der Titel darf höchstens 300 Zeichen haben."),
  body: z.string().trim().max(8000, "Der Text darf höchstens 8.000 Zeichen haben.").default(""),
});
