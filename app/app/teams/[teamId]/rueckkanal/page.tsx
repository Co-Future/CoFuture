import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FeedbackBoard } from "@/components/feedback/feedback-board";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { FeedbackLiveRefresh } from "@/components/feedback/feedback-live-refresh";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { loadTeamFeedback } from "@/lib/feedback/load";
import { uuidSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Rückkanal – CoFuture" };

async function Feedback({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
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
        Fragen und Hinweise an die Leitung und das ganze Team. Alle im Team sehen Beiträge und Antworten. Wer möchte, schreibt anonym.
      </p>
      <FeedbackLiveRefresh teamId={team.id} />

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="threads-heading" className="order-2 lg:order-1">
          <h2 id="threads-heading" className="mb-4 text-h2">
            Beiträge
          </h2>
          <FeedbackBoard threads={threads} canLead={Boolean(leads)} canModerate={Boolean(isOrgOwner)} canReply={!isGuest} />
        </section>
        <aside aria-labelledby="ask-heading" className="order-1 lg:order-2">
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
        </aside>
      </div>
    </>
  );
}

export default function FeedbackPage({ params }: PageProps<"/app/teams/[teamId]/rueckkanal">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Rückkanal wird geladen …</p>}>
      <Feedback params={params} />
    </Suspense>
  );
}
