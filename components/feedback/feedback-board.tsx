"use client";

import { useState } from "react";
import { FeedbackThreadCard } from "@/components/feedback/feedback-thread";
import type { FeedbackThread } from "@/lib/feedback/load";

type Filter = "open" | "answered" | "all";
const filters: { id: Filter; label: string }[] = [
  { id: "open", label: "Offen" },
  { id: "answered", label: "Beantwortet" },
  { id: "all", label: "Alle" },
];

type Props = {
  threads: FeedbackThread[];
  canLead: boolean;
  canModerate: boolean;
  canReply: boolean;
  /** From ?filter=: links from the knowledge store open all threads, answered ones included. */
  initialFilter?: Filter;
};

/** Threads of a team with a filter by status. */
export function FeedbackBoard({ threads, canLead, canModerate, canReply, initialFilter = "open" }: Props) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const shown = filter === "all" ? threads : threads.filter((t) => t.status === filter);
  const count = (f: Filter) => (f === "all" ? threads.length : threads.filter((t) => t.status === f).length);

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Nach Status filtern" className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-strong px-4 text-body aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:font-semibold"
          >
            {f.label}
            <span className="text-body-sm text-ink-muted">{count(f.id)}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="rounded-lg border border-line bg-card p-4 text-body text-ink-muted">
          {threads.length === 0
            ? "Noch keine Fragen oder Hinweise. Stell die erste."
            : filter === "open"
              ? "Keine offenen Fragen. Alles beantwortet."
              : "Hier steht noch nichts."}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {shown.map((t) => (
            <li key={t.id}>
              <FeedbackThreadCard thread={t} canLead={canLead} canModerate={canModerate} canReply={canReply} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
