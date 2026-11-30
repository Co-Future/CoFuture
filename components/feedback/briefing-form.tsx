"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { createBriefingSchema } from "@/lib/validation/feedback";

/** The lead informs the team. Everyone can ask follow-up questions on the briefing. */
export function BriefingForm({ teamId }: { teamId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createBriefingSchema.safeParse({ title, body });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf dein Briefing.");
    setError(null);
    setPending(true);
    const result = await apiFetch(`/api/teams/${teamId}/briefings`, { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    setTitle("");
    setBody("");
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Briefing schreiben
      </Button>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border border-line bg-card p-4 shadow-card">
      {error ? <FormError>{error}</FormError> : null}
      <Field id="briefing-title" name="title" label="Titel" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      <TextAreaField
        id="briefing-body"
        name="body"
        label="Was das Team wissen soll"
        rows={6}
        maxLength={8000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        hint="Alle im Team lesen das Briefing und können Rückfragen stellen, auch anonym."
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          Briefing veröffentlichen
        </Button>
        <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
          Abbrechen
        </Button>
      </div>
    </form>
  );
}
