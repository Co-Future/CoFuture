"use client";

import { Gavel } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { fieldErrors } from "@/lib/validation/auth";
import { decisionSchema } from "@/lib/validation/decision";

/** After an accepted vote: the team has decided, a person only adds the rationale. */
export function VoteDecisionForm({ roundId, proposal }: { roundId: string; proposal: string }) {
  const router = useRouter();
  const [rationale, setRationale] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = decisionSchema.safeParse({ body: proposal, rationale });
    if (!parsed.success) {
      setFieldError(fieldErrors(parsed.error).rationale);
      return;
    }
    setFieldError(undefined);
    setPending(true);
    const result = await apiFetch(`/api/rounds/${roundId}/decision`, { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5 shadow-card">
      {error ? <FormError>{error}</FormError> : null}
      <div>
        <p className="text-label">Das Team hat beschlossen</p>
        <p className="mt-1 whitespace-pre-line text-body-lg font-semibold">{proposal}</p>
      </div>
      <TextAreaField
        id="vote-rationale"
        label="Begründung"
        rows={4}
        maxLength={4000}
        value={rationale}
        onChange={(e) => setRationale(e.target.value)}
        error={fieldError}
        hint="Der Text bleibt wie abgestimmt. Geh auch auf Gegenstimmen ein. Danach lässt sich der Beschluss nicht mehr ändern."
      />
      <div>
        <Button type="submit" disabled={pending}>
          <Gavel size={20} strokeWidth={1.75} aria-hidden />
          {pending ? "Wird gespeichert …" : "Beschluss festhalten"}
        </Button>
      </div>
    </form>
  );
}
