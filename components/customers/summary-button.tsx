"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";

/** Asks AsyncMeet for a new summary of the timeline. */
export function SummaryButton({ customerId, hasSummary }: { customerId: string; hasSummary: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run() {
    setError(null);
    setPending(true);
    const result = await apiFetch(`/api/customers/${customerId}/summary`, { method: "POST" });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => void run()}>
          {pending ? "AsyncMeet fasst zusammen …" : hasSummary ? "Zusammenfassung erneuern" : "Verlauf zusammenfassen"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
