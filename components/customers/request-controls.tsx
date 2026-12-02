"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Select } from "@/components/customers/request-form";
import { apiFetch } from "@/lib/api/client";
import { REQUEST_STATUS_LABELS } from "@/lib/customers";
import { REQUEST_STATUSES } from "@/lib/validation/customer";

/** Status and team of one request. Each change lands in the customer's timeline. */
export function RequestControls({
  requestId,
  status,
  teamId,
  teams,
}: {
  requestId: string;
  status: string;
  teamId: string | null;
  teams: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function change(body: { status?: string; teamId?: string | null }) {
    setError(null);
    setPending(true);
    const result = await apiFetch(`/api/requests/${requestId}`, { method: "PATCH", body });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select id={`st-${requestId}`} label="Status" value={status} disabled={pending} onChange={(v) => void change({ status: v })}
          options={REQUEST_STATUSES.map((s) => ({ value: s, label: REQUEST_STATUS_LABELS[s] }))} />
        <Select id={`tm-${requestId}`} label="Team" value={teamId ?? ""} disabled={pending} onChange={(v) => void change({ teamId: v || null })}
          options={[{ value: "", label: "Noch keins" }, ...teams.map((t) => ({ value: t.id, label: t.name }))]} />
      </div>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
