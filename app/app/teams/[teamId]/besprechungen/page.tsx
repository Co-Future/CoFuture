import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NewMeetingForm } from "@/components/meetings/new-meeting-form";
import { createClient } from "@/lib/db/server";
import { formatDate, formatDateTime } from "@/lib/format";
import { uuidSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Besprechungen – CoFuture" };

const STATUS: Record<string, string> = { planned: "Geplant", processing: "Wird ausgewertet", done: "Protokoll fertig", failed: "Fehlgeschlagen" };

async function Meetings({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  if (!uuidSchema.safeParse(teamId).success) notFound();
  const supabase = await createClient();
  const [{ data: team }, { data: meetings }, { data: guest }] = await Promise.all([
    supabase.from("teams").select("id, name").eq("id", teamId).maybeSingle(),
    supabase.from("meetings").select("id, title, status, scheduled_at, created_at").eq("team_id", teamId).order("created_at", { ascending: false }).limit(50),
    supabase.rpc("is_guest_for_team", { p_team_id: teamId }),
  ]);
  if (!team) notFound();
  return (
    <div className="flex max-w-[760px] flex-col gap-8">
      <Link href={`/app/teams/${team.id}`} className="inline-flex min-h-11 items-center gap-2 text-label text-primary underline">
        <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        Zurück zu {team.name}
      </Link>
      <header className="-mt-4 flex max-w-[680px] flex-col gap-2">
        <h1 className="text-h1">Besprechungen</h1>
        <p className="text-body-lg text-ink-muted">
          Tagesordnung vorher gemeinsam sammeln, aufnehmen, Protokoll mit Beschlüssen und Aufgaben. Jede Aussage zeigt die Stelle im Transkript.
        </p>
      </header>
      <section aria-labelledby="meetings-heading">
        <h2 id="meetings-heading" className="mb-4 text-h2">
          Alle Besprechungen
        </h2>
        {(meetings ?? []).length === 0 ? (
          <p className="text-body text-ink-muted">Noch keine Besprechung.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {(meetings ?? []).map((m) => (
              <li key={m.id}>
                <Link href={`/app/besprechungen/${m.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card p-4 shadow-card hover:border-border-strong">
                  <span className="flex flex-col gap-1">
                    <span className="text-body font-semibold">{m.title}</span>
                    <span className="text-body-sm text-ink-muted">
                      {m.scheduled_at ? formatDateTime(m.scheduled_at) : `angelegt am ${formatDate(m.created_at)}`} · {STATUS[m.status]}
                    </span>
                  </span>
                  <ArrowRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {guest ? null : (
        <section aria-labelledby="new-meeting-heading" className="max-w-[680px]">
          <h2 id="new-meeting-heading" className="mb-4 text-h2">
            Besprechung anlegen
          </h2>
          <NewMeetingForm teamId={team.id} />
        </section>
      )}
    </div>
  );
}

export default function MeetingsPage({ params }: PageProps<"/app/teams/[teamId]/besprechungen">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Besprechungen werden geladen …</p>}>
      <Meetings params={params} />
    </Suspense>
  );
}
