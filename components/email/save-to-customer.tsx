"use client";

import { useState } from "react";
import { Select } from "@/components/customers/request-form";
import { Button } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import type { EmailDigest } from "@/lib/ai/email-digest";

/** Saves the summary (not the e-mail itself) in a customer's timeline. */
export function SaveToCustomer({ digest, customers }: { digest: EmailDigest; customers: { id: string; name: string }[] }) {
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? "");
  const [state, setState] = useState<"idle" | "pending" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  if (customers.length === 0) return null;

  async function save() {
    setError(null);
    setState("pending");
    const lines = [
      ...digest.summary.map((p) => `• ${p.text}`),
      ...(digest.openQuestions.length ? ["", "Offene Fragen:", ...digest.openQuestions.map((p) => `• ${p.text}`)] : []),
      ...(digest.deadlines.length ? ["", "Fristen:", ...digest.deadlines.map((d) => `• ${d.when}: ${d.text}`)] : []),
    ];
    const title = `E-Mail: ${digest.summary[0]?.text ?? "Zusammenfassung"}`.slice(0, 300);
    const result = await apiFetch(`/api/customers/${customerId}/events`, {
      method: "POST",
      body: { kind: "email", title, body: lines.join("\n").slice(0, 8000) },
    });
    if (!result.ok) {
      setState("idle");
      return setError(result.error.message);
    }
    setState("saved");
  }

  return (
    <section aria-labelledby="digest-customer" className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card sm:p-6">
      <h2 id="digest-customer" className="text-h3">
        Beim Kunden speichern
      </h2>
      <p className="text-body-sm text-ink-muted">Gespeichert wird die Zusammenfassung im Verlauf des Kunden, nicht die E-Mail selbst.</p>
      <div className="max-w-sm">
        <Select id="digest-customer-select" label="Kunde" value={customerId} onChange={(v) => { setCustomerId(v); setState("idle"); }}
          options={customers.map((c) => ({ value: c.id, label: c.name }))} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={state !== "idle" || !customerId} onClick={() => void save()}>
          {state === "saved" ? "Beim Kunden gespeichert" : "Zusammenfassung speichern"}
        </Button>
        {state === "saved" ? (
          <a href={`/app/kunden/${customerId}`} className="text-label text-primary underline">
            Zum Kunden
          </a>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
