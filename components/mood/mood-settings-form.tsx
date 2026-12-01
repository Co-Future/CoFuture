"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { CADENCE_LABELS, PAUSE_REASONS, type MoodCadence } from "@/lib/mood";
import { MOOD_CADENCES, moodCheckSchema } from "@/lib/validation/mood";

type Settings = { question: string; cadence: MoodCadence; durationDays: number; active: boolean };

/** Stimmungsbild settings for the team lead. Switching it on starts the first one right away. */
export function MoodSettingsForm({ teamId, initial }: { teamId: string; initial: Settings }) {
  const router = useRouter();
  const [question, setQuestion] = useState(initial.question);
  const [cadence, setCadence] = useState<MoodCadence>(initial.cadence);
  const [duration, setDuration] = useState(String(initial.durationDays));
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function save(active: boolean) {
    setError(null);
    setNote(null);
    const parsed = moodCheckSchema.safeParse({ question, cadence, durationDays: Number(duration), active });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
    setPending(true);
    const result = await apiFetch<{ active: boolean; pausedReason: string | null }>(`/api/teams/${teamId}/mood-check`, {
      method: "PUT",
      body: parsed.data,
    });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    if (result.data.pausedReason) setError(PAUSE_REASONS[result.data.pausedReason] ?? PAUSE_REASONS.failed);
    else setNote(active ? "Gespeichert. Das Team bekommt das Stimmungsbild." : "Gespeichert. Das Stimmungsbild ist ausgeschaltet.");
    router.refresh();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(true);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border border-line bg-card p-4 shadow-card">
      {error ? <FormError>{error}</FormError> : null}
      {note ? (
        <p role="status" className="text-body text-ink">
          {note}
        </p>
      ) : null}
      <Field
        id="mood-question"
        label="Frage"
        maxLength={200}
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        hint="Geantwortet wird auf einer Skala von 1 bis 5, dazu ein freiwilliger Kommentar."
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-label">Wie oft?</legend>
        {MOOD_CADENCES.map((c) => (
          <label key={c} className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-3 text-body">
            <input
              type="radio"
              name="cadence"
              checked={cadence === c}
              onChange={() => setCadence(c)}
              className="size-5 accent-primary"
            />
            {CADENCE_LABELS[c].charAt(0).toUpperCase() + CADENCE_LABELS[c].slice(1)}
          </label>
        ))}
      </fieldset>
      <Field
        id="mood-duration"
        label="Offen für Tage"
        type="number"
        min={1}
        max={cadence === "weekly" ? 6 : 7}
        value={duration}
        onChange={(e) => setDuration(e.target.value)}
        hint="Danach schließt das Stimmungsbild, das Ergebnis erscheint ab 5 Antworten."
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {initial.active ? "Einstellungen speichern" : "Stimmungsbild einschalten"}
        </Button>
        {initial.active ? (
          <Button type="button" variant="secondary" disabled={pending} onClick={() => void save(false)}>
            Stimmungsbild ausschalten
          </Button>
        ) : null}
      </div>
    </form>
  );
}
