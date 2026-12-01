import { describe, expect, it } from "vitest";
import { AI_LIMITS, cacheKey } from "@/lib/ai/budget";

describe("AI budget", () => {
  it("builds the same key for the same input and a different one when a source changes", () => {
    const base = ["knowledge-v2", "hotline", [], [["id1", "Inhalt A"]]];
    expect(cacheKey(base)).toBe(cacheKey(structuredClone(base)));
    expect(cacheKey(base)).toMatch(/^[0-9a-f]{64}$/);
    expect(cacheKey(["knowledge-v2", "hotline", [], [["id1", "Inhalt B"]]])).not.toBe(cacheKey(base));
    expect(cacheKey(["knowledge-v2", "hotline", [{ question: "x", answer: "y" }], [["id1", "Inhalt A"]]])).not.toBe(cacheKey(base));
  });

  it("keeps limits that allow normal use", () => {
    expect(AI_LIMITS.knowledge).toBeGreaterThanOrEqual(5);
    expect(AI_LIMITS.bundle).toBeGreaterThanOrEqual(1);
    expect(AI_LIMITS.proposal).toBeGreaterThanOrEqual(1);
  });
});
