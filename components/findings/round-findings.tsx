import { Lightbulb, ListChecks, TriangleAlert, Workflow } from "lucide-react";
import type { ReactNode } from "react";

export type FindingRow = {
  id: string;
  question_id: string;
  kind: string;
  title: string;
  basis: string;
  quote: string | null;
  details: Record<string, string | string[]>;
  severity: string;
  source_ids: string[];
};

const KINDS: { kind: string; title: string; icon: ReactNode }[] = [
  { kind: "process", title: "Abläufe", icon: <Workflow size={20} strokeWidth={1.75} aria-hidden /> },
  { kind: "use_case", title: "Anwendungsfälle", icon: <Lightbulb size={20} strokeWidth={1.75} aria-hidden /> },
  { kind: "problem", title: "Probleme", icon: <TriangleAlert size={20} strokeWidth={1.75} aria-hidden /> },
  { kind: "requirement", title: "Anforderungen", icon: <ListChecks size={20} strokeWidth={1.75} aria-hidden /> },
];
const SEVERITY: Record<string, string> = { high: "Wichtig", medium: "Mittel", low: "Klein" };

/** Processes, use cases, problems and requirements of an exchange, each marked literal or derived. */
export function RoundFindings({ findings, names }: { findings: FindingRow[]; names: Record<string, string> }) {
  const who = (ids: string[]) => ids.map((id) => names[id] ?? id).join(", ");
  return (
    <div className="flex flex-col gap-6">
      {KINDS.map(({ kind, title, icon }) => {
        const items = findings.filter((f) => f.kind === kind);
        if (items.length === 0) return null;
        return (
          <section key={kind}>
            <h3 className="mb-2 flex items-center gap-2 text-h3">
              {icon}
              {title}
            </h3>
            <ul className="flex flex-col gap-2">
              {items.map((f) => (
                <li key={f.id} className="flex flex-col gap-2 rounded-md border border-line bg-card px-3 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-body font-semibold">{f.title}</span>
                    <span className={`rounded-full px-2 text-caption ${f.basis === "literal" ? "bg-success-soft text-ink" : "bg-sunken text-ink"}`}>
                      {f.basis === "literal" ? "wörtlich" : "abgeleitet"}
                    </span>
                    <span className="rounded-full bg-sunken px-2 text-caption text-ink">{SEVERITY[f.severity] ?? f.severity}</span>
                  </div>
                  <Details kind={f.kind} details={f.details} />
                  {f.quote ? <blockquote className="border-l-2 border-line pl-3 text-body-sm text-ink-muted">„{f.quote}“</blockquote> : null}
                  <span className="text-body-sm text-ink-muted">
                    Quelle: {who(f.source_ids)} ({f.source_ids.length === 1 ? "1 Antwort" : `${f.source_ids.length} Antworten`})
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Details({ kind, details }: { kind: string; details: FindingRow["details"] }) {
  const text = (k: string) => (typeof details[k] === "string" ? (details[k] as string) : "");
  const list = (k: string) => (Array.isArray(details[k]) ? (details[k] as string[]) : []);
  if (kind === "process") {
    return (
      <div className="flex flex-col gap-1 text-body">
        <p>
          <span className="font-semibold">Auslöser:</span> {text("trigger")}
        </p>
        <ol className="list-decimal pl-6">
          {list("steps").map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
        {list("actors").length ? (
          <p>
            <span className="font-semibold">Beteiligt:</span> {list("actors").join(", ")}
          </p>
        ) : null}
        {text("pain_point") ? (
          <p>
            <span className="font-semibold">Hakt bei:</span> {text("pain_point")}
          </p>
        ) : null}
      </div>
    );
  }
  if (kind === "use_case") {
    return (
      <p className="text-body">
        <span className="font-semibold">{text("actor")}</span> will {text("goal")}
        {text("benefit") ? <>. Nutzen: {text("benefit")}</> : null}
      </p>
    );
  }
  return <p className="text-body">{text("description")}</p>;
}
