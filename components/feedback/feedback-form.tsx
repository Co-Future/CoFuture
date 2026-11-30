"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { createFeedbackSchema, type FeedbackKind } from "@/lib/validation/feedback";

const kindLabels: Record<FeedbackKind, string> = { question: "Frage", hint: "Hinweis" };

type Props = {
  teamId: string;
  /** A follow-up question to this briefing: always a question, compact form. */
  briefingId?: string;
  onDone?: () => void;
};

/** Ask the team a question or leave a hint. Named by default, anonymous on request. */
export function FeedbackForm({ teamId, briefingId, onDone }: Props) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<FeedbackKind>("question");
  const [anonymous, setAnonymous] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = createFeedbackSchema.safeParse({ body, kind: briefingId ? "question" : kind, anonymous, briefingId });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Prüf deinen Beitrag.");
      return;
    }
    setPending(true);
    const result = await apiFetch(`/api/teams/${teamId}/feedback`, { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setBody("");
    setAnonymous(false);
    onDone?.();
    router.refresh();
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className={briefingId ? "flex flex-col gap-3" : "flex flex-col gap-4 rounded-lg border border-line bg-card p-4 shadow-card"}
    >
      {error ? <FormError>{error}</FormError> : null}
      {briefingId ? null : (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-label">Art</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(kindLabels) as FeedbackKind[]).map((k) => (
              <label
                key={k}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border-strong px-3 text-body has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary"
              >
                <input
                  type="radio"
                  name="feedback-kind"
                  value={k}
                  checked={kind === k}
                  onChange={() => setKind(k)}
                  className="size-4 accent-primary"
                />
                {kindLabels[k]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <TextAreaField
        id={briefingId ? `feedback-body-${briefingId}` : "feedback-body"}
        name="body"
        label={briefingId ? "Deine Rückfrage" : kind === "question" ? "Deine Frage" : "Dein Hinweis"}
        rows={briefingId ? 3 : 4}
        maxLength={2000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        hint="Alle im Team sehen den Beitrag und die Antworten."
      />
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-body">
        <input
          type="checkbox"
          checked={anonymous}
          onChange={(event) => setAnonymous(event.target.checked)}
          className="mt-1 size-5 accent-primary"
        />
        <span>
          Anonym senden
          <span className="block text-body-sm text-ink-muted">
            Niemand sieht, dass der Beitrag von dir ist, auch die Leitung nicht. Als beantwortet markieren oder löschen kannst du
            ihn trotzdem.
          </span>
        </span>
      </label>
      <div>
        <Button type="submit" disabled={pending}>
          {briefingId ? "Rückfrage senden" : kind === "question" ? "Frage senden" : "Hinweis senden"}
        </Button>
      </div>
    </form>
  );
}
