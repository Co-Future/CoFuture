import { EyeOff } from "lucide-react";
import Link from "next/link";
import { formatDate } from "@/lib/format";
import { formatAverage, moodAverage, type MoodPoint } from "@/lib/mood";
import { participationText } from "@/lib/rounds/forms";

const SCALE = [5, 4, 3, 2, 1];
const MAX_BARS = 12;
// Plot area in px: h-48 (192) minus the date row (pb-6, 24). Grid lines sit at 1 to 5 across it.
const PLOT_HEIGHT = 168;

/**
 * Average mood per closed Stimmungsbild, oldest left. One series, so no legend: the heading names it.
 * Each bar links to its round and shows details on hover and focus. Hidden results (fewer than
 * 5 answers) stay an empty slot. The table below carries the same numbers for screen readers.
 */
export function MoodChart({ points }: { points: MoodPoint[] }) {
  const shown = points.slice(-MAX_BARS);
  const lastVisible = [...shown].reverse().find((p) => moodAverage(p.counts) !== null);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3" aria-hidden>
        {/* Recessive axis: scale values with faint grid lines behind the bars. */}
        <div className="flex h-48 flex-col justify-between pb-6 text-caption text-ink-muted">
          {SCALE.map((v) => (
            <span key={v} className="leading-none">
              {v}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          <div className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
            {SCALE.map((v) => (
              <div key={v} className="border-t border-line" />
            ))}
          </div>
          <ol className="relative flex h-48 items-end gap-0.5 overflow-x-auto">
            {shown.map((p) => {
              const avg = moodAverage(p.counts);
              const label = formatDate(p.closedAt);
              return (
                <li key={p.roundId} className="group relative flex h-full min-w-11 flex-1 flex-col justify-end">
                  <Link
                    href={`/app/runden/${p.roundId}`}
                    tabIndex={-1}
                    className="flex flex-1 flex-col justify-end pb-6 outline-none"
                  >
                    {avg === null ? (
                      <span className="mx-auto mb-0 flex h-10 w-full max-w-10 items-center justify-center rounded-t-sm border border-dashed border-border-strong text-ink-muted">
                        <EyeOff size={16} strokeWidth={1.75} />
                      </span>
                    ) : (
                      <span className="relative mx-auto block w-full max-w-10">
                        {p === lastVisible ? (
                          <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-caption font-semibold text-ink">
                            {formatAverage(avg)}
                          </span>
                        ) : null}
                        <span
                          className="block rounded-t-sm bg-primary"
                          style={{ height: `${Math.max(4, ((avg - 1) / 4) * PLOT_HEIGHT)}px` }}
                        />
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 truncate text-center text-caption text-ink-muted">
                      {label.slice(0, 5)}
                    </span>
                  </Link>
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-max max-w-56 -translate-x-1/2 rounded-md bg-card px-3 py-2 text-body-sm text-ink shadow-overlay group-hover:block">
                    <span className="block font-semibold">{label}</span>
                    {avg === null ? "Verborgen, weniger als 5 Antworten" : `Durchschnitt ${formatAverage(avg)} von 5`}
                    <span className="block text-ink-muted">{participationText(p.answered, p.asked)}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <table className="w-full text-left text-body-sm">
        <caption className="sr-only">Stimmungsbild je Termin</caption>
        <thead className="text-label text-ink-muted">
          <tr>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Geschlossen am
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Durchschnitt
            </th>
            <th scope="col" className="py-2 font-semibold">
              Beteiligung
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {[...points].reverse().map((p) => {
            const avg = moodAverage(p.counts);
            return (
              <tr key={p.roundId}>
                <td className="py-2 pr-4">
                  <Link href={`/app/runden/${p.roundId}`} className="text-primary underline">
                    {formatDate(p.closedAt)}
                  </Link>
                </td>
                <td className="py-2 pr-4">
                  {avg === null ? (
                    <span className="inline-flex items-center gap-1 text-ink-muted">
                      <EyeOff size={16} strokeWidth={1.75} aria-hidden />
                      verborgen
                    </span>
                  ) : (
                    `${formatAverage(avg)} von 5`
                  )}
                </td>
                <td className="py-2 text-ink-muted">{participationText(p.answered, p.asked)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
