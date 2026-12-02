import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** Slack rejects nothing older; we do the same to block replays. */
export const MAX_SKEW_SECONDS = 5 * 60;

/**
 * Verifies the X-Slack-Signature header: v0=HMAC-SHA256(secret, "v0:{timestamp}:{raw body}").
 * The raw body must be the exact bytes Slack sent, so read it with request.text() before parsing.
 */
export function verifySlackSignature(input: {
  rawBody: string;
  timestamp: string | null;
  signature: string | null;
  secret: string;
  now?: number;
}): boolean {
  const { rawBody, timestamp, signature, secret } = input;
  if (!timestamp || !signature || !/^\d+$/.test(timestamp)) return false;
  const now = Math.floor((input.now ?? Date.now()) / 1000);
  if (Math.abs(now - Number(timestamp)) > MAX_SKEW_SECONDS) return false;
  const expected = `v0=${createHmac("sha256", secret).update(`v0:${timestamp}:${rawBody}`).digest("hex")}`;
  return expected.length === signature.length && timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

/** Signature for tests and local tools: same algorithm as Slack. */
export function signSlackBody(rawBody: string, secret: string, timestamp: number) {
  return `v0=${createHmac("sha256", secret).update(`v0:${timestamp}:${rawBody}`).digest("hex")}`;
}

/** Salted, so the stored hash cannot be matched against Slack user ids without the secret. */
export function slackAuthorHash(userId: string, secret: string) {
  return createHmac("sha256", secret).update(`author:${userId}`).digest("hex").slice(0, 32);
}

const messageEvent = z.object({
  type: z.literal("message"),
  channel: z.string(),
  user: z.string().optional(),
  bot_id: z.string().optional(),
  subtype: z.string().optional(),
  text: z.string().optional(),
  ts: z.string(),
});

const envelope = z.discriminatedUnion("type", [
  z.object({ type: z.literal("url_verification"), challenge: z.string() }),
  z.object({ type: z.literal("event_callback"), team_id: z.string(), event: z.unknown() }),
]);

export type SlackMessage = { workspaceId: string; channelId: string; userId: string; text: string; ts: string; postedAt: Date };
export type SlackParsed =
  | { kind: "challenge"; challenge: string }
  | { kind: "message"; message: SlackMessage }
  | { kind: "ignored" };

/**
 * Only plain messages from people count. Bots, edits, joins and deletions are ignored, so CoFuture never
 * reacts to its own or other bots' posts. Exported for unit tests.
 */
export function parseSlackPayload(payload: unknown): SlackParsed {
  const env = envelope.safeParse(payload);
  if (!env.success) return { kind: "ignored" };
  if (env.data.type === "url_verification") return { kind: "challenge", challenge: env.data.challenge };
  const event = messageEvent.safeParse(env.data.event);
  if (!event.success) return { kind: "ignored" };
  const { channel, user, bot_id, subtype, text, ts } = event.data;
  if (subtype || bot_id || !user || !text?.trim() || !/^\d+\.\d+$/.test(ts)) return { kind: "ignored" };
  return {
    kind: "message",
    message: {
      workspaceId: env.data.team_id,
      channelId: channel,
      userId: user,
      text: cleanSlackText(text).slice(0, 4000),
      ts,
      postedAt: new Date(Number(ts.split(".")[0]) * 1000),
    },
  };
}

/**
 * Slack markup to plain text without personal data: mentions become "@jemand", links keep their label,
 * e-mail addresses and phone numbers are masked before anything is stored or sent to the AI.
 */
export function cleanSlackText(text: string) {
  return text
    .replace(/<@[A-Z0-9]+(?:\|[^>]*)?>/g, "@jemand")
    .replace(/<!(?:here|channel|everyone)>/g, "@alle")
    .replace(/<#[A-Z0-9]+\|([^>]*)>/g, "#$1")
    .replace(/<mailto:[^|>]+\|[^>]*>/g, "[E-Mail]")
    .replace(/<(https?:\/\/[^|>]+)\|([^>]*)>/g, "$2")
    .replace(/<(https?:\/\/[^>]+)>/g, "$1")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[E-Mail]")
    .replace(/(?:\+|\b0)\d[\d /-]{6,}\d/g, "[Telefon]")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

/** Link that opens the message in Slack (works without knowing the workspace domain). */
export function slackMessageLink(workspaceId: string, channelId: string, ts: string) {
  return `https://slack.com/app_redirect?team=${workspaceId}&channel=${channelId}&message_ts=${ts}`;
}
