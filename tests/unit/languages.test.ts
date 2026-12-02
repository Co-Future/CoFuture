import { describe, expect, it, vi } from "vitest";
import { alignTranslations } from "@/lib/ai/translate";
import { profileSchema } from "@/lib/validation/profile";
import { transcribe } from "@/lib/stt";
import { fakeClient, jsonRequest, type FakeClient } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/db/server", () => ({ createClient: async () => state.client }));
vi.mock("@/lib/ai/budget", () => ({ takeAiQuota: vi.fn(), AiRateLimitError: class extends Error {} }));
const translate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai/translate", async (orig) => ({ ...(await orig<typeof import("@/lib/ai/translate")>()), translateTexts: translate }));

import { POST } from "@/app/api/translate/route";

const setClient = (client: FakeClient) => ((state.client = client), client);

describe("Mehrsprachigkeit", () => {
  it("aligns translations only when the count matches", () => {
    expect(alignTranslations(["a", "b"], ["x", " "])).toEqual(["x", null]);
    expect(alignTranslations(["a", "b"], ["x"])).toEqual([null, null]);
  });

  it("passes the speaker's language to speech-to-text", async () => {
    let seen: string | undefined;
    await transcribe(new Blob(["x"]), "audio/webm", [{ name: "groq", model: "m", run: async (_a, _m, _h, _s, lang) => ((seen = lang), "ok") }], undefined, "tr");
    expect(seen).toBe("tr");
  });

  it("validates the profile", () => {
    expect(profileSchema.safeParse({ displayName: "Mia", language: "en" }).success).toBe(true);
    expect(profileSchema.safeParse({ displayName: "Mia", language: "xx" }).success).toBe(false);
  });

  it("German: nothing goes to the model", async () => {
    translate.mockReset();
    setClient(fakeClient({ tables: { profiles: [{ data: { language: "de" } }] } }));
    const res = await POST(jsonRequest({ texts: ["Hallo"] }));
    expect(await res.json()).toEqual({ language: "de", translations: [null] });
    expect(translate).not.toHaveBeenCalled();
  });

  it("other language: translates in the person's language", async () => {
    translate.mockReset().mockResolvedValue(["Hello"]);
    setClient(fakeClient({ tables: { profiles: [{ data: { language: "en" } }] } }));
    const res = await POST(jsonRequest({ texts: ["Hallo"] }));
    expect(await res.json()).toEqual({ language: "en", translations: ["Hello"] });
    expect(translate).toHaveBeenCalledWith(["Hallo"], "en");
  });
});
