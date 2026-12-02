import { CircleAlert, CircleCheck, ListTodo } from "lucide-react";
import type { ReactNode } from "react";
import type { StatusReport as Report } from "@/lib/ai/status-report";

/** Status report of a Statusrunde. Sources are pseudonyms; names maps them to the names shown in the round. */
export function StatusReport({ report, names }: { report: Report; names: Record<string, string> }) {
  const who = (ids: string[]) => ids.map((id) => names[id] ?? id).join(", ");
  return (
    <div className="flex flex-col gap-6">
      <Block icon={<CircleCheck size={20} strokeWidth={1.75} aria-hidden />} title="Fortschritt" empty="Nichts genannt.">
        {report.progress.map((p, i) => (
          <Point key={i} text={p.text} source={who(p.source_ids)} />
        ))}
      </Block>
      <Block icon={<CircleAlert size={20} strokeWidth={1.75} aria-hidden />} title="Blocker" empty="Keine Blocker genannt.">
        {report.blockers.map((p, i) => (
          <Point key={i} text={p.text} source={who(p.source_ids)} />
        ))}
      </Block>
      <Block icon={<ListTodo size={20} strokeWidth={1.75} aria-hidden />} title="Aufgaben" empty="Keine Aufgaben genannt.">
        {report.tasks.map((t, i) => (
          <li key={i} className="flex flex-col gap-1 rounded-md border border-line bg-card px-3 py-2">
            <span className="text-body">{t.text}</span>
            <span className="text-body-sm text-ink-muted">
              {t.owner ? `${names[t.owner] ?? t.owner}` : "ohne Zuständigkeit"}
              {t.due ? ` · ${t.due}` : ""} · Quelle: {who(t.source_ids)}
            </span>
          </li>
        ))}
      </Block>
    </div>
  );
}

function Block({ icon, title, empty, children }: { icon: ReactNode; title: string; empty: string; children: ReactNode[] }) {
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-h3">
        {icon}
        {title}
      </h3>
      {children.length === 0 ? (
        <p className="text-body text-ink-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">{children}</ul>
      )}
    </section>
  );
}

function Point({ text, source }: { text: string; source: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-md border border-line bg-card px-3 py-2">
      <span className="text-body">{text}</span>
      <span className="text-body-sm text-ink-muted">Quelle: {source}</span>
    </li>
  );
}
