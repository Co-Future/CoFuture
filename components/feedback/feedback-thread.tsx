"use client";

import { CircleCheck, Clock, Crown, Lightbulb, MessageCircleQuestion } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import type { FeedbackThread as Thread } from "@/lib/feedback/load";
import { formatDateTime } from "@/lib/format";
import { feedbackReplySchema } from "@/lib/validation/feedback";

type Props = {
  thread: Thread;
  /** Team lead or organization owner: may set the status of every thread. */
  canLead: boolean;
  /** Organization owner: may delete every thread. */
  canModerate: boolean;
  /** Guests read but do not reply. */
  canReply: boolean;
};

/** One question or hint with its replies, status and actions. */
export function FeedbackThreadCard({ thread, canLead, canModerate, canReply }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const answered = thread.status === "answered";
  const canSetStatus = thread.isOwn || canLead;
  const canDelete = canModerate || (thread.isOwn && thread.replies.length === 0);
  const KindIcon = thread.kind === "question" ? MessageCircleQuestion : Lightbulb;

  async function setStatus(status: "open" | "answered") {
    setError(null);
    setPending(true);
    const result = await apiFetch(`/api/feedback/${thread.id}`, { method: "PATCH", body: { status } });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  async function remove() {
    setError(null);
    setPending(true);
    const result = await apiFetch(`/api/feedback/${thread.id}`, { method: "DELETE" });
    setPending(false);
    setConfirmDelete(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  const author = thread.authorName ?? "Anonym";
  return (
    <article
      id={`beitrag-${thread.id}`}
      aria-labelledby={`feedback-${thread.id}`}
      className="flex scroll-mt-24 flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card target:border-primary"
    >
      <p className="flex flex-wrap items-center gap-2 text-body-sm text-ink-muted">
        <span className="inline-flex items-center gap-1 rounded-full bg-sunken px-2 py-0.5">
          <KindIcon size={16} strokeWidth={1.75} aria-hidden />
          {thread.kind === "question" ? "Frage" : "Hinweis"}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${answered ? "bg-success-soft text-success-ink" : "bg-sunken"}`}
        >
          {answered ? <CircleCheck size={16} strokeWidth={1.75} aria-hidden /> : <Clock size={16} strokeWidth={1.75} aria-hidden />}
          {answered ? "Beantwortet" : "Offen"}
        </span>
        <span>
          {author}
          {thread.isOwn ? " (du)" : ""} · {formatDateTime(thread.createdAt)}
        </span>
      </p>
      {thread.briefing ? (
        <p className="text-body-sm text-ink-muted">
          Rückfrage zum Briefing{" "}
          <a href={`#briefing-${thread.briefing.id}`} className="text-primary underline">
            {thread.briefing.title}
          </a>
        </p>
      ) : null}
      <p id={`feedback-${thread.id}`} className="whitespace-pre-line text-body">
        {thread.body}
      </p>

      {thread.replies.length > 0 ? (
        <ul aria-label="Antworten" className="flex flex-col gap-2">
          {thread.replies.map((r) => (
            <li key={r.id} className="rounded-md bg-sunken p-3">
              <p className="flex flex-wrap items-center gap-2 text-body-sm text-ink-muted">
                <span className="font-semibold text-ink">
                  {r.authorName}
                  {r.isOwn ? " (du)" : ""}
                </span>
                {r.fromLead ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-0.5">
                    <Crown size={16} strokeWidth={1.75} aria-hidden />
                    Leitung
                  </span>
                ) : null}
                <span>{formatDateTime(r.createdAt)}</span>
              </p>
              <p className="mt-1 whitespace-pre-line text-body">{r.body}</p>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <FormError>{error}</FormError> : null}
      {canReply ? <ReplyForm threadId={thread.id} onDone={() => router.refresh()} /> : null}

      {canSetStatus || canDelete ? (
        <div className="flex flex-wrap gap-2">
          {canSetStatus ? (
            <Button variant="secondary" disabled={pending} onClick={() => setStatus(answered ? "open" : "answered")}>
              {answered ? "Wieder öffnen" : "Als beantwortet markieren"}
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
              <Button variant="secondary" disabled={pending} onClick={() => setConfirmDelete(true)}>
                Beitrag löschen
              </Button>
            )
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function ReplyForm({ threadId, onDone }: { threadId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = feedbackReplySchema.safeParse({ body });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Antwort.");
    setError(null);
    setPending(true);
    const result = await apiFetch(`/api/feedback/${threadId}/replies`, { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    setBody("");
    setOpen(false);
    onDone();
  }

  if (!open) {
    return (
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Antwort schreiben
        </Button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      {error ? <FormError>{error}</FormError> : null}
      <TextAreaField
        id={`feedback-reply-${threadId}`}
        name="reply"
        label="Deine Antwort"
        rows={3}
        maxLength={4000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        hint="Antworten erscheinen mit deinem Anzeigenamen."
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          Antwort senden
        </Button>
        <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
          Abbrechen
        </Button>
      </div>
    </form>
  );
}
