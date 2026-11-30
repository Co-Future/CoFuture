"use client";

import { CircleCheck, Layers } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import type { FeedbackBundle } from "@/lib/feedback/load";
import { formatDateTime } from "@/lib/format";

type Props = { teamId: string; bundle: FeedbackBundle | null; openCount: number; canBundle: boolean };

/** Similar open questions, bundled by AsyncMeet. Each topic lists the posts it comes from. */
export function FeedbackBundles({ teamId, bundle, openCount, canBundle }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setError(null);
    setPending(true);
    const result = await apiFetch(`/api/teams/${teamId}/feedback/bundle`, { method: "POST" });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  const excerpt = (text: string) => (text.length > 120 ? `${text.slice(0, 117)} …` : text);

  return (
    <div className="flex flex-col gap-4">
      {bundle ? (
        <p className="text-body-sm text-ink-muted">
          AsyncMeet hat am {formatDateTime(bundle.createdAt)} {bundle.threadCount}{" "}
          {bundle.threadCount === 1 ? "offenen Beitrag" : "offene Beiträge"} gelesen.
          {bundle.newSince > 0 ? ` Seitdem ${bundle.newSince === 1 ? "ist 1 neuer" : `sind ${bundle.newSince} neue`} dazugekommen.` : ""}
        </p>
      ) : null}
      {bundle && bundle.groups.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {bundle.groups.map((g) => (
            <li key={g.title} className="flex flex-col gap-2 rounded-lg border border-line bg-card p-4 shadow-card">
              <p className="flex items-start gap-2">
                <Layers size={20} strokeWidth={1.75} aria-hidden className="mt-1 shrink-0" />
                <span className="text-h3">{g.title}</span>
              </p>
              <p>
                <span className="rounded-full bg-sunken px-2 py-0.5 text-body-sm text-ink-muted">{g.threads.length} Beiträge</span>
              </p>
              {g.summary ? <p className="text-body">{g.summary}</p> : null}
              <details>
                <summary className="min-h-11 cursor-pointer content-center text-body-sm text-primary underline">Beiträge anzeigen</summary>
                <ul className="mt-2 flex flex-col gap-1 pl-1">
                  {g.threads.map((t) => (
                    <li key={t.id} className="flex items-start gap-2 text-body-sm">
                      {t.status === "answered" ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-success-ink">
                          <CircleCheck size={16} strokeWidth={1.75} aria-hidden />
                          Beantwortet
                        </span>
                      ) : null}
                      <a href={`#beitrag-${t.id}`} className="underline">
                        {excerpt(t.body)}
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-line bg-card p-4 text-body text-ink-muted">
          {bundle
            ? "AsyncMeet hat keine Beiträge mit demselben Anliegen gefunden."
            : openCount < 2
              ? "Sobald es mindestens zwei offene Beiträge gibt, kann AsyncMeet ähnliche bündeln."
              : "Noch nicht gebündelt. AsyncMeet sucht offene Beiträge mit demselben Anliegen."}
        </p>
      )}
      {error ? <FormError>{error}</FormError> : null}
      {canBundle && openCount >= 2 ? (
        <div>
          <Button variant="secondary" onClick={run} disabled={pending}>
            {pending ? "AsyncMeet bündelt …" : bundle ? "Neu bündeln" : "Ähnliche Fragen bündeln"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
