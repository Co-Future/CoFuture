"use client";

import { ArrowLeft, Check, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { AnonymityChoice, ANONYMITY_THRESHOLD } from "@/components/rounds/anonymity";
import { Audience, Avatar, Card, QuestionNumber } from "@/components/rounds/exchange-ui";
import { Button, Field, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import {
  MAJORITY_HINTS,
  MAJORITY_LABELS,
  POLL_TYPE_LABELS,
  type MajorityRule,
  type PollType,
} from "@/lib/rounds/forms";
import { createAnyRoundSchema } from "@/lib/validation/round";

type Person = { userId: string; name: string };
type Props = {
  form: "question" | "poll" | "vote";
  teamId: string;
  /** Everyone in the team except you. */
  people: Person[];
  /** People who may vote, you included. Guests do not vote. */
  voterCount: number;
  parentRoundId?: string;
  defaultQuestion?: string;
};
type Draft = { key: number; body: string; type: PollType; options: string[] };

const ICON = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;
const TEXT = {
  question: { body: "Deine Frage", start: "Frage stellen", hint: "Eine Frage, kurz und konkret." },
  poll: { body: "Frage", start: "Abfrage starten", hint: undefined },
  vote: {
    body: "Vorschlag",
    start: "Abstimmung starten",
    hint: "Schreib den Vorschlag so, wie er später als Beschluss gelten soll. Nach dem Start lässt er sich nicht mehr ändern.",
  },
} as const;

/** Question, poll or vote: fill in, check once more, start (ADR 014). An exchange uses ExchangeForm. */
export function SimpleRoundForm({ form, teamId, people, voterCount, parentRoundId, defaultQuestion = "" }: Props) {
  const router = useRouter();
  const counter = useRef(0);
  const emptyDraft = (body = ""): Draft => ({ key: 0, body, type: "yes_no", options: ["", ""] });
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [drafts, setDrafts] = useState<Draft[]>(() => [emptyDraft(defaultQuestion)]);
  const [everyone, setEveryone] = useState(form !== "question");
  const [targets, setTargets] = useState<string[]>([]);
  const [asksStarter, setAsksStarter] = useState(false);
  const [majority, setMajority] = useState<MajorityRule>("simple");
  const [quorum, setQuorum] = useState("50");
  const [deadline, setDeadline] = useState("");
  // ADR 014: a vote is anonymous by default (from 5 eligible voters), a poll with names.
  const [anonymousChoice, setAnonymousChoice] = useState(form === "vote");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const update = (key: number, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const toggle = (id: string) => setTargets((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  const hasOptions = (type: PollType) => type === "single" || type === "multiple";
  const targetNames = people.filter((p) => targets.includes(p.userId)).map((p) => p.name);
  // Same rule as create_round: a vote asks every eligible voter, a poll everyone or the chosen people.
  const askedCount = form === "vote" ? voterCount : (everyone ? people.length : targets.length) + (asksStarter ? 1 : 0);
  const anonymous = form !== "question" && anonymousChoice && askedCount >= ANONYMITY_THRESHOLD;

  function parse() {
    // datetime-local has no time zone: interpret it in the browser's local time.
    const until = deadline ? new Date(deadline).toISOString() : undefined;
    if (form === "question") {
      return createAnyRoundSchema.safeParse({ form, questions: [{ body: drafts[0]!.body, targets }], parentRoundId });
    }
    if (form === "vote") {
      return createAnyRoundSchema.safeParse({
        form,
        questions: [{ body: drafts[0]!.body }],
        majority,
        quorumPercent: quorum.trim() ? Number(quorum) : undefined,
        deadline: until,
        parentRoundId,
        anonymous,
      });
    }
    return createAnyRoundSchema.safeParse({
      form,
      questions: drafts.map((d) => ({
        body: d.body,
        answerType: d.type,
        ...(hasOptions(d.type) ? { options: d.options } : {}),
      })),
      targets: everyone ? [] : targets,
      asksStarter,
      deadline: until,
      parentRoundId,
      anonymous,
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (form === "poll" && !everyone && targets.length === 0) {
      setError("Wähl mindestens eine Person aus oder frag das ganze Team.");
      return;
    }
    const parsed = parse();
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
      setStep("edit");
      return;
    }
    if (step === "edit") {
      setStep("review");
      return;
    }
    setPending(true);
    const result = await apiFetch<{ id: string }>(`/api/teams/${teamId}/rounds`, { method: "POST", body: parsed.data });
    if (!result.ok) {
      setError(result.error.message);
      setPending(false);
      return;
    }
    // Next keeps this page alive (Activity) after navigating away: start fresh for the next visit.
    setDrafts([emptyDraft()]);
    setTargets([]);
    setEveryone(form !== "question");
    setAsksStarter(false);
    setMajority("simple");
    setQuorum("50");
    setDeadline("");
    setAnonymousChoice(form === "vote");
    setStep("edit");
    setPending(false);
    router.push(`/app/runden/${result.data.id}`);
  }

  const personPicker = (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-2 text-label">{form === "question" ? "Wen fragst du?" : "Wähl die Personen"}</legend>
      {people.map((p) => {
        const on = targets.includes(p.userId);
        return (
          <label
            key={p.userId}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-body has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${
              on ? "border-primary bg-primary-soft" : "border-line bg-card"
            }`}
          >
            <input type="checkbox" checked={on} onChange={() => toggle(p.userId)} className="sr-only" />
            {on ? <Check {...ICON} size={16} /> : <Avatar name={p.name} size="sm" />}
            {p.name}
          </label>
        );
      })}
      {people.length === 0 ? <p className="text-body text-ink-muted">Außer dir ist noch niemand im Team.</p> : null}
    </fieldset>
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-[680px] flex-col gap-6">
      {error ? <FormError>{error}</FormError> : null}

      {step === "edit" ? (
        <>
          {drafts.map((d, index) => (
            <Card key={d.key} className="flex flex-col gap-4">
              <TextAreaField
                id={`body-${d.key}`}
                name={`body-${d.key}`}
                label={form === "poll" && drafts.length > 1 ? `Frage ${index + 1}` : TEXT[form].body}
                hint={TEXT[form].hint}
                rows={3}
                maxLength={500}
                value={d.body}
                onChange={(e) => update(d.key, { body: e.target.value })}
              />
              {form === "poll" ? (
                <>
                  <div className="flex flex-col gap-1">
                    <label htmlFor={`type-${d.key}`} className="text-label">
                      So wird geantwortet
                    </label>
                    <select
                      id={`type-${d.key}`}
                      value={d.type}
                      onChange={(e) => update(d.key, { type: e.target.value as PollType })}
                      className="min-h-11 rounded-md border border-border-strong bg-card px-3 text-body"
                    >
                      {Object.entries(POLL_TYPE_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {hasOptions(d.type) ? (
                    <fieldset className="flex flex-col gap-3">
                      <legend className="mb-2 text-label">Antworten zur Auswahl</legend>
                      {d.options.map((option, i) => (
                        <div key={i} className="flex items-end gap-2">
                          <div className="flex-1">
                            <Field
                              id={`option-${d.key}-${i}`}
                              label={`Antwort ${i + 1}`}
                              maxLength={100}
                              value={option}
                              onChange={(e) => update(d.key, { options: d.options.map((o, j) => (j === i ? e.target.value : o)) })}
                            />
                          </div>
                          {d.options.length > 2 ? (
                            <Button
                              type="button"
                              variant="secondary"
                              aria-label={`Antwort ${i + 1} entfernen`}
                              onClick={() => update(d.key, { options: d.options.filter((_, j) => j !== i) })}
                            >
                              <Trash2 {...ICON} />
                            </Button>
                          ) : null}
                        </div>
                      ))}
                      {d.options.length < 10 ? (
                        <div>
                          <Button type="button" variant="secondary" onClick={() => update(d.key, { options: [...d.options, ""] })}>
                            <Plus {...ICON} />
                            Antwort hinzufügen
                          </Button>
                        </div>
                      ) : null}
                    </fieldset>
                  ) : null}
                  {drafts.length > 1 ? (
                    <div>
                      <Button type="button" variant="secondary" onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}>
                        <Trash2 {...ICON} />
                        Frage {index + 1} entfernen
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </Card>
          ))}

          {form === "poll" && drafts.length < 50 ? (
            <div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDrafts((ds) => [...ds, { ...emptyDraft(), key: ++counter.current }])}
              >
                <Plus {...ICON} />
                Frage hinzufügen
              </Button>
            </div>
          ) : null}

          {form === "question" ? <Card>{personPicker}</Card> : null}

          {form === "poll" ? (
            <Card className="flex flex-col gap-4">
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-label">Wer wird gefragt?</legend>
                {(
                  [
                    [true, "Alle im Team"],
                    [false, "Ausgewählte Personen"],
                  ] as const
                ).map(([value, label]) => (
                  <label key={label} className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-3 text-body">
                    <input
                      type="radio"
                      name="audience"
                      checked={everyone === value}
                      onChange={() => setEveryone(value)}
                      className="size-5 accent-primary"
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              {everyone ? null : personPicker}
              <label className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-3 text-body">
                <input
                  type="checkbox"
                  checked={asksStarter}
                  onChange={(e) => setAsksStarter(e.target.checked)}
                  className="size-5 accent-primary"
                />
                Ich antworte selbst auch
              </label>
            </Card>
          ) : null}

          {form === "vote" ? (
            <Card className="flex flex-col gap-4">
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-label">Wann ist der Vorschlag angenommen?</legend>
                {(Object.keys(MAJORITY_LABELS) as MajorityRule[]).map((rule) => (
                  <label key={rule} className="flex min-h-11 cursor-pointer items-center gap-3 text-body">
                    <input
                      type="radio"
                      name="majority"
                      checked={majority === rule}
                      onChange={() => setMajority(rule)}
                      className="size-5 shrink-0 accent-primary"
                    />
                    <span>
                      {MAJORITY_LABELS[rule]}
                      <span className="block text-body-sm text-ink-muted">{MAJORITY_HINTS[rule]}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <Field
                id="quorum"
                label="Mindestbeteiligung in %"
                type="number"
                min={1}
                max={100}
                value={quorum}
                onChange={(e) => setQuorum(e.target.value)}
                hint="So viele Stimmberechtigte müssen mitmachen. Enthaltungen zählen zur Beteiligung, aber nicht zur Mehrheit."
              />
            </Card>
          ) : null}

          {form === "question" ? null : (
            <Card>
              <AnonymityChoice anonymous={anonymous} onChange={setAnonymousChoice} askedCount={askedCount} form={form} />
            </Card>
          )}

          {form === "question" ? null : (
            <Card>
              <Field
                id="simple-deadline"
                type="datetime-local"
                label="Frist (optional)"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                hint="Danach schließt die Runde automatisch. Ohne Frist schließt du sie selbst."
              />
            </Card>
          )}

          <div>
            <Button type="submit">{form === "vote" ? "Vorschlag prüfen" : form === "poll" ? "Abfrage prüfen" : "Frage prüfen"}</Button>
          </div>
        </>
      ) : (
        <>
          <h2 className="text-h2">Prüfen und starten</h2>
          <ol className="flex flex-col gap-3">
            {drafts.map((d, i) => (
              <li key={d.key}>
                <Card className="flex items-start gap-3">
                  {drafts.length > 1 ? <QuestionNumber n={i + 1} /> : null}
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <p className="font-display text-h3">{d.body.trim()}</p>
                    {form === "poll" ? (
                      <p className="text-body-sm text-ink-muted">
                        {POLL_TYPE_LABELS[d.type]}
                        {hasOptions(d.type) ? `: ${d.options.map((o) => o.trim()).join(", ")}` : ""}
                      </p>
                    ) : null}
                  </div>
                </Card>
              </li>
            ))}
          </ol>
          <Card>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
              <dt className="text-label">Wer</dt>
              <dd className="text-body">
                {form === "vote" ? (
                  `Ganzes Team, ${voterCount === 1 ? "1 stimmberechtigte Person" : `${voterCount} Stimmberechtigte`}, du auch. Gäste stimmen nicht ab.`
                ) : (
                  <Audience names={everyone ? [] : targetNames} extra={form === "poll" && asksStarter ? <span>und du</span> : null} />
                )}
              </dd>
              <dt className="text-label">Sichtbarkeit</dt>
              <dd className="text-body">
                {form === "question"
                  ? "Mit Namen. Nur du und die gefragten Personen sehen Frage und Antworten, sofort."
                  : anonymous
                    ? `Anonym. Niemand sieht, wer was ${form === "vote" ? "gestimmt" : "geantwortet"} hat, auch nicht du. Ergebnisse erst ab ${ANONYMITY_THRESHOLD} Teilnehmenden.`
                    : form === "vote"
                      ? "Mit Namen. Nach dem Schließen sieht das Team, wer wie abgestimmt hat."
                      : `Mit Namen. Nach dem Schließen sehen ${everyone ? "alle im Team" : "du und die gefragten Personen"}, wer was geantwortet hat.`}
              </dd>
              {form === "vote" ? (
                <>
                  <dt className="text-label">Regel</dt>
                  <dd className="text-body">
                    {MAJORITY_LABELS[majority]}, mindestens {quorum} % Beteiligung. Nach dem Start fest.
                  </dd>
                </>
              ) : null}
              {form === "question" ? null : (
                <>
                  <dt className="text-label">Frist</dt>
                  <dd className="text-body">
                    {deadline
                      ? formatDateTime(deadline)
                      : "Ohne Frist, du schließt selbst"}
                  </dd>
                </>
              )}
            </dl>
          </Card>
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="secondary" onClick={() => setStep("edit")}>
              <ArrowLeft {...ICON} />
              Zurück zum Bearbeiten
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Wird gestartet …" : TEXT[form].start}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
