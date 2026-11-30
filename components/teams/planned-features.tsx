import {
  Bell,
  CalendarClock,
  Languages,
  Plug,
  Workflow,
  Globe,
  Headset,
  ListChecks,
  Mail,
  Smile,
  Vote,
  type LucideIcon,
} from "lucide-react";

type Phase = "mvp" | "later";

export type PlannedFeature = {
  id: string;
  title: string;
  description: string;
  phase: Phase;
  Icon: LucideIcon;
  /** What the feature will do, in the order we plan to build it. */
  functions: string[];
  /** How it runs on our stack only (Vercel + Supabase + existing AI adapters). */
  stack: string;
};

// Same content as docs/roadmap.md. Remove an entry once the feature ships.
export const plannedFeatures: PlannedFeature[] = [
  {
    id: "formen",
    title: "Formen und anonyme Runden",
    description: "Frage, Austausch, Abfrage oder Abstimmung, je nachdem, was du erreichen möchtest.",
    phase: "later",
    Icon: Vote,
    functions: [
      "Vier Formen: Frage, Austausch, Abfrage und Abstimmung",
      "Austausch, Abfrage und Abstimmung mit Namen oder anonym, anonyme Ergebnisse erst ab 5 Teilnehmenden und 5 Antworten je Frage",
      "Beteiligung wie „8 von 10“ mit fester Zahl der Gefragten, getrennt von Auswahl, Stimmen und Erwähnungen",
      "Abstimmungen mit fester Mehrheitsregel und Mindestbeteiligung",
      "Jeder Beschluss zeigt, wie er zustande kam",
      "Schritte bauen aufeinander auf und sind in beide Richtungen verlinkt",
      "Ergebnisse von Abfragen und Abstimmungen im Wissensspeicher, auch abgelehnte Vorschläge, aber keine einzelnen Antworten oder Stimmen",
      "Im Wissensspeicher steht bei Beschlüssen, wie sie zustande kamen",
    ],
    stack: "Supabase mit RLS für Rechte, Zählung im Code. Vor anonymen Runden werden die Zugriffsrechte geprüft",
  },
  {
    id: "benachrichtigungen",
    title: "Benachrichtigungen",
    description: "Hinweise zu neuen Austauschen, Fristen und Beschlüssen, in der App und per E-Mail.",
    phase: "later",
    Icon: Bell,
    functions: [
      "Hinweis bei neuem Austausch, naher Frist, fertiger Zusammenfassung und neuem Beschluss",
      "Hinweis bei neuer Antwort im Rückkanal, auch bei anonymen Fragen",
      "In der App als Liste mit Zähler, live ohne Neuladen",
      "Per E-Mail als kurze Nachricht mit Link, abschaltbar je Person",
      "Keine Inhalte aus Antworten in der E-Mail, nur Titel und Link",
    ],
    stack: "Tabelle notifications mit RLS, Anzeige über Realtime. E-Mail erst mit Resend und eigener Domain",
  },
  {
    id: "statusrunden",
    title: "Statusrunden",
    description: "Kurze, wiederkehrende Runden zu Fristen und offenen Aufgaben.",
    phase: "later",
    Icon: ListChecks,
    functions: [
      "Wiederkehrende Kurzrunde mit festen Fragen, zum Beispiel montags 9:00 Uhr",
      "Erinnerung im Dashboard unter „Wartet auf deine Antwort“",
      "Zusammenfassung zu Fortschritt, Blockern und Fristen",
      "Offene Aufgaben mit Frist",
    ],
    stack: "pg_cron legt die Runden an, bestehende Runden- und Analyse-Jobs",
  },
  {
    id: "ki-pipeline",
    title: "KI-Pipeline erweitern",
    description: "AsyncMeet erkennt auch Abläufe, Anwendungsfälle, Probleme und Anforderungen.",
    phase: "later",
    Icon: Workflow,
    functions: [
      "Neue Aussagetypen: Prozess, Use Case, Problem, Anforderung",
      "Jede Aussage als wörtlich oder abgeleitet markiert",
      "Mehr Kontext: Glossar, Beispiele, eigener Prompt je Art des Austauschs",
      "Abläufe und User Stories aus mehreren Antworten zusammengeführt",
      "Prüfschritt gegen die Originalantworten, Messung mit Testdaten",
    ],
    stack: "Neue Prompt-Version unter prompts/v2, Schema in lib/ai, Prüfung im Code wie bei der Perspektivenkarte",
  },
  {
    id: "mehrsprachigkeit",
    title: "Mehrsprachigkeit",
    description: "Jede Person liest Fragen und Zusammenfassungen in ihrer Sprache.",
    phase: "later",
    Icon: Languages,
    functions: [
      "Bevorzugte Sprache im Profil wählen",
      "Fragen, Zusammenfassungen und Beschlüsse in dieser Sprache",
      "Antworten werden in jeder Sprache verstanden",
      "Original bleibt als Quelle sichtbar, Übersetzung ist markiert",
    ],
    stack: "Spalte im Profil, Übersetzung als Job über lib/ai, Whisper erkennt die Sprache",
  },
  {
    id: "besprechungen",
    title: "Besprechungen",
    description: "Interne und externe Termine vor- und nachbereiten, mit Zusammenfassung und Aufgaben.",
    phase: "later",
    Icon: CalendarClock,
    functions: [
      "Termin mit Agenda, die alle vorher ergänzen können",
      "Aufnahme im Browser oder als Datei hochladen, danach Transkript",
      "Zusammenfassung, Beschlüsse und Aufgaben mit Zeitmarke als Quelle",
      "Protokoll für alle Teilnehmenden in der App",
      "Externe Gäste per Zugangslink nur für diese Besprechung",
    ],
    stack: "Upload direkt in Supabase Storage, Transkription in Abschnitten im Job-Worker (lib/stt), Realtime",
  },
  {
    id: "e-mail",
    title: "E-Mail-Zusammenfassung",
    description: "Lange E-Mail-Verläufe kurz zusammengefasst, mit Verweis auf die Original-Nachrichten.",
    phase: "later",
    Icon: Mail,
    functions: [
      "E-Mail-Verlauf einfügen oder als .eml-Datei hochladen",
      "Zusammenfassung, offene Fragen, Fristen",
      "Antwortentwurf zum Bearbeiten",
      "Mit Kunde oder Team verknüpfen",
    ],
    stack: "Einfügen oder Upload, Auswertung als Job über lib/ai. Kein Postfach-Abruf, Weiterleitungsadresse erst mit Resend",
  },
  {
    id: "kundenkontakt",
    title: "Kundenkontakt",
    description: "Kundenanliegen gesammelt an einem Ort, damit das Team gemeinsam antworten kann.",
    phase: "later",
    Icon: Headset,
    functions: [
      "Kundenkartei je Organisation",
      "Verlauf mit Anfragen, E-Mails und Besprechungen an einem Ort",
      "Anfrage einem Team zuweisen, Status verfolgen",
      "Zusammenfassung der Kundenhistorie mit Quellen",
      "Kundendaten auf Wunsch vollständig löschen",
    ],
    stack: "Tabellen je Organisation mit RLS, Zusammenfassung als Job über lib/ai",
  },
  {
    id: "webseiten-anfragen",
    title: "Webseiten-Anfragen",
    description: "Anfragen über die Webseite landen strukturiert im Team.",
    phase: "later",
    Icon: Globe,
    functions: [
      "Öffentliches Anfrageformular je Organisation, als Link oder eingebettet",
      "Eingang mit Kategorie, Dringlichkeit und Kurzfassung",
      "Spamschutz über Honeypot und Ratenlimit",
      "Landet im Kundenkontakt und wird einem Team zugewiesen",
    ],
    stack: "Öffentlicher Route Handler mit Zod, Tabelle ohne Client-Zugriff, Ratenlimit in Postgres",
  },
  {
    id: "stimmungsbild",
    title: "Stimmungsbild",
    description: "Anonymes Bild für das Team als Ganzes. Keine Auswertung einzelner Personen.",
    phase: "later",
    Icon: Smile,
    functions: [
      "Kurze anonyme Abfrage mit Skala und optionalem Text",
      "Ergebnis erst ab 5 Antworten sichtbar",
      "Verlauf über die Zeit für das ganze Team",
      "Gleiche Sicht für alle, keine Auswertung einzelner Personen",
    ],
    stack: "Anonyme Abfrage aus „Formen und anonyme Runden“, pg_cron für Wiederholungen",
  },
  {
    id: "slack-teams",
    title: "Anbindung an Slack und Teams",
    description: "Inhalte aus freigegebenen Kanälen aufnehmen und ordnen, ohne das Tool zu wechseln.",
    phase: "later",
    Icon: Plug,
    functions: [
      "Nur Kanäle, die ein Team ausdrücklich freigibt, sichtbar im Kanal",
      "Entscheidungen, Aufgaben, Fragen und Probleme mit Verweis auf die Nachricht",
      "Wissensfragen im Chat, beantwortet nur aus dem Wissensspeicher",
      "Statusbericht und Aufgaben als Entwurf, ein Mensch bestätigt",
    ],
    stack: "Webhook-Route-Handler auf Vercel, Auswertung als Job. Slack oder Microsoft Graph ist ein neuer Dienst und braucht vorher eine ADR",
  },
];

export const phaseLabel: Record<Phase, string> = {
  mvp: "In Arbeit",
  later: "Geplant",
};

export function PlannedFeatures({ headingLevel = "h2" }: { headingLevel?: "h1" | "h2" }) {
  const Heading = headingLevel;
  return (
    <section aria-labelledby="planned-heading">
      <Heading id="planned-heading" className={headingLevel === "h1" ? "text-h1" : "text-h2"}>
        Kommt noch
      </Heading>
      <p className="mt-1 mb-6 max-w-[680px] text-body text-ink-muted">
        Diese Funktionen sind geplant und noch nicht nutzbar. Sie laufen auf derselben Grundlage wie heute: Vercel und Supabase. Die Anbindung an Slack und Teams braucht vorher eine eigene Entscheidung.
      </p>
      <ul className="grid gap-4 lg:grid-cols-2">
        {plannedFeatures.map(({ id, title, description, phase, Icon, functions, stack }) => (
          <li
            key={id}
            id={id}
            className="flex scroll-mt-24 flex-col gap-3 rounded-lg border border-dashed border-line bg-paper p-4 target:border-primary"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-h3">
                <Icon size={20} strokeWidth={1.75} aria-hidden />
                {title}
              </span>
              <span className="shrink-0 rounded-full bg-sunken px-2 py-0.5 text-body-sm text-ink-muted">{phaseLabel[phase]}</span>
            </div>
            <p className="text-body text-ink-muted">{description}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-body-sm">
              {functions.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <p className="text-body-sm text-ink-muted">
              <span className="font-semibold text-ink">Umsetzung: </span>
              {stack}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
