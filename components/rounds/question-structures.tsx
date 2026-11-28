import { CircleDashed, ListChecks, Quote, Sparkles, Target, TriangleAlert, Workflow } from "lucide-react";
import type { FieldKey, Severity, Structure, StructureField, StructureKind } from "@/lib/ai/structures";
import { PersonChip } from "@/components/rounds/exchange-ui";
import { weightLabel, weightOf } from "@/lib/exchange/weights";

/**
 * Structure analysis (ADR 014): processes, use cases, problems and requirements AsyncMeet read from the
 * answers to one question. Everything shows its sources; what AsyncMeet inferred is marked as such.
 * Server and client safe: types only from lib/ai, no model code.
 */

type Props = {
  structures: Structure[];
  overview: { text: string; source_ids: string[] } | null;
  failed: boolean;
  /** Internal source id (pseudonym) → display name. */
  names: Record<string, string>;
  /** Source ids (pseudonyms) of everyone who answered this question. */
  answerIds: string[];
};

const KIND: Record<StructureKind, { label: string; Icon: typeof Workflow; badge: string }> = {
  process: { label: "Ablauf", Icon: Workflow, badge: "bg-primary-soft text-ink" },
  problem: { label: "Problem", Icon: TriangleAlert, badge: "bg-warning-soft text-warning-ink" },
  use_case: { label: "Anwendungsfall", Icon: Target, badge: "bg-success-soft text-success-ink" },
  requirement: { label: "Anforderung", Icon: ListChecks, badge: "bg-sunken text-ink" },
};

const FIELD: Record<FieldKey, string> = {
  trigger: "Auslöser",
  step: "Schritt",
  role: "Beteiligt",
  pain_point: "Hakt bei",
  actor: "Wer",
  goal: "Ziel",
  benefit: "Nutzen",
  impact: "Folge",
  reason: "Grund",
};

const SEVERITY: Record<Severity, string> = { low: "gering", medium: "mittel", high: "hoch" };

function Derived() {
  return (
    <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-sunken px-2 py-0.5 align-middle text-body-sm text-ink-muted">
      <Sparkles size={16} strokeWidth={1.75} aria-hidden />
      gedeutet
    </span>
  );
}

function FieldValue({ field }: { field: StructureField }) {
  return (
    <>
      <span className="text-ink">{field.value}</span>
      {field.basis === "derived" ? <Derived /> : null}
      {field.quote ? (
        <span className="mt-1 flex items-start gap-1 text-body-sm text-ink-muted">
          <Quote size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
          <span>„{field.quote}“</span>
        </span>
      ) : null}
    </>
  );
}

function StructureCard({ s, names, answerIds }: { s: Structure; names: Record<string, string>; answerIds: string[] }) {
  const k = KIND[s.kind];
  const steps = s.fields.filter((f) => f.key === "step");
  const others = s.fields.filter((f) => f.key !== "step");
  const who = s.source_ids.map((id) => names[id]).filter(Boolean);
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-body-sm ${k.badge}`}>
          <k.Icon size={16} strokeWidth={1.75} aria-hidden />
          {k.label}
        </span>
        <span className="text-body-sm text-ink-muted">{weightLabel(weightOf(s.source_ids, answerIds))}</span>
        {s.incomplete ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-sunken px-2 py-0.5 text-body-sm text-ink-muted">
            <CircleDashed size={16} strokeWidth={1.75} aria-hidden />
            unvollständig beschrieben
          </span>
        ) : null}
      </div>
      <div>
        <p className="font-display text-body font-semibold text-ink">{s.title}</p>
        {s.summary ? <p className="text-body text-ink">{s.summary}</p> : null}
      </div>

      {steps.length > 0 ? (
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-body">
          {steps.map((f, i) => (
            <li key={i}>
              <FieldValue field={f} />
            </li>
          ))}
        </ol>
      ) : null}

      {others.length > 0 ? (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-body sm:grid-cols-[max-content_1fr]">
          {others.map((f, i) => (
            <div key={i} className="contents">
              <dt className="text-label text-ink-muted">{FIELD[f.key]}</dt>
              <dd className="flex flex-col">
                <span>
                  <FieldValue field={f} />
                </span>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {s.variants.length > 0 ? (
        <div>
          <p className="text-label text-ink-muted">Varianten</p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body">
            {s.variants.map((v, i) => (
              <li key={i}>
                {v.text} <span className="text-body-sm text-ink-muted">({v.source_ids.map((id) => names[id]).filter(Boolean).join(", ")})</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {s.user_story ? (
        <p className="text-body text-ink">
          {s.user_story}
          <Derived />
        </p>
      ) : null}

      {s.severity ? (
        <p className="text-body-sm text-ink-muted">Einschätzung von AsyncMeet, wie schwer es wiegt: {SEVERITY[s.severity]}</p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {who.map((n, j) => (
          <PersonChip key={`${n}-${j}`} name={n} />
        ))}
      </div>
    </li>
  );
}

export function QuestionStructures({ structures, overview, failed, names, answerIds }: Props) {
  return (
    <section aria-label="Abläufe und Anforderungen" className="flex flex-col gap-3 border-t border-line pt-4">
      <div>
        <h4 className="flex items-center gap-2 font-display text-body font-semibold text-ink">
          <Workflow size={20} strokeWidth={1.75} aria-hidden />
          Abläufe und Anforderungen
        </h4>
        <p className="text-body-sm text-ink-muted">
          AsyncMeet liest heraus, wie Arbeit heute läuft, wo es hakt und was gebraucht wird. Gedeutetes ist markiert, Zitate
          stehen wörtlich in den Antworten.
        </p>
      </div>

      {failed ? (
        <p className="text-body text-ink-muted">Für diese Frage konnten keine Abläufe und Anforderungen erkannt werden.</p>
      ) : structures.length === 0 ? (
        <p className="text-body text-ink-muted">In diesen Antworten stecken keine Abläufe, Probleme oder Anforderungen.</p>
      ) : (
        <>
          {overview ? (
            <p className="text-body text-ink">
              {overview.text}
              <Derived />
            </p>
          ) : null}
          <ul className="flex flex-col gap-3">
            {structures.map((s, i) => (
              <StructureCard key={`${s.title}-${i}`} s={s} names={names} answerIds={answerIds} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
