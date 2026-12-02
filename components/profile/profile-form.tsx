"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { LANGUAGE_CODES, LANGUAGES } from "@/lib/languages";
import { profileSchema } from "@/lib/validation/profile";

/** Own display name and preferred language. */
export function ProfileForm({ initial }: { initial: { displayName: string; language: string } }) {
  const router = useRouter();
  const [name, setName] = useState(initial.displayName);
  const [language, setLanguage] = useState(initial.language);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const parsed = profileSchema.safeParse({ displayName: name, language });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
    setPending(true);
    const result = await apiFetch("/api/profile", { method: "PATCH", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border border-line bg-card p-4 shadow-card">
      {error ? <FormError>{error}</FormError> : null}
      {saved ? (
        <p role="status" className="text-body">
          Gespeichert.
        </p>
      ) : null}
      <Field id="p-name" label="Anzeigename" value={name} onChange={(e) => setName(e.target.value)} maxLength={80}
        hint="So sehen dich die anderen in Teams und im Austausch." />
      <div className="flex flex-col gap-2">
        <label htmlFor="p-language" className="text-label">
          Bevorzugte Sprache
        </label>
        <select id="p-language" value={language} onChange={(e) => setLanguage(e.target.value)}
          className="min-h-11 w-fit rounded-md border border-border-strong bg-card px-3 text-body">
          {LANGUAGE_CODES.map((code) => (
            <option key={code} value={code} lang={code}>
              {LANGUAGES[code]}
            </option>
          ))}
        </select>
        <p className="text-body-sm text-ink-muted">
          Fragen, Zusammenfassungen und Beschlüsse erscheinen zusätzlich in dieser Sprache, das Original bleibt stehen. Eingesprochene
          Antworten erkennt AsyncMeet in dieser Sprache.
        </p>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          Profil speichern
        </Button>
      </div>
    </form>
  );
}
