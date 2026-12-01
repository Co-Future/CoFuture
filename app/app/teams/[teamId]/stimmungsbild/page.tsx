import { ArrowLeft, ArrowRight, EyeOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MoodChart } from "@/components/mood/mood-chart";
import { MoodSettingsForm } from "@/components/mood/mood-settings-form";
import { RoundsLiveRefresh } from "@/components/rounds/live-refresh";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { formatDate, formatDateTime } from "@/lib/format";
import { CADENCE_LABELS, PAUSE_REASONS, type MoodPoint } from "@/lib/mood";
import { uuidSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Stimmungsbild – CoFuture" };

const DEFAULT_QUESTION = "Wie geht es dir gerade mit der Arbeit im Team?";

async function Mood({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  if (!uuidSchema.safeParse(teamId).success) notFound();

  const user = await getCurrentUser();
  const supabase = await createClient();
  const [{ data: team }, { data: check }, { data: rounds }, { data: lead }] = await Promise.all([
    supabase.from("teams").select("id, name").eq("id", teamId).maybeSingle(),
    supabase.from("mood_checks").select("*").eq("team_id", teamId).maybeSingle(),
    // Counts below the thresholds are already empty in the database (anonymous rounds, ADR 014).
    supabase
      .from("rounds")
      .select("id, status, deadline, closed_at, asked_count, answered_count, round_questions(option_counts)")
      .eq("team_id", teamId)
      .eq("is_mood_check", true)
      .order("created_at"),
    supabase.from("team_members").select("role").eq("team_id", teamId).eq("user_id", user.id).eq("role", "lead").maybeSingle(),
  ]);
  if (!team) notFound();

  const open = (rounds ?? []).find((r) => r.status === "open");
  const points: MoodPoint[] = (rounds ?? []).flatMap((r) =>
    r.status !== "open" && r.closed_at
      ? [
          {
            roundId: r.id,
            closedAt: r.closed_at,
            answered: r.answered_count ?? 0,
            asked: r.asked_count ?? 0,
            counts: r.round_questions[0]?.option_counts ?? null,
          },
        ]
      : [],
  );

  return (
    <>
      <Link href={`/app/teams/${team.id}`} className="mb-6 inline-flex min-h-11 items-center gap-2 text-label text-primary underline">
        <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        Zurück zu {team.name}
      </Link>
      <RoundsLiveRefresh filter={{ column: "team_id", value: team.id }} openDeadlines={open?.deadline ? [open.deadline] : []} />

      <header className="mb-8 flex max-w-[680px] flex-col gap-3">
        <p className="text-label text-ink-muted">{team.name}</p>
        <h1 className="text-h1">Stimmungsbild</h1>
        <p className="text-body-lg text-ink-muted">
          Eine kurze anonyme Frage mit Skala von 1 bis 5. Alle im Team sehen dasselbe Bild, nie einzelne Personen. Ein Ergebnis
          erscheint erst ab 5 Antworten.
        </p>
        <p className="flex items-start gap-2 text-body text-ink">
          <EyeOff size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
          {check?.active
            ? `Kommt ${CADENCE_LABELS[check.cadence]}, jeweils ${check.duration_days === 1 ? "1 Tag" : `${check.duration_days} Tage`} offen.${
                check.next_run_at ? ` Nächstes ab ${formatDate(check.next_run_at)}.` : ""
              }`
            : check?.paused_reason
              ? (PAUSE_REASONS[check.paused_reason] ?? PAUSE_REASONS.failed)
              : "Ausgeschaltet. Die Teamleitung kann es einschalten."}
        </p>
      </header>

      <div className="flex max-w-[760px] flex-col gap-10">
        {open ? (
          <section aria-labelledby="mood-open-heading">
            <h2 id="mood-open-heading" className="mb-4 text-h2">
              Läuft gerade
            </h2>
            <Link
              href={`/app/runden/${open.id}`}
              className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card p-4 shadow-card hover:border-border-strong"
            >
              <span className="flex flex-col gap-1">
                <span className="text-body font-semibold">{check?.question ?? DEFAULT_QUESTION}</span>
                <span className="text-body-sm text-ink-muted">
                  {open.deadline ? `Offen bis ${formatDateTime(open.deadline)}` : "Offen"}, anonym
                </span>
              </span>
              <ArrowRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
            </Link>
          </section>
        ) : null}

        <section aria-labelledby="mood-history-heading">
          <h2 id="mood-history-heading" className="mb-1 text-h2">
            Verlauf
          </h2>
          <p className="mb-4 text-body-sm text-ink-muted">Durchschnitt auf der Skala von 1 bis 5 je Stimmungsbild.</p>
          {points.length === 0 ? (
            <p className="text-body text-ink-muted">Noch kein abgeschlossenes Stimmungsbild.</p>
          ) : (
            <MoodChart points={points} />
          )}
        </section>

        {lead ? (
          <section aria-labelledby="mood-settings-heading">
            <h2 id="mood-settings-heading" className="mb-1 text-h2">
              Einstellungen
            </h2>
            <p className="mb-4 text-body-sm text-ink-muted">
              Nur die Teamleitung ändert sie. Das Stimmungsbild geht an alle im Team außer Gästen, du antwortest selbst auch.
            </p>
            <MoodSettingsForm
              teamId={team.id}
              initial={{
                question: check?.question ?? DEFAULT_QUESTION,
                cadence: check?.cadence ?? "weekly",
                durationDays: check?.duration_days ?? 3,
                active: Boolean(check?.active),
              }}
            />
          </section>
        ) : null}
      </div>
    </>
  );
}

export default function MoodPage({ params }: PageProps<"/app/teams/[teamId]/stimmungsbild">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Stimmungsbild wird geladen …</p>}>
      <Mood params={params} />
    </Suspense>
  );
}
