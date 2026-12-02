import { describe, expect, it } from "vitest";
import { groqSystemPrompt } from "@/lib/ai/llm";

describe("groqSystemPrompt", () => {
  it("adds the JSON schema to the system prompt", () => {
    const schema = { type: "object", required: ["summary"], properties: { summary: { type: "array" } } };
    const prompt = groqSystemPrompt("Du fasst zusammen.", schema);
    expect(prompt.startsWith("Du fasst zusammen.")).toBe(true);
    expect(prompt).toContain(JSON.stringify(schema));
  });
});
