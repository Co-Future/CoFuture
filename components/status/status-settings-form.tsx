"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { STATUS_PAUSE_REASONS, WEEKDAYS } from "@/lib/status";
import { statusCheckSchema } from "@/lib/validation/status";

type Settings = { questions: string[]; weekday: number; time: string; durationHours: number; active: boolean };

/** Statusrunde settings for the team lead. One question per line. */
export function StatusSettingsForm({ teamId, initial }: { teamId: string; initial: Settings }) {
  const router = useRouter();
  const [questions, setQuestions] = useState(initial.questions.join("\n"));
  const [weekday, setWeekday] = useState(String(initial.weekday));
  const [time, setTime] = useState(initial.time);
  const [hours, setHours] = useState(String(initial.durationHours));
  const [startNow, setStartNow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function save(active: boolean) {
    setError(null);
    setNote(null);
    const parsed = statusCheckSchema.safeParse({
      questions: questions.split("\n").map((q) => q.trim()).filter(Boolean),
      weekday: Number(weekday),
      time,
      durationHours: Number(hours),
      active,
      startNow: active && startNow,
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
    setPending(true);
    const result = await apiFetch<{ active: boolean; pausedReason: string | null }>(`/api/teams/${teamId}/status-check`, {
      method: "PUT",
      body: parsed.data,
    });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    setStartNow(false);
    if (result.data.pausedReason) setError(STATUS_PAUSE_REASONS[result.data.pausedReason] ?? STATUS_PAUSE_REASONS.failed);
    else setNote(active ? "Gespeichert." : "Gespeichert. Die Statusrunde ist ausgeschaltet.");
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
      <TextAreaField
        id="status-questions"
        label="Fragen, eine pro Zeile"
        rows={4}
        value={questions}
        onChange={(e) => setQuestions(e.target.value)}
        hint="Höchstens 5 Fragen. Alle antworten per Sprache oder Text."
      />
      <div className="flex flex-col gap-2">
        <label htmlFor="status-weekday" className="text-label">
          Wochentag
        </label>
        <select
          id="status-weekday"
          value={weekday}
          onChange={(e) => setWeekday(e.target.value)}
          className="min-h-11 w-fit rounded-md border border-border-strong bg-card px-3 text-body"
        >
          {WEEKDAYS.map((d, i) => (
            <option key={d} value={i + 1}>
              {d}
            </option>
          ))}
        </select>
      </div>
      <Field id="status-time" label="Uhrzeit" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      <Field
        id="status-hours"
        label="Offen für Stunden"
        type="number"
        min={1}
        max={72}
        value={hours}
        onChange={(e) => setHours(e.target.value)}
        hint="Danach schließt die Statusrunde und AsyncMeet fasst sie zusammen."
      />
      <label className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-3 text-body">
        <input type="checkbox" checked={startNow} onChange={(e) => setStartNow(e.target.checked)} className="size-5 accent-primary" />
        Erste Statusrunde sofort starten
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {initial.active ? "Einstellungen speichern" : "Statusrunde einschalten"}
        </Button>
        {initial.active ? (
          <Button type="button" variant="secondary" disabled={pending} onClick={() => void save(false)}>
            Statusrunde ausschalten
          </Button>
        ) : null}
      </div>
    </form>
  );
}
