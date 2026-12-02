"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";

/** Deletes the customer with everything about them, after a second click. */
export function DeleteCustomer({ customerId, name }: { customerId: string; name: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function remove() {
    setPending(true);
    const result = await apiFetch(`/api/customers/${customerId}`, { method: "DELETE" });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    router.replace("/app/kunden");
  }

  return (
    <div className="flex flex-col gap-2">
      {confirming ? (
        <>
          <p className="text-body">
            {name} mit allen Anfragen, Notizen und der Zusammenfassung endgültig löschen? Das lässt sich nicht rückgängig machen.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" className="text-danger" disabled={pending} onClick={() => void remove()}>
              Kunde endgültig löschen
            </Button>
            <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>
              Abbrechen
            </Button>
          </div>
        </>
      ) : (
        <div>
          <Button type="button" variant="secondary" onClick={() => setConfirming(true)}>
            Kunde löschen
          </Button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
