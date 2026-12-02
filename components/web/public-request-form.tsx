"use client";

import { useState, type FormEvent } from "react";
import { Button, Field, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { publicRequestSchema } from "@/lib/validation/web-request";

/** Public request form. The field "website" is hidden from people and catches bots. */
export function PublicRequestForm({ token, categories, organization }: { token: string; categories: string[]; organization: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(null);
    const parsed = publicRequestSchema.safeParse({
      name: data.get("name"),
      company: data.get("company") ?? "",
      email: data.get("email"),
      phone: data.get("phone") ?? "",
      category: data.get("category") ?? "",
      message: data.get("message"),
      website: data.get("website") ?? "",
      consent: data.get("consent") === "on",
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf bitte deine Angaben.");
    setPending(true);
    const result = await apiFetch(`/api/public/requests/${token}`, { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    form.reset();
    setSent(true);
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col gap-2">
        <h2 className="text-h2">Danke, deine Anfrage ist angekommen</h2>
        <p className="text-body text-ink-muted">{organization} meldet sich bei dir. Du musst nichts weiter tun.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <FormError>{error}</FormError> : null}
      <Field id="w-name" name="name" label="Name" autoComplete="name" maxLength={200} />
      <Field id="w-company" name="company" label="Firma (optional)" autoComplete="organization" maxLength={200} />
      <Field id="w-email" name="email" type="email" label="E-Mail" autoComplete="email" />
      <Field id="w-phone" name="phone" type="tel" label="Telefon (optional)" autoComplete="tel" maxLength={60} />
      <div className="flex flex-col gap-2">
        <label htmlFor="w-category" className="text-label">
          Worum geht es?
        </label>
        <select id="w-category" name="category" className="min-h-11 rounded-md border border-border-strong bg-card px-3 text-body">
          <option value="">Bitte wählen</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <TextAreaField id="w-message" name="message" label="Deine Nachricht" rows={6} maxLength={5000} />
      {/* Honeypot: hidden from people and screen readers, bots fill it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="w-website">Webseite</label>
        <input id="w-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="flex items-start gap-3 text-body">
        <input type="checkbox" name="consent" className="mt-1 size-5 shrink-0 accent-primary" />
        <span>
          Ich bin einverstanden, dass {organization} meine Angaben speichert, um meine Anfrage zu bearbeiten. Eine KI sortiert die Anfrage
          vor, ohne meinen Namen und meine Kontaktdaten zu sehen.
        </span>
      </label>
      <div>
        <Button type="submit" disabled={pending}>
          Anfrage senden
        </Button>
      </div>
    </form>
  );
}
