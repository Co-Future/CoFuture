"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { customerSchema } from "@/lib/validation/customer";

type Values = { name: string; contactName: string; email: string; phone: string; notes: string };
const EMPTY: Values = { name: "", contactName: "", email: "", phone: "", notes: "" };

/** Create a customer, or edit one when customerId is given. */
export function CustomerForm({ customerId, initial }: { customerId?: string; initial?: Values }) {
  const router = useRouter();
  const [v, setV] = useState<Values>(initial ?? EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const set = (k: keyof Values) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    const parsed = customerSchema.safeParse(v);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
    setPending(true);
    const result = await apiFetch<{ id: string }>(customerId ? `/api/customers/${customerId}` : "/api/customers", {
      method: customerId ? "PATCH" : "POST",
      body: v,
    });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    if (customerId) {
      router.refresh();
    } else {
      form.reset();
      setPending(false);
      setV(EMPTY);
      router.push(`/app/kunden/${result.data.id}`);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <FormError>{error}</FormError> : null}
      <Field id={`c-name-${customerId ?? "new"}`} label="Name des Kunden" value={v.name} onChange={set("name")} maxLength={200} />
      <Field id={`c-contact-${customerId ?? "new"}`} label="Ansprechperson (optional)" value={v.contactName} onChange={set("contactName")} maxLength={200} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`c-email-${customerId ?? "new"}`} label="E-Mail (optional)" type="email" value={v.email} onChange={set("email")} />
        <Field id={`c-phone-${customerId ?? "new"}`} label="Telefon (optional)" value={v.phone} onChange={set("phone")} maxLength={60} />
      </div>
      <TextAreaField id={`c-notes-${customerId ?? "new"}`} label="Notiz (optional)" rows={3} value={v.notes} onChange={set("notes")} />
      <p className="text-body-sm text-ink-muted">E-Mail-Adresse und Telefonnummer gehen nie an die KI.</p>
      <div>
        <Button type="submit" disabled={pending}>
          {customerId ? "Änderungen speichern" : "Kunde anlegen"}
        </Button>
      </div>
    </form>
  );
}
