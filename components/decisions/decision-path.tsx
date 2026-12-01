import Link from "next/link";
import {
  FORM_LABELS,
  MAJORITY_LABELS,
  participationText,
  percentOf,
  voteOutcome,
  type MajorityRule,
  type RoundForm,
} from "@/lib/rounds/forms";

export type DecisionStep = { id: string; form: RoundForm; question: string; asked_count: number | null; answered_count: number | null };
type Props = {
  decision: {
    path: RoundForm | null;
    asked_count: number | null;
    answered_count: number | null;
    votes_yes: number | null;
    votes_no: number | null;
    votes_abstain: number | null;
    majority: MajorityRule | null;
    quorum_percent: number | null;
    /** Null for decisions from before step 10b (always with names). */
    is_anonymous: boolean | null;
  };
  decidedBy: string | null;
  /** Earlier steps this person may see, oldest first. */
  steps: DecisionStep[];
};

/** "So kam der Beschluss zustande": stored with the decision, so it never changes (ADR 014). */
export function DecisionPath({ decision: d, decidedBy, steps }: Props) {
  const mode = d.is_anonymous ? "anonym" : "mit Namen";
  const rows: { label: string; value: React.ReactNode }[] = [];
  if (!d.path) {
    rows.push({ label: "Weg", value: "nicht erfasst" });
  } else if (d.path === "vote" && d.majority && d.quorum_percent !== null) {
    const numbers = {
      yes: d.votes_yes ?? 0,
      no: d.votes_no ?? 0,
      abstain: d.votes_abstain ?? 0,
      asked: d.asked_count ?? 0,
      majority: d.majority,
      quorumPercent: d.quorum_percent,
    };
    const o = voteOutcome(numbers);
    rows.push(
      { label: "Weg", value: `Abstimmung, ${mode}. Das Team hat entschieden.` },
      {
        label: "Beteiligung",
        value: `${o.answered} von ${numbers.asked} (${percentOf(o.answered, numbers.asked)} %), mindestens ${o.quorumNeeded} nötig`,
      },
      {
        label: "Stimmen",
        value: `${numbers.yes} Ja · ${numbers.no} Nein · ${numbers.abstain} ${numbers.abstain === 1 ? "Enthaltung" : "Enthaltungen"}`,
      },
      { label: "Regel", value: `${MAJORITY_LABELS[d.majority]}, mindestens ${d.quorum_percent} % Beteiligung` },
      {
        label: "Ergebnis",
        value: `Angenommen: ${numbers.yes} von ${o.decisive} Ja- und Nein-Stimmen sind Ja (${percentOf(numbers.yes, o.decisive)} %)`,
      },
    );
  } else {
    rows.push(
      {
        label: "Weg",
        value: `Entschieden von ${decidedBy ?? "einer Person, die nicht mehr dabei ist"} nach ${
          d.path === "poll"
            ? d.is_anonymous ? "einer anonymen Abfrage" : "einer Abfrage mit Namen"
            : d.is_anonymous ? "einem anonymen Austausch" : "einem Austausch mit Namen"
        }. Das Team hat nicht abgestimmt.`,
      },
      { label: "Grundlage", value: participationText(d.answered_count ?? 0, d.asked_count) },
    );
  }
  if (steps.length > 0) {
    rows.push({
      label: "Vorher",
      value: (
        <ol className="flex flex-col gap-1">
          {steps.map((s) => (
            <li key={s.id}>
              {FORM_LABELS[s.form]}:{" "}
              <Link href={`/app/runden/${s.id}`} className="text-primary underline">
                {s.question}
              </Link>
              {s.asked_count !== null && s.answered_count !== null ? ` (${s.answered_count} von ${s.asked_count})` : ""}
            </li>
          ))}
        </ol>
      ),
    });
  }
  return (
    <section aria-labelledby="decision-path-heading" className="rounded-lg bg-sunken p-4">
      <h3 id="decision-path-heading" className="mb-3 text-h3">
        So kam der Beschluss zustande
      </h3>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
        {rows.map((r) => (
          <div key={r.label} className="contents">
            <dt className="text-label">{r.label}</dt>
            <dd className="text-body">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
