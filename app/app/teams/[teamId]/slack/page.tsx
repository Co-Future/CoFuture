import { ArrowLeft, ExternalLink, Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChannelActions } from "@/components/chat/channel-actions";
import { ChannelForm } from "@/components/chat/channel-form";
import { FindingReview } from "@/components/chat/finding-review";
import { getCurrentUser } from "@/lib/auth/current-user";
import { CHAT_KIND_DOTS, CHAT_KIND_LABELS, CHAT_KIND_ORDER } from "@/lib/chat";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/format";
import { slackMessageLink } from "@/lib/integrations/slack";
import { uuidSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Slack – CoFuture" };

async function Slack({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  if (!uuidSchema.safeParse(teamId).success) notFound();

  const user = await getCurrentUser();
  const supabase = await createClient();
  const [{ data: team }, { data: channels }, { data: lead }, { data: guest }] = await Promise.all([
    supabase.from("teams").select("id, name").eq("id", teamId).maybeSingle(),
    supabase.from("chat_channels").select("*").eq("team_id", teamId).order("approved_at"),
    supabase.from("team_members").select("role").eq("team_id", teamId).eq("user_id", user.id).eq("role", "lead").maybeSingle(),
    supabase.rpc("is_guest_for_team", { p_team_id: teamId }),
  ]);
  if (!team) notFound();

  const channelIds = (channels ?? []).map((c) => c.id);
  const [{ data: findings }, { data: waiting }] = await Promise.all([
    channelIds.length
      ? supabase.from("chat_findings").select("*").in("channel_id", channelIds).neq("status", "dismissed").order("created_at", { ascending: false }).limit(200)
      : Promise.resolve({ data: [] as never[] }),
    channelIds.length
      ? supabase.from("chat_messages").select("channel_id").in("channel_id", channelIds).is("processed_at", null)
      : Promise.resolve({ data: [] as { channel_id: string }[] }),
  ]);
  const byChannel = new Map((channels ?? []).map((c) => [c.id, c]));
  const proposed = (findings ?? []).filter((f) => f.status === "proposed");
  const confirmed = (findings ?? []).filter((f) => f.status === "confirmed");
  const waitingCount = (id: string) => (waiting ?? []).filter((w) => w.channel_id === id).length;

  const renderFindings = (items: typeof proposed, review: boolean) => (
    <ul className="flex flex-col gap-3">
      {[...items]
        .sort((a, b) => CHAT_KIND_ORDER.indexOf(a.kind) - CHAT_KIND_ORDER.indexOf(b.kind))
        .map((f) => {
          const channel = byChannel.get(f.channel_id)!;
          return (
            <li key={f.id} className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-center gap-2 text-body-sm">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sunken px-2.5 py-0.5 font-semibold">
                  <span aria-hidden className={`size-2 rounded-full ${CHAT_KIND_DOTS[f.kind]}`} />
                  {CHAT_KIND_LABELS[f.kind]}
                </span>
                <span className="rounded-full bg-sunken px-2.5 py-0.5">{f.literal ? "wörtlich" : "abgeleitet von AsyncMeet"}</span>
                <span className="text-ink-muted">{channel.name}</span>
              </div>
              <p className="text-body">{f.body}</p>
              {f.owner || f.due ? (
                <p className="text-body-sm text-ink-muted">
                  {[f.owner ? `Übernimmt: ${f.owner}` : null, f.due ? `Bis: ${f.due}` : null].filter(Boolean).join(" · ")}
                </p>
              ) : null}
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm">
                {f.source_ts.map((ts, i) => (
                  <a
                    key={ts}
                    href={slackMessageLink(channel.workspace_id, channel.channel_id, ts)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-1 text-primary underline"
                  >
                    <ExternalLink size={16} strokeWidth={1.75} aria-hidden />
                    {f.source_ts.length === 1 ? "Nachricht in Slack öffnen" : `Nachricht ${i + 1} in Slack öffnen`}
                  </a>
                ))}
              </p>
              {review && !guest ? <FindingReview findingId={f.id} /> : null}
            </li>
          );
        })}
    </ul>
  );

  return (
    <>
      <Link href={`/app/teams/${team.id}`} className="mb-6 inline-flex min-h-11 items-center gap-2 text-label text-primary underline">
        <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        Zurück zu {team.name}
      </Link>

      <header className="mb-8 flex max-w-[680px] flex-col gap-3">
        <p className="text-label text-ink-muted">{team.name}</p>
        <h1 className="text-h1">Slack</h1>
        <p className="text-body-lg text-ink-muted">
          AsyncMeet ordnet Nachrichten aus freigegebenen Kanälen: Entscheidungen, Aufgaben, offene Fragen und Probleme, jeweils mit Link zur
          Nachricht. Es sind Vorschläge. Erst wenn jemand im Team bestätigt, gelten sie.
        </p>
        <p className="flex items-start gap-2 text-body text-ink">
          <Eye size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
          Gelesen werden nur freigegebene Kanäle. Namen werden zu „Person 1“, „Person 2“. Nachrichten werden nach 30 Tagen gelöscht. CoFuture
          schreibt nichts in Slack.
        </p>
      </header>

      <div className="flex max-w-[760px] flex-col gap-10">
        <section aria-labelledby="chat-proposed-heading">
          <h2 id="chat-proposed-heading" className="mb-4 text-h2">
            Vorschläge
          </h2>
          {proposed.length === 0 ? <p className="text-body text-ink-muted">Gerade nichts zu prüfen.</p> : renderFindings(proposed, true)}
        </section>

        {confirmed.length > 0 ? (
          <section aria-labelledby="chat-confirmed-heading">
            <h2 id="chat-confirmed-heading" className="mb-4 text-h2">
              Bestätigt
            </h2>
            {renderFindings(confirmed, false)}
          </section>
        ) : null}

        <section aria-labelledby="chat-channels-heading">
          <h2 id="chat-channels-heading" className="mb-4 text-h2">
            Kanäle
          </h2>
          {(channels ?? []).length === 0 ? (
            <p className="mb-4 text-body text-ink-muted">Noch kein Kanal freigegeben.</p>
          ) : (
            <ul className="mb-6 flex flex-col gap-3">
              {(channels ?? []).map((c) => (
                <li key={c.id} className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card">
                  <div className="flex flex-col gap-1">
                    <span className="text-body font-semibold">{c.name}</span>
                    <span className="text-body-sm text-ink-muted">
                      {c.active ? "Wird gelesen" : "Pausiert"} · freigegeben am {formatDateTime(c.approved_at)}
                      {waitingCount(c.id) > 0 ? ` · ${waitingCount(c.id)} neue Nachrichten warten` : ""}
                    </span>
                  </div>
                  <ChannelActions channelId={c.id} active={c.active} isLead={Boolean(lead)} canProcess={!guest} />
                </li>
              ))}
            </ul>
          )}
          {lead ? (
            <>
              <p className="mb-4 text-body-sm text-ink-muted">
                Sag dem Kanal vorher Bescheid, dass CoFuture mitliest. Nur die Teamleitung gibt Kanäle frei.
              </p>
              <ChannelForm teamId={team.id} />
            </>
          ) : null}
        </section>
      </div>
    </>
  );
}

export default function SlackPage({ params }: PageProps<"/app/teams/[teamId]/slack">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Slack wird geladen …</p>}>
      <Slack params={params} />
    </Suspense>
  );
}
