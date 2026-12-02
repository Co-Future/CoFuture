"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { agendaItemSchema } from "@/lib/validation/meeting";

type Item = { id: string; body: string; by: string; canDelete: boolean };

/** Agenda everyone in the team can add to before the meeting. */
export function Agenda({ meetingId, items, open }: { meetingId: string; items: Item[]; open: boolean }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = agendaItemSchema.safeParse({ body });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingabe.");
    setPending(true);
    const result = await apiFetch(`/api/meetings/${meetingId}/agenda`, { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    setBody("");
    router.refresh();
  }

  async function remove(id: string) {
    const result = await apiFetch(`/api/agenda/${id}`, { method: "DELETE" });
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {items.length === 0 ? (
        <p className="text-body text-ink-muted">Noch keine Punkte.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {items.map((item, i) => (
            <li key={item.id} className="flex items-start gap-3 rounded-md border border-line bg-card px-3 py-2">
              <span className="font-mono text-body-sm text-ink-muted">{i + 1}.</span>
              <span className="flex-1">
                <span className="text-body">{item.body}</span>
                <span className="block text-body-sm text-ink-muted">von {item.by}</span>
              </span>
              {open && item.canDelete ? (
                <button
                  type="button"
                  onClick={() => void remove(item.id)}
                  aria-label={`Punkt „${item.body}“ entfernen`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-muted hover:bg-sunken"
                >
                  <X size={20} strokeWidth={1.75} aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      )}
      {error ? <FormError>{error}</FormError> : null}
      {open ? (
        <form onSubmit={add} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field id="agenda-new" label="Punkt ergänzen" value={body} onChange={(e) => setBody(e.target.value)} maxLength={300} />
          </div>
          <Button type="submit" disabled={pending}>
            Punkt hinzufügen
          </Button>
        </form>
      ) : null}
    </div>
  );
}
