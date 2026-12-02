"use client";

import { Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";

/** Mensch entscheidet: a proposal only counts once someone in the team confirms it. */
export function FindingReview({ findingId }: { findingId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function review(status: "confirmed" | "dismissed") {
    setPending(true);
    setError(null);
    const result = await apiFetch(`/api/chat-findings/${findingId}`, { method: "POST", body: { status } });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => review("confirmed")} disabled={pending}>
          <Check size={20} strokeWidth={1.75} aria-hidden />
          Punkt bestätigen
        </Button>
        <Button variant="secondary" onClick={() => review("dismissed")} disabled={pending}>
          <X size={20} strokeWidth={1.75} aria-hidden />
          Punkt verwerfen
        </Button>
      </div>
      {error ? <p className="text-body-sm text-danger-ink">{error}</p> : null}
    </div>
  );
}
