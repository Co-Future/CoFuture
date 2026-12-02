import { ArrowLeft, ArrowRight, CalendarClock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RoundsLiveRefresh } from "@/components/rounds/live-refresh";
import { StatusReport } from "@/components/status/status-report";
import { StatusSettingsForm } from "@/components/status/status-settings-form";
import type { StatusReport as StatusReportData } from "@/lib/ai/status-report";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { formatDate, formatDateTime } from "@/lib/format";
import { DEFAULT_STATUS_QUESTIONS, scheduleText, STATUS_PAUSE_REASONS } from "@/lib/status";
import { uuidSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Statusrunde – CoFuture" };

async function Status({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  if (!uuidSchema.safeParse(teamId).success) notFound();

  const user = await getCurrentUser();
  const supabase = await createClient();
  const [{ data: team }, { data: check }, { data: rounds }, { data: lead }] = await Promise.all([
    supabase.from("teams").select("id, name").eq("id", teamId).maybeSingle(),
    supabase.from("status_checks").select("*").eq("team_id", teamId).maybeSingle(),
    supabase
      .from("rounds")
      .select("id, status, deadline, closed_at, created_at, asked_count, answered_count, status_reports(progress, blockers, tasks)")
      .eq("team_id", teamId)
      .eq("is_status_round", true)
      .order("created_at", { ascending: false })
      .limit(12),
    supabase.from("team_members").select("role").eq("team_id", teamId).eq("user_id", user.id).eq("role", "lead").maybeSingle(),
  ]);
  if (!team) notFound();

  const open = (rounds ?? []).find((r) => r.status === "open");
  const closed = (rounds ?? []).filter((r) => r.status !== "open");
  const latest = closed.find((r) => r.status_reports);
  // Names for the sources of the latest report: answers of a status round carry names (round with names).
  const { data: latestAnswers } = latest
    ? await supabase.from("round_answers").select("pseudonym, author_name").eq("round_id", latest.id)
    : { data: null };
  const names = Object.fromEntries((latestAnswers ?? []).map((a) => [a.pseudonym, a.author_name ?? a.pseudonym]));
  const time = (check?.start_time ?? "09:00").slice(0, 5);

  return (
    <>
      <Link href={`/app/teams/${team.id}`} className="mb-6 inline-flex min-h-11 items-center gap-2 text-label text-primary underline">
        <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        Zurück zu {team.name}
      </Link>
      <RoundsLiveRefresh filter={{ column: "team_id", value: team.id }} openDeadlines={open?.deadline ? [open.deadline] : []} />

      <header className="mb-8 flex max-w-[680px] flex-col gap-3">
        <p className="text-label text-ink-muted">{team.name}</p>
        <h1 className="text-h1">Statusrunde</h1>
        <p className="text-body-lg text-ink-muted">
          Statt Jour fixe beantworten alle feste Fragen, wann es passt, per Sprache oder Text. AsyncMeet fasst Fortschritt, Blocker und
          Aufgaben mit Quellen zusammen.
        </p>
        <p className="flex items-start gap-2 text-body text-ink">
          <CalendarClock size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
          {check?.active
            ? `Kommt ${scheduleText(check.weekday, time)}, ${check.duration_hours} Stunden offen.${
                check.next_run_at ? ` Nächste: ${formatDateTime(check.next_run_at)}.` : ""
              }`
            : check?.paused_reason
              ? (STATUS_PAUSE_REASONS[check.paused_reason] ?? STATUS_PAUSE_REASONS.failed)
              : "Ausgeschaltet. Die Teamleitung kann sie einschalten."}
        </p>
      </header>

      <div className="flex max-w-[760px] flex-col gap-10">
        {open ? (
          <section aria-labelledby="status-open-heading">
            <h2 id="status-open-heading" className="mb-4 text-h2">
              Läuft gerade
            </h2>
            <RoundLink id={open.id} title={`Statusrunde vom ${formatDate(open.created_at)}`} sub={open.deadline ? `Offen bis ${formatDateTime(open.deadline)}` : "Offen"} />
          </section>
        ) : null}

        {latest?.status_reports ? (
          <section aria-labelledby="status-latest-heading">
            <h2 id="status-latest-heading" className="mb-1 text-h2">
              Letzter Statusbericht
            </h2>
            <p className="mb-4 text-body-sm text-ink-muted">
              Statusrunde vom {formatDate(latest.created_at)}, {latest.answered_count ?? 0} von {latest.asked_count ?? 0} haben geantwortet.
            </p>
            <StatusReport report={latest.status_reports as unknown as StatusReportData} names={names} />
          </section>
        ) : null}

        <section aria-labelledby="status-history-heading">
          <h2 id="status-history-heading" className="mb-4 text-h2">
            Frühere Statusrunden
          </h2>
          {closed.length === 0 ? (
            <p className="text-body text-ink-muted">Noch keine abgeschlossene Statusrunde.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {closed.map((r) => {
                const report = r.status_reports as unknown as StatusReportData | null;
                return (
                  <li key={r.id}>
                    <RoundLink
                      id={r.id}
                      title={`Statusrunde vom ${formatDate(r.created_at)}`}
                      sub={
                        report
                          ? `${report.blockers.length} Blocker · ${report.tasks.length} Aufgaben · ${r.answered_count ?? 0} von ${r.asked_count ?? 0} geantwortet`
                          : `${r.answered_count ?? 0} von ${r.asked_count ?? 0} geantwortet`
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {lead ? (
          <section aria-labelledby="status-settings-heading">
            <h2 id="status-settings-heading" className="mb-1 text-h2">
              Einstellungen
            </h2>
            <p className="mb-4 text-body-sm text-ink-muted">
              Nur die Teamleitung ändert sie. Die Statusrunde geht an alle im Team außer Gästen, mit Namen. Du antwortest selbst auch.
            </p>
            <StatusSettingsForm
              teamId={team.id}
              initial={{
                questions: check?.questions ?? DEFAULT_STATUS_QUESTIONS,
                weekday: check?.weekday ?? 1,
                time,
                durationHours: check?.duration_hours ?? 8,
                active: Boolean(check?.active),
              }}
            />
          </section>
        ) : null}
      </div>
    </>
  );
}

function RoundLink({ id, title, sub }: { id: string; title: string; sub: string }) {
  return (
    <Link
      href={`/app/runden/${id}`}
      className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card p-4 shadow-card hover:border-border-strong"
    >
      <span className="flex flex-col gap-1">
        <span className="text-body font-semibold">{title}</span>
        <span className="text-body-sm text-ink-muted">{sub}</span>
      </span>
      <ArrowRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
    </Link>
  );
}

export default function StatusPage({ params }: PageProps<"/app/teams/[teamId]/statusrunde">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Statusrunde wird geladen …</p>}>
      <Status params={params} />
    </Suspense>
  );
}
