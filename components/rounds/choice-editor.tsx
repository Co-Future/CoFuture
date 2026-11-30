"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Card, QuestionNumber } from "@/components/rounds/exchange-ui";
import { Button, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import type { AnswerType } from "@/lib/rounds/forms";

type Question = { id: string; number: number; body: string; type: AnswerType; options: string[] };
type Choice = { choice: number[]; comment: string };
type Props = { roundId: string; form: "poll" | "vote"; questions: Question[]; saved: Record<string, Choice> };

/** Choose answers in a poll or vote. Changeable until the round closes, always with names for now. */
export function ChoiceEditor({ roundId, form, questions, saved }: Props) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, Choice>>(saved);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const vote = form === "vote";
  const answerOf = (id: string): Choice => answers[id] ?? { choice: [], comment: "" };
  const set = (id: string, patch: Partial<Choice>) => {
    setStatus(null);
    setAnswers((a) => ({ ...a, [id]: { ...(a[id] ?? { choice: [], comment: "" }), ...patch } }));
  };

  async function save(next: Record<string, Choice>) {
    setError(null);
    setStatus(null);
    if (questions.some((q) => next[q.id]?.comment.trim() && !next[q.id]?.choice.length)) {
      setError(vote ? "Wähl Ja, Nein oder Enthaltung, damit deine Begründung gespeichert wird." : "Wähl zu jedem Kommentar auch eine Antwort.");
      return;
    }
    setPending(true);
    const result = await apiFetch<{ pseudonym: string | null }>(`/api/rounds/${roundId}/answers`, {
      method: "PUT",
      body: { answers: questions.map((q) => ({ questionId: q.id, choice: next[q.id]?.choice ?? [], comment: next[q.id]?.comment ?? "" })) },
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setAnswers(next);
    setStatus(
      result.data.pseudonym
        ? `${vote ? "Stimme" : "Antworten"} gespeichert. Bis zum Schließen kannst du alles ändern.`
        : `${vote ? "Deine Stimme ist" : "Deine Antworten sind"} entfernt.`,
    );
    router.refresh();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!questions.some((q) => answerOf(q.id).choice.length > 0)) {
      setError(vote ? "Wähl Ja, Nein oder Enthaltung." : "Wähl mindestens eine Antwort.");
      return;
    }
    void save(answers);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <p className="rounded-md bg-primary-soft px-3 py-2 text-body text-ink">
        <span className="font-semibold">Mit Namen.</span> Nach dem Schließen ist sichtbar,{" "}
        {vote ? "wie du abgestimmt hast" : "was du geantwortet hast"}. Bis dahin siehst nur du es.
      </p>
      {error ? <FormError>{error}</FormError> : null}
      <ol className="flex flex-col gap-4">
        {questions.map((q) => {
          const current = answerOf(q.id);
          const multiple = q.type === "multiple";
          return (
            <li key={q.id}>
              <Card className="flex flex-col gap-4">
                <fieldset>
                  <legend className="mb-3 flex items-start gap-3">
                    {vote ? null : <QuestionNumber n={q.number} />}
                    <span className="font-display text-h3 text-ink">{q.body}</span>
                  </legend>
                  <div className={q.type === "scale" ? "flex flex-wrap gap-2" : "flex flex-col gap-2"}>
                    {q.options.map((option, i) => {
                      const on = current.choice.includes(i);
                      return (
                        <label
                          key={i}
                          className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-body has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${
                            on ? "border-primary bg-primary-soft" : "border-line bg-card"
                          }`}
                        >
                          <input
                            type={multiple ? "checkbox" : "radio"}
                            name={`choice-${q.id}`}
                            checked={on}
                            onChange={() =>
                              set(q.id, {
                                choice: multiple ? (on ? current.choice.filter((c) => c !== i) : [...current.choice, i]) : [i],
                              })
                            }
                            className="size-5 accent-primary"
                          />
                          {option}
                        </label>
                      );
                    })}
                  </div>
                  {multiple ? <p className="mt-2 text-body-sm text-ink-muted">Mehrere Antworten möglich.</p> : null}
                  {q.type === "scale" ? <p className="mt-2 text-body-sm text-ink-muted">1 ist am niedrigsten, 5 am höchsten.</p> : null}
                </fieldset>
                <TextAreaField
                  id={`comment-${q.id}`}
                  label={vote ? "Begründung (freiwillig)" : "Kommentar (freiwillig)"}
                  rows={2}
                  maxLength={2000}
                  value={current.comment}
                  onChange={(e) => set(q.id, { comment: e.target.value })}
                />
                {!vote && current.choice.length > 0 ? (
                  <div>
                    <Button type="button" variant="secondary" onClick={() => set(q.id, { choice: [], comment: "" })}>
                      Auswahl zurücksetzen
                    </Button>
                  </div>
                ) : null}
              </Card>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Wird gespeichert …" : vote ? "Stimme speichern" : "Antworten speichern"}
        </Button>
        {Object.keys(saved).length > 0 ? (
          <Button type="button" variant="secondary" disabled={pending} onClick={() => void save({})}>
            {vote ? "Stimme zurückziehen" : "Antworten entfernen"}
          </Button>
        ) : null}
        <p role="status" className="text-body-sm text-success-ink">
          {status ?? (Object.keys(saved).length > 0 ? "Gespeichert. Du kannst bis zum Schließen alles ändern." : null)}
        </p>
      </div>
    </form>
  );
}
