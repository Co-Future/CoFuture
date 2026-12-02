"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";

/** Pause or resume (lead) and structure waiting messages now (everyone except guests). */
export function ChannelActions({ channelId, active, isLead, canProcess }: { channelId: string; active: boolean; isLead: boolean; canProcess: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState<"toggle" | "process" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function toggle() {
    setPending("toggle");
    setMessage(null);
    const result = await apiFetch(`/api/chat-channels/${channelId}`, { method: "PATCH", body: { active: !active } });
    setPending(null);
    if (!result.ok) return setMessage(result.error.message);
    router.refresh();
  }

  async function processNow() {
    setPending("process");
    setMessage(null);
    const result = await apiFetch<{ messages: number; findings: number }>(`/api/chat-channels/${channelId}/process`, { method: "POST" });
    setPending(null);
    if (!result.ok) return setMessage(result.error.message);
    setMessage(
      result.data.messages === 0
        ? "Keine neuen Nachrichten."
        : `${result.data.messages} Nachrichten geordnet, ${result.data.findings === 1 ? "1 Vorschlag" : `${result.data.findings} Vorschläge`}.`,
    );
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {canProcess && active ? (
          <Button variant="secondary" onClick={processNow} disabled={pending !== null}>
            {pending === "process" ? "Wird geordnet …" : "Neue Nachrichten ordnen"}
          </Button>
        ) : null}
        {isLead ? (
          <Button variant="secondary" onClick={toggle} disabled={pending !== null}>
            {active ? "Kanal pausieren" : "Kanal wieder aufnehmen"}
          </Button>
        ) : null}
      </div>
      {message ? (
        <p role="status" className="text-body-sm text-ink-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}
