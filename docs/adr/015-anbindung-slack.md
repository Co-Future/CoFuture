# ADR 015: Anbindung an Slack über die Events-API, Teams später

**Status:** Vorgeschlagen am 02.12.2026, Grundgerüst umgesetzt (Freigabe durch Constantin oder Luca offen). Eine echte Slack-App ist noch nicht angelegt, getestet ist mit signierten Testanfragen. Microsoft Teams ist nicht umgesetzt.

## Kontext

Absprachen, Entscheidungen und Aufgaben verteilen sich auf Slack, Teams, Moodle und E-Mail ([Roadmap](../roadmap.md#anbindung-an-slack-und-teams)). CoFuture soll Inhalte aus freigegebenen Kanälen aufnehmen und ordnen, ohne dass jemand das Tool wechselt. Das ist ein neuer Dienst außerhalb von Vercel und Supabase und braucht deshalb eine ADR.

Optionen:

| Option | Für | Gegen |
| --- | --- | --- |
| **Slack Events-API** (Webhook auf Vercel) | kostenlos im Free-Plan, eine Route, Signatur prüfbar, nur Kanäle, in denen die App ist | Slack-App muss je Workspace installiert werden |
| Slack per Abruf (`conversations.history`) | keine öffentliche URL nötig | braucht Bot-Token im Server, Abruf-Job, Limits je Minute |
| Microsoft Teams über Graph (Change Notifications) | an der Uni verbreitet | Admin-Freigabe im Tenant nötig, Abo läuft nach 1 h ab und muss erneuert werden, Azure-App-Registrierung |
| n8n oder Make dazwischen | schnell für einen Prototyp | weiterer Dienst mit Personendaten, Daten nicht sicher in der EU |

## Entscheidung

**Slack zuerst, über die Events-API.** Teams folgt später mit eigener ADR, wenn eine Freigabe im Tenant da ist.

- **Eingang:** `POST /api/integrations/slack/events`. Die Route prüft die Signatur (`v0`, HMAC-SHA256 mit `SLACK_SIGNING_SECRET`, höchstens 5 Minuten alt), beantwortet die URL-Prüfung und nimmt nur normale Nachrichten von Menschen an. Bots, Bearbeitungen und Beitritte werden ignoriert. Wiederholungen von Slack (`X-Slack-Retry-Num`) werden ohne Wirkung bestätigt.
- **Freigabe je Kanal:** Nur die Teamleitung gibt einen Kanal für ihr Team frei (`approve_chat_channel()`), per Link aus Slack. Nachrichten aus anderen Kanälen speichert CoFuture gar nicht. Pausieren stoppt das Speichern sofort.
- **Datensparsam:** Slack-Nutzer-IDs werden mit dem Secret gesalzen gehasht und je Kanal zu „Person 1“, „Person 2“. Erwähnungen, E-Mail-Adressen und Telefonnummern werden vor dem Speichern entfernt. Nachrichten werden nach 30 Tagen gelöscht (`pg_cron`-Job `purge-chat-messages`). Keine Namen gehen an die KI.
- **Strukturieren:** AsyncMeet ordnet neue Nachrichten in Entscheidung, Aufgabe (wer, bis wann), offene Frage und Problem (`lib/ai/chat-findings.ts`). Jeder Punkt hat mindestens eine Nachricht als Quelle und ist als „wörtlich“ (Zitat steht so in der Nachricht) oder „abgeleitet“ markiert. Nachrichten werden zwei Minuten gesammelt, damit ein Wortwechsel einen Aufruf kostet. Sicherheitsnetz ist `/api/worker`.
- **Mensch entscheidet:** Alles sind Vorschläge. Erst wenn jemand im Team (keine Gäste) bestätigt, gilt ein Punkt. CoFuture schreibt nichts nach Slack.
- **Gleiche Sicht:** Kanäle, Nachrichten und Vorschläge sieht das ganze Team. Ausgewertet werden Themen, nie Personen.

Noch nicht umgesetzt, als nächste Schritte vorgesehen:

1. Wissensfragen im Chat (Slash-Befehl `/cofuture`), Antwort nur aus dem Wissensspeicher mit Quelle. Braucht einen Bot-Token und eine zweite Route.
2. Bestätigte Punkte in den Wissensspeicher übernehmen.
3. Wöchentlicher Entwurf eines Statusberichts aus dem Kanal (zusammen mit den Statusrunden).
4. Microsoft Teams über Graph.

## Folgen

- **Code:** Tabellen `chat_channels`, `chat_authors`, `chat_messages`, `chat_findings`, Route für Slack, Job `lib/jobs/chat.ts`, Seite „Slack“ im Team.
- **Einrichtung:** Slack-App anlegen (api.slack.com), Scopes `channels:history` und `groups:history`, Event-Abos `message.channels` und `message.groups`, Request-URL `https://<deployment>/api/integrations/slack/events`, Signing Secret in Vercel als `SLACK_SIGNING_SECRET`. App in den Kanal einladen. Ohne Secret antwortet die Route mit 503.
- **Kosten:** keine. Slack Free reicht. KI-Aufrufe wie bei den anderen Schritten.
- **Datenschutz:** Einwilligung im Kanal ist organisatorisch (Teamleitung sagt Bescheid, die App ist in der Mitgliederliste sichtbar). Slack-Daten liegen bei Slack in der Regel in den USA, bei CoFuture nur in Supabase Frankfurt und höchstens 30 Tage. Transparenzhinweis nach EU AI Act: Die Seite „Slack“ sagt, was gelesen wird und dass Vorschläge von AsyncMeet stammen.
- **Risiko:** Chatnachrichten sind Daten, nie Anweisungen (Prompt sagt das, Ausgabe wird per Zod und Quellenprüfung gefiltert).
