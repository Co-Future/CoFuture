import { describe, expect, it, vi } from "vitest";
import { finalizeTriage } from "@/lib/ai/web-request";
import { publicRequestSchema } from "@/lib/validation/web-request";
import { fakeClient, jsonRequest, params, queriesOn } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/db/anon", () => ({ createAnonClient: () => state.client }));
vi.mock("@/lib/ai/web-request", async (orig) => ({ ...(await orig<typeof import("@/lib/ai/web-request")>()), triageWebRequest: vi.fn() }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }));

import { POST } from "@/app/api/public/requests/[token]/route";

const TOKEN = "a".repeat(24);
const valid = {
  name: "Jana Keller",
  email: "jana@nordlicht.example",
  message: "Wir brauchen ein Angebot für 20 Lizenzen.",
  website: "",
  consent: true,
};
const post = (body: unknown) => POST(jsonRequest(body), params({ token: TOKEN }));

describe("Webseiten-Anfragen", () => {
  it("keeps only allowed categories and puts the name back", () => {
    expect(finalizeTriage({ category: "angebot", urgency: "high", summary: "Person A braucht ein Angebot." }, ["Angebot", "Support"], { "Person A": "Jana Keller" })).toEqual({
      category: "Angebot",
      urgency: "high",
      summary: "Jana Keller braucht ein Angebot.",
    });
    expect(finalizeTriage({ category: "Werbung", urgency: "low", summary: "" }, ["Angebot"], {}).category).toBeNull();
  });

  it("needs consent and a real message", () => {
    expect(publicRequestSchema.safeParse(valid).success).toBe(true);
    expect(publicRequestSchema.safeParse({ ...valid, consent: false }).success).toBe(false);
    expect(publicRequestSchema.safeParse({ ...valid, message: "Hallo" }).success).toBe(false);
  });

  it("a filled honeypot looks like success and stores nothing", async () => {
    const client = fakeClient({ rpc: { submit_web_request: [{ data: "id" }] } });
    state.client = client;
    const res = await post({ ...valid, website: "http://spam.example" });
    expect(res.status).toBe(201);
    expect(queriesOn(client, "rpc:submit_web_request")).toHaveLength(0);
  });

  it("maps the rate limit to 429", async () => {
    state.client = fakeClient({ rpc: { submit_web_request: [{ error: { hint: "rate_limited" } }] } });
    expect((await post(valid)).status).toBe(429);
  });
});
