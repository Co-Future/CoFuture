import type { Protocol, ProtocolPoint } from "@/lib/ai/meeting-protocol";
import type { Segment } from "@/lib/stt/meeting";

export const clock = (s: number) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor((s % 3600) / 60)).padStart(Math.floor(s / 3600) ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Protocol with timestamps as sources; each links to the passage in the transcript below. */
export function MeetingProtocol({ protocol, segments }: { protocol: Protocol; segments: Segment[] }) {
  const byId = new Map(segments.map((s) => [s.id, s]));
  const sources = (p: ProtocolPoint) => (
    <span className="mt-1 flex flex-wrap gap-x-2 text-body-sm text-ink-muted">
      Quelle:
      {p.segment_ids.map((id) => {
        const s = byId.get(id);
        return s ? (
          <a key={id} href={`#t-${id}`} className="font-mono text-primary underline">
            {clock(s.start)}
          </a>
        ) : null;
      })}
    </span>
  );
  const block = (title: string, items: ProtocolPoint[], empty: string, extra?: (p: ProtocolPoint, i: number) => string | null) => (
    <section>
      <h3 className="mb-2 text-h3">{title}</h3>
      {items.length === 0 ? (
        <p className="text-body text-ink-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((p, i) => (
            <li key={i} className="rounded-md border border-line bg-card px-3 py-2">
              <span className="text-body">{p.text}</span>
              {extra?.(p, i) ? <span className="block text-body-sm text-ink-muted">{extra(p, i)}</span> : null}
              {sources(p)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  return (
    <div className="flex flex-col gap-6">
      {block("Zusammenfassung", protocol.summary, "Keine Zusammenfassung.")}
      {block("Beschlüsse", protocol.decisions, "Keine Beschlüsse gefasst.")}
      {block("Aufgaben", protocol.tasks, "Keine Aufgaben genannt.", (_p, i) => {
        const t = protocol.tasks[i];
        return [t.owner, t.due].filter(Boolean).join(" · ") || null;
      })}
      {block("Offene Fragen", protocol.open_questions, "Nichts offen geblieben.")}
    </div>
  );
}
