"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { meetingSchema } from "@/lib/validation/meeting";

/** New meeting with title and optional date; the agenda follows on the meeting page. */
export function NewMeetingForm({ teamId }: { teamId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    const parsed = meetingSchema.safeParse({ title, scheduledAt: when ? new Date(when).toISOString() : null });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
    setPending(true);
    const result = await apiFetch<{ id: string }>(`/api/teams/${teamId}/meetings`, { method: "POST", body: parsed.data });
    if (!result.ok) {
      setPending(false);
      return setError(result.error.message);
    }
    form.reset();
    setTitle("");
    setWhen("");
    setPending(false);
    router.push(`/app/besprechungen/${result.data.id}`);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border border-line bg-card p-4 shadow-card">
      {error ? <FormError>{error}</FormError> : null}
      <Field id="m-title" label="Titel" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
      <Field id="m-when" label="Termin (optional)" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      <div>
        <Button type="submit" disabled={pending}>
          Besprechung anlegen
        </Button>
      </div>
    </form>
  );
}
