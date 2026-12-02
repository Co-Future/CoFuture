import { after } from "next/server";
import { apiError } from "@/lib/api/respond";
import { createAdminClient } from "@/lib/db/admin";
import { serverEnv } from "@/lib/env";
import { parseSlackPayload, slackAuthorHash, verifySlackSignature } from "@/lib/integrations/slack";
import { CHAT_BATCH_MS, structureChatChannel } from "@/lib/jobs/chat";

export const maxDuration = 60;

/**
 * POST /api/integrations/slack/events — Slack Events API (ADR 015).
 * Checks the signature, answers the URL check, and stores plain messages from approved channels only.
 * Everything else gets 200 without effect, so Slack does not retry. Nothing is ever posted back.
 */
export async function POST(request: Request) {
  const secret = serverEnv().SLACK_SIGNING_SECRET;
  if (!secret) return apiError(503, "not_configured", "Die Slack-Anbindung ist nicht eingerichtet.");

  // Slack retries after 3 s; the first delivery is enough.
  if (request.headers.get("x-slack-retry-num")) return new Response(null, { status: 200 });

  const rawBody = await request.text();
  const valid = verifySlackSignature({
    rawBody,
    timestamp: request.headers.get("x-slack-request-timestamp"),
    signature: request.headers.get("x-slack-signature"),
    secret,
  });
  if (!valid) return apiError(401, "invalid_signature", "Die Signatur stimmt nicht.");

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return apiError(400, "invalid_json", "Kein gültiges JSON.");
  }
  const parsed = parseSlackPayload(payload);
  if (parsed.kind === "challenge") return Response.json({ challenge: parsed.challenge });
  if (parsed.kind === "ignored") return new Response(null, { status: 200 });

  const { message } = parsed;
  const admin = createAdminClient();
  const { data: channel } = await admin
    .from("chat_channels")
    .select("id, processed_at")
    .eq("provider", "slack")
    .eq("workspace_id", message.workspaceId)
    .eq("channel_id", message.channelId)
    .eq("active", true)
    .maybeSingle();
  // Not approved or paused: the message is not stored at all.
  if (!channel) return new Response(null, { status: 200 });

  const { data: label } = await admin.rpc("chat_author_label", {
    p_channel_id: channel.id,
    p_author_hash: slackAuthorHash(message.userId, secret),
  });
  const { error } = await admin.from("chat_messages").upsert(
    {
      channel_id: channel.id,
      external_ts: message.ts,
      author_label: label ?? "Person",
      body: message.text,
      posted_at: message.postedAt.toISOString(),
    },
    { onConflict: "channel_id,external_ts", ignoreDuplicates: true },
  );
  if (error) {
    console.error("slack message not stored", { channelId: channel.id, error: error.message });
    return apiError(500, "store_failed", "Die Nachricht konnte nicht gespeichert werden.");
  }

  // Structure right away unless the channel was processed in the last two minutes (then the worker or the
  // next message picks it up), so a burst of messages costs one model call.
  const lastRun = channel.processed_at ? Date.parse(channel.processed_at) : 0;
  if (Date.now() - lastRun > CHAT_BATCH_MS) {
    after(() =>
      structureChatChannel(admin, channel.id).catch((e) => console.error("chat structuring failed", { channelId: channel.id, error: String(e).slice(0, 300) })),
    );
  }
  return new Response(null, { status: 200 });
}
