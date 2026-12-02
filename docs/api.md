# API

REST-Endpunkte als Next.js Route Handlers (ADR 010). Alle erwarten eine angemeldete Session (Cookie) und antworten mit JSON. Den Zugriff prüft zusätzlich die Datenbank per RLS.

## Fehlerformat

Jeder Fehler hat dieselbe Form:

```json
{ "error": { "code": "validation_failed", "message": "Bitte prüf deine Eingaben.", "fields": { "name": "Gib einen Teamnamen ein." } } }
```

`message` ist für Nutzer gedacht (Deutsch), `code` für den Code, `fields` nur bei Eingabefehlern.

| Code | Status | Bedeutung |
| --- | --- | --- |
| `unauthenticated` | 401 | Nicht angemeldet |
| `invalid_json`, `validation_failed` | 400 | Anfrage fehlerhaft |
| `forbidden` | 403 | Keine Berechtigung |
| `not_found`, `user_not_found` | 404 | Nicht vorhanden bzw. kein Konto zu dieser E-Mail |
| `invite_invalid` | 410 | Zugangslink abgelaufen oder schon benutzt |
| `already_member`, `email_exists`, `last_lead`, `last_owner`, `not_empty`, `not_eligible`, `self`, `round_closed`, `invalid_status`, `no_decision`, `vote_not_accepted` | 409 | Konflikt mit dem aktuellen Zustand |

## Organisationen und Zugang

Organisationen bündeln Personen und Teams (ADR 011). Eine Person kann in mehreren sein. Welche gerade gewählt ist, steht im Cookie `cofuture_org`; die Datenbank prüft immer die Mitgliedschaft.

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/organizations` | `{ "name": string }` | `201 { id, name }` | alle Angemeldeten, werden Owner; App wechselt dorthin |
| `POST` | `/api/organizations/current` | `{ "organizationId": uuid }` | `204` | Mitglieder der Organisation |
| `POST` | `/api/organizations/{orgId}/members` | `{ "displayName": string, "email": string, "role"?: string, "teamIds"?: uuid[] }` | `201 { status: "created", userId, link }` bei neuem Konto, `201 { status: "invited" }` bei bestehendem Konto; `409 already_member`, `409 already_invited` | Owner |
| `DELETE` | `/api/organizations/{orgId}/invitations/{invitationId}` | – | `204` | Owner; zieht eine offene Einladung zurück |
| `POST` | `/api/organizations/{orgId}/members/{userId}/link` | `{ "resetPassword"?: boolean }` | `201 { link }`; `403 not_managed` | Owner; nur Konten der Organisation (von ihr angelegt, in keiner anderen); macht ältere Links ungültig |
| `PATCH` | `/api/organizations/{orgId}/members/{userId}` | `{ "role": "owner" \| "member" \| "guest" }` | `200 { role }` | Owner; mindestens ein Owner bleibt |
| `DELETE` | `/api/organizations/{orgId}/members/{userId}` | – | `204` | Owner; entfernt auch aus allen Teams der Organisation |
| `DELETE` | `/api/organizations/{orgId}/members/{userId}/account` | – | `204` | Owner; nur Konten, die die Organisation angelegt hat und die in keiner anderen sind |
| `POST` | `/api/organizations/{orgId}/transfer` | `{ "userId": uuid }` | `200` | Owner; die Person wird Owner, du Mitglied |
| `DELETE` | `/api/organizations/{orgId}` | – | `204` | Owner, nur wenn sonst niemand drin ist; löscht Teams, Runden, Antworten |
| `POST` | `/api/invites/accept` | `{ "token": string, "password": string }` | `200 { email }` | ohne Login, mit gültigem Link |
| `POST` | `/api/invitations/{invitationId}/accept` | – | `200 { organizationId }` | die eingeladene Person; App wechselt in die Organisation |
| `DELETE` | `/api/invitations/{invitationId}` | – | `204` | die eingeladene Person; lehnt ab |

**Zwei Wege in eine Organisation.** Gibt es zur E-Mail-Adresse noch kein Konto, legt der Server es an (von der Organisation verwaltet) und gibt einen Zugangslink zurück. Gibt es schon ein Konto, entsteht nur eine Einladung (`organization_invitations`, höchstens eine je Person und Organisation, nie an Mitglieder). Die Person sieht sie nach dem Login auf `/app` und in der Seitenleiste (`my_organization_invitations`) und wird erst beim Annehmen Mitglied, mit der eingeladenen Rolle und den Teams, die es dann noch gibt. Owner sehen offene Einladungen über `organization_invitations_list`. Ins Team einer Organisation kommt nur, wer Mitglied ist; das prüft ein Trigger auf `team_members` auf allen Wegen.

Zugangslinks (`/zugang/{token}`) gelten 72 Stunden und nur einmal. Gespeichert wird nur der SHA-256-Hash des Tokens, die Tabelle `invites` ist für Clients gesperrt. Personenlisten liefert die Funktion `organization_people`; E-Mail-Adressen sehen nur Owner, Gäste sehen nur Personen aus ihren Teams.

## Teams

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/teams` | `{ "name": string }` | `201 { id, name }` | alle Angemeldeten, werden Leitung; Team gehört zur gewählten Organisation |
| `DELETE` | `/api/teams/{teamId}` | – | `204` | Leitung oder Owner, nur wenn sonst niemand im Team ist |
| `POST` | `/api/teams/{teamId}/transfer` | `{ "userId": uuid }` | `200` | Leitung oder Owner; neue Leitung darf kein Gast sein |
| `POST` | `/api/teams/{teamId}/members` | `{ "userId": uuid }` oder `{ "email": string }` | `201 { status: "added" }` | Leitung; Teams einer Organisation nehmen nur Personen daraus auf |
| `DELETE` | `/api/teams/{teamId}/members/{userId}` | – | `204` | Leitung (beliebige Mitglieder), alle (sich selbst) |

## Runden und Antworten

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/teams/{teamId}/rounds` | je Form, siehe unten | `201 { id }` | Runde starten. Mitglieder des Teams, keine Gäste |
| `PATCH` | `/api/rounds/{roundId}` | `{ "status": "closed" }` | `200 { id, status }` | wer die Runde gestartet hat, Leitung |
| `PUT` | `/api/rounds/{roundId}/answers` | `{ "answers": [{ "questionId": uuid, "body": string }], "source"?: "text" \| "voice" }`, bei Abfrage und Abstimmung je Antwort `{ "questionId": uuid, "choice": number[], "comment"?: string }` (Positionen ab 0) | `200 { pseudonym }` | Gefragte Mitglieder, solange offen. Leerer Text oder leere Auswahl entfernt die Antwort |
| `POST` | `/api/rounds/{roundId}/clarifications` | `{ "body": string, "questionId"?: uuid }` | `201 { id }` | Rückfrage, Mitglieder, solange offen |
| `POST` | `/api/clarifications/{id}/answer` | `{ "answer": string }` | `200` | nur wer den Austausch gestartet hat |

**Felder je Form** beim Start (ohne `form` ist es ein Austausch, `parentRoundId?: uuid` geht immer, `anonymous?: boolean` bei Austausch, Abfrage und Abstimmung, `analysisMode?: "standard" | "requirements"` beim Austausch):

| `form` | Felder |
| --- | --- |
| `question` | `questions: [{ body, targets: uuid[] }]` mit genau einem Eintrag und mindestens einer anderen Person, ohne Frist |
| `exchange` | `questions: [{ body, targets?, asksStarter? }]`, `deadline?`, `context?` |
| `poll` | `questions: [{ body, answerType: "yes_no" \| "scale" } oder { body, answerType: "single" \| "multiple", options: string[2–10] }]`, `targets?`, `asksStarter?`, `deadline?`. Alle Fragen gehen an dieselben Personen |
| `vote` | `questions: [{ body }]` mit genau einem Vorschlag, `majority: "simple" \| "two_thirds" \| "unanimous"`, `quorumPercent: 1–100`, `deadline?`. Es stimmt das ganze Team ohne Gäste ab |

Fehler: `invalid_questions`, `invalid_options`, `invalid_vote_rules`, `invalid_target` und `invalid_choice` (400). Anonym: `too_few_for_anonymous` (400, unter 5 Gefragte), `anonymous_same_people` (400, nicht alle bekommen dieselben Fragen), `anonymous_not_allowed` (400, Form Frage). Beim Beschluss: `no_decision` (409, eine Frage hat keinen Beschluss) und `vote_not_accepted` (409). Nach einer Abstimmung wird `body` beim Beschluss nicht übernommen, es gilt der abgestimmte Text.

Regeln in der Datenbank: Fragen lassen sich nach dem Start nicht mehr ändern, Fristen lassen sich nur in die Zukunft verschieben, Status nur `open → closed → decided`. `pg_cron` schließt Runden jede Minute nach Fristende. Andere Antworten sind erst nach dem Schließen sichtbar, über die View `round_responses` ohne Personenbezug.

**Anonyme Runden** ([ADR 014](adr/014-formen-anonyme-runden.md#umsetzung-10b)): Ohne `anonymous` ist eine Abstimmung ab 5 Stimmberechtigten anonym, alles andere mit Namen. Die Wahl lässt sich nach dem Start nicht ändern (`rounds.is_anonymous`). Solange die Runde offen ist, sieht jede Person nur ihre eigene Antwort. Nach dem Schließen liefert `anonymous_round_answers(p_round_id)` die Antworten ohne Autor mit Kennung je Frage (`question_id`, `source_id`, `body`, `choice`, `comment`), nur ab 5 Teilnehmenden und für Fragen mit mindestens 5 Antworten. Darunter bleibt `option_counts` leer, eine Abstimmung gilt als nicht angenommen und es gibt keine Zusammenfassung.

## Sprachantworten

Ablauf (ADR 009): Der Browser lädt die Aufnahme **direkt** in den privaten Bucket `voice` unter `{userId}/{uuid}.{ext}` (nie durch eine Vercel-Funktion), dann:

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/rounds/{roundId}/voice` | `{ "path", "mime", "durationMs", "scope"?: "all" \| "question", "questionId"?: uuid }` | `202 { jobId }` | Antwort einsprechen: Mitglieder, offen, eigene Datei. Bei `all` liefert der Job `result.structured` (`answers: [{ questionId, text }]`, `unassigned`) |
| `POST` | `/api/teams/{teamId}/voice` | `{ "path", "mime", "durationMs", "mode"?: "replace" \| "merge", "questions"?: [{ key, body, targets }] }` | `202 { jobId }` | Fragen einsprechen: Mitglieder ohne Gäste, eigene Datei. Der Job liefert `result.structured.questions` (`body`, `basedOn`, `change`, `targets`) |
| `POST` | `/api/jobs/{jobId}/retry` | – | `202` | Transkription: wer sie angelegt hat; Analyse: Teammitglieder. Nach Fehler, max. 3 Versuche |
| `POST` | `/api/worker` | – (Header `Authorization: Bearer WORKER_SECRET`) | `200 { transcribe, analyze, sweptAudio }` | nur Server/pg_cron |

Der Auftrag startet direkt nach der Antwort (`after()`). Der Worker transkribiert (Groq, Reserve Gemini), schreibt den Text in `analysis_jobs.result` und löscht das Audio. Den Status liefert Supabase Realtime an die Person, die den Auftrag angelegt hat. Erst wenn sie das (korrigierte) Transkript speichert, wird es eine Antwort mit `source: "voice"`. Audio, das länger als 24 Stunden liegt, räumt `/api/worker` weg.

## Perspektivenkarte

Endet eine Runde mit mindestens einer Antwort (Button oder Frist per pg_cron), legt die Datenbank selbst einen Auftrag `kind = analyze` an (Trigger `enqueue_analysis`, genau einer pro Runde). Ein anonymer Austausch braucht 5 Teilnehmende, der Job fasst nur Fragen mit mindestens 5 Antworten zusammen und nutzt deren Kennungen je Frage als Quell-IDs.

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/rounds/{roundId}/analysis` | – | `200 { status: "done" }` oder `202 { status, jobId }` | Teammitglieder |

Der Aufruf startet einen wartenden Auftrag (`after()`), `claim_jobs` sorgt dafür, dass er nur einmal läuft. Die Pipeline (`lib/ai/`) schickt nur Pseudonyme (`A01` …) und Antworttexte an das Modell (Gemini, Reserve Groq; `LLM_PROVIDER=groq` dreht die Reihenfolge), Prompt aus `prompts/v1/`. Danach prüft sie:

- Quell-IDs, die es nicht gibt, fliegen raus. Cluster und offene Fragen ohne gültige Quelle werden verworfen.
- Antworten, die das Modell nirgends einordnet, landen im Cluster „Nicht zugeordnet“ (`kind: "unassigned"`). So deckt die Karte immer 100 % ab. `covered_count` zeigt, wie viele das Modell selbst eingeordnet hat.

Das Ergebnis steht in `analyses` (eine Zeile pro Runde, mit `provider`, `model`, `prompt_version`, `duration_ms`), lesbar für alle im Team, per Realtime.

## Beschlüsse

Eine geschlossene Runde endet mit einem Beschluss, den ein Mensch schreibt. Die Perspektivenkarte wird nur referenziert.

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/rounds/{roundId}/decision` | `{ "body": string, "rationale": string, "clusterRefs"?: number[] }` | `201 { id }` | wer die Runde gestartet hat, Leitung; keine Gäste |
| `POST` | `/api/decisions/{decisionId}/read` | – | `204` | Teammitglieder (eigene Lesebestätigung) |
| `POST` | `/api/rounds/{roundId}/decision/proposal` | – | `200 { proposals, model, promptVersion }` | wer den Austausch gestartet hat, Leitung; keine Gäste |
| `POST` | `/api/rounds/{roundId}/decision/voice` | `{ path, mime, durationMs }` | `202 { jobId }` | wie oben, nur geschlossen und ohne Beschluss |
| `POST` | `/api/teams/{teamId}/rounds` mit `parentRoundId` | wie oben | `201 { id }` | Folgerunde oder Rückfrage zu einer geschlossenen Runde |

Fehler: `round_open` (409, Runde läuft noch), `already_decided` (409), `below_threshold` (409, anonyme Runde mit weniger als 5 Teilnehmenden, auch beim Vorschlag), `parent_open` (409, Ursprungsrunde läuft noch), `invalid_parent` (400, anderes Team).

Regeln in der Datenbank:

- `decide_round()` schreibt den Beschluss und setzt die Runde in einem Schritt auf `decided`. Ohne Beschluss lässt sich `decided` nicht setzen.
- Ein Beschluss pro Runde. Beschlüsse lassen sich nicht ändern oder löschen, damit sie nachvollziehbar bleiben.
- **Vorschläge:** AsyncMeet schlägt aus Zusammenfassung und Themengruppen (mit Gewichtung, vom Code gezählt) bis zu zwei Beschlüsse vor. Jeder Vorschlag hat `clusterRefs`, ohne gültige Themengruppe wird er verworfen. Gespeichert wird nichts: Erst `POST …/decision` mit dem (geänderten) Text hält den Beschluss fest. Fehler `no_summary` (409), `rate_limited` (429), `proposal_failed` (503).
- **Einsprechen:** Der Transkriptions-Job (`purpose: decision`) teilt den Text in `result.structured.decision = { body, rationale }`. An das Modell geht nur das Transkript.
- `cluster_refs` sind die Positionen der Cluster in `analyses.map.clusters`, auf die sich die Begründung stützt.
- Den Beschluss sieht nur, wer alle Fragen der Runde sieht (`can_see_decision()`, auch für Realtime und den Wissensspeicher). Ohne gezielte Fragen ist das das ganze Team. Beschluss, Vorschlag und Diktat brauchen dasselbe Recht. Ohne dieses Recht antworten Beschluss und Vorschlag mit `hidden_questions` (403), das Diktat mit `forbidden` (403). Lesebestätigungen sieht jede Person nur für sich; `decision_read_count()` liefert nur Zahlen („3 von 5 gelesen“), nie Namen, und zählt nur Personen, die den Beschluss sehen dürfen.
- Folgerunden (`rounds.parent_round_id`) gehören zum selben Team, die Ursprungsrunde muss geschlossen oder entschieden sein.

## Wissensspeicher

Zusammenfassungen, Themengruppen und Beschlüsse, durchsuchbar über die ganze aktuelle Organisation ([ADR 013](adr/013-wissensspeicher.md)).

| Methode | Pfad | Parameter | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `GET` | `/api/knowledge` | `q` (2 bis 200 Zeichen), `team` (optional) | `200 { mode, hits }` | alle in der Organisation, sehen nur, was sie im Original sehen dürfen |
| `POST` | `/api/knowledge/ask` | `{ "question": string (3 bis 300 Zeichen), "team"?: uuid, "followUp"?: { "context": string, "history": [{ "question", "answer" }] } }` | `200 { statements, consulted, mode, model, promptVersion }` | wie oben |

- `mode` ist `hybrid` (Stichwort und Bedeutung) oder `text`, wenn Gemini für die Suchanfrage nicht erreichbar war.
- Jeder Treffer: `kind` (`overview`, `cluster`, `decision`, `feedback` für beantwortete Beiträge aus dem Rückkanal), `clusterKind`, `title`, `question`, `snippet` (Fundstellen als `[[…]]` markiert), `roundId` (bei `feedback` leer), `feedbackThreadId`, `questionId`, `teamId`, `createdAt`, `matchedText`, `matchedMeaning`.
- In der Datenbank: `search_knowledge()` mit den Rechten der Person (`security invoker`), Volltext (`german`) und Vektorsuche, zusammengeführt per Reciprocal Rank Fusion. Treffer nach Bedeutung erst ab einer Ähnlichkeit von 0,65.
- **Frage mit Belegen:** sucht die 8 besten Treffer und lässt AsyncMeet nur daraus antworten (`lib/ai/knowledge-answer.ts`, Prompt `prompts/v1/knowledge-answer.ts`). Jede Aussage in `statements` hat `sources` (Treffer aus `consulted`), Aussagen ohne gültige Quelle werden verworfen. Ohne Treffer ruft die App kein Modell auf, `statements` ist dann leer. Fehler `answer_failed` (503), wenn alle KI-Anbieter ausfallen, `rate_limited` (429), wenn das Limit erreicht ist. Gleiche Eingabe mit genau denselben Quellen liefert die gespeicherte Antwort ohne Modellaufruf.
- **Übersicht auf der Seite „Wissen“ (8d):** Die Seite sucht einmal und gibt die 8 besten Ergebnisse an AsyncMeet (`answerFromHits()`), so stimmen die Zahlen in der Übersicht mit den Positionen in der Ergebnisliste überein. Prompt `prompts/v2/knowledge-answer.ts` (`knowledge-v2`) für Fragen und Suchbegriffe; `POST /api/knowledge/ask` nutzt denselben Prompt.
- **Nachfragen (8d):** `followUp.context` ist die ursprüngliche Suche, `history` das bisherige Gespräch (höchstens 6 Einträge, also 5 Nachfragen). Die App sucht nach der Nachfrage und nach der ursprünglichen Suche und nimmt abwechselnd die besten 8 Ergebnisse. Das Gespräch geht als Kontext an AsyncMeet, Belege kommen nur aus dem Wissensspeicher. Gespeichert wird nichts.
- Die Seite `/app/wissen` nutzt dieselben Funktionen direkt (`lib/knowledge/search.ts`).

## Rückkanal

Fragen und Hinweise an die Leitung und das ganze Team. Alle im Team sehen Beiträge und Antworten.

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/teams/{teamId}/feedback` | `{ "body": string (3 bis 2.000), "kind"?: "question" \| "hint", "anonymous"?: boolean }` | `201 { id }` | Teammitglieder, keine Gäste |
| `POST` | `/api/feedback/{threadId}/replies` | `{ "body": string (1 bis 4.000) }` | `201 { id }` | Teammitglieder, keine Gäste |
| `PATCH` | `/api/feedback/{threadId}` | `{ "status": "open" \| "answered" }` | `200` | wer den Beitrag schrieb, Teamleitung, Owner der Organisation |
| `DELETE` | `/api/feedback/{threadId}` | – | `204` | wer den Beitrag schrieb, solange keine Antwort da ist; Owner der Organisation immer |

| `POST` | `/api/teams/{teamId}/briefings` | `{ "title": string (3 bis 200), "body": string (3 bis 8.000) }` | `201 { id }` | Teamleitung, Owner der Organisation |
| `DELETE` | `/api/briefings/{briefingId}` | – | `204` | wer das Briefing schrieb, Owner der Organisation; Rückfragen bleiben |
| `POST` | `/api/teams/{teamId}/feedback/bundle` | – | `200 { groups, threadCount }` | Teammitglieder, keine Gäste |

Fehler: `forbidden` (403), `not_found` (404), `has_replies` (409), `invalid_briefing` (400, Briefing aus einem anderen Team), `rate_limited` (429), `bundle_failed` (503, alle KI-Anbieter ausgefallen).

- **Rückfrage zu einem Briefing:** `POST /api/teams/{teamId}/feedback` mit `briefingId`.
- **Bündeln:** liest bis zu 60 offene Beiträge des Teams, an die KI gehen nur Art und Text (`lib/ai/feedback-bundle.ts`, Prompt `prompts/v1/feedback-bundle.ts`). Jedes Thema braucht mindestens zwei gültige Beiträge, jeder Beitrag steht in höchstens einem Thema. Das Ergebnis speichert `save_feedback_bundle()` in `feedback_bundles`, je Team eins, für alle gleich. Bei weniger als zwei offenen Beiträgen ruft die App kein Modell auf.

- **Anonym:** `feedback_threads.author_id` bleibt leer, wer schrieb, steht nur in `feedback_owners` (RLS: nur die eigene Zeile). So verrät weder die API noch Realtime den Absender, auch nicht der Leitung.
- Antworten erscheinen immer mit Anzeigenamen. Antworten von Teamleitungen markiert die Seite mit „Leitung“.
- Geschrieben wird nur über `create_feedback()`, `reply_feedback()`, `set_feedback_status()` und `delete_feedback()`; direkte Inserts sind gesperrt.
- Gelesen wird direkt in der Seite `/app/teams/{teamId}/rueckkanal` (`lib/feedback/load.ts`), live über Realtime.

## E-Mail zusammenfassen

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/email/digest` | `{ "text": string (20 bis 300.000), "intent"?: string (bis 300) }` | `200 { summary, openQuestions, deadlines, replyDraft, messages, model, promptVersion }` | alle Angemeldeten |

- `text` ist ein eingefügter Verlauf oder der Inhalt einer `.eml`-Datei (MIME mit `text/plain` oder `text/html`, Quoted-Printable, Base64). `lib/email/parse.ts` teilt ihn in Nachrichten, die neueste ist `M1`, und kürzt auf 30.000 Zeichen.
- **Datenschutz:** Vor dem Modell werden Absender und Empfänger durch „Person A“, „Person B“ ersetzt, auch im Text, weitere Adressen durch `[E-Mail]`, Telefonnummern durch `[Telefon]`, IBANs durch `[IBAN]`. Die Namen kommen danach zurück. Gespeichert wird nichts.
- **Belegbar:** `summary`, `openQuestions` und `deadlines` haben `messageIds`, Punkte ohne gültige Nachricht werden verworfen. Der Entwurf lässt Unbekanntes als `[Platzhalter]`.
- Fehler: `validation_failed` (400), `empty_thread` (400), `rate_limited` (429, Limit 5 pro Minute), `digest_failed` (503).

## Stimmungsbild

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `PUT` | `/api/teams/{teamId}/mood-check` | `{ "question": string (3 bis 200), "cadence": "weekly" \| "biweekly" \| "monthly", "durationDays": 1–7, "active": boolean }` | `200 { active, nextRunAt, pausedReason }` | nur die Teamleitung |

Einschalten startet sofort ein Stimmungsbild, wenn keins offen ist. Jedes ist eine anonyme Abfrage (`rounds.is_mood_check`) mit einer Skalenfrage an alle im Team außer Gästen, die startende Person eingeschlossen. Es gelten die Regeln anonymer Runden. Wöchentlich bleibt es höchstens 6 Tage offen (`invalid_duration`, 400). `pg_cron` startet fällige Stimmungsbilder alle 15 Minuten. Fehlen 5 Personen oder ist die startende Person nicht mehr im Team, pausiert es: `active: false`, `pausedReason: "too_few" | "starter_left" | "failed"`. Den Verlauf liest die Seite direkt aus `rounds` und `round_questions` (RLS: Team). Andere Fehler: `forbidden` (403), `invalid_question` (400).

## Slack

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/integrations/slack/events` | Slack Events-API | `200`, bei URL-Prüfung `{ challenge }` | Slack, mit gültiger Signatur |
| `POST` | `/api/teams/{teamId}/chat-channels` | `{ "workspaceId": string, "channelId": string, "name": string (1 bis 80) }` | `201 { id }` | nur die Teamleitung |
| `PATCH` | `/api/chat-channels/{id}` | `{ "active": boolean }` | `204` | nur die Teamleitung |
| `POST` | `/api/chat-channels/{id}/process` | – | `200 { messages, findings }` | alle im Team außer Gästen |
| `POST` | `/api/chat-findings/{id}` | `{ "status": "confirmed" \| "dismissed" }` | `204` | alle im Team außer Gästen |

Die Slack-Route prüft `X-Slack-Signature` mit `SLACK_SIGNING_SECRET` und lehnt Anfragen älter als 5 Minuten ab (`invalid_signature`, 401). Ohne Secret: `not_configured` (503). Nachrichten aus nicht freigegebenen oder pausierten Kanälen, von Bots und Bearbeitungen bestätigt sie mit 200, ohne etwas zu speichern. Kanäle, Nachrichten und Vorschläge liest die Seite direkt aus `chat_channels`, `chat_messages` und `chat_findings` (RLS: Team). Andere Fehler: `forbidden` (403), `channel_taken` (409, Kanal gehört schon einem anderen Team), `structuring_failed` (503), `not_found` (404). Einrichtung der Slack-App: [ADR 015](adr/015-anbindung-slack.md#folgen).

## Besprechungen

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/teams/{teamId}/meetings` | `{ "title": string (1 bis 200), "scheduledAt"?: ISO-Zeit }` | `201 { id }` | alle im Team außer Gästen |
| `DELETE` | `/api/meetings/{id}` | – | `204` | wer sie angelegt hat, Teamleitung |
| `POST` | `/api/meetings/{id}/agenda` | `{ "body": string (1 bis 300) }` | `201 { id }` | alle im Team, auch Gäste, nur solange geplant |
| `DELETE` | `/api/agenda/{itemId}` | – | `204` | wer den Punkt angelegt hat, Teamleitung |
| `POST` | `/api/meetings/{id}/recording` | `{ "path": string, "mime": string }` | `202 { jobId }` | wer sie angelegt hat, Teamleitung |

Die Aufnahme lädt der Browser direkt in den privaten Bucket `voice` hoch (bis 25 MB), danach startet `recording` einen Transkriptions-Job mit `purpose: meeting`. Status, Transkript und Protokoll liest die Seite direkt aus `meetings` (RLS: Team). Protokollpunkte haben die Form `{ text, segment_ids }`, Aufgaben zusätzlich `owner` und `due`, so wie sie im Gespräch genannt wurden. Fehler: `forbidden` (403), `not_found` (404), `validation_failed` (400).

## Profil und Sprache

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `PATCH` | `/api/profile` | `{ displayName (1–80), language: "de" \| "en" \| "tr" \| "pl" \| "uk" \| "ru" \| "ar" \| "es" \| "fr" \| "it" }` | `200 { displayName, language }` | eigenes Profil |
| `POST` | `/api/translate` | `{ texts: string[] (1–40, zusammen höchstens 12.000 Zeichen) }` | `200 { language, translations: (string \| null)[] }` | angemeldet, zählt gegen das KI-Limit (`translate`, 20 je Minute) |

`/api/translate` übersetzt in die eigene Sprache aus dem Profil, bei Deutsch geht nichts ans Modell. Die Seite schickt nur Texte, die sie der Person schon zeigt. Der Zwischenspeicher ist nach Text geschlüsselt, niemand bekommt Text, den er nicht selbst geschickt hat. Fehler: `ai_unavailable` (503, Original bleibt), `rate_limited` (429).

## Abläufe und Anforderungen

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/rounds/{id}/findings` | – | `200 { count }` | wer die Runde gestartet hat oder die Teamleitung, geschlossener Austausch mit Namen, zählt gegen das KI-Limit (`findings`, 3 je Minute) |

Beim Start eines Austauschs schaltet `analysisMode: "requirements"` (in `POST /api/teams/{teamId}/rounds`) die Auswertung gleich mit ein, dann läuft sie im Analyse-Job. Gelesen wird `round_findings` direkt mit RLS (nur Fragen, die man sieht). Fehler: `forbidden` (403), `not_supported` (400, anonym oder keine Austausch-Runde), `round_open` (409), `no_answers` (400), `ai_unavailable` (503), `rate_limited` (429).

## Statusrunde

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `PUT` | `/api/teams/{teamId}/status-check` | `{ "questions": string[] (1–5, je 3–300), "weekday": 1–7 (1 = Montag), "time": "HH:MM", "durationHours": 1–72, "active": boolean, "startNow"?: boolean }` | `200 { active, nextRunAt, pausedReason }` | nur die Teamleitung |

Uhrzeit in Berliner Zeit. `pg_cron` startet fällige Statusrunden alle 15 Minuten als Austausch mit Namen an alle im Team außer Gästen, die startende Person eingeschlossen. Solange eine offen ist, startet keine neue. `startNow` startet sofort eine, der Rhythmus bleibt. Nach dem Schließen schreibt der Analyse-Job den Statusbericht in `status_reports` (Lesen per RLS für alle, die die Runde sehen). Fehler: `forbidden` (403), `invalid_questions` (400), `invalid_schedule` (400), Pause mit `pausedReason: "too_few" | "starter_left" | "failed"`.

## Kundenkontakt

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/customers` | `{ name, contactName?, email?, phone?, notes? }` | `201 { id }` | alle in der gewählten Organisation außer Gästen |
| `PATCH` | `/api/customers/{id}` | wie `POST` | `200 { id }` | alle außer Gästen |
| `DELETE` | `/api/customers/{id}` | – | `204` | nur Inhaber der Organisation, löscht Anfragen, Verlauf und Zusammenfassung mit |
| `POST` | `/api/customers/{id}/events` | `{ kind: "note" \| "email", title, body? }` | `201 { id }` | alle außer Gästen |
| `POST` | `/api/customers/{id}/requests` | `{ title, body?, category?, urgency?: "low" \| "normal" \| "high", teamId? }` | `201 { id }` | alle außer Gästen |
| `PATCH` | `/api/requests/{id}` | `{ status?: "new" \| "in_progress" \| "waiting" \| "done", teamId?: uuid \| null }` | `200 { id, status, teamId }` | alle außer Gästen |
| `POST` | `/api/customers/{id}/summary` | – | `200 { points, openItems, createdAt }` | alle außer Gästen, zählt gegen das KI-Limit (`customer`, 5 je Minute) |

Gelesen wird direkt über Supabase mit RLS (`is_org_staff()`). Anfragen und Änderungen an Status oder Team schreibt die Datenbank in den Verlauf, beim Zuweisen bekommt die Teamleitung eine Benachrichtigung (`customer_request`). Fehler: `forbidden` (403), `not_found` (404), `invalid_team` (400, Team aus anderer Organisation), `no_history` (400), `ai_unavailable` (503), `rate_limited` (429).

## Webseiten-Anfragen

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `PUT` | `/api/web-form` | `{ active, defaultTeamId: uuid \| null, intro, categories: string[] (1–8), newToken? }` | `200 { token, active }` | Inhaber der gewählten Organisation |
| `POST` | `/api/public/requests/{token}` | `{ name, company?, email, phone?, category?, message (10–5000), website: "", consent: true }` | `201 { ok: true }` | öffentlich, ohne Login |

Die öffentliche Seite `/anfrage/{token}` zeigt nur Name der Organisation, Einleitung und Kategorien (`web_form_public()`). Ist das versteckte Feld `website` gefüllt, antwortet die Route wie bei Erfolg und speichert nichts. `submit_web_request()` prüft das Limit (5 je Absender und Stunde, 200 je Organisation und Tag; Absender als gesalzener Hash), findet den Kunden über die E-Mail-Adresse oder legt ihn an und legt die Anfrage mit `source: web` beim Standard-Team an. Danach ordnet ein KI-Schritt per `after()` Kategorie (nur aus der Liste, eine gewählte bleibt), Dringlichkeit und Kurzfassung zu. Fehler: `not_found` (404, unbekannt oder ausgeschaltet), `rate_limited` (429), `invalid_input` (400), beim Einrichten `forbidden` (403), `invalid_team`, `invalid_categories` (400).

## Limit für KI-Aufrufe

Aufrufe, auf die jemand wartet, haben ein Limit je Person und Minute (`lib/ai/budget.ts`): Übersicht und Nachfragen im Wissen 10, Bündeln im Rückkanal 3, Beschlussvorschläge 5, E-Mail zusammenfassen 5. Gezählt werden nur echte Modellaufrufe, gespeicherte Antworten nicht. Ist das Limit erreicht, antwortet die API mit `429 rate_limited` und `Retry-After: 60`. Die Seite „Wissen“ zeigt dann statt der Übersicht einen Hinweis, die Ergebnisse bleiben vollständig.

## Benachrichtigungen

| Methode | Pfad | Body | Antwort | Wer |
| --- | --- | --- | --- | --- |
| `POST` | `/api/notifications/read` | `{ "ids"?: uuid[] (1 bis 100) }` | `200 { count }` | jede Person für ihre eigenen; ohne `ids` alle |

- Angelegt werden Benachrichtigungen nur in der Datenbank (Trigger, `pg_cron`), nie von der App. Arten: `round`, `deadline`, `summary`, `decision`, `reply`, `briefing`, `clarification`.
- RLS: Jede Person sieht nur ihre eigenen. Texte enthalten nur, was sie ohnehin sehen darf (Listentitel nach ADR 014), nie wer geantwortet hat.
- Gelesen wird direkt in der Seite `/app/benachrichtigungen` und für den Zähler in der Seitenleiste (`lib/notifications/load.ts`), live über Realtime.

Lesen (Organisationen, Teams, Mitglieder, Runden, Antworten) läuft direkt in Server Components über Supabase mit RLS, ohne eigenen Endpunkt.
