"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { URGENCY_LABELS } from "@/lib/customers";
import { customerRequestSchema, REQUEST_URGENCIES } from "@/lib/validation/customer";

/** New request for a customer, optionally assigned to a team right away. */
export function RequestForm({ customerId, teams }: { customerId: string; teams: { id: string; name: string }[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("");
  const [urgency, setUrgency] = useState<(typeof REQUEST_URGENCIES)[number]>("normal");
  const [teamId, setTeamId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = customerRequestSchema.safeParse({ title, body, category, urgency, teamId: teamId || null });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
    setPending(true);
    const result = await apiFetch(`/api/customers/${customerId}/requests`, { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    setTitle("");
    setBody("");
    setCategory("");
    setTeamId("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <FormError>{error}</FormError> : null}
      <Field id="r-title" label="Worum geht es?" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
      <TextAreaField id="r-body" label="Details (optional)" rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="r-category" label="Kategorie (optional)" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={60} />
        <Select id="r-urgency" label="Dringlichkeit" value={urgency} onChange={(v) => setUrgency(v as typeof urgency)}
          options={REQUEST_URGENCIES.map((u) => ({ value: u, label: URGENCY_LABELS[u] }))} />
        <Select id="r-team" label="Team" value={teamId} onChange={setTeamId}
          options={[{ value: "", label: "Noch keins" }, ...teams.map((t) => ({ value: t.id, label: t.name }))]} />
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          Anfrage anlegen
        </Button>
      </div>
    </form>
  );
}

export function Select({
  id,
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-label">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 rounded-md border border-border-strong bg-card px-3 text-body disabled:opacity-60"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
