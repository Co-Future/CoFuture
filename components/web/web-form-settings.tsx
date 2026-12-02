"use client";

import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Select } from "@/components/customers/request-form";
import { Button, Field, FormError, TextAreaField } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { webFormSchema } from "@/lib/validation/web-request";

type Settings = { active: boolean; defaultTeamId: string | null; intro: string; categories: string[]; token: string | null };

/** Request form for the website: switch on, default team, categories, link and embed code. Owners only. */
export function WebFormSettings({ initial, teams, origin }: { initial: Settings; teams: { id: string; name: string }[]; origin: string }) {
  const router = useRouter();
  const [teamId, setTeamId] = useState(initial.defaultTeamId ?? "");
  const [intro, setIntro] = useState(initial.intro);
  const [categories, setCategories] = useState(initial.categories.join(", "));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const link = initial.token ? `${origin}/anfrage/${initial.token}` : null;
  const embed = link ? `<iframe src="${link}" title="Anfrageformular" style="width:100%;min-height:760px;border:0"></iframe>` : null;

  async function save(active: boolean, newToken = false) {
    setError(null);
    const parsed = webFormSchema.safeParse({
      active,
      defaultTeamId: teamId || null,
      intro,
      categories: categories.split(",").map((c) => c.trim()).filter(Boolean),
      newToken,
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
    setPending(true);
    const result = await apiFetch("/api/web-form", { method: "PUT", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  async function copy(text: string, which: string) {
    await navigator.clipboard.writeText(text).catch(() => null);
    setCopied(which);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(true);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border border-line bg-card p-4 shadow-card">
      {error ? <FormError>{error}</FormError> : null}
      {initial.active && link && embed ? (
        <div className="flex flex-col gap-3 rounded-md bg-sunken p-3">
          <p className="text-body">
            Eingeschaltet. Link:{" "}
            <a href={link} target="_blank" rel="noreferrer" className="break-all text-primary underline">
              {link}
            </a>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => void copy(link, "link")}>
              {copied === "link" ? <Check size={20} strokeWidth={1.75} aria-hidden /> : <Copy size={20} strokeWidth={1.75} aria-hidden />}
              {copied === "link" ? "Link kopiert" : "Link kopieren"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => void copy(embed, "embed")}>
              {copied === "embed" ? <Check size={20} strokeWidth={1.75} aria-hidden /> : <Copy size={20} strokeWidth={1.75} aria-hidden />}
              {copied === "embed" ? "Code kopiert" : "Code zum Einbetten kopieren"}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-body text-ink-muted">Ausgeschaltet. Eingeschaltet bekommt das Formular einen öffentlichen Link.</p>
      )}
      <Select id="wf-team" label="Neue Anfragen gehen an" value={teamId} onChange={setTeamId}
        options={[{ value: "", label: "Noch kein Team" }, ...teams.map((t) => ({ value: t.id, label: t.name }))]} />
      <Field id="wf-categories" label="Kategorien, mit Komma getrennt" value={categories} onChange={(e) => setCategories(e.target.value)}
        hint="Höchstens 8. AsyncMeet ordnet jede Anfrage einer davon zu, wenn die Person keine wählt." />
      <TextAreaField id="wf-intro" label="Einleitung über dem Formular (optional)" rows={3} value={intro} onChange={(e) => setIntro(e.target.value)} maxLength={600} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {initial.active ? "Einstellungen speichern" : "Formular einschalten"}
        </Button>
        {initial.active ? (
          <>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => void save(true, true)}>
              Neuen Link erzeugen
            </Button>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => void save(false)}>
              Formular ausschalten
            </Button>
          </>
        ) : null}
      </div>
      {initial.active ? <p className="text-body-sm text-ink-muted">Ein neuer Link macht den alten ungültig, auch eingebettete Formulare.</p> : null}
    </form>
  );
}
