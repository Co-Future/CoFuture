import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DecisionPath } from "@/components/decisions/decision-path";
import { ChoiceResults, VoteVerdict } from "@/components/rounds/choice-results";
import { parseForm, participationText, statusLabel, voteOutcome, type VoteNumbers } from "@/lib/rounds/forms";
import { createAnyRoundSchema, saveAnswersSchema } from "@/lib/validation/round";
import { argsOf, fakeClient, jsonRequest, OTHER_USER, params, queriesOn, ROUND, TEAM, type FakeClient } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/db/server", () => ({ createClient: async () => state.client }));

import { PUT as putAnswers } from "@/app/api/rounds/[roundId]/answers/route";
import { POST as startRound } from "@/app/api/teams/[teamId]/rounds/route";

const setClient = (client: FakeClient) => ((state.client = client), client);
const vote = (patch: Partial<VoteNumbers> = {}): VoteNumbers => ({
  yes: 6, no: 1, abstain: 1, asked: 10, majority: "two_thirds", quorumPercent: 50, ...patch,
});
/** Visible text without tags, so tests read like the page. */
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("voteOutcome (ADR 014)", () => {
  it("counts abstentions for the quorum, not for the majority", () => {
    expect(voteOutcome(vote())).toMatchObject({ answered: 8, decisive: 7, quorumNeeded: 5, accepted: true });
    expect(voteOutcome(vote({ yes: 1, no: 0, abstain: 4 }))).toMatchObject({ quorumMet: true, accepted: true });
  });

  it.each([
    ["tie", { yes: 4, no: 4, abstain: 0, majority: "simple" }, false],
    ["exactly two thirds", { yes: 4, no: 2, abstain: 0 }, true],
    ["just below two thirds", { yes: 5, no: 3, abstain: 0 }, false],
    ["only abstentions", { yes: 0, no: 0, abstain: 8 }, false],
    ["unanimous with abstentions", { yes: 1, no: 0, abstain: 7, majority: "unanimous" }, true],
    ["unanimous with one no", { yes: 7, no: 1, abstain: 0, majority: "unanimous" }, false],
    ["quorum missed", { yes: 4, no: 0, abstain: 0 }, false],
    ["nobody was asked", { yes: 0, no: 0, abstain: 0, asked: 0 }, false],
  ] as const)("%s", (_name, patch, accepted) => {
    expect(voteOutcome(vote(patch)).accepted).toBe(accepted);
  });
});

describe("labels", () => {
  it("shows the status that fits the form", () => {
    expect(statusLabel("closed", "question")).toBe("Geklärt");
    expect(statusLabel("closed", "vote", true)).toBe("Angenommen");
    expect(statusLabel("closed", "vote", false)).toBe("Nicht angenommen");
    expect(statusLabel("closed", "exchange")).toBe("Geschlossen");
  });

  it("never invents the number of people asked for older rounds", () => {
    expect(participationText(8, 10)).toBe("8 von 10 haben mitgemacht");
    expect(participationText(1, null)).toBe("1 Person hat geantwortet");
  });

  it("accepts only known forms from the address", () => {
    expect(parseForm("vote")).toBe("vote");
    expect(parseForm("toString")).toBeNull();
    expect(parseForm(["vote"])).toBeNull();
  });
});

describe("createAnyRoundSchema", () => {
  const ok = (value: unknown) => createAnyRoundSchema.safeParse(value).success;

  it("treats a request without a form as an exchange", () => {
    expect(createAnyRoundSchema.parse({ questions: [{ body: "Wie läuft es?" }] }).form).toBe("exchange");
  });

  it("a question needs exactly one text and at least one person", () => {
    expect(ok({ form: "question", questions: [{ body: "Wann fertig?", targets: [OTHER_USER] }] })).toBe(true);
    expect(ok({ form: "question", questions: [{ body: "Wann fertig?", targets: [] }] })).toBe(false);
  });

  it("a poll needs 2 to 10 different options", () => {
    const poll = (options: string[]) => ({ form: "poll", questions: [{ body: "Welcher Tag?", answerType: "single", options }] });
    expect(ok(poll(["Montag", "Dienstag"]))).toBe(true);
    expect(ok(poll(["Montag"]))).toBe(false);
    expect(ok(poll(["Montag", " montag "]))).toBe(false);
    expect(ok({ form: "poll", questions: [{ body: "Passt das?", answerType: "text" }] })).toBe(false);
  });

  it("a vote needs a rule and a quorum between 1 and 100", () => {
    const v = (patch: object) => ({ form: "vote", questions: [{ body: "Zwei Bürotage." }], majority: "simple", quorumPercent: 50, ...patch });
    expect(ok(v({}))).toBe(true);
    expect(ok(v({ quorumPercent: 0 }))).toBe(false);
    expect(ok(v({ majority: undefined }))).toBe(false);
  });
});

describe("routes", () => {
  const start = (body: unknown) => startRound(jsonRequest(body), params({ teamId: TEAM }));

  it("starts a poll with the same people for every question", async () => {
    const client = setClient(fakeClient({ rpc: { create_round: [{ data: ROUND }] } }));
    const res = await start({
      form: "poll",
      questions: [
        { body: "Passt das?", answerType: "yes_no" },
        { body: "Welcher Tag?", answerType: "single", options: ["Mo", "Di"] },
      ],
      targets: [OTHER_USER],
    });
    expect(res.status).toBe(201);
    expect(argsOf(client, "rpc:create_round", "rpc")![0]).toMatchObject({
      p_form: "poll",
      p_questions: [
        { body: "Passt das?", answer_type: "yes_no", targets: [OTHER_USER], asks_starter: false },
        { body: "Welcher Tag?", answer_type: "single", options: ["Mo", "Di"], targets: [OTHER_USER], asks_starter: false },
      ],
    });
  });

  it("a vote never sends people along, the database asks the whole team", async () => {
    const client = setClient(fakeClient({ rpc: { create_round: [{ data: ROUND }] } }));
    await start({ form: "vote", questions: [{ body: "Zwei Bürotage.", targets: [OTHER_USER] }], majority: "unanimous", quorumPercent: 60 });
    expect(argsOf(client, "rpc:create_round", "rpc")![0]).toMatchObject({
      p_questions: [{ body: "Zwei Bürotage." }],
      p_majority: "unanimous",
      p_quorum_percent: 60,
    });
  });

  it("passes the choice anonymous or with names, never for a question", async () => {
    const client = setClient(fakeClient({ rpc: { create_round: [{ data: ROUND }, { data: ROUND }, { data: ROUND }] } }));
    await start({ form: "vote", questions: [{ body: "Zwei Bürotage." }], majority: "simple", quorumPercent: 50, anonymous: false });
    await start({ questions: [{ body: "Wie läuft es?" }], anonymous: true });
    await start({ form: "question", questions: [{ body: "Wann?", targets: [OTHER_USER] }], anonymous: true });
    const sent = queriesOn(client, "rpc:create_round").map(
      (q) => (q.calls.find((c) => c.method === "rpc")!.args[0] as { p_anonymous?: boolean }).p_anonymous,
    );
    expect(sent).toEqual([false, true, undefined]);
  });

  it.each([
    ["invalid_options", 400],
    ["invalid_vote_rules", 400],
    ["parent_open", 409],
    ["too_few_for_anonymous", 400],
    ["anonymous_same_people", 400],
  ])("maps %s to %i", async (hint, status) => {
    setClient(fakeClient({ rpc: { create_round: [{ error: { hint } }] } }));
    expect((await start({ questions: [{ body: "Wie läuft es?" }] })).status).toBe(status);
  });

  it("sends choices and comments instead of text", async () => {
    const questionId = "88888888-8888-4888-8888-888888888888";
    const client = setClient(fakeClient({ rpc: { save_answers: [{ data: "A01" }] } }));
    await putAnswers(
      jsonRequest({ answers: [{ questionId, choice: [1], comment: " passt " }] }, { method: "PUT" }),
      params({ roundId: ROUND }),
    );
    expect(argsOf(client, "rpc:save_answers", "rpc")![0]).toMatchObject({
      p_answers: [{ question_id: questionId, choice: [1], comment: "passt" }],
    });
    expect(saveAnswersSchema.safeParse({ answers: [{ questionId, choice: [-1] }] }).success).toBe(false);
  });
});

describe("results and decision path", () => {
  const decision = {
    path: "vote" as const, asked_count: 10, answered_count: 8, votes_yes: 6, votes_no: 1, votes_abstain: 1,
    majority: "two_thirds" as const, quorum_percent: 50, is_anonymous: false as boolean | null,
  };
  const path = (patch: object, decidedBy: string | null = "Lisa") =>
    text(renderToStaticMarkup(createElement(DecisionPath, { decision: { ...decision, ...patch }, decidedBy, steps: [] })));

  it("shows how the team decided", () => {
    const html = path({});
    expect(html).toContain("Abstimmung, mit Namen. Das Team hat entschieden.");
    expect(path({ is_anonymous: true })).toContain("Abstimmung, anonym.");
    expect(html).toContain("8 von 10 (80 %), mindestens 5 nötig");
    expect(html).toContain("6 Ja · 1 Nein · 1 Enthaltung");
    expect(html).toContain("6 von 7 Ja- und Nein-Stimmen sind Ja (86 %)");
  });

  it("makes clear when one person decided", () => {
    const html = path({ path: "exchange", majority: null, quorum_percent: null });
    expect(html).toContain("Entschieden von Lisa nach einem Austausch mit Namen. Das Team hat nicht abgestimmt.");
    expect(html).toContain("8 von 10 haben mitgemacht");
    expect(path({ path: "poll", majority: null, quorum_percent: null, is_anonymous: true })).toContain("nach einer anonymen Abfrage.");
  });

  it("says when the path of an older decision was not recorded", () => {
    const html = path({ path: null, asked_count: null, answered_count: null });
    expect(html).toContain("nicht erfasst");
    expect(html).not.toContain("von 10");
  });

  it("an anonymous result shows no names next to the options", () => {
    const results = text(
      renderToStaticMarkup(
        createElement(ChoiceResults, {
          options: ["Ja", "Nein"], counts: [4, 1], answered: 5, multiple: false, unit: "Antworten", anonymous: true,
          answers: [{ key: "A03", name: "Antwort A03", choice: [0], comment: "Gern." }],
        }),
      ),
    );
    expect(results).toContain("4 von 5 Antworten");
    expect(results).toContain("Antwort A03: Gern.");
    expect(results.match(/Antwort A03/g)).toHaveLength(1);
  });

  it("explains a rejected vote and counts poll answers", () => {
    const verdict = text(renderToStaticMarkup(createElement(VoteVerdict, { accepted: false, numbers: vote({ yes: 4, no: 0, abstain: 0 }) })));
    expect(verdict).toContain("Nicht angenommen");
    expect(verdict).toContain("Beteiligung nicht erreicht:");
    const results = text(
      renderToStaticMarkup(
        createElement(ChoiceResults, {
          options: ["Montag", "Dienstag"], counts: [2, 6], answered: 8, multiple: false, unit: "Antworten",
          answers: [{ key: "A01", name: "Tom", choice: [1], comment: "Passt mir." }],
        }),
      ),
    );
    expect(results).toContain("6 von 8 Antworten · 75 %");
    expect(results).toContain("Tom: Passt mir.");
  });
});
