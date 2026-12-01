"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { customerEventSchema } from "@/lib/validation/customer";

/** Note in the customer's timeline. */
export function NoteForm({ customerId }: { customerId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = customerEventSchema.safeParse({ kind: "note", title, body });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
    setPending(true);
    const result = await apiFetch(`/api/customers/${customerId}/events`, { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    setTitle("");
    setBody("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <FormError>{error}</FormError> : null}
      <Field id="n-title" label="Kurz: was ist passiert?" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} />
      <TextAreaField id="n-body" label="Details (optional)" rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
      <div>
        <Button type="submit" disabled={pending}>
          Notiz speichern
        </Button>
      </div>
    </form>
  );
}
