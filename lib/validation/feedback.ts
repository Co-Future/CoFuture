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
});

export const feedbackReplySchema = z.object({
  body: z.string().trim().min(1, "Schreib eine Antwort.").max(4000, "Die Antwort darf höchstens 4.000 Zeichen haben."),
});

export const feedbackStatusSchema = z.object({ status: z.enum(["open", "answered"]) });

export type CreateFeedbackInput = z.input<typeof createFeedbackSchema>;
