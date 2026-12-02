import { after } from "next/server";
import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { runTranscribeJobs } from "@/lib/jobs/transcribe";
import { meetingRecordingSchema } from "@/lib/validation/meeting";
import { uuidSchema } from "@/lib/validation/team";

export const maxDuration = 300;

/**
 * POST /api/meetings/{id}/recording { path, mime } → 202 { jobId }. The browser has uploaded the recording
 * to the private bucket. A job transcribes it with timestamps and writes the protocol; the audio is deleted.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/meetings/[meetingId]/recording">) {
  const { meetingId } = await ctx.params;
  if (!uuidSchema.safeParse(meetingId).success) return apiError(404, "not_found", "Die Besprechung gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, meetingRecordingSchema);
  if ("response" in body) return body.response;

  const { data: jobId, error } = await supabase.rpc("queue_meeting_recording", { p_meeting_id: meetingId, p_path: body.data.path, p_mime: body.data.mime });
  if (error?.code === "P0002") return apiError(404, "not_found", "Die Besprechung gibt es nicht.");
  if (error?.code === "42501") return apiError(403, "forbidden", "Die Aufnahme gibt nur ab, wer die Besprechung angelegt hat, oder die Teamleitung.");
  if (error?.hint === "busy") return apiError(409, "busy", "Die Besprechung wird gerade ausgewertet.");
  if (error || !jobId) return apiError(500, "queue_failed", "Die Aufnahme konnte nicht verarbeitet werden.");

  after(() => runTranscribeJobs({ jobId }).catch((e) => console.error("meeting worker after()", e)));
  return Response.json({ jobId }, { status: 202 });
}
