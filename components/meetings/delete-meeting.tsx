"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";

export function DeleteMeeting({ meetingId, teamId }: { meetingId: string; teamId: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    const result = await apiFetch(`/api/meetings/${meetingId}`, { method: "DELETE" });
    if (!result.ok) return setError(result.error.message);
    router.replace(`/app/teams/${teamId}/besprechungen`);
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {confirm ? (
          <>
            <Button type="button" variant="secondary" className="text-danger" onClick={() => void remove()}>
              Besprechung endgültig löschen
            </Button>
            <Button type="button" variant="secondary" onClick={() => setConfirm(false)}>
              Abbrechen
            </Button>
          </>
        ) : (
          <Button type="button" variant="secondary" onClick={() => setConfirm(true)}>
            Besprechung löschen
          </Button>
        )}
      </div>
      {error ? <p role="alert" className="text-body-sm text-danger">{error}</p> : null}
    </div>
  );
}
