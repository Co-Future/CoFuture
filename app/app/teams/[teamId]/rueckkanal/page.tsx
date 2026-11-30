import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BriefingCard } from "@/components/feedback/briefing-card";
import { BriefingForm } from "@/components/feedback/briefing-form";
import { FeedbackBoard } from "@/components/feedback/feedback-board";
import { FeedbackBundles } from "@/components/feedback/feedback-bundles";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { FeedbackLiveRefresh } from "@/components/feedback/feedback-live-refresh";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { loadBriefings, loadBundle, loadTeamFeedback } from "@/lib/feedback/load";
import { uuidSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Rückkanal – CoFuture" };

async function Feedback({
  params,
  searchParams,
}: {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { teamId } = await params;
  const { filter } = await searchParams;
  if (!uuidSchema.safeParse(teamId).success) notFound();

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id, name, organization_id").eq("id", teamId).maybeSingle();
  // RLS returns nothing for teams you are not in.
  if (!team) notFound();

  const [threads, { data: isGuest }, { data: leads }, { data: isOrgOwner }] = await Promise.all([
    loadTeamFeedback(supabase, team.id, user.id),
    supabase.rpc("is_guest_for_team", { p_team_id: team.id }),
    supabase.rpc("leads_team", { p_team_id: team.id }),
    team.organization_id ? supabase.rpc("is_org_admin", { p_org_id: team.organization_id }) : Promise.resolve({ data: false }),
  ]);
  const [briefings, bundle] = await Promise.all([
    loadBriefings(supabase, team.id, user.id, threads),
    loadBundle(supabase, team.id, threads),
  ]);
  const openCount = threads.filter((t) => t.status === "open").length;

  return (
    <>
      <nav aria-label="Brotkrumen" className="text-label text-ink-muted">
        <Link href="/app" className="underline hover:text-ink">
          Übersicht
        </Link>
        <span aria-hidden> / </span>
        <Link href={`/app/teams/${team.id}`} className="underline hover:text-ink">
          {team.name}
        </Link>
        <span aria-hidden> / </span>
        <span>Rückkanal</span>
      </nav>
      <h1 className="text-h1">Rückkanal</h1>
      <p className="mt-1 max-w-[680px] text-body text-ink-muted">
        Fragen und Hinweise an die Leitung und das ganze Team, Briefings der Leitung mit Rückfragen. Alle im Team sehen Beiträge und Antworten. Wer möchte, schreibt anonym.
      </p>
      <FeedbackLiveRefresh teamId={team.id} />

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="order-2 flex flex-col gap-10 lg:order-1">
          {briefings.length > 0 ? (
            <section aria-labelledby="briefings-heading">
              <h2 id="briefings-heading" className="mb-4 text-h2">
                Briefings
              </h2>
              <ul className="flex flex-col gap-4">
                {briefings.map((b) => (
                  <li key={b.id}>
                    <BriefingCard teamId={team.id} briefing={b} canAsk={!isGuest} canModerate={Boolean(isOrgOwner)} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="bundles-heading">
            <h2 id="bundles-heading" className="mb-1 text-h2">
              Ähnliche Fragen
            </h2>
            <p className="mb-4 max-w-[680px] text-body-sm text-ink-muted">
              AsyncMeet fasst offene Beiträge mit demselben Anliegen zusammen. Jedes Thema zeigt die Beiträge, aus denen es entsteht.
              Namen gehen nicht an die KI.
            </p>
            <FeedbackBundles teamId={team.id} bundle={bundle} openCount={openCount} canBundle={!isGuest} />
          </section>

          <section aria-labelledby="threads-heading">
            <h2 id="threads-heading" className="mb-4 text-h2">
              Beiträge
            </h2>
            <FeedbackBoard
              initialFilter={filter === "alle" ? "all" : filter === "beantwortet" ? "answered" : "open"}
              threads={threads} canLead={Boolean(leads)} canModerate={Boolean(isOrgOwner)} canReply={!isGuest} />
          </section>
        </div>
        <aside className="order-1 flex flex-col gap-10 lg:order-2">
          <section aria-labelledby="ask-heading">
            <h2 id="ask-heading" className="mb-4 text-h2">
              Neuer Beitrag
            </h2>
            {isGuest ? (
              <p className="rounded-lg border border-line bg-card p-4 text-body text-ink-muted">
                Als Gast liest du mit. Fragen und Antworten schreiben die Mitglieder des Teams.
              </p>
            ) : (
              <FeedbackForm teamId={team.id} />
            )}
          </section>
          {leads ? (
            <section aria-labelledby="briefing-heading">
              <h2 id="briefing-heading" className="mb-1 text-h2">
                Briefing
              </h2>
              <p className="mb-4 text-body-sm text-ink-muted">Informiere das Team. Alle können Rückfragen stellen, auch anonym.</p>
              <BriefingForm teamId={team.id} />
            </section>
          ) : null}
        </aside>
      </div>
    </>
  );
}

export default function FeedbackPage({ params, searchParams }: PageProps<"/app/teams/[teamId]/rueckkanal">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Rückkanal wird geladen …</p>}>
      <Feedback params={params} searchParams={searchParams} />
    </Suspense>
  );
}
