import { extractChatFindings } from "@/lib/ai/chat-findings";
import { createAdminClient } from "@/lib/db/admin";

type Admin = ReturnType<typeof createAdminClient>;

/** New messages are collected for this long before AsyncMeet structures them, so a thread arrives in one piece. */
export const CHAT_BATCH_MS = 2 * 60_000;

export type ChatRun = { channels: number; messages: number; findings: number; failed: number };

/**
 * Structures all unprocessed messages of one channel: claims them (processed_at), asks the model, stores the
 * findings as proposals. On failure the messages are released again, so the next run retries them.
 */
export async function structureChatChannel(admin: Admin, channelId: string): Promise<{ messages: number; findings: number }> {
  const { data: channel } = await admin.from("chat_channels").select("id, name, active").eq("id", channelId).maybeSingle();
  if (!channel?.active) return { messages: 0, findings: 0 };

  const now = new Date().toISOString();
  const { data: claimed } = await admin
    .from("chat_messages")
    .update({ processed_at: now })
    .eq("channel_id", channelId)
    .is("processed_at", null)
    .select("id, external_ts, author_label, body, posted_at");
  const messages = (claimed ?? []).sort((a, b) => a.posted_at.localeCompare(b.posted_at));
  if (messages.length === 0) return { messages: 0, findings: 0 };

  try {
    const input = messages.map((m, i) => ({ id: `N${i + 1}`, author: m.author_label, text: m.body, ts: m.external_ts }));
    const { findings, model, promptVersion } = await extractChatFindings({ channel: channel.name, messages: input });
    const tsById = new Map(input.map((m) => [m.id, m.ts]));
    if (findings.length > 0) {
      const { error } = await admin.from("chat_findings").insert(
        findings.map((f) => ({
          channel_id: channelId,
          kind: f.kind,
          body: f.text,
          owner: f.owner,
          due: f.due,
          literal: f.literal,
          source_ts: f.messageIds.map((id) => tsById.get(id)!),
          model,
          prompt_version: promptVersion,
        })),
      );
      if (error) throw error;
    }
    await admin.from("chat_channels").update({ processed_at: now }).eq("id", channelId);
    return { messages: messages.length, findings: findings.length };
  } catch (error) {
    await admin
      .from("chat_messages")
      .update({ processed_at: null })
      .in(
        "id",
        messages.map((m) => m.id),
      );
    throw error;
  }
}

/** Worker: every channel whose oldest waiting message is older than CHAT_BATCH_MS. */
export async function runChatJobs(options: { limit?: number } = {}): Promise<ChatRun> {
  const admin = createAdminClient();
  const before = new Date(Date.now() - CHAT_BATCH_MS).toISOString();
  const { data } = await admin.from("chat_messages").select("channel_id").is("processed_at", null).lt("received_at", before).limit(500);
  const channels = [...new Set((data ?? []).map((m) => m.channel_id))].slice(0, options.limit ?? 5);
  const run: ChatRun = { channels: channels.length, messages: 0, findings: 0, failed: 0 };
  for (const id of channels) {
    try {
      const r = await structureChatChannel(admin, id);
      run.messages += r.messages;
      run.findings += r.findings;
    } catch (error) {
      run.failed++;
      console.error("chat structuring failed", { channelId: id, error: String(error).slice(0, 300) });
    }
  }
  return run;
}
