import { ChartColumn, MessageCircleQuestion, MessagesSquare, Vote } from "lucide-react";
import Link from "next/link";
import { FORM_CHOICES, FORM_LABELS, type RoundForm } from "@/lib/rounds/forms";

const ICONS = { question: MessageCircleQuestion, exchange: MessagesSquare, poll: ChartColumn, vote: Vote } as const;

/** First step of a new round: the goal decides the form (ADR 014). */
export function FormPicker({ hrefFor }: { hrefFor: Record<RoundForm, string> }) {
  return (
    <section aria-labelledby="goal-heading">
      <h2 id="goal-heading" className="mb-4 text-h2">
        Was möchtest du erreichen?
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2">
        {FORM_CHOICES.map(({ form, goal, description, example }) => {
          const Icon = ICONS[form];
          return (
            <li key={form}>
              <Link
                href={hrefFor[form]}
                className="flex h-full flex-col gap-2 rounded-lg border border-line bg-card p-5 shadow-card hover:border-border-strong"
              >
                <span className="flex items-center gap-2 text-label text-primary">
                  <Icon size={20} strokeWidth={1.75} aria-hidden />
                  {FORM_LABELS[form]}
                </span>
                <span className="text-h3">{goal}</span>
                <span className="text-body text-ink">{description}</span>
                <span className="text-body-sm text-ink-muted">Zum Beispiel: „{example}“</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
