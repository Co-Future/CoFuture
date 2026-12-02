"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";

/** Starts the extended analysis for a closed exchange. */
export function FindingsButton({ roundId, again }: { roundId: string; again: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    setMessage(null);
    setPending(true);
    const result = await apiFetch<{ count: number }>(`/api/rounds/${roundId}/findings`, { method: "POST" });
    setPending(false);
    if (!result.ok) return setMessage(result.error.message);
    if (result.data.count === 0) setMessage("AsyncMeet hat keine Abläufe, Probleme oder Anforderungen mit Quelle gefunden.");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => void run()}>
          {pending ? "AsyncMeet arbeitet …" : again ? "Neu herausarbeiten" : "Abläufe und Anforderungen herausarbeiten"}
        </Button>
      </div>
      {message ? (
        <p role="status" className="text-body-sm text-ink-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}
