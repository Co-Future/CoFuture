import { describe, expect, it } from "vitest";
import { signUp } from "./helpers";

describe("languages", () => {
  it("everyone sets their own language; the translation cache stays closed", async () => {
    const [a, b] = await Promise.all([signUp("lang-a"), signUp("lang-b")]);
    expect((await a.client.from("profiles").update({ language: "en" }).eq("id", a.userId)).error).toBeNull();
    expect((await a.client.from("profiles").select("language").eq("id", a.userId).single()).data?.language).toBe("en");
    expect((await a.client.from("profiles").update({ language: "xx" }).eq("id", a.userId)).error).not.toBeNull();
    await a.client.from("profiles").update({ language: "fr" }).eq("id", b.userId);
    expect((await b.client.from("profiles").select("language").eq("id", b.userId).single()).data?.language).toBe("de");
    expect((await a.client.from("text_translations").select("text")).error).not.toBeNull();
  });
});
