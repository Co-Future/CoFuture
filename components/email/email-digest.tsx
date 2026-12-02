"use client";

import { CalendarClock, Check, Copy, HelpCircle, Paperclip, Sparkles } from "lucide-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { SaveToCustomer } from "@/components/email/save-to-customer";
import { Button, Field, FormError, TextAreaField } from "@/components/ui/form";
import type { EmailDigest } from "@/lib/ai/email-digest";
import { apiFetch } from "@/lib/api/client";
import { emailDigestSchema } from "@/lib/validation/email";

const ICON = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Paste a thread or load an .eml, get summary, open questions, deadlines and a reply draft. Nothing is stored. */
export function EmailDigestTool({ customers = [] }: { customers?: { id: string; name: string }[] }) {
  const [text, setText] = useState("");
  const [intent, setIntent] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [digest, setDigest] = useState<EmailDigest | null>(null);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) return setError("Die Datei ist zu groß. Lade eine einzelne E-Mail hoch (.eml oder .txt).");
    setError(null);
    setText(await file.text());
    setFileName(file.name);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = emailDigestSchema.safeParse({ text, intent: intent || undefined });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingabe.");
    setError(null);
    setPending(true);
    setCopied(false);
    const result = await apiFetch<EmailDigest>("/api/email/digest", { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    setDigest(result.data);
    setDraft(result.data.replyDraft);
  }

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
    } catch {
      setError("Kopieren hat nicht geklappt. Markier den Entwurf und kopier ihn von Hand.");
    }
  }

  const chips = (ids: string[]) => (
    <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
      {ids.map((id) => (
        <a
          key={id}
          href={`#nachricht-${id}`}
          aria-label={`Quelle: Nachricht ${id.slice(1)}`}
          className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-full bg-primary-soft px-1.5 font-mono text-xs text-ink hover:underline"
        >
          {id.slice(1)}
        </a>
      ))}
    </span>
  );

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border border-line bg-card p-4 shadow-card sm:p-6">
        {error ? <FormError>{error}</FormError> : null}
        <TextAreaField
          id="email-text"
          name="text"
          label="E-Mail-Verlauf"
          rows={10}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setFileName(null);
          }}
          hint="Kopier den ganzen Verlauf hier hinein, mit den zitierten älteren Nachrichten."
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border-strong px-4 text-body hover:bg-sunken has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
            <Paperclip {...ICON} />
            .eml-Datei laden
            <input type="file" accept=".eml,.txt,message/rfc822,text/plain" onChange={loadFile} className="sr-only" />
          </label>
          {fileName ? <span className="text-body-sm text-ink-muted">Geladen: {fileName}</span> : null}
        </div>
        <Field
          id="email-intent"
          name="intent"
          label="Was willst du antworten? (optional)"
          maxLength={300}
          value={intent}
          onChange={(e) => setIntent(e.target.value)}
          placeholder="z. B. Termin zusagen, Angebot bis Freitag ankündigen"
        />
        <p className="text-body-sm text-ink-muted">
          Vor dem Senden an AsyncMeet werden Namen durch „Person A“, „Person B“ ersetzt und E-Mail-Adressen, Telefonnummern und
          IBANs entfernt. Gespeichert wird nichts. Solange der KI-Tarif kostenlos ist (bis Januar 2027), füg bitte nur erfundene
          oder unkritische E-Mails ein.
        </p>
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "AsyncMeet liest den Verlauf …" : "Verlauf zusammenfassen"}
          </Button>
        </div>
      </form>

      {digest ? (
        <div className="flex flex-col gap-6" aria-live="polite">
          <section aria-labelledby="digest-summary" className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card sm:p-6">
            <h2 id="digest-summary" className="flex items-center gap-2 text-h3">
              <Sparkles {...ICON} />
              Zusammenfassung von AsyncMeet
            </h2>
            {digest.summary.length > 0 ? (
              <ul className="flex list-disc flex-col gap-2 pl-5">
                {digest.summary.map((p, i) => (
                  <li key={i} className="text-body">
                    {p.text}
                    {chips(p.messageIds)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-ink-muted">AsyncMeet konnte keine belegbare Zusammenfassung schreiben.</p>
            )}
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section aria-labelledby="digest-questions" className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card">
              <h2 id="digest-questions" className="flex items-center gap-2 text-h3">
                <HelpCircle {...ICON} />
                Offene Fragen
              </h2>
              {digest.openQuestions.length > 0 ? (
                <ul className="flex list-disc flex-col gap-2 pl-5">
                  {digest.openQuestions.map((p, i) => (
                    <li key={i} className="text-body">
                      {p.text}
                      {chips(p.messageIds)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body text-ink-muted">Keine offenen Fragen.</p>
              )}
            </section>
            <section aria-labelledby="digest-deadlines" className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card">
              <h2 id="digest-deadlines" className="flex items-center gap-2 text-h3">
                <CalendarClock {...ICON} />
                Fristen und Termine
              </h2>
              {digest.deadlines.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {digest.deadlines.map((d, i) => (
                    <li key={i} className="text-body">
                      <span className="font-semibold">{d.when}:</span> {d.text}
                      {chips(d.messageIds)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body text-ink-muted">Keine Fristen genannt.</p>
              )}
            </section>
          </div>

          <section aria-labelledby="digest-draft" className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card sm:p-6">
            <h2 id="digest-draft" className="text-h3">
              Antwortentwurf
            </h2>
            <TextAreaField
              id="email-draft"
              name="draft"
              label="Entwurf zum Bearbeiten"
              rows={10}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setCopied(false);
              }}
              hint="Platzhalter in eckigen Klammern füllst du selbst aus. Prüf den Entwurf, bevor du ihn sendest."
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={copyDraft} disabled={!draft}>
                {copied ? <Check {...ICON} /> : <Copy {...ICON} />}
                {copied ? "Entwurf kopiert" : "Entwurf kopieren"}
              </Button>
            </div>
          </section>

          <SaveToCustomer digest={digest} customers={customers} />

          <section aria-labelledby="digest-messages" className="flex flex-col gap-2">
            <h2 id="digest-messages" className="text-h3">
              Nachrichten im Verlauf
            </h2>
            <ol className="flex flex-col gap-2">
              {digest.messages.map((m) => (
                <li
                  key={m.id}
                  id={`nachricht-${m.id}`}
                  className="flex scroll-mt-24 items-start gap-3 rounded-md border border-line bg-paper p-3 target:border-primary"
                >
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-sunken font-mono text-xs">
                    {m.id.slice(1)}
                  </span>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-body-sm text-ink-muted">
                      {m.from ?? (m.id === "M1" ? "Neueste Nachricht" : "Absender unbekannt")}
                      {m.date ? ` · ${m.date}` : ""}
                    </span>
                    <span className="text-body-sm">{m.excerpt}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="font-mono text-xs text-ink-muted">
              {digest.model} · Prompt {digest.promptVersion}
            </p>
          </section>
        </div>
      ) : null}
    </div>
  );
}
