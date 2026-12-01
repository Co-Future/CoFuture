import { EyeOff, ShieldAlert, Users } from "lucide-react";
import type { RoundForm } from "@/lib/rounds/forms";

/** Smallest group for anonymous rounds (ADR 014). The database enforces it, the UI only explains it. */
export const ANONYMITY_THRESHOLD = 5;

/** "Anonym" or "Mit Namen" in lists and headers, always with an icon and a word. */
export function AnonymityLabel({ anonymous }: { anonymous: boolean }) {
  const Icon = anonymous ? EyeOff : Users;
  return (
    <span className="inline-flex items-center gap-1">
      <Icon size={16} strokeWidth={1.75} aria-hidden />
      {anonymous ? "Anonym" : "Mit Namen"}
    </span>
  );
}

/** Shown right above the answer fields, so everyone knows before sending who will see what. */
export function AnonymityNotice({ anonymous, form }: { anonymous: boolean; form: Exclude<RoundForm, "question"> }) {
  const what = form === "vote" ? "wie du abgestimmt hast" : "was du geantwortet hast";
  if (!anonymous) {
    return (
      <p className="mb-4 flex max-w-[680px] items-start gap-2 rounded-md bg-sunken px-3 py-2 text-body text-ink">
        <Users size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
        <span>
          <span className="font-semibold">Mit Namen:</span>{" "}
          Nach dem Schließen sehen alle, die die Frage sehen, {what}. Bis dahin siehst nur du es.
        </span>
      </p>
    );
  }
  return (
    <div className="mb-4 flex max-w-[680px] items-start gap-2 rounded-md bg-primary-soft px-3 py-2 text-body text-ink">
      <EyeOff size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
      <div className="flex flex-col gap-1">
        <p>
          <span className="font-semibold">Anonym:</span> Niemand in CoFuture sieht, {what}, auch nicht die Leitung. Ergebnisse
          erscheinen erst ab {ANONYMITY_THRESHOLD} Teilnehmenden und nur für Fragen mit mindestens {ANONYMITY_THRESHOLD} Antworten.
        </p>
        <p className="flex items-start gap-1 text-body-sm">
          <ShieldAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
          <span>
            Grenzen: Schreibstil oder Details können dich verraten. Ist ein Ergebnis einstimmig und alle haben mitgemacht, zeigt es,
            wie alle geantwortet haben.
          </span>
        </p>
      </div>
    </div>
  );
}

/** In place of contents that stay hidden below the thresholds. */
export function HiddenContent({ scope }: { scope: "round" | "question" }) {
  return (
    <p className="flex items-start gap-2 rounded-md bg-sunken px-3 py-2 text-body text-ink-muted">
      <EyeOff size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
      {scope === "round"
        ? `Weniger als ${ANONYMITY_THRESHOLD} Personen haben mitgemacht. Damit niemand erkennbar ist, bleiben Antworten und Ergebnis verborgen. Es gibt keine Auswertung und keinen Beschluss.`
        : `Weniger als ${ANONYMITY_THRESHOLD} Antworten auf diese Frage. Damit niemand erkennbar ist, bleiben sie verborgen.`}
    </p>
  );
}

/**
 * "Mit Namen" or "Anonym", chosen before the start. Anonymous is only offered from 5 people asked and
 * when everyone gets the same questions; the database checks both again.
 */
export function AnonymityChoice({
  anonymous,
  onChange,
  askedCount,
  sameAudience = true,
  form,
}: {
  anonymous: boolean;
  onChange: (anonymous: boolean) => void;
  askedCount: number;
  sameAudience?: boolean;
  form: "exchange" | "poll" | "vote";
}) {
  const blocked =
    askedCount < ANONYMITY_THRESHOLD
      ? form === "vote"
        ? `Weniger als ${ANONYMITY_THRESHOLD} Stimmberechtigte: Die Abstimmung läuft mit Namen.`
        : `Anonym geht erst ab ${ANONYMITY_THRESHOLD} gefragten Personen.`
      : !sameAudience
        ? "Anonym geht nur, wenn alle Fragen an dieselben Personen gehen."
        : null;
  const options = [
    {
      value: false,
      label: "Mit Namen",
      hint: form === "vote" ? "Nach dem Schließen sieht das Team, wer wie abgestimmt hat." : "Nach dem Schließen ist sichtbar, wer was geantwortet hat.",
    },
    {
      value: true,
      label: "Anonym",
      hint: `Niemand sieht, wer was geantwortet hat, auch nicht du. Ergebnisse erst ab ${ANONYMITY_THRESHOLD} Teilnehmenden.`,
    },
  ] as const;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label">Wer sieht, wer was geantwortet hat?</legend>
      {options.map((o) => (
        <label
          key={o.label}
          className={`flex min-h-11 items-center gap-3 text-body ${o.value && blocked ? "cursor-not-allowed text-ink-muted" : "cursor-pointer"}`}
        >
          <input
            type="radio"
            name="anonymous"
            checked={(anonymous && !blocked) === o.value}
            disabled={o.value && Boolean(blocked)}
            onChange={() => onChange(o.value)}
            className="size-5 shrink-0 accent-primary"
          />
          <span>
            {o.label}
            <span className="block text-body-sm text-ink-muted">{o.hint}</span>
          </span>
        </label>
      ))}
      {blocked ? <p className="text-body-sm text-ink-muted">{blocked}</p> : null}
      <p className="text-body-sm text-ink-muted">Nach dem Start lässt sich das nicht mehr ändern.</p>
    </fieldset>
  );
}
