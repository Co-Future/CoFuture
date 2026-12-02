import { buildProtocol } from "@/lib/ai/meeting-protocol";
import type { createAdminClient } from "@/lib/db/admin";
import type { Database } from "@/lib/db/types";
import { SttError } from "@/lib/stt";
import { transcribeMeeting } from "@/lib/stt/meeting";

type Admin = ReturnType<typeof createAdminClient>;
type Job = Database["public"]["Tables"]["analysis_jobs"]["Row"];
const MAX_ATTEMPTS = 3;

/**
 * Meeting recording: transcript with timestamps, then the protocol with sources, stored on the meeting.
 * The audio is deleted when done or when it finally fails.
 */
export async function processMeetingJob(admin: Admin, job: Job): Promise<boolean> {
  const { path, mime, meeting_id: meetingId } = job.payload as { path: string; mime: string; meeting_id: string };
  const finalAttempt = job.attempts >= MAX_ATTEMPTS;
  const fail = async (message: string, final: boolean) => {
    await admin.from("analysis_jobs").update({ status: final ? "failed" : "pending", error: message, locked_at: null }).eq("id", job.id);
    if (final) {
      await admin.from("meetings").update({ status: "failed", error: message }).eq("id", meetingId);
      await admin.storage.from("voice").remove([path]);
    }
    return false;
  };

  const { data: meeting } = await admin.from("meetings").select("id, title").eq("id", meetingId).maybeSingle();
  if (!meeting) {
    await admin.storage.from("voice").remove([path]);
    return fail("Die Besprechung gibt es nicht mehr.", true);
  }
  const { data: audio } = await admin.storage.from("voice").download(path);
  if (!audio) return fail("Die Aufnahme wurde nicht gefunden. Lade sie bitte neu hoch.", true);

  try {
    const { data: profile } = job.created_by
      ? await admin.from("profiles").select("*").eq("id", job.created_by).maybeSingle()
      : { data: null };
    const language = (profile as { language?: string } | null)?.language ?? "de";
    const stt = await transcribeMeeting(audio, mime, language);
    if (stt.segments.length === 0) return fail("In der Aufnahme wurde keine Sprache erkannt.", true);
    const { data: agenda } = await admin.from("meeting_agenda_items").select("body").eq("meeting_id", meetingId).order("created_at");
    const { protocol, model, promptVersion } = await buildProtocol({
      title: meeting.title,
      agenda: (agenda ?? []).map((a) => a.body),
      segments: stt.segments,
    });
    // A protocol without a single sourced point is not a result; try again (next attempt, other provider).
    if (protocol.summary.length === 0 && protocol.decisions.length === 0 && protocol.tasks.length === 0) {
      throw new Error(`empty protocol from ${model}`);
    }
    await admin
      .from("meetings")
      .update({
        status: "done",
        error: null,
        transcript: stt.segments,
        protocol,
        duration_seconds: stt.duration ?? stt.segments.at(-1)?.start ?? null,
        model: `${stt.model} · ${model}`,
        prompt_version: promptVersion,
        processed_at: new Date().toISOString(),
      })
      .eq("id", meetingId);
    await admin.from("analysis_jobs").update({ status: "done", result: { segments: stt.segments.length, provider: stt.provider }, locked_at: null }).eq("id", job.id);
    await admin.storage.from("voice").remove([path]);
    return true;
  } catch (error) {
    console.error("meeting processing failed", { jobId: job.id, error: String(error) });
    const retriable = !(error instanceof SttError) || error.retriable;
    return fail(
      retriable && !finalAttempt
        ? "AsyncMeet ist gerade ausgelastet, der nächste Versuch läuft von selbst."
        : "Die Besprechung konnte nicht ausgewertet werden. Lade die Aufnahme bitte neu hoch.",
      finalAttempt || !retriable,
    );
  }
}
