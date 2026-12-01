import { CircleCheck, CircleX } from "lucide-react";
import { PersonChip } from "@/components/rounds/exchange-ui";
import { MAJORITY_LABELS, percentOf, voteOutcome, type VoteNumbers } from "@/lib/rounds/forms";

type Answer = { key: string; name: string; choice: number[]; comment: string | null };

/** Counted answers of one poll question or vote: numbers from the database, names and comments below. */
export function ChoiceResults({
  options,
  counts,
  answered,
  answers,
  multiple,
  unit,
  anonymous = false,
}: {
  options: string[];
  counts: number[];
  answered: number;
  answers: Answer[];
  multiple: boolean;
  unit: "Antworten" | "Stimmen";
  /** Anonymous round: no chips per option, comments only with their source id. */
  anonymous?: boolean;
}) {
  const comments = answers.filter((a) => a.comment);
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {options.map((option, i) => {
          const count = counts[i] ?? 0;
          const percent = percentOf(count, answered);
          return (
            <li key={i} className="flex flex-col gap-2">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-body">
                <span className="font-semibold">{option}</span>
                <span className="text-body-sm text-ink-muted">
                  {count} von {answered} {answered === 1 ? (unit === "Stimmen" ? "Stimme" : "Antwort") : unit} · {percent} %
                </span>
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-sunken" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
              </div>
              {anonymous ? null : (
                <div className="flex flex-wrap gap-2">
                  {answers
                    .filter((a) => a.choice.includes(i))
                    .map((a) => (
                      <PersonChip key={a.key} name={a.name} />
                    ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {multiple ? (
        <p className="text-body-sm text-ink-muted">Mehrere Antworten waren möglich, zusammen sind es deshalb oft mehr als 100 %.</p>
      ) : null}
      {comments.length > 0 ? (
        <div>
          <h3 className="mb-2 text-label">{unit === "Stimmen" ? "Begründungen" : "Kommentare"}</h3>
          <ul className="flex flex-col gap-2">
            {comments.map((a) => (
              <li key={a.key} className="rounded-md bg-sunken p-3 text-body">
                <span className="font-semibold">{a.name}: </span>
                <span className="whitespace-pre-line">{a.comment}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Accepted or not, and why. `accepted` is the binding result stored by the database. */
export function VoteVerdict({ accepted, numbers }: { accepted: boolean; numbers: VoteNumbers }) {
  const o = voteOutcome(numbers);
  const Icon = accepted ? CircleCheck : CircleX;
  const rows = [
    {
      met: o.quorumMet,
      label: "Beteiligung",
      text: `${o.answered} von ${numbers.asked} (${percentOf(o.answered, numbers.asked)} %), mindestens ${o.quorumNeeded} nötig`,
    },
    {
      met: o.majorityMet,
      label: MAJORITY_LABELS[numbers.majority],
      text:
        o.decisive > 0
          ? `${numbers.yes} von ${o.decisive} Ja- und Nein-Stimmen sind Ja (${percentOf(numbers.yes, o.decisive)} %)`
          : "Keine Ja- oder Nein-Stimmen",
    },
  ];
  return (
    <div className={`rounded-lg p-4 ${accepted ? "bg-success-soft" : "bg-warning-soft"}`}>
      <p className={`flex items-center gap-2 font-display text-h3 ${accepted ? "text-success-ink" : "text-warning-ink"}`}>
        <Icon size={20} strokeWidth={1.75} aria-hidden />
        {accepted ? "Angenommen" : "Nicht angenommen"}
      </p>
      <ul className="mt-3 flex flex-col gap-2 text-body text-ink">
        {rows.map((row) => (
          <li key={row.label}>
            <span className="font-semibold">
              {row.label} {row.met ? "erreicht" : "nicht erreicht"}:
            </span>{" "}
            {row.text}
          </li>
        ))}
      </ul>
      {numbers.abstain > 0 ? (
        <p className="mt-2 text-body-sm text-ink">Enthaltungen zählen zur Beteiligung, aber nicht zur Mehrheit.</p>
      ) : null}
    </div>
  );
}
