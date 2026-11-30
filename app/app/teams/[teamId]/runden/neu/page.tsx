import { ArrowLeft, CornerDownRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExchangeForm } from "@/components/rounds/exchange-form";
import { FormPicker } from "@/components/rounds/form-picker";
import { SimpleRoundForm } from "@/components/rounds/simple-round-form";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { FORM_CHOICES, FORM_LABELS, parseForm, type RoundForm } from "@/lib/rounds/forms";
import { uuidSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Runde starten – CoFuture" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function NewRound({ params, searchParams }: { params: Promise<{ teamId: string }>; searchParams: SearchParams }) {
  const { teamId } = await params;
  const query = await searchParams;
  const von = typeof query.von === "string" && uuidSchema.safeParse(query.von).success ? query.von : undefined;
  const form = parseForm(query.form);
  // Position of an open point in the summary. Its text stays out of the address.
  const punkt = typeof query.punkt === "string" && /^\d{1,3}$/.test(query.punkt) ? Number(query.punkt) : undefined;
  if (!uuidSchema.safeParse(teamId).success) notFound();
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id, name, organization_id").eq("id", teamId).maybeSingle();
  if (!team) notFound();
  const [{ data: members }, { data: isGuest }, { data: guests }] = await Promise.all([
    supabase.from("team_members").select("user_id, profiles(display_name)").eq("team_id", team.id),
    supabase.rpc("is_guest_for_team", { p_team_id: team.id }),
    team.organization_id
      ? supabase.from("organization_members").select("user_id").eq("organization_id", team.organization_id).eq("role", "guest")
      : Promise.resolve({ data: [] as { user_id: string }[] }),
  ]);
  if (isGuest) notFound();
  const guestIds = new Set((guests ?? []).map((g) => g.user_id));
  const voterCount = (members ?? []).filter((m) => !guestIds.has(m.user_id)).length;
  const people = (members ?? [])
    .filter((m) => m.user_id !== user.id)
    .map((m) => ({ userId: m.user_id, name: m.profiles?.display_name ?? "Unbekannt" }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  // Next step: only after a closed or decided round of this team.
  const { data: parent } = von
    ? await supabase.from("rounds").select("id, question, status").eq("id", von).eq("team_id", team.id).neq("status", "open").maybeSingle()
    : { data: null };
  // Filtered in the database: only open points this person may see.
  const { data: analysis } =
    parent && punkt !== undefined ? await supabase.rpc("round_analysis", { p_round_id: parent.id }).maybeSingle() : { data: null };
  const openPoints = (analysis?.map as { open_questions?: { question: string }[] } | undefined)?.open_questions;
  const defaultQuestion = punkt !== undefined ? openPoints?.[punkt]?.question.slice(0, 500) : undefined;

  const hrefFor = Object.fromEntries(
    FORM_CHOICES.map((c) => {
      const params = new URLSearchParams({ form: c.form });
      if (parent) params.set("von", parent.id);
      if (parent && punkt !== undefined) params.set("punkt", String(punkt));
      return [c.form, `/app/teams/${team.id}/runden/neu?${params}`];
    }),
  ) as Record<RoundForm, string>;
  const back = new URLSearchParams();
  if (parent) back.set("von", parent.id);
  if (parent && punkt !== undefined) back.set("punkt", String(punkt));
  const key = `${form}-${parent?.id ?? "neu"}-${punkt ?? ""}`;

  return (
    <>
      <Link href={`/app/teams/${team.id}`} className="mb-6 inline-flex min-h-11 items-center gap-2 text-label text-primary underline">
        <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        Zurück zu {team.name}
      </Link>
      <h1 className="text-h1">
        {form ? `${FORM_LABELS[form]} ${form === "question" ? "stellen" : "starten"}` : parent ? "Nächsten Schritt starten" : "Neue Runde"}
      </h1>
      {parent ? (
        <p className="mt-2 flex max-w-[680px] items-start gap-2 text-body text-ink-muted">
          <CornerDownRight aria-hidden size={20} strokeWidth={1.75} className="mt-0.5 shrink-0" />
          <span>
            Baut auf dieser Runde auf: <span className="font-semibold text-ink">{parent.question}</span>
          </span>
        </p>
      ) : null}
      {form ? (
        <p className="mt-2">
          <Link
            href={`/app/teams/${team.id}/runden/neu${back.size > 0 ? `?${back}` : ""}`}
            className="inline-flex min-h-11 items-center text-label text-primary underline"
          >
            Andere Form wählen
          </Link>
        </p>
      ) : null}
      <div className="mt-6">
        {form === null ? (
          <FormPicker hrefFor={hrefFor} />
        ) : form === "exchange" ? (
          <ExchangeForm
            key={key}
            teamId={team.id}
            people={people}
            currentUserId={user.id}
            parentRoundId={parent?.id}
            defaultQuestion={defaultQuestion}
          />
        ) : (
          <SimpleRoundForm
            key={key}
            form={form}
            teamId={team.id}
            people={people}
            voterCount={voterCount}
            parentRoundId={parent?.id}
            defaultQuestion={defaultQuestion}
          />
        )}
      </div>
    </>
  );
}

export default function NewRoundPage({ params, searchParams }: PageProps<"/app/teams/[teamId]/runden/neu">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Wird geladen …</p>}>
      <NewRound params={params} searchParams={searchParams} />
    </Suspense>
  );
}
