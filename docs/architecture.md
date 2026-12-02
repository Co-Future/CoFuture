# Architektur

Wie CoFuture aufgebaut ist und wie die Teile zusammenspielen. Die Diagramme sind Mermaid und werden auf GitHub als Schaubild angezeigt.

**Pflege:** Wer die Architektur ändert (neue Tabelle, neuer Dienst, neuer Job-Typ, neuer KI-Schritt, neuer Ablauf), passt die betroffenen Diagramme im selben PR an und ergänzt das [Änderungsprotokoll](#änderungsprotokoll). Die CI prüft, dass jede Tabelle aus `supabase/migrations/` im [Datenmodell](#datenmodell) vorkommt (`pnpm docs:check`).

**Inhalt:** [Systemüberblick](#systemüberblick) · [Ablauf eines Austauschs](#ablauf-eines-austauschs) · [Hintergrundjobs](#hintergrundjobs) · [Datenmodell](#datenmodell) · [Regeln im Code](#regeln-im-code) · [Repo-Struktur](#repo-struktur) · [Änderungsprotokoll](#änderungsprotokoll)

Verwandt: [Tech-Stack](tech-stack.md) · [API](api.md) · [ADRs](adr/README.md)

## Systemüberblick

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js-Seiten<br/>React 19, Tailwind"]
    REC["Sprachaufnahme"]
  end

  subgraph Vercel["Vercel (Frankfurt)"]
    PROXY["proxy.ts<br/>Session prüfen"]
    RSC["Server Components<br/>lib/db/server.ts"]
    API["Route Handlers<br/>app/api/*"]
    JOBS["Jobs per after()<br/>lib/jobs/*"]
    WORKER["/api/worker<br/>Sicherheitsnetz"]
  end

  subgraph Supabase["Supabase (Frankfurt)"]
    AUTH["Auth"]
    DB[("Postgres<br/>RLS, pg_cron, pgvector")]
    RT["Realtime"]
    ST[("Storage<br/>Bucket voice")]
  end

  subgraph KI["KI-Anbieter (nur Pseudonyme und Texte)"]
    GROQ["Groq<br/>Whisper, Reserve-LLM"]
    GEM["Gemini 3.5 Flash<br/>Reserve-STT, Embeddings"]
  end

  UI --> PROXY --> RSC --> DB
  UI -- "apiFetch, JSON" --> API --> DB
  REC -- "Upload direkt" --> ST
  API -- "Auftrag" --> JOBS
  WORKER --> JOBS
  JOBS -- "lib/stt" --> GROQ
  JOBS -- "lib/ai" --> GEM
  JOBS -- "lib/ai, Reserve" --> GROQ
  JOBS --> DB
  JOBS -- "Audio löschen" --> ST
  DB --> RT -- "Live-Updates" --> UI
  UI --> AUTH
  DB -. "pg_cron: Fristen, Aufräumen" .-> DB
```

## Ablauf eines Austauschs

Kernfeature AsyncMeet nach [ADR 012](adr/012-austausch-mehrere-fragen.md). Endpunkte im Detail in [`api.md`](api.md).

```mermaid
sequenceDiagram
  autonumber
  actor L as Leitung
  actor P as Gefragte Person
  participant N as Next.js (Vercel)
  participant J as Job (after)
  participant S as Supabase
  participant K as KI (lib/ai, lib/stt)

  L->>S: Fragen einsprechen, Upload in Bucket voice
  L->>N: POST /api/teams/{id}/voice
  N->>S: analysis_jobs (transcribe, team_id)
  N-)J: Transkription starten
  J->>K: Whisper, dann Fragen und Zielpersonen herausziehen
  J->>S: Ergebnis im Job, Audio löschen
  S--)L: Realtime: Fragenkarten prüfen und anpassen
  L->>N: POST /api/teams/{id}/rounds
  N->>S: create_round(): rounds, round_questions, round_question_targets, round_question_asked

  P->>N: PUT /api/rounds/{id}/answers (Text)
  N->>S: save_answers(): responses (A01 …), response_answers
  P->>N: POST /api/rounds/{id}/voice (Sprache)
  N-)J: Transkription, Antwort den Fragen zuordnen
  S--)P: Realtime: Transkript da
  P->>N: POST /api/rounds/{id}/clarifications
  N->>S: round_clarifications (nur Person und Leitung)

  Note over S: Frist vorbei (pg_cron) oder Runde schließen
  S->>S: rounds.status = closed, freeze_round_result() speichert die Zahlen, Trigger legt analysis_jobs (analyze) an
  opt Anonyme Runde (10b)
    S->>S: anonymize_round(): Antworten nach anonymous_answers (A01 … je Frage), responses und Transkriptions-Jobs löschen
  end
  L->>N: Rundenseite öffnen, POST /api/rounds/{id}/analysis
  N-)J: lib/jobs/analyze.ts
  J->>K: Perspektivenkarte je Frage (nur Pseudonyme und Texte)
  J->>J: Quell-IDs prüfen, Rest unter "Nicht zugeordnet"
  J->>S: analyses
  S--)L: Realtime: Karte erscheint

  opt Vorschlag oder Diktat
    L->>N: POST /api/rounds/{id}/decision/proposal
    N->>K: Vorschlag aus Zusammenfassung und Themengruppen (lib/ai/decision.ts)
    N-->>L: bis zu 2 Vorschläge mit Themengruppen, nichts gespeichert
    L->>N: POST /api/rounds/{id}/decision/voice
    N-)J: transcribe, purpose decision: Beschluss und Begründung getrennt
  end
  L->>N: POST /api/rounds/{id}/decision
  N->>S: decide_round(): decisions, rounds.status = decided
  P->>N: POST /api/decisions/{id}/read
  N->>S: decision_reads (nur eigene)
```

**Andere Formen (ADR 014):** Das Diagramm zeigt den Austausch. Alle Formen nutzen dieselben Endpunkte für Start, Antworten und Schließen.

| Form | Unterschied |
| --- | --- |
| Frage | Antworten sind sofort für die Beteiligten sichtbar, keine Auswertung, kein Beschluss |
| Abfrage | `save_answers()` prüft die Auswahl, beim Schließen zählt die Datenbank, kein KI-Schritt |
| Abstimmung | wie Abfrage, dazu entscheidet `vote_is_accepted()` nach Mehrheitsregel und Mindestbeteiligung. `decide_round()` übernimmt den abgestimmten Text |

**Anonyme Runden (10b):** Austausch, Abfrage und Abstimmung mit `rounds.is_anonymous`. Beim Schließen löscht `anonymize_round()` die Zuordnung zu Personen. Gelesen wird nur über `anonymous_round_answers()`, ab 5 Teilnehmenden und 5 Antworten je Frage. Darunter gibt es keine Zahlen, keine Auswertung und keinen Beschluss ([ADR 014](adr/014-formen-anonyme-runden.md#umsetzung-10b)).

## Hintergrundjobs

Transkription und Analyse laufen nie im Request. `claim_jobs()` sorgt dafür, dass jeder Auftrag nur einmal läuft.

```mermaid
stateDiagram-v2
  [*] --> pending: Route Handler oder Trigger legt Job an
  pending --> running: after() oder /api/worker, claim_jobs()
  running --> done: Ergebnis in analysis_jobs.result
  running --> pending: Fehler, nächster Versuch (attempts + 1)
  running --> running: hängt länger als 5 Min., wird neu übernommen
  running --> failed: dritter Versuch gescheitert, Fehler in error
  done --> [*]
  failed --> [*]
```

| Job-Typ | Code | Was passiert |
| --- | --- | --- |
| `transcribe` | `lib/jobs/transcribe.ts`, danach `lib/jobs/structure.ts` | Audio → Text (`lib/stt`), dann Fragen herausziehen (Team-Job), Antwort den Fragen zuordnen (`lib/ai/exchange.ts`) oder einen eingesprochenen Beschluss in Beschluss und Begründung teilen (`purpose: decision`, `lib/ai/decision.ts`), Audio löschen |
| Chat (kein Eintrag in `analysis_jobs`) | `lib/jobs/chat.ts` | Neue Nachrichten aus einem freigegebenen Slack-Kanal werden zwei Minuten gesammelt, dann ordnet `lib/ai/chat-findings.ts` sie in Entscheidung, Aufgabe, Frage und Problem. Start per `after()` aus der Slack-Route, Sicherheitsnetz `/api/worker`. Bei Fehler werden die Nachrichten wieder freigegeben |
| `transcribe` mit `purpose: meeting` | `lib/jobs/meeting.ts` | Besprechungsaufnahme → Transkript mit Zeitmarken (`lib/stt/meeting.ts`, Groq `verbose_json`, Reserve Gemini), dann Protokoll (`lib/ai/meeting-protocol.ts`, 90 s). Punkte ohne gültige Abschnitts-Id fallen weg, ein leeres Protokoll gilt als Fehler und wird neu versucht. Ergebnis in `meetings`, Audio löschen |
| `analyze` | `lib/jobs/analyze.ts` | Perspektivenkarte je Frage (`lib/ai/perspective-map.ts`), Quellenprüfung mit `finalizeMap()` |
| `analyze` | `lib/jobs/analyze.ts` | Perspektivenkarte je Frage (`lib/ai/perspective-map.ts`), Quellenprüfung mit `finalizeMap()`. Bei `analysis_mode = requirements` danach Abläufe, Anwendungsfälle, Probleme und Anforderungen je Frage (`lib/jobs/findings.ts`, `lib/ai/findings.ts`, Prüfung mit `finalizeFindings()`) |
| `analyze` | `lib/jobs/analyze.ts` | Perspektivenkarte je Frage (`lib/ai/perspective-map.ts`), Quellenprüfung mit `finalizeMap()`. Bei Statusrunden danach der Statusbericht über alle Fragen (`lib/ai/status-report.ts`, `finalizeStatusReport()`), gespeichert in `status_reports` |
| Embeddings (kein Eintrag in `analysis_jobs`) | `lib/jobs/embed.ts` | Trigger legen Einträge in `knowledge_items` an, der Job holt über `claim_knowledge_items()` alle ohne Vektor und berechnet sie (`lib/ai/embed.ts`). Start nach Analyse und Beschluss, Sicherheitsnetz `/api/worker`. Einträge mit anderem `embedding_model`-Kennzeichen (`EMBEDDING_MARKER`) rechnet der Job von selbst neu |

### Kundenkontakt

Die Zusammenfassung eines Kundenverlaufs ist wie die E-Mail-Zusammenfassung ein KI-Schritt im Request.

```mermaid
flowchart LR
  U["Kundenseite: Verlauf zusammenfassen"] --> A["POST /api/customers/{id}/summary"]
  A --> E["customer_events (RLS), neueste 40"]
  E --> X["pseudonymize: Ansprechperson = Person A,<br/>ohne E-Mail und Telefon"]
  X --> Q["takeAiQuota (customer)"]
  Q --> L["lib/ai/customer-summary.ts"]
  L --> F["finalizeCustomerSummary: nur Punkte mit Eintrag, restoreNames"]
  F --> S["customer_summaries"]
```

### Webseiten-Anfragen

```mermaid
flowchart LR
  W["/anfrage/{token}<br/>öffentlich oder iframe"] --> R["POST /api/public/requests/{token}<br/>Zod, Honeypot"]
  R --> S["submit_web_request() (anon)<br/>Limit, Kunde per E-Mail, Anfrage source web"]
  S --> T["Trigger: Verlauf, Teamleitung benachrichtigen"]
  R -- after() --> K["lib/ai/web-request.ts<br/>ohne Namen und Kontaktdaten"]
  K --> U["Kategorie, Dringlichkeit, Kurzfassung"]
```

### E-Mail zusammenfassen

Ein KI-Schritt im Request, nichts wird gespeichert. Namen, Adressen, Telefonnummern und IBANs verlassen den Server nicht.

```mermaid
flowchart LR
  B["Browser: Verlauf oder .eml"] --> A["POST /api/email/digest"]
  A --> P["lib/email/parse.ts<br/>splitThread, limitThread"]
  P --> X["pseudonymize<br/>Person A, [E-Mail], [Telefon]"]
  X --> Q["takeAiQuota (email)"]
  Q --> L["lib/ai/email-digest.ts<br/>Gemini, Reserve Groq"]
  L --> F["finalizeDigest: nur Punkte mit Nachrichten-Id,<br/>restoreNames"]
  F --> B
```

### Slack-Kanäle ordnen

Nur freigegebene Kanäle, nichts geht zurück nach Slack ([ADR 015](adr/015-anbindung-slack.md)).

```mermaid
flowchart LR
  S["Slack Events-API"] --> R["POST /api/integrations/slack/events<br/>Signatur, nur Nachrichten von Menschen"]
  R --> C{"Kanal freigegeben<br/>und aktiv?"}
  C -- nein --> X["200, nichts gespeichert"]
  C -- ja --> M["chat_messages<br/>Person n, ohne Adressen"]
  M --> J["lib/jobs/chat.ts<br/>after() oder /api/worker, 2 Min. sammeln"]
  J --> L["lib/ai/chat-findings.ts<br/>Gemini, Reserve Groq"]
  L --> F["chat_findings: Vorschlag<br/>mit Quelle, wörtlich oder abgeleitet"]
  F --> T["Team bestätigt oder verwirft"]
```

**Zeitlimits je Anbieter:** Transkription 90 s, Fragen und Antworten zuordnen 15 s, Perspektivenkarte 45 s, E-Mail zusammenfassen 15 s, Slack-Nachrichten ordnen 45 s. Danach übernimmt die Reserve. Ein überlasteter Anbieter (429, 5xx, keine Antwort) wird zwei Minuten übersprungen.
### Mehrsprachigkeit

```mermaid
flowchart LR
  P["Rundenseite<br/>TranslationProvider, T"] --> A["POST /api/translate<br/>Texte der Seite"]
  A --> L["profiles.language"]
  A --> C["text_translations<br/>Hash + Sprache"]
  C -- fehlt --> M["lib/ai/translate.ts<br/>translate-v1"]
  M --> C
  C --> P
### Abläufe und Anforderungen

```mermaid
flowchart LR
  A["Antworten je Frage<br/>Pseudonyme A01 …"] --> M["lib/ai/findings.ts<br/>Prompt findings-v1"]
  M --> F["finalizeFindings():<br/>Quellen prüfen, Zitat suchen,<br/>wörtlich → abgeleitet, unvollständige Prozesse raus"]
  F --> T["round_findings<br/>RLS je Frage"]
### Statusrunde

```mermaid
flowchart LR
  C["pg_cron run-status-checks<br/>alle 15 Minuten"] --> S["start_status_round()<br/>create_round() im Namen der Teamleitung"]
  S --> R["Austausch mit Namen<br/>rounds.is_status_round"]
  R --> X["Frist vorbei: analyze-Job"]
  X --> M["Perspektivenkarte je Frage"]
  X --> B["Statusbericht: Fortschritt, Blocker, Aufgaben<br/>nur Punkte mit Quelle"]
  B --> T["status_reports"]
```

**Zeitlimits je Anbieter:** Transkription 90 s, Fragen und Antworten zuordnen 15 s, Perspektivenkarte 45 s, E-Mail zusammenfassen 15 s. Danach übernimmt die Reserve. Ein überlasteter Anbieter (429, 5xx, keine Antwort) wird zwei Minuten übersprungen.

## Datenmodell

Vereinfacht, nur Tabellen und Beziehungen. Jede Tabelle hat Row Level Security. Quelle: `supabase/migrations/`, Typen in `lib/db/types.ts`.

```mermaid
erDiagram
  profiles ||--o{ organization_members : "ist in"
  organizations ||--o{ organization_members : hat
  organizations ||--o{ organization_invitations : "lädt ein"
  organizations ||--o{ invites : "Zugangslinks"
  organizations ||--o{ teams : hat
  profiles ||--o{ team_members : "ist in"
  teams ||--o{ team_members : hat
  teams ||--o{ rounds : hat
  rounds ||--o{ rounds : "Folgerunde"
  rounds ||--o{ round_questions : hat
  round_questions ||--o{ round_question_targets : "geht an"
  round_questions ||--o{ round_question_asked : "beim Start gefragt"
  rounds ||--o{ responses : hat
  responses ||--o{ response_answers : "je Frage"
  round_questions ||--o{ response_answers : beantwortet
  round_questions ||--o{ round_findings : "Abläufe, Anforderungen"
  round_questions ||--o{ anonymous_answers : "anonym, nach dem Schließen"
  rounds ||--o{ round_clarifications : Rückfragen
  rounds ||--o{ analysis_jobs : Aufträge
  teams ||--o{ analysis_jobs : "Fragen einsprechen"
  analysis_jobs ||--o| analysis_job_details : "Rohantwort (nur Server)"
  rounds ||--o| analyses : Perspektivenkarte
  rounds ||--o| decisions : Beschluss
  decisions ||--o{ decision_reads : Lesebestätigung
  analyses ||--o{ knowledge_items : "Zusammenfassung, Cluster"
  decisions ||--o| knowledge_items : Beschluss
  round_questions ||--o{ knowledge_items : "Sichtbarkeit je Frage"
  teams ||--o{ feedback_threads : Rückkanal
  feedback_threads ||--o| feedback_owners : "wer schrieb (privat)"
  feedback_threads ||--o{ feedback_replies : Antworten
  teams ||--o{ feedback_briefings : Briefings
  feedback_briefings ||--o{ feedback_threads : Rückfragen
  teams ||--o| feedback_bundles : "ähnliche Fragen"
  feedback_threads ||--o| knowledge_items : "beantwortet"
  profiles ||--o{ notifications : Benachrichtigungen
  organizations ||--o{ customers : Kunden
  customers ||--o{ customer_requests : Anfragen
  customers ||--o{ customer_events : Verlauf
  customers ||--o| customer_summaries : Zusammenfassung
  teams ||--o{ customer_requests : zugewiesen
  organizations ||--o| web_forms : Anfrageformular
  teams ||--o| mood_checks : Stimmungsbild
  teams ||--o{ chat_channels : "Slack-Kanäle"
  chat_channels ||--o{ chat_messages : Nachrichten
  chat_channels ||--o{ chat_authors : Pseudonyme
  chat_channels ||--o{ chat_findings : Vorschläge
  teams ||--o{ meetings : Besprechungen
  meetings ||--o{ meeting_agenda_items : Agenda
  teams ||--o| status_checks : Statusrunde
  rounds ||--o| status_reports : Statusbericht
```

| Tabelle | Zweck |
| --- | --- |
| `profiles` | Konto mit Anzeigename, angelegt per Trigger aus Supabase Auth |
| `organizations`, `organization_members` | Mandanten und Mitgliedschaft mit Rolle Owner, Mitglied oder Gast |
| `organization_invitations` | Einladungen an bestehende Konten, mit Annehmen und Ablehnen |
| `invites` | einmalige Zugangslinks, nur der Hash wird gespeichert |
| `teams`, `team_members` | Teams einer Organisation und ihre Mitglieder |
| `rounds` | eine Runde mit Form (Frage, Austausch, Abfrage, Abstimmung), optionaler Frist und Status, Regeln und Ergebnis einer Abstimmung, Zahl der Gefragten und Teilnehmenden, `parent_round_id` für Folgerunden |
| `round_questions`, `round_question_targets` | Fragen einer Runde mit Antwortart, Auswahl und gezählten Antworten, und an wen sie gehen |
| `round_question_asked` | wer beim Start gefragt wurde. Spätere Änderungen im Team ändern nichts daran |
| `text_translations` | Übersetzungen nach SHA-256 des Originals und Sprache, nur Server, nach 90 Tagen gelöscht (`purge-translations`). `profiles.language` hält die bevorzugte Sprache |
| `round_findings` | Abläufe, Anwendungsfälle, Probleme und Anforderungen je Frage: Art, Titel, wörtlich oder abgeleitet, geprüftes Zitat, Details, Schwere, Quellen. Lesen nur mit Zugriff auf die Frage (`can_see_question()`), schreiben nur der Server. Ein mit `rounds.analysis_mode` |
| `responses`, `response_answers` | eine Antwort je Person (Pseudonym A01 …) und ihre Teile je Frage. In anonymen Runden nur, solange die Runde offen ist |
| `anonymous_answers` | Antworten anonymer Runden nach dem Schließen: ohne Autor und Zeitpunkt, Kennung `A01` … zufällig je Frage. Keine Policy, Lesen nur über `anonymous_round_answers()` mit den 5er-Schwellen |
| `round_clarifications` | Rückfragen an die Leitung, sichtbar nur für Beteiligte |
| `analysis_jobs` | Hintergrundaufträge `transcribe` und `analyze` mit Status, Versuchen, Ergebnis und Fehler |
| `analysis_job_details` | Rohantwort des Modells zu einem Analyse-Job, nur für den Server lesbar |
| `analyses` | Perspektivenkarte je Austausch mit `prompt_version` |
| `decisions`, `decision_reads` | Beschluss mit Begründung, Weg und Zahlen (ohne Weg heißt „nicht erfasst“) und Lesebestätigungen ohne Namen. Sichtbar nur für Personen, die alle Fragen der Runde sehen (`can_see_decision()`) |
| `feedback_threads`, `feedback_owners`, `feedback_replies` | Rückkanal: Fragen und Hinweise ans Team, Antworten, Status offen oder beantwortet. Bei anonymen Beiträgen steht kein Autor in `feedback_threads`; wer schrieb, steht nur in `feedback_owners` und ist nur für die Person selbst lesbar |
| `feedback_briefings` | Briefings der Leitung, Rückfragen dazu sind Beiträge mit `briefing_id` |
| `feedback_bundles` | ein Ergebnis je Team: ähnliche offene Beiträge, von AsyncMeet zu Themen gebündelt, mit den Ids der Beiträge |
| `notifications` | Benachrichtigungen je Person, nur für sie sichtbar, angelegt per Trigger und `pg_cron` (Fristen), ohne Doppelte (`user_id`, `kind`, `ref_id`). Zusammenfassung nur für Personen mit Zugriff auf die Runde (`person_can_see_round()`, gleiche Regeln wie `can_see_round()`, nur zusammen ändern), Beschluss nur für Personen, die ihn sehen dürfen (`decision_visible_to()`), nie mit Beschlusstext |
| `ai_answer_cache`, `ai_usage` | Zwischenspeicher für Antworten aus dem Wissen und Zählung der KI-Aufrufe je Person. Nur für den Server (RLS ohne Policies, Zugriff mit dem Secret Key aus `lib/ai/budget.ts`) |
| `status_checks` | Statusrunde je Team: Fragen, Wochentag, Uhrzeit (Berlin), Dauer, nächster Start, Grund einer Pause. Lesen fürs ganze Team, ändern nur die Teamleitung über `set_status_check()`. Jede Statusrunde ist ein Austausch mit Namen mit `rounds.is_status_round`, gestartet von `start_status_round()` über `create_round()` |
| `status_reports` | Statusbericht einer geschlossenen Statusrunde: Fortschritt, Blocker, Aufgaben (mit Kennung der zuständigen Person und Frist), jede Aussage mit Quellen. Schreibt nur der Analyse-Job, lesen alle, die die Runde sehen |
| `customers` | Kundenkartei je Organisation: Name, Ansprechperson, E-Mail, Telefon, Notiz. RLS über `is_org_staff()` (alle außer Gästen), löschen nur Inhaber (`is_org_admin()`), dann verschwindet alles zum Kunden |
| `customer_requests` | Anfragen eines Kunden: Titel, Text, Kategorie, Dringlichkeit, Status, Quelle (von Hand, E-Mail, Webseite), Team. `customer_child_guard()` setzt die Organisation und prüft das Team, `customer_request_events()` schreibt den Verlauf und benachrichtigt die Teamleitung |
| `customer_events` | Verlauf eines Kunden: Notizen und E-Mail-Zusammenfassungen von Hand, Anfragen und Änderungen per Trigger |
| `web_forms` | öffentliches Anfrageformular je Organisation: Token im Link, an/aus, Standard-Team, Einleitung, Kategorien. Lesen für alle außer Gästen, ändern nur Inhaber über `set_web_form()`. Öffentlich nur `web_form_public()` (Name, Einleitung, Kategorien) |
| `web_request_log` | gesalzene Hashes der Absender-Adressen für das Limit, nach einem Tag gelöscht, kein Zugriff aus dem Browser |
| `customer_summaries` | letzte Zusammenfassung des Verlaufs mit Verweisen auf die Einträge, schreibt nur der Server |
| `mood_checks` | Stimmungsbild je Team: Frage, Rhythmus, Dauer, nächster Start, Grund einer Pause. Lesen fürs ganze Team, ändern nur die Teamleitung über `set_mood_check()`. Jedes Stimmungsbild ist eine anonyme Abfrage mit `rounds.is_mood_check`, gestartet von `start_mood_round()` über `create_round()` |
| `chat_channels` | Für ein Team freigegebener Slack-Kanal (Workspace- und Kanal-ID), aktiv oder pausiert. Freigeben und pausieren nur die Teamleitung über `approve_chat_channel()` und `set_chat_channel_active()`, lesen das ganze Team ([ADR 015](adr/015-anbindung-slack.md)) |
| `chat_authors` | Je Kanal: gesalzener Hash der Slack-Nutzer-ID → „Person n“. Für Nutzer nicht lesbar, nur über `chat_author_label()` |
| `chat_messages` | Nachrichten aus freigegebenen Kanälen mit Pseudonym, ohne Erwähnungen, Adressen und Telefonnummern. Gelöscht nach 30 Tagen (`purge-chat-messages`) |
| `chat_findings` | Vorschläge von AsyncMeet: Entscheidung, Aufgabe, Frage, Problem, mit Slack-Zeitstempeln als Quelle, wörtlich oder abgeleitet. Bestätigen oder verwerfen alle im Team außer Gästen über `review_chat_finding()` |
| `meetings` | Besprechung im Team: Titel, Termin, Status (`planned`, `processing`, `done`, `failed`), Transkript mit Zeitmarken und Protokoll als JSON. Lesen fürs ganze Team, anlegen alle außer Gästen, löschen wer sie angelegt hat oder die Teamleitung. Die Aufnahme startet `queue_meeting_recording()` |
| `meeting_agenda_items` | Agendapunkte einer Besprechung, ergänzen alle im Team (auch Gäste), solange sie geplant ist |
| `knowledge_items` | Wissensspeicher: Zusammenfassungen, Cluster, Beschlüsse und beantwortete Beiträge aus dem Rückkanal mit Volltext-Index und Vektor, Sichtbarkeit wie das Original ([ADR 013](adr/013-wissensspeicher.md)) |

## Regeln im Code

- **Rechte liegen in der Datenbank.** Jede Tabelle hat Row Level Security. Server-Code mit Admin-Rechten (`lib/db/admin.ts`) nur in Jobs, Worker und Zugangslinks.
- **Schwere Arbeit läuft als Job.** Transkription und Analyse laufen nie im Request, sondern über `analysis_jobs`.
- **KI nur über Adapter.** Anbieter und Modelle nur in `lib/ai/llm.ts` und `lib/stt/index.ts`. Prompts versioniert in `prompts/v1/`, nie überschreiben.
- **Mensch entscheidet.** Beschlüsse schreibt immer eine Person. „Entschieden“ gibt es nur zusammen mit einem Beschluss, Beschlüsse sind danach unveränderlich. Lesebestätigungen zählen nur, ohne Namen.
- **Belegbar.** Jede Aussage der Karte braucht eine gültige Quell-ID. Was das Modell nicht einordnet, landet sichtbar unter „Nicht zugeordnet“. Abdeckung immer 100 %.
- **Datensparsam.** An die KI gehen nur Pseudonyme und Antworttexte. Audio wird nach der Transkription gelöscht, spätestens nach 24 Stunden. Von Zugangslinks wird nur der Hash gespeichert.

## Repo-Struktur

```txt
app/
  (auth)/                login, registrieren (Organisation anlegen), zugang/[token]
  app/                   geschützter Bereich: Übersicht, Teams, Runden, Organisation, Kommt noch
  api/                   REST-Endpunkte (docs/api.md)
components/
  app-shell/             Seitenleiste, Organisations-Menü, Menüpunkte
  auth/, organizations/, teams/, rounds/, decisions/, knowledge/
  perspective-map.tsx    Perspektivenkarte
  ui/form.tsx            Felder, Buttons, Fehlermeldungen
lib/
  ai/, stt/              KI-Adapter (LLM, Speech-to-Text) und Pipeline
  jobs/                  Hintergrundaufträge: transcribe.ts, analyze.ts, structure.ts, embed.ts
  db/                    Supabase-Clients (Browser, Server, Admin), Realtime (`useLiveRefresh`), generierte Typen
  organizations/, teams/ aktuelle Organisation, Zugangslinks, Einladungen, eigene Teams
  rounds/                Entwürfe für Austausch und Antworten
  exchange/              Gewichtung je Punkt aus den Quell-IDs
  decisions/, knowledge/ Kontext für Beschlussvorschläge, Suche und Antworten im Wissensspeicher
  api/, auth/, validation/
prompts/v1/              versionierte Prompts
supabase/migrations/     alle Datenbankänderungen als SQL
scripts/                 Prüfskripte für die CI (check-docs.mjs)
eval/poc/                KI-Proof-of-Concept mit Testdaten und Bericht
simulation/              Büro-Simulation: erfundene Firma zum Testen auf Staging
tests/                   unit/ (mit support/fake-supabase.ts), integration/, fixtures/
docs/                    Dokumentation (docs/README.md), adr/
```

## Änderungsprotokoll

Größere Änderungen an der Architektur, neueste oben. Kleinere stehen nur im [`CHANGELOG.md`](../CHANGELOG.md).

| Datum | Version | Änderung | ADR / PR |
| --- | --- | --- | --- |
| 02.12.2026 | – | Slack-Anbindung: Tabellen `chat_channels`, `chat_authors`, `chat_messages`, `chat_findings`, Route `/api/integrations/slack/events`, neuer KI-Schritt `lib/ai/chat-findings.ts`, Diagramm ergänzt | [015](adr/015-anbindung-slack.md), dieser PR |
| 02.12.2026 | – | Webseiten-Anfragen: Tabellen `web_forms`, `web_request_log`, `set_web_form()`, `web_form_public()`, `submit_web_request()`, neuer KI-Schritt zum Sortieren, Diagramm „Webseiten-Anfragen“ | dieser PR |
| 02.12.2026 | – | Statusrunden: Tabellen `status_checks` und `status_reports`, `rounds.is_status_round`, `set_status_check()`, `start_status_round()`, `status_next_run()`, `pg_cron`-Job `run-status-checks`, neuer KI-Schritt Statusbericht, Diagramm „Statusrunde“ | dieser PR |
| 02.12.2026 | – | Kundenkontakt: Tabellen `customers`, `customer_requests`, `customer_events`, `customer_summaries`, `is_org_staff()`, Trigger für Verlauf und Benachrichtigung, neuer KI-Schritt Kundenzusammenfassung, Diagramm „Kundenkontakt“; Art von Benachrichtigungen und KI-Limit nach Muster | dieser PR |
| 02.12.2026 | – | KI-Pipeline erweitern: Tabelle `round_findings`, `rounds.analysis_mode`, `set_round_analysis_mode()`, neuer KI-Schritt `findings-v1`, Diagramm „Abläufe und Anforderungen“ | dieser PR |
| 02.12.2026 | – | Mehrsprachigkeit: `profiles.language`, Tabelle `text_translations`, neuer KI-Schritt Übersetzung, Spracherkennung je Person, Diagramm „Mehrsprachigkeit“ | dieser PR |
| 02.12.2026 | – | Besprechungen: Tabellen `meetings` und `meeting_agenda_items`, `queue_meeting_recording()`, Transkriptions-Job mit `purpose: meeting`, neuer KI-Schritt `lib/ai/meeting-protocol.ts` | dieser PR |
| 01.12.2026 | – | Stimmungsbild: Tabelle `mood_checks`, `rounds.is_mood_check`, `set_mood_check()`, `start_mood_round()`, `pg_cron`-Job `run-mood-checks` | dieser PR |
| 01.12.2026 | – | Anonyme Runden (10b): `rounds.is_anonymous`, `decisions.is_anonymous`, Tabelle `anonymous_answers`, Trigger `anonymize_round()`, `anonymous_round_answers()`, Schwellen in `freeze_round_result()`, `enqueue_analysis()` und `decide_round()`, Diagramme ergänzt | [014](adr/014-formen-anonyme-runden.md), dieser PR |
| 01.12.2026 | – | E-Mail zusammenfassen: neuer KI-Schritt `lib/ai/email-digest.ts` im Request mit Pseudonymisierung in `lib/email/parse.ts`, Diagramm ergänzt, `ai_usage.kind` um `email` erweitert | dieser PR |
| 01.12.2026 | – | Limit und Zwischenspeicher für KI-Aufrufe: Tabellen `ai_answer_cache` und `ai_usage`, `pg_cron`-Job `purge-ai-budget` | dieser PR |
| 30.11.2026 | – | Benachrichtigungen abgesichert: `person_can_see_round()` prüft die Empfänger bei der Zusammenfassung, `decision_visible_to()` beim Beschluss, kein Beschlusstext in `notifications` | dieser PR |
| 30.11.2026 | – | Benachrichtigungen: Tabelle `notifications`, Trigger auf Runden, Zusammenfassungen, Beschlüssen, Rückkanal und Rückfragen, `pg_cron`-Jobs `notify-deadlines` und `purge-notifications`, Realtime | dieser PR |
| 30.11.2026 | – | Rückkanal im Wissensspeicher (9c): Art `feedback`, `knowledge_items.feedback_thread_id`, Trigger auf `feedback_threads` und `feedback_replies`, `search_knowledge()` liefert die Beitrags-Id | [013](adr/013-wissensspeicher.md), dieser PR |
| 30.11.2026 | – | Vier Formen (10a): `rounds.form`, `round_question_asked`, gezählte Antworten und Weg im Beschluss, Start über `create_round()` | [014](adr/014-formen-anonyme-runden.md), dieser PR |
| 30.11.2026 | – | Beschlüsse nur für Personen, die alle Fragen sehen: `can_see_decision()` für Tabelle, Realtime, Wissensspeicher, Lesebestätigung und Benachrichtigungen. `round_questions.targeted` bleibt nach dem Löschen von Konten erhalten | [014](adr/014-formen-anonyme-runden.md), dieser PR |
| 30.11.2026 | – | Zugriffsrechte: Volltexte, KI-Rohdaten (`analysis_job_details`) und Titel gezielter Fragen geschützt. Runden und Antworten werden nur über Funktionen angelegt und geändert, Schließen und Frist ändern bleiben geschützte Updates | [014](adr/014-formen-anonyme-runden.md), dieser PR |
| 30.11.2026 | 0.12.0 | Rückkanal (9b): Tabellen `feedback_briefings` und `feedback_bundles`, neuer KI-Schritt `lib/ai/feedback-bundle.ts` im Request (wie Beschlussvorschläge), Gemini mit `thinking: "low"` | #51 |
| 30.11.2026 | 0.12.0 | Rückkanal (9a): Tabellen `feedback_threads`, `feedback_owners`, `feedback_replies`, Schreiben nur über Funktionen, Realtime auf Beiträge und Antworten | #50 |
| 25.11.2026 | 0.12.0 | Beschlussvorschläge und Beschluss einsprechen (7c): Vorschlag im Request über `lib/ai/decision.ts`, Diktat als Transkriptions-Job mit `purpose: decision`, RLS-Regel `jobs_insert_transcribe_decision` | #46 |
| 24.11.2026 | 0.12.0 | Frage mit Belegen (8c): Hybridsuche, dann Antwort über `lib/ai/knowledge-answer.ts` mit Quellenprüfung, im Request, `POST /api/knowledge/ask` | [013](adr/013-wissensspeicher.md), #44 |
| 24.11.2026 | 0.12.0 | Wissenssuche (8b): `search_knowledge()` (Volltext und Vektor, Reciprocal Rank Fusion, mit den Rechten der Person), Seite `/app/wissen`, `GET /api/knowledge` | [013](adr/013-wissensspeicher.md), #43 |
| 24.11.2026 | 0.12.0 | Wissensspeicher (8a): `knowledge_items` mit pgvector und Volltext, Trigger auf `analyses` und `decisions`, Embedding-Job | [013](adr/013-wissensspeicher.md), #40 |
| 18.11.2026 | 0.10.0 | Austausch mit mehreren Fragen, Zielpersonen und Rückfragen: neue Tabellen `round_questions`, `round_question_targets`, `response_answers`, `round_clarifications` | [012](adr/012-austausch-mehrere-fragen.md), #36 |
| 18.11.2026 | 0.9.0 | Einladungen mit Bestätigung: `organization_invitations` | #32 |
| 17.11.2026 | 0.9.0 | Fragen einsprechen: Transkriptions-Job auch für Teams (`analysis_jobs.team_id`) | #33 |
| 17.11.2026 | 0.8.0 | Beschlüsse: `decisions`, `decision_reads`, `decide_round()` | #29 |
| 17.11.2026 | 0.6.0 | Organisationen als Mandanten: `organizations`, `organization_members`, `invites` | [011](adr/011-zugang-organisationen-einladungen.md), #18 |
| 17.11.2026 | 0.5.0 | Analyse-Job und Perspektivenkarte: `analyses` | #13 |
| 17.11.2026 | 0.4.0 | Runden, Antworten, Sprach-Jobs: `rounds`, `responses`, `analysis_jobs` | #8 |
| 16.11.2026 | 0.2.0 | Supabase-Fundament: `profiles`, `teams`, `team_members` mit RLS | #4 |
