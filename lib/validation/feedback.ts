import { z } from "zod";

/** Rückkanal (step 9a): a question or hint to the team, replies, status. */
export const feedbackKinds = ["question", "hint"] as const;
export type FeedbackKind = (typeof feedbackKinds)[number];

export const createFeedbackSchema = z.object({
  body: z
    .string()
    .trim()
    .min(3, "Schreib mindestens 3 Zeichen.")
    .max(2000, "Der Beitrag darf höchstens 2.000 Zeichen haben."),
  kind: z.enum(feedbackKinds).default("question"),
  anonymous: z.boolean().default(false),
  /** The briefing this question refers to (9b). */
  briefingId: z.uuid().optional(),
});

export const feedbackReplySchema = z.object({
  body: z.string().trim().min(1, "Schreib eine Antwort.").max(4000, "Die Antwort darf höchstens 4.000 Zeichen haben."),
});

export const feedbackStatusSchema = z.object({ status: z.enum(["open", "answered"]) });

export const createBriefingSchema = z.object({
  title: z.string().trim().min(3, "Gib dem Briefing einen Titel mit mindestens 3 Zeichen.").max(200, "Der Titel darf höchstens 200 Zeichen haben."),
  body: z.string().trim().min(3, "Schreib mindestens 3 Zeichen.").max(8000, "Das Briefing darf höchstens 8.000 Zeichen haben."),
});

export type CreateFeedbackInput = z.input<typeof createFeedbackSchema>;
