"use client";

import { CornerDownRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { knowledgeHref } from "@/lib/knowledge/href";
import type { KnowledgeAnswer } from "@/lib/knowledge/search";
import { knowledgeQuestionSchema, MAX_FOLLOW_UPS } from "@/lib/validation/knowledge";

type Turn = { question: string; answer: KnowledgeAnswer | null; error: string | null };

type Props = {
  /** The search the overview belongs to. */
  query: string;
  teamId?: string;
  /** The overview's statements, so the first follow-up knows what was already said. */
  overview: string;
  teamNames: Record<string, string>;
};

const KIND = { overview: "Zusammenfassung", cluster: "Themengruppe", decision: "Beschluss", feedback: "Rückkanal" } as const;
const joined = (a: KnowledgeAnswer | null) => (a ? a.statements.map((s) => s.text).join(" ") : "");

/**
 * Follow-up questions under the AI overview (step 8d), like the AI mode of a search engine. The conversation
 * lives on this page only; each answer has its own numbered sources from the knowledge store.
 */
export function KnowledgeFollowUp({ query, teamId, overview, teamNames }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const pending = turns.some((t) => !t.answer && !t.error);
  const left = MAX_FOLLOW_UPS - turns.length;

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const history = [
      { question: query, answer: overview },
      ...turns.filter((t) => t.answer).map((t) => ({ question: t.question, answer: joined(t.answer) })),
    ];
    const parsed = knowledgeQuestionSchema.safeParse({ question, team: teamId, followUp: { context: query, history } });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Frage.");
    setError(null);
    const index = turns.length;
    setTurns((prev) => [...prev, { question: parsed.data.question, answer: null, error: null }]);
    setQuestion("");
    const result = await apiFetch<KnowledgeAnswer>("/api/knowledge/ask", { method: "POST", body: parsed.data });
    setTurns((prev) =>
      prev.map((t, i) => (i !== index ? t : result.ok ? { ...t, answer: result.data } : { ...t, error: result.error.message })),
    );
  }

  return (
    <div className="flex flex-col gap-4 border-t border-line pt-4">
      {turns.length > 0 ? (
        <ol aria-label="Bisherige Nachfragen" className="flex flex-col gap-5">
          {turns.map((t, i) => (
            <li key={i} className="flex flex-col gap-2">
              <p className="flex items-start gap-2 self-end rounded-lg bg-sunken px-3 py-2 text-body">
                <CornerDownRight size={16} strokeWidth={1.75} aria-hidden className="mt-1 shrink-0" />
                {t.question}
              </p>
              <TurnAnswer turn={t} teamNames={teamNames} />
            </li>
          ))}
        </ol>
      ) : null}

      {left > 0 ? (
        <form onSubmit={ask} noValidate className="flex flex-col gap-2">
          {error ? <FormError>{error}</FormError> : null}
          <label htmlFor="follow-up" className="text-label">
            Nachfragen
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="follow-up"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={300}
              placeholder="z. B. Wer hat das entschieden? Was ist mit Teilzeit?"
              className="min-h-11 flex-1 rounded-md border border-border-strong bg-card px-3 text-body text-ink"
            />
            <Button type="submit" variant="secondary" disabled={pending}>
              Frage stellen
            </Button>
          </div>
          <p className="text-body-sm text-ink-muted">
            AsyncMeet antwortet aus dem Wissensspeicher und kennt das Gespräch auf dieser Seite. Noch {left}{" "}
            {left === 1 ? "Nachfrage" : "Nachfragen"}, danach bitte neu suchen.
          </p>
        </form>
      ) : (
        <p className="text-body-sm text-ink-muted">Für weitere Fragen starte bitte eine neue Suche.</p>
      )}
    </div>
  );
}

function TurnAnswer({ turn, teamNames }: { turn: Turn; teamNames: Record<string, string> }) {
  if (turn.error) {
    return (
      <p role="alert" className="text-body text-danger-ink">
        {turn.error}
      </p>
    );
  }
  if (!turn.answer) {
    return (
      <p role="status" className="flex items-center gap-2 text-body text-ink-muted">
        <Sparkles size={16} strokeWidth={1.75} aria-hidden />
        AsyncMeet sucht und antwortet …
      </p>
    );
  }
  const { statements, consulted } = turn.answer;
  if (statements.length === 0) {
    return (
      <p className="text-body text-ink-muted">
        {consulted.length === 0
          ? "Dazu steht nichts im Wissensspeicher."
          : "Dazu steht in den gefundenen Einträgen nichts. AsyncMeet erfindet nichts dazu."}
      </p>
    );
  }
  const number = new Map(consulted.map((h, i) => [h.id, i + 1]));
  const used = consulted.filter((h) => statements.some((s) => s.sources.some((x) => x.id === h.id)));
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {statements.map((s, i) => (
          <li key={i} className="text-body text-ink">
            {s.text}
            <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
              {s.sources.map((h) => (
                <Link
                  key={h.id}
                  href={knowledgeHref(h)}
                  aria-label={`Quelle ${number.get(h.id)}: ${h.title}`}
                  className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-full bg-primary-soft px-1.5 font-mono text-xs text-ink hover:underline"
                >
                  {number.get(h.id)}
                </Link>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <details className="text-body-sm">
        <summary className="min-h-11 cursor-pointer content-center text-primary underline">
          {used.length === 1 ? "1 Quelle" : `${used.length} Quellen`}
        </summary>
        <ol className="mt-1 flex flex-col gap-1">
          {used.map((h) => (
            <li key={h.id} className="flex items-start gap-2">
              <span className="font-mono text-xs text-ink-muted">{number.get(h.id)}</span>
              <Link href={knowledgeHref(h)} className="underline">
                {h.title}
              </Link>
              <span className="text-ink-muted">
                {KIND[h.kind]} · {teamNames[h.teamId] ?? "Team"}
              </span>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
