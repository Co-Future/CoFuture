import { z } from "zod";

const slackId = (label: string) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{5,20}$/, `${label} besteht aus Großbuchstaben und Ziffern, zum Beispiel aus dem Kanal-Link.`);

/** POST /api/teams/{teamId}/chat-channels */
export const chatChannelSchema = z.object({
  workspaceId: slackId("Die Workspace-ID"),
  channelId: slackId("Die Kanal-ID"),
  name: z.string().trim().min(1, "Gib dem Kanal einen Namen.").max(80, "Der Name darf höchstens 80 Zeichen haben."),
});

/** PATCH /api/chat-channels/{id} */
export const chatChannelActiveSchema = z.object({ active: z.boolean() });

/** POST /api/chat-findings/{id} */
export const chatFindingReviewSchema = z.object({ status: z.enum(["confirmed", "dismissed"]) });

/** "https://app.slack.com/client/T0123ABCD/C0456EFGH" → both ids. Also works with the ids alone. */
export function parseSlackChannelLink(input: string): { workspaceId: string; channelId: string } | null {
  const match = /\b(T[A-Z0-9]{4,19})\/(C[A-Z0-9]{4,19}|G[A-Z0-9]{4,19})\b/i.exec(input.trim());
  return match ? { workspaceId: match[1].toUpperCase(), channelId: match[2].toUpperCase() } : null;
}
