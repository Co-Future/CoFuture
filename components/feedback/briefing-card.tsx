"use client";

import { Megaphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { Button, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import type { Briefing } from "@/lib/feedback/load";
import { formatDateTime } from "@/lib/format";

type Props = { teamId: string; briefing: Briefing; canAsk: boolean; canModerate: boolean };

/** A briefing of the lead with its follow-up questions count and a form to ask one. */
export function BriefingCard({ teamId, briefing, canAsk, canModerate }: Props) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canDelete = briefing.isOwn || canModerate;

  async function remove() {
    setPending(true);
    const result = await apiFetch(`/api/briefings/${briefing.id}`, { method: "DELETE" });
    setPending(false);
    setConfirmDelete(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  return (
    <article
      id={`briefing-${briefing.id}`}
      aria-labelledby={`briefing-title-${briefing.id}`}
      className="flex scroll-mt-24 flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card target:border-primary"
    >
      <p className="flex flex-wrap items-center gap-2 text-body-sm text-ink-muted">
        <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-primary">
          <Megaphone size={16} strokeWidth={1.75} aria-hidden />
          Briefing
        </span>
        <span>
          {briefing.authorName}
          {briefing.isOwn ? " (du)" : ""} · {formatDateTime(briefing.createdAt)}
        </span>
      </p>
      <h3 id={`briefing-title-${briefing.id}`} className="text-h3">
        {briefing.title}
      </h3>
      <p className="max-w-[680px] whitespace-pre-line text-body">{briefing.body}</p>
      <p className="text-body-sm text-ink-muted">
        {briefing.questionCount === 0
          ? "Noch keine Rückfragen."
          : `${briefing.questionCount} ${briefing.questionCount === 1 ? "Rückfrage" : "Rückfragen"}, davon ${briefing.openCount} offen. Sie stehen unten bei den Beiträgen.`}
      </p>
      {error ? <FormError>{error}</FormError> : null}
      {asking ? (
        <div className="flex flex-col gap-2 rounded-md bg-sunken p-3">
          <FeedbackForm teamId={teamId} briefingId={briefing.id} onDone={() => setAsking(false)} />
          <div>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Abbrechen
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {canAsk ? (
            <Button variant="secondary" onClick={() => setAsking(true)}>
              Rückfrage stellen
            </Button>
          ) : null}
          {canDelete ? (
            confirmDelete ? (
              <>
                <Button variant="secondary" disabled={pending} onClick={() => setConfirmDelete(false)}>
                  Abbrechen
                </Button>
                <Button disabled={pending} onClick={remove}>
                  Löschen bestätigen
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={() => setConfirmDelete(true)}>
                Briefing löschen
              </Button>
            )
          ) : null}
        </div>
      )}
    </article>
  );
}
