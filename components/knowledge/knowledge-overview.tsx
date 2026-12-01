import { Sparkles, TriangleAlert } from "lucide-react";
import type { createClient } from "@/lib/db/server";
import { KnowledgeFollowUp } from "@/components/knowledge/knowledge-follow-up";
import { AiRateLimitError } from "@/lib/ai/budget";
import { answerFromHits, type KnowledgeSearch } from "@/lib/knowledge/search";

type Props = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  query: string;
  search: KnowledgeSearch;
  teamId?: string;
  teamNames: Record<string, string>;
  /** Who searches, for the AI limit. */
  userId: string;
};

const card = "flex flex-col gap-4 rounded-lg border border-line bg-card p-4 shadow-card sm:p-6";

/**
 * AI overview above the results (step 8d), like a search engine: AsyncMeet answers from the best hits,
 * each statement with the numbers of the results it relies on. Streams in after the results.
 */
export async function KnowledgeOverview({ supabase, query, search, teamId, teamNames, userId }: Props) {
  let answer: Awaited<ReturnType<typeof answerFromHits>>;
  try {
    answer = await answerFromHits(supabase, query, search, undefined, userId);
  } catch (error) {
    return (
      <p role="status" className="flex items-start gap-2 rounded-lg border border-line bg-card p-4 text-body text-ink-muted">
        <TriangleAlert size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
        {error instanceof AiRateLimitError
          ? "Du hast gerade viele Fragen an AsyncMeet gestellt, deshalb gibt es diesmal keine Übersicht. In einer Minute geht es wieder. Die Ergebnisse unten sind vollständig."
          : "AsyncMeet ist gerade ausgelastet, deshalb gibt es diesmal keine Übersicht. Die Ergebnisse unten sind vollständig."}
      </p>
    );
  }

  const number = new Map(search.hits.map((h, i) => [h.id, i + 1]));
  const [lead, ...more] = answer.statements;
  const cite = (sources: (typeof answer.statements)[number]["sources"]) => (
    <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
      {sources.map((h) => (
        <a
          key={h.id}
          href={`#treffer-${number.get(h.id)}`}
          aria-label={`Quelle: Ergebnis ${number.get(h.id)}, ${h.title}`}
          className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-full bg-primary-soft px-1.5 font-mono text-xs text-ink hover:underline"
        >
          {number.get(h.id)}
        </a>
      ))}
    </span>
  );

  return (
    <section aria-labelledby="overview-heading" className={card}>
      <h2 id="overview-heading" className="flex items-center gap-2 text-h3">
        <Sparkles size={20} strokeWidth={1.75} aria-hidden />
        Übersicht von AsyncMeet
      </h2>
      {lead ? (
        <>
          <p className="text-body-lg text-ink">
            {lead.text}
            {cite(lead.sources)}
          </p>
          {more.length > 0 ? (
            <ul className="flex list-disc flex-col gap-2 pl-5">
              {more.map((s, i) => (
                <li key={i} className="text-body text-ink">
                  {s.text}
                  {cite(s.sources)}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="text-body text-ink-muted">
          In den besten Ergebnissen steht nichts dazu. AsyncMeet erfindet nichts dazu, schau dir die Ergebnisse unten an.
        </p>
      )}
      <p className="text-body-sm text-ink-muted">
        AsyncMeet fasst die {answer.consulted.length === 1 ? "beste Fundstelle" : `${answer.consulted.length} besten Ergebnisse`}{" "}
        zusammen, die Zahlen führen zur Quelle. Prüf wichtige Punkte im Original.
        {answer.model ? (
          <span className="mt-1 block font-mono text-xs">
            {answer.model} · Prompt {answer.promptVersion}
          </span>
        ) : null}
      </p>
      <KnowledgeFollowUp
        query={query}
        teamId={teamId}
        overview={answer.statements.map((s) => s.text).join(" ")}
        teamNames={teamNames}
      />
    </section>
  );
}

/** Placeholder while AsyncMeet writes the overview; the results below are already there. */
export function KnowledgeOverviewLoading() {
  return (
    <section aria-label="Übersicht von AsyncMeet" className={card}>
      <p role="status" className="flex items-center gap-2 text-h3">
        <Sparkles size={20} strokeWidth={1.75} aria-hidden />
        AsyncMeet liest die besten Ergebnisse …
      </p>
      <div aria-hidden className="flex flex-col gap-2">
        <span className="h-4 w-full rounded-sm bg-sunken motion-safe:animate-pulse" />
        <span className="h-4 w-11/12 rounded-sm bg-sunken motion-safe:animate-pulse" />
        <span className="h-4 w-2/3 rounded-sm bg-sunken motion-safe:animate-pulse" />
      </div>
    </section>
  );
}
