import { z } from "zod";

const MAX_DAYS = 60;

export const createRoundSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Die Frage braucht mindestens 3 Zeichen.")
    .max(500, "Die Frage darf höchstens 500 Zeichen haben."),
  context: z
    .string()
    .trim()
    .max(4000, "Der Kontext darf höchstens 4.000 Zeichen haben.")
    .optional()
    .transform((value) => (value ? value : undefined)),
  deadline: z.iso
    .datetime({ offset: true, message: "Wähle eine Frist." })
    .refine((value) => Date.parse(value) > Date.now() + 60_000, "Die Frist muss in der Zukunft liegen.")
    .refine(
      (value) => Date.parse(value) < Date.now() + MAX_DAYS * 86_400_000,
      `Die Frist darf höchstens ${MAX_DAYS} Tage in der Zukunft liegen.`,
    ),
  /** Follow-up round (also for a short follow-up question): links to the closed origin round. */
  parentRoundId: z.uuid().optional(),
});

export const responseSchema = z.object({
  source: z.enum(["text", "voice"]).default("text"),
  body: z
    .string()
    .trim()
    .min(1, "Schreib eine Antwort.")
    .max(10000, "Die Antwort darf höchstens 10.000 Zeichen haben."),
});

const questionBody = z
  .string()
  .trim()
  .min(3, "Eine Frage braucht mindestens 3 Zeichen.")
  .max(500, "Eine Frage darf höchstens 500 Zeichen haben.");

/** Start an exchange with several questions. No targets: the question goes to everyone in the team. */
export const createExchangeSchema = z.object({
  questions: z
    .array(
      z.object({
        body: questionBody,
        targets: z.array(z.uuid()).max(200).default([]),
        /** The person who starts the exchange answers this question too. */
        asksStarter: z.boolean().default(false),
      }),
    )
    .min(1, "Füg mindestens eine Frage hinzu.")
    .max(50, "Ein Austausch hat höchstens 50 Fragen."),
  context: z
    .string()
    .trim()
    .max(4000, "Der Kontext darf höchstens 4.000 Zeichen haben.")
    .optional()
    .transform((value) => (value ? value : undefined)),
  /** Optional: without a deadline the exchange stays open until someone closes it. */
  deadline: z.iso
    .datetime({ offset: true, message: "Die Frist ist ungültig." })
    .refine((value) => Date.parse(value) > Date.now() + 60_000, "Die Frist muss in der Zukunft liegen.")
    .refine(
      (value) => Date.parse(value) < Date.now() + MAX_DAYS * 86_400_000,
      `Die Frist darf höchstens ${MAX_DAYS} Tage in der Zukunft liegen.`,
    )
    .optional(),
  parentRoundId: z.uuid().optional(),
  /** ADR 014: nobody sees who answered what. Without a value: vote anonymous from 5 eligible voters, otherwise with names. */
  anonymous: z.boolean().optional(),
  /** Also extract processes, use cases, problems and requirements (only with names). */
  analysisMode: z.enum(["standard", "requirements"]).default("standard"),
});

const deadline = z.iso
  .datetime({ offset: true, message: "Die Frist ist ungültig." })
  .refine((value) => Date.parse(value) > Date.now() + 60_000, "Die Frist muss in der Zukunft liegen.")
  .refine(
    (value) => Date.parse(value) < Date.now() + MAX_DAYS * 86_400_000,
    `Die Frist darf höchstens ${MAX_DAYS} Tage in der Zukunft liegen.`,
  )
  .optional();
const targets = z.array(z.uuid()).max(200);
const parentRoundId = z.uuid().optional();

/** Question: one question to selected people, no deadline. */
const createQuestionSchema = z.object({
  form: z.literal("question"),
  questions: z
    .array(z.object({ body: questionBody, targets: targets.min(1, "Wähl mindestens eine Person aus.") }))
    .length(1, "Eine Frage hat genau einen Text."),
  parentRoundId,
});

const option = z.string().trim().min(1, "Füll alle Antworten aus.").max(100, "Eine Antwort darf höchstens 100 Zeichen haben.");
const options = z
  .array(option)
  .min(2, "Gib mindestens zwei Antworten vor.")
  .max(10, "Eine Frage hat höchstens 10 Antworten zur Auswahl.")
  .refine((list) => new Set(list.map((o) => o.toLowerCase())).size === list.length, "Jede Antwort darf nur einmal vorkommen.");

/** Poll: choices, every question goes to the same people. */
const createPollSchema = z.object({
  form: z.literal("poll"),
  questions: z
    .array(
      z.discriminatedUnion("answerType", [
        z.object({ body: questionBody, answerType: z.enum(["yes_no", "scale"]) }),
        z.object({ body: questionBody, answerType: z.enum(["single", "multiple"]), options }),
      ]),
    )
    .min(1, "Füg mindestens eine Frage hinzu.")
    .max(50, "Eine Abfrage hat höchstens 50 Fragen."),
  targets: targets.default([]),
  asksStarter: z.boolean().default(false),
  deadline,
  parentRoundId,
  /** ADR 014: nobody sees who answered what. Without a value: vote anonymous from 5 eligible voters, otherwise with names. */
  anonymous: z.boolean().optional(),
});

/** Vote: the whole team votes on one proposal, the rules are fixed at the start. */
const createVoteSchema = z.object({
  form: z.literal("vote"),
  questions: z.array(z.object({ body: questionBody })).length(1, "Eine Abstimmung hat genau einen Vorschlag."),
  majority: z.enum(["simple", "two_thirds", "unanimous"], "Wähl eine Mehrheitsregel."),
  quorumPercent: z
    .number("Gib eine Mindestbeteiligung an.")
    .int("Gib eine ganze Zahl an.")
    .min(1, "Die Mindestbeteiligung liegt zwischen 1 und 100 %.")
    .max(100, "Die Mindestbeteiligung liegt zwischen 1 und 100 %."),
  deadline,
  parentRoundId,
  /** ADR 014: nobody sees who answered what. Without a value: vote anonymous from 5 eligible voters, otherwise with names. */
  anonymous: z.boolean().optional(),
});

/** Start a round of any form (ADR 014). Without a form it is an exchange, as before. */
export const createAnyRoundSchema = z.preprocess(
  (value) => (value && typeof value === "object" && !("form" in value) ? { ...value, form: "exchange" } : value),
  z.discriminatedUnion("form", [
    createExchangeSchema.extend({ form: z.literal("exchange") }),
    createQuestionSchema,
    createPollSchema,
    createVoteSchema,
  ]),
);

/** Your answers, one per question: text, or the positions of the chosen options. Empty removes the answer. */
export const saveAnswersSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.uuid(),
        body: z.string().trim().max(10000, "Eine Antwort darf höchstens 10.000 Zeichen haben.").default(""),
        choice: z.array(z.int().min(0).max(9)).max(10).optional(),
        comment: z.string().trim().max(2000, "Ein Kommentar darf höchstens 2.000 Zeichen haben.").optional(),
      }),
    )
    .max(50),
  source: z.enum(["text", "voice"]).default("text"),
});

export const clarificationSchema = z.object({
  body: z.string().trim().min(3, "Schreib eine Rückfrage mit mindestens 3 Zeichen.").max(2000, "Die Rückfrage darf höchstens 2.000 Zeichen haben."),
  questionId: z.uuid().optional(),
});

export const clarificationAnswerSchema = z.object({
  answer: z.string().trim().min(1, "Schreib eine Antwort.").max(4000, "Die Antwort darf höchstens 4.000 Zeichen haben."),
});

export const closeRoundSchema = z.object({ status: z.literal("closed") });

export type CreateAnyRoundInput = z.output<typeof createAnyRoundSchema>;
