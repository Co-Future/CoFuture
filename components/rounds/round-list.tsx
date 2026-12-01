import Link from "next/link";
import type { ReactNode } from "react";
import { AnonymityLabel } from "@/components/rounds/anonymity";
import { Countdown } from "@/components/rounds/countdown";
import { StatusBadge } from "@/components/rounds/status-badge";
import { formatDateTime } from "@/lib/format";
import { FORM_LABELS, participationText, type RoundForm } from "@/lib/rounds/forms";

export type ListedRound = {
  id: string;
  question: string;
  form: RoundForm;
  status: "open" | "closed" | "decided";
  deadline: string | null;
  vote_accepted: boolean | null;
  is_anonymous: boolean;
};
export type Participation = { round_id: string; answered: number; asked: number | null };

/** "Abstimmung · Mit Namen · 8 von 10 haben mitgemacht", in lists and on the round page. */
export function RoundFacts({
  form,
  anonymous,
  participation,
}: {
  form: RoundForm;
  anonymous: boolean;
  participation?: Participation;
}) {
  return (
    <>
      <span className="font-semibold text-ink">{FORM_LABELS[form]}</span>
      <AnonymityLabel anonymous={anonymous} />
      {form !== "question" && participation ? <span>{participationText(participation.answered, participation.asked)}</span> : null}
    </>
  );
}

export function RoundList({
  rounds,
  participation,
  extra,
}: {
  rounds: ListedRound[];
  participation: Participation[];
  /** Additional facts per round id, e.g. the team. */
  extra?: Record<string, ReactNode>;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {rounds.map((round) => (
        <li key={round.id}>
          <Link
            href={`/app/runden/${round.id}`}
            className="flex flex-col gap-2 rounded-lg border border-line bg-card p-4 shadow-card hover:border-border-strong"
          >
            <span className="text-h3">{round.question}</span>
            <span className="flex flex-wrap items-center gap-3 text-body-sm text-ink-muted">
              <StatusBadge status={round.status} form={round.form} accepted={round.vote_accepted} />
              {extra?.[round.id]}
              <RoundFacts form={round.form} anonymous={round.is_anonymous} participation={participation.find((p) => p.round_id === round.id)} />
              {round.form === "question" ? null : (
                <span>{round.deadline ? `Frist: ${formatDateTime(round.deadline)}` : "Ohne Frist"}</span>
              )}
              {round.status === "open" && round.deadline ? <Countdown deadline={round.deadline} /> : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
