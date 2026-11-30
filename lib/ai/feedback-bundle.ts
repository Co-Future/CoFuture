import { z } from "zod";
import { BUNDLE_SYSTEM_PROMPT, buildBundlePrompt, PROMPT_VERSION } from "@/prompts/v1/feedback-bundle";
import { generateStructured } from "./llm";

// Rückkanal (roadmap 9b): similar open questions bundled into topics. Only the texts go to the model.

const bundleSchema = z.object({
  topics: z.array(z.object({ post_id: z.string(), topic: z.string() })).optional(),
  groups: z.array(z.object({ title: z.string(), summary: z.string(), post_ids: z.array(z.string()) })),
});
type ModelBundle = z.infer<typeof bundleSchema>;

const bundleJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["topics", "groups"],
  properties: {
    // Per post first: makes the model compare every post instead of stopping after the biggest topic.
    topics: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["post_id", "topic"],
        properties: { post_id: { type: "string" }, topic: { type: "string" } },
      },
    },
    groups: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "summary", "post_ids"],
        properties: {
          title: { type: "string" },
          summary: { type: "string" },
          post_ids: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
} as const;

export type BundlePost = { threadId: string; kind: "question" | "hint"; body: string };
export type FeedbackGroup = { title: string; summary: string; thread_ids: string[] };

/** At most this many open threads go to the model, newest first. */
export const MAX_BUNDLE_POSTS = 60;

const postKey = (i: number) => `B${i + 1}`;
const stripPostIds = (text: string) =>
  text.replace(/\s*\((?:B\d+(?:\s*[,/und]+\s*)?)+\)/g, "").replace(/\bB\d+\b/g, "").replace(/\s{2,}/g, " ").trim();

/**
 * Belegbar: post ids are mapped back to thread ids, unknown ones dropped. Each thread counts in one
 * group only (the first). A group needs at least two threads and a title, otherwise it is discarded.
 */
export function finalizeBundle(raw: ModelBundle, posts: BundlePost[]): FeedbackGroup[] {
  const byKey = new Map(posts.map((p, i) => [postKey(i), p.threadId]));
  const used = new Set<string>();
  const groups: FeedbackGroup[] = [];
  for (const g of raw.groups) {
    const ids = [
      ...new Set(g.post_ids.map((id) => byKey.get(id.trim().toUpperCase())).filter((id): id is string => id !== undefined)),
    ].filter((id) => !used.has(id));
    const title = stripPostIds(g.title).slice(0, 120);
    if (ids.length < 2 || title.length < 3) continue;
    ids.forEach((id) => used.add(id));
    groups.push({ title, summary: stripPostIds(g.summary).slice(0, 600), thread_ids: ids });
  }
  return groups.sort((a, b) => b.thread_ids.length - a.thread_ids.length);
}

export async function bundleFeedback(posts: BundlePost[]): Promise<{
  groups: FeedbackGroup[];
  provider: string;
  model: string;
  promptVersion: string;
}> {
  const result = await generateStructured({
    system: BUNDLE_SYSTEM_PROMPT,
    user: buildBundlePrompt(posts.map((p, i) => ({ id: postKey(i), kind: p.kind, body: p.body }))),
    jsonSchema: bundleJsonSchema,
    schema: bundleSchema,
    // Someone waits on the page: short thinking (usually 1 to 2 s). The free Gemini tier sometimes
    // queues for a minute; then Groq takes over after 12 s.
    timeoutMs: 12_000,
    thinking: "low",
  });
  return {
    groups: finalizeBundle(result.data, posts),
    provider: result.provider,
    model: result.model,
    promptVersion: PROMPT_VERSION,
  };
}
