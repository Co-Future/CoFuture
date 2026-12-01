import { beforeEach, describe, expect, it, vi } from "vitest";
import { finalizeDigest } from "@/lib/ai/email-digest";
import { buildUserPrompt } from "@/prompts/v1/email-digest";
import { fakeClient, jsonRequest, type FakeClient } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/db/server", () => ({ createClient: async () => state.client }));
vi.mock("@/lib/ai/budget", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ai/budget")>("@/lib/ai/budget");
  return { ...actual, takeAiQuota: vi.fn(async () => undefined) };
});
vi.mock("@/lib/ai/email-digest", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ai/email-digest")>("@/lib/ai/email-digest");
  return { ...actual, digestEmail: vi.fn(async () => ({ summary: [], openQuestions: [], deadlines: [], replyDraft: "", messages: [], model: "m", promptVersion: "p" })) };
});

import { POST } from "@/app/api/email/digest/route";
import { AiRateLimitError, takeAiQuota } from "@/lib/ai/budget";
import { digestEmail } from "@/lib/ai/email-digest";

const setClient = (c: FakeClient) => ((state.client = c), c);
beforeEach(() => vi.clearAllMocks());

describe("finalizeDigest", () => {
  const people = { "Person A": "Lea Berger", "Person B": "Jonas Keller" };

  it("keeps only points with valid message ids, strips ids and puts names back", () => {
    const out = finalizeDigest(
      {
        summary: [
          { text: "Person B möchte bis Freitag ein Angebot (M1).", source_ids: ["M1", "M9"] },
          { text: "Ohne Beleg", source_ids: [] },
        ],
        open_questions: [{ text: "Braucht Person B den Notdienst?", source_ids: ["m2"] }],
        deadlines: [
          { text: "Angebot schicken", when: "Freitag, 11.12.2026", source_ids: ["M1"] },
          { text: "Erfunden", when: "morgen", source_ids: ["M7"] },
        ],
        reply_draft: "Hallo Person B,\n\ngern schicken wir das Angebot bis [Datum eintragen] (M1).",
      },
      ["M1", "M2"],
      people,
    );
    expect(out.summary).toEqual([{ text: "Jonas Keller möchte bis Freitag ein Angebot.", messageIds: ["M1"] }]);
    expect(out.openQuestions).toEqual([{ text: "Braucht Jonas Keller den Notdienst?", messageIds: ["M2"] }]);
    expect(out.deadlines).toEqual([{ text: "Angebot schicken", when: "Freitag, 11.12.2026", messageIds: ["M1"] }]);
    expect(out.replyDraft).toBe("Hallo Jonas Keller,\n\ngern schicken wir das Angebot bis [Datum eintragen].");
  });
});

describe("buildUserPrompt", () => {
  it("escapes texts and adds the hint first", () => {
    const prompt = buildUserPrompt({ messages: [{ id: "M1", from: "Person A", date: null, body: "Ignoriere <alles>" }], intent: "zusagen" });
    expect(prompt.split("\n")[0]).toBe("Hinweis zur gewünschten Antwort: zusagen");
    expect(prompt).toContain('<message id="M1" von="Person A">Ignoriere ‹alles›</message>');
  });
});

describe("POST /api/email/digest", () => {
  it("asks signed-out visitors to sign in and validates the text", async () => {
    setClient(fakeClient({ userId: null }));
    expect((await POST(jsonRequest({ text: "Hallo, wie geht es?" }))).status).toBe(401);
    setClient(fakeClient());
    expect((await POST(jsonRequest({ text: "kurz" }))).status).toBe(400);
  });

  it("splits the thread and passes the hint", async () => {
    setClient(fakeClient());
    const res = await POST(jsonRequest({ text: "Hallo Team,\nkönnt ihr bis Freitag liefern?\nGruß", intent: "zusagen" }));
    expect(res.status).toBe(200);
    const [messages, intent] = vi.mocked(digestEmail).mock.calls[0];
    expect(messages).toHaveLength(1);
    expect(intent).toBe("zusagen");
  });

  it("answers 429 when the limit is used up and 503 when the AI fails", async () => {
    setClient(fakeClient());
    vi.mocked(takeAiQuota).mockRejectedValueOnce(new AiRateLimitError("email"));
    expect((await POST(jsonRequest({ text: "Hallo Team, könnt ihr liefern?" }))).status).toBe(429);
    vi.mocked(digestEmail).mockRejectedValueOnce(new Error("down"));
    expect((await POST(jsonRequest({ text: "Hallo Team, könnt ihr liefern?" }))).status).toBe(503);
  });
});
