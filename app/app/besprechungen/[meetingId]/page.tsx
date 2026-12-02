import { ArrowLeft, CircleAlert, LoaderCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Agenda } from "@/components/meetings/agenda";
import { DeleteMeeting } from "@/components/meetings/delete-meeting";
import { MeetingRecorder } from "@/components/meetings/meeting-recorder";
import { ProcessingRefresh } from "@/components/meetings/processing-refresh";
import { clock, MeetingProtocol } from "@/components/meetings/protocol";
import type { Protocol } from "@/lib/ai/meeting-protocol";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/format";
import type { Segment } from "@/lib/stt/meeting";
import { uuidSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Besprechung – CoFuture" };

async function Meeting({ params }: { params: Promise<{ meetingId: string }> }) {
  const { meetingId } = await params;
  if (!uuidSchema.safeParse(meetingId).success) notFound();
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: meeting } = await supabase.from("meetings").select("*, teams(name)").eq("id", meetingId).maybeSingle();
  if (!meeting) notFound();
  const [{ data: agenda }, { data: lead }, { data: guest }] = await Promise.all([
    supabase.from("meeting_agenda_items").select("id, body, added_by, profiles(display_name)").eq("meeting_id", meetingId).order("created_at"),
    supabase.from("team_members").select("role").eq("team_id", meeting.team_id).eq("user_id", user.id).eq("role", "lead").maybeSingle(),
    supabase.rpc("is_guest_for_team", { p_team_id: meeting.team_id }),
  ]);
  const manager = !guest && (meeting.created_by === user.id || Boolean(lead));
  const planned = meeting.status === "planned";
  const protocol = meeting.protocol as unknown as Protocol | null;
  const segments = (meeting.transcript ?? []) as unknown as Segment[];

  return (
    <div className="flex max-w-[880px] flex-col gap-10">
      {meeting.status === "processing" ? <ProcessingRefresh /> : null}
      <Link href={`/app/teams/${meeting.team_id}/besprechungen`} className="inline-flex min-h-11 items-center gap-2 text-label text-primary underline">
        <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        Besprechungen von {meeting.teams?.name ?? "Team"}
      </Link>
      <header className="-mt-6 flex max-w-[680px] flex-col gap-2">
        <h1 className="text-h1">{meeting.title}</h1>
        <p className="text-body text-ink-muted">
          {meeting.scheduled_at ? formatDateTime(meeting.scheduled_at) : "Ohne Termin"}
          {meeting.duration_seconds ? ` · ${clock(meeting.duration_seconds)} aufgenommen` : ""}
        </p>
      </header>

      <section aria-labelledby="agenda-heading">
        <h2 id="agenda-heading" className="mb-1 text-h2">
          Tagesordnung
        </h2>
        <p className="mb-4 text-body-sm text-ink-muted">
          {planned ? "Alle im Team können Punkte ergänzen, bis die Aufnahme abgegeben ist." : "Die Tagesordnung ist abgeschlossen."}
        </p>
        <Agenda
          meetingId={meeting.id}
          open={planned}
          items={(agenda ?? []).map((a) => ({
            id: a.id,
            body: a.body,
            by: a.added_by === user.id ? "dir" : (a.profiles?.display_name ?? "Unbekannt"),
            canDelete: a.added_by === user.id || manager,
          }))}
        />
      </section>

      <section aria-labelledby="recording-heading">
        <h2 id="recording-heading" className="mb-4 text-h2">
          Aufnahme
        </h2>
        {meeting.status === "processing" ? (
          <p role="status" className="flex items-center gap-2 text-body">
            <LoaderCircle size={20} strokeWidth={1.75} aria-hidden className="animate-spin motion-reduce:animate-none" />
            AsyncMeet transkribiert und schreibt das Protokoll. Das dauert ein paar Minuten, die Seite aktualisiert sich von selbst.
          </p>
        ) : meeting.status === "failed" ? (
          <p className="mb-4 flex items-start gap-2 text-body">
            <CircleAlert size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-danger" />
            {meeting.error ?? "Die Auswertung ist fehlgeschlagen."}
          </p>
        ) : null}
        {manager && meeting.status !== "processing" ? (
          meeting.status === "done" ? (
            <details>
              <summary className="min-h-11 cursor-pointer text-label text-primary">Neue Aufnahme abgeben (ersetzt das Protokoll)</summary>
              <div className="mt-3">
                <MeetingRecorder meetingId={meeting.id} />
              </div>
            </details>
          ) : (
            <MeetingRecorder meetingId={meeting.id} />
          )
        ) : meeting.status === "planned" ? (
          <p className="text-body text-ink-muted">Die Aufnahme gibt ab, wer die Besprechung angelegt hat, oder die Teamleitung.</p>
        ) : null}
      </section>

      {protocol ? (
        <section aria-labelledby="protocol-heading" className="rounded-lg border border-line bg-sunken p-4">
          <h2 id="protocol-heading" className="mb-1 text-h2">
            Protokoll
          </h2>
          <p className="mb-4 text-body-sm text-ink-muted">
            AsyncMeet hat das Protokoll aus dem Transkript geschrieben. Jede Aussage nennt die Zeitmarke, an der es gesagt wurde. Ein Mensch prüft es.
          </p>
          <MeetingProtocol protocol={protocol} segments={segments} />
        </section>
      ) : null}

      {segments.length > 0 ? (
        <section aria-labelledby="transcript-heading">
          <h2 id="transcript-heading" className="mb-4 text-h2">
            Transkript
          </h2>
          <ol className="flex flex-col gap-2">
            {segments.map((s) => (
              <li key={s.id} id={`t-${s.id}`} className="flex scroll-mt-24 gap-3 rounded-md border border-line bg-card px-3 py-2 target:border-primary">
                <span className="w-14 shrink-0 font-mono text-body-sm text-ink-muted">{clock(s.start)}</span>
                <span className="text-body">{s.text}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 font-mono text-xs text-ink-muted">
            {meeting.model} · Prompt {meeting.prompt_version}
          </p>
        </section>
      ) : null}

      {manager ? <DeleteMeeting meetingId={meeting.id} teamId={meeting.team_id} /> : null}
    </div>
  );
}

export default function MeetingPage({ params }: PageProps<"/app/besprechungen/[meetingId]">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Besprechung wird geladen …</p>}>
      <Meeting params={params} />
    </Suspense>
  );
}
