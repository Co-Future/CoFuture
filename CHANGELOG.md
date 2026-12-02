# Changelog

Alle Änderungen an CoFuture, neueste oben. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/). Regeln und Release-Ablauf: [`docs/versioning.md`](docs/versioning.md).

Die Versionen bis 0.10.1 wurden am 19.11.2026 nachträglich aus der Git-Historie vergeben, jede entspricht dem Stand nach dem genannten PR.

## [Unreleased]

### Neu

- Slack (ADR 015, vorgeschlagen): Die Teamleitung gibt unter „Slack“ einen Kanal per Link frei. AsyncMeet ordnet neue Nachrichten in Entscheidungen, Aufgaben, offene Fragen und Probleme, jeweils mit Link zur Nachricht und markiert als wörtlich oder abgeleitet. Alles sind Vorschläge, bis jemand im Team bestätigt. Namen werden zu „Person 1“, „Person 2“, Nachrichten nach 30 Tagen gelöscht, CoFuture schreibt nichts nach Slack
- Besprechungen: Im Team unter „Besprechungen“ einen Termin mit Agenda anlegen, die alle im Team ergänzen. Danach die Aufnahme im Browser starten oder eine Datei hochladen (bis 25 MB, etwa 90 Minuten). AsyncMeet schreibt ein Transkript mit Zeitmarken und ein Protokoll mit Zusammenfassung, Beschlüssen, Aufgaben und offenen Fragen. Jeder Punkt verweist auf die Stelle im Transkript. Die Aufnahme wird danach gelöscht
- Mehrsprachigkeit: Auf der neuen Seite „Profil und Sprache“ wählt jede Person ihre bevorzugte Sprache (10 Sprachen) und kann ihren Anzeigenamen ändern. Auf der Rundenseite erscheinen Titel, Kontext, Fragen, Zusammenfassungen und Beschluss zusätzlich übersetzt unter dem Original. Eingesprochene Antworten erkennt AsyncMeet in der Sprache der Person
- Abläufe und Anforderungen: Beim Start eines Austauschs (oder später auf der Rundenseite) arbeitet AsyncMeet zusätzlich Abläufe, Anwendungsfälle, Probleme und Anforderungen heraus. Jeder Fund ist als „wörtlich“ (Zitat geprüft) oder „abgeleitet“ markiert und nennt seine Quellen. Golden Dataset und `pnpm sim:findings` zum Messen
- Statusrunden: Die Teamleitung richtet unter „Statusrunde“ eine wiederkehrende Kurzrunde ein, z. B. jeden Montag um 09:00 Uhr, mit bis zu 5 festen Fragen. Alle außer Gästen antworten, wann es passt. Nach dem Schließen fasst AsyncMeet Fortschritt, Blocker und Aufgaben mit Frist und Zuständigkeit zusammen, jede Aussage mit Quelle
- Webseiten-Anfragen: Inhaber schalten auf der Seite „Kunden“ ein öffentliches Anfrageformular ein, als Link oder eingebettet. Anfragen landen beim Kunden (gefunden über die E-Mail-Adresse oder neu angelegt) und beim gewählten Team. AsyncMeet ordnet Kategorie, Dringlichkeit und eine Kurzfassung zu, ohne Namen und Kontaktdaten zu sehen. Spamschutz über ein verstecktes Feld und ein Limit je Absender
- Kundenkontakt: neue Seite „Kunden“ mit Kundenkartei je Organisation. Jeder Kunde hat einen Verlauf mit Anfragen, Notizen und gespeicherten E-Mail-Zusammenfassungen. Anfragen bekommen Dringlichkeit, Status und ein Team, die Teamleitung wird benachrichtigt. AsyncMeet fasst den Verlauf mit Quellen zusammen, Namen, E-Mail-Adressen und Telefonnummern gehen nicht an die KI. Inhaber der Organisation können Kunden mit allen Daten löschen. Gäste sehen keine Kunden
- E-Mail zusammenfassen: Die Zusammenfassung lässt sich im Verlauf eines Kunden speichern
- Stimmungsbild: Die Teamleitung schaltet unter „Stimmungsbild“ eine kurze anonyme Frage mit Skala von 1 bis 5 und freiwilligem Kommentar ein, jede Woche, alle zwei Wochen oder jeden Monat. Alle im Team außer Gästen bekommen sie und sehen denselben Verlauf mit Durchschnitt und Beteiligung. Ein Ergebnis erscheint erst ab 5 Antworten. Unter 5 Personen pausiert es mit Hinweis
- Anonyme Runden (10b, ADR 014): Austausch, Abfrage und Abstimmung lassen sich vor dem Start anonym schalten. Dann sieht niemand, wer was geantwortet hat, auch nicht die Leitung. Abstimmungen sind ab 5 Stimmberechtigten standardmäßig anonym. Anonym geht ab 5 Gefragten, alle bekommen dieselben Fragen. Ergebnisse, Zusammenfassung und Beschluss gibt es erst ab 5 Teilnehmenden und nur für Fragen mit mindestens 5 Antworten. Beim Schließen löscht die Datenbank die Zuordnung zu Personen, die Antworten bekommen je Frage eine zufällige Kennung. Rückfragen zeigen der startenden Person keinen Namen. Vor dem Antworten steht deutlich, ob die Runde anonym ist, und wo die Grenzen der Anonymität liegen
- E-Mail zusammenfassen: Verlauf einfügen oder .eml-Datei laden, AsyncMeet zeigt Zusammenfassung, offene Fragen und Fristen mit Verweis auf die Nachricht und schreibt einen Antwortentwurf zum Bearbeiten und Kopieren. Namen, Adressen und Telefonnummern gehen nicht an die KI, gespeichert wird nichts
- Limit für KI-Aufrufe je Person und Minute (Übersicht und Nachfragen im Wissen, Bündeln, Beschlussvorschläge), damit eine Person das Kontingent nicht für alle aufbraucht. Ist es erreicht, erscheint ein Hinweis statt eines Fehlers
- Antworten im Wissen werden wiederverwendet, solange sich an den Quellen nichts ändert: Neuladen oder Zurückgehen kostet keinen neuen KI-Aufruf und ist sofort da
- Benachrichtigungen in der App: neue Runde an dich, Frist endet in 24 Stunden ohne deine Antwort, Zusammenfassung ist da, neuer Beschluss, neues Briefing, Antwort auf deinen Beitrag im Rückkanal (auch anonym) und auf deine Rückfrage. Zähler in der Seitenleiste, Glocke auf dem Handy, live ohne Neuladen, „Alle als gelesen markieren“
- Vier Formen (10a, ADR 014): Beim Start wählst du, was du erreichen möchtest. **Frage** geht an einzelne Personen, die Antworten sind sofort für die Beteiligten sichtbar. **Austausch** läuft wie bisher. **Abfrage** zählt Ja/Nein, Auswahl oder eine Skala. **Abstimmung** entscheidet über einen Vorschlag, mit Mehrheitsregel und Mindestbeteiligung. Alle Formen laufen vorerst mit Namen, anonyme Runden folgen
- „So kam der Beschluss zustande“: Weg, Beteiligung, Stimmen, Regel und vorherige Schritte, fest mit dem Beschluss gespeichert. Nach einer Abstimmung bleibt der Text wie abgestimmt, abgelehnte Vorschläge werden kein Beschluss
- Runden sind in beide Richtungen verlinkt, offene Punkte aus der Zusammenfassung lassen sich in den nächsten Schritt übernehmen
- Beantwortete Fragen und Hinweise aus dem Rückkanal landen im Wissensspeicher, ohne Namen und nur für das Team sichtbar. Die Suche findet sie, der Treffer führt zum Beitrag im Rückkanal

### Geändert

- Benachrichtigungen und das Limit für KI-Aufrufe prüfen die Art jetzt nach Muster statt fester Liste, neue Funktionen müssen die Liste nicht mehr anfassen
- Rückkanal, Benachrichtigungen und Runden laden live nach demselben Muster neu, auch wenn der Tab wieder sichtbar wird (vorher bei Benachrichtigungen nicht)
- Wissen: ein Suchfeld für Suchbegriffe und Fragen, wie bei einer Suchmaschine. Oben steht die Übersicht von AsyncMeet mit nummerierten Quellen, darunter die Ergebnisse. Die Ergebnisse erscheinen sofort, die Übersicht lädt nach. Die Zahlen führen zum passenden Ergebnis. Der Knopf „Frage beantworten“ entfällt. Unter der Übersicht lassen sich bis zu 5 Nachfragen stellen („Wer hat das entschieden?“), jede Antwort mit eigenen Quellen
- „8 von 10“ bezieht sich auf die Personen, die beim Start gefragt wurden. Wer später ins Team kommt, verändert die Zahl nicht und antwortet in dieser Runde nicht mehr mit. Beim Schließen werden die Zahlen fest gespeichert
- Listen zeigen Form, „Anonym“ oder „Mit Namen“ und Beteiligung
- „Kommt noch“ zeigt Abfragen und Abstimmungen im Wissensspeicher. Was es schon gibt, steht nicht mehr dabei

### Behoben

- Fällt Gemini aus, liefert die Reserve über Groq wieder vollständige Ergebnisse. Vorher kamen dort oft leere Listen zurück, etwa bei Zusammenfassungen
- Antworten, KI-Rohdaten und Titel gezielter Fragen sind auch über die Datenbank-Schnittstelle nur für Personen lesbar, die sie sehen dürfen. Runden und Antworten lassen sich nur noch über geprüfte Funktionen anlegen
- Wenn jemand alle Antworten entfernt hat, können andere wieder neu antworten
- „Wartet auf deine Antwort“ zeigt nur Runden mit Fragen an dich
- „Zusammenfassung ist da“ bekommt nur, wer die Runde sehen darf, „Neuer Beschluss“ nur, wer den Beschluss sehen darf. Statt des Beschlusstexts steht dort der Titel der Runde. Bereits gespeicherte Benachrichtigungen werden korrigiert oder gelöscht
- Eine Aufnahme im Austausch löscht keine Antworten mehr. „Antworten ersetzen“ (vorher „Alle neu einsprechen“) ändert nur Antworten, zu denen die Aufnahme etwas enthält. Erkennt AsyncMeet keine Antwort, bleibt alles gespeichert, und der Text der Aufnahme bleibt sichtbar

### Sicherheit

- Gibt es gezielte Fragen, sieht den Beschluss nur, wer alle Fragen der Runde sieht. Das gilt auch für Dashboard, Archiv, Wissen, KI-Antworten, Lesebestätigung und Benachrichtigungen. Nur diese Personen können beschließen, einen Vorschlag anfordern oder den Beschluss einsprechen. Für das ganze Team startest du danach einen nächsten Schritt mit Fragen an alle
- Gezielte Fragen und ihre Beschlüsse werden nicht mehr für das ganze Team sichtbar, wenn die Konten aller Zielpersonen gelöscht sind

## [0.12.0] – 30.11.2026

### Neu

- Rückkanal (9b): Die Leitung schreibt Briefings, alle im Team stellen dazu Rückfragen, auch anonym. „Ähnliche Fragen bündeln“ lässt AsyncMeet offene Beiträge mit demselben Anliegen zu Themen zusammenfassen, jedes Thema mit den Beiträgen, aus denen es entsteht. Das Ergebnis ist für alle im Team gleich und kommt live an. An die KI gehen nur die Texte, keine Namen

- Rückkanal (9a): Jedes Team hat unter „Rückkanal“ Fragen und Hinweise an die Leitung und das Team, mit Anzeigenamen oder anonym. Anonym heißt: Niemand sieht den Absender, auch die Leitung nicht. Alle im Team antworten, Antworten der Leitung sind markiert. Status offen oder beantwortet mit Filter, Live-Updates, Link mit Zahl der offenen Fragen auf der Teamseite

- Büro-Simulation für Tests (`pnpm sim:setup`, `sim:live`, `sim:reset`): eine erfundene Firma mit 21 Personen, 5 Teams und 11 Austauschen auf Staging. Sie startet Austausche und speichert Antworten wie die App (`create_exchange`, `save_answers`) und arbeitet nur ihre eigenen Analyse-Jobs ab
- Testszenarien in `docs/testszenarien.md` und Unit-Tests für Routen, Jobs, Anbieter und Zugangslinks

- Beschlussvorschläge: „Vorschlag von AsyncMeet“ im Beschlussformular formuliert bis zu zwei Beschlüsse mit Begründung und Verweis auf die Themengruppen. Übernehmen füllt das Formular, beschließen muss ein Mensch
- Beschluss einsprechen: Die Aufnahme wird transkribiert und in Beschluss und Begründung geteilt
- Gewichtung in der Zusammenfassung: je Punkt „5 von 8 Antworten · 63 %“ als Text, vom Code aus den Quellen gezählt statt von der KI, und je Frage „6 von 8 Gefragten haben geantwortet“
- Wissen (8c): „Frage beantworten“ auf der Seite „Wissen“. AsyncMeet antwortet nur aus dem Wissensspeicher, jede Aussage mit nummerierten Quellen, ohne passende Einträge keine Antwort. `POST /api/knowledge/ask` (ADR 013)
- Wissen (8b): neue Seite „Wissen“ in der Seitenleiste mit Suche nach Stichwort und nach Bedeutung über alle Teams der Organisation, Filter nach Team, markierte Fundstellen, Link zum Austausch. `GET /api/knowledge` (ADR 013)
- Beschlüsse wieder in der Oberfläche: im Austausch festhalten mit Begründung und Verweis auf die Zusammenfassung, Lesebestätigung, Archiv auf der Teamseite, „Neue Beschlüsse“ im Dashboard. Status „Entschieden“ statt „Abgeschlossen“
- Wissensspeicher, Teil 1 (8a): Zusammenfassungen, Cluster und Beschlüsse werden automatisch gespeichert, mit Volltext-Index und Vektor für die Suche nach Bedeutung. Sichtbar ist nur, was man auch im Original sieht (ADR 013)
- Semantic Versioning mit `CHANGELOG.md` und Git-Tags, Doku-Prüfung `pnpm docs:check` in der CI
- Dokumentation in `docs/` aufgeteilt: Tech-Stack, Architektur mit Diagrammen, Roadmap, Einrichten, Betrieb, Versionierung

### Geändert

- KI-Adapter: Gemini läuft bei allen KI-Schritten mit kurzer Denkzeit (`thinking: "low"`): Perspektivenkarte, Fragen und Antworten zuordnen, Beschlussvorschläge und Diktat, Wissensfragen, Bündeln im Rückkanal. Ohne diese Einstellung brauchte Gemini 3.5 Flash auf Staging bis zu 95 s und lief fast immer ins Zeitlimit, sodass Groq einspringen musste. Mit ihr antwortet Gemini meist in 1 bis 5 s

- „Kommt noch“ zeigt vier weitere geplante Funktionen: Benachrichtigungen, KI-Pipeline für Prozesse und Anforderungen, Mehrsprachigkeit, Anbindung an Slack und Teams
- Doku aufgeräumt: Ideen aus dem Team in der Roadmap, Anwendungsbeispiel in `docs/use-cases.md`, README ohne doppelte technische Abschnitte

## [0.11.0] – 18.11.2026

### Geändert

- Austausch überarbeitet: mehrere Personen je Frage, Prüfschritt mit eigenen Fragen, Zusammenfassung je Frage und Antworten je Person, neues Design (#38)

## [0.10.1] – 18.11.2026

### Behoben

- Zeitlimit je KI-Anbieter, überlastete Anbieter werden zwei Minuten übersprungen (#37)

## [0.10.0] – 18.11.2026

### Neu

- Austausch mit mehreren Fragen, Zielpersonen, Antworten je Frage und Rückfragen an die Leitung (#36, ADR 012)

## [0.9.0] – 18.11.2026

### Neu

- Einladungen mit Bestätigung für bestehende Konten, Owner ziehen offene Einladungen zurück (#32)
- Frage einsprechen, AsyncMeet schlägt Frage und Kontext vor (#33)

## [0.8.1] – 17.11.2026

### Behoben

- AsyncMeet-Ablauf zuverlässiger: Quell-IDs, Sprachantworten, Analyse (#31)

## [0.8.0] – 17.11.2026

### Neu

- Beschlüsse mit Begründung, Folgerunden und Lesebestätigung (#29)
- Beschlüsse in der Oberfläche (#30)

## [0.7.1] – 17.11.2026

### Behoben

- Formulare werden nach dem Absenden zurückgesetzt, Buttons bleiben nicht mehr deaktiviert (#28)

## [0.7.0] – 17.11.2026

### Neu

- Rollen Owner, Mitglied und Gast, Organisation und Team übergeben oder löschen (#23)
- Testkonten werden nach jedem Testlauf gelöscht, stündliches Aufräumen per `pg_cron` (#25)
- Integrationstests für Organisationen, Rollen und Zugangslinks (#27)

## [0.6.1] – 17.11.2026

### Behoben

- Icons werden fertig gerendert an die Menüpunkte übergeben (#21)

## [0.6.0] – 17.11.2026

### Neu

- Organisationen und einmalige Zugangslinks (#18, ADR 011)
- Seitenleiste, persönliches Dashboard und Organisationswechsel (#20)

## [0.5.0] – 17.11.2026

### Neu

- Perspektivenkarte auf der Rundenseite (#13)
- Teamseite als Dashboard mit Kennzahlen und geplanten Funktionen (#15)

## [0.4.0] – 17.11.2026

### Neu

- Teams anlegen, Mitglieder per E-Mail hinzufügen und entfernen (#7)
- Runden starten, Textantworten, automatisches Schließen nach der Frist (#8)

## [0.3.0] – 16.11.2026

### Neu

- Registrieren, Anmelden und geschützter Bereich (#6)

## [0.2.0] – 16.11.2026

### Neu

- Architekturentscheidungen ADR 001 bis 010 (#3)
- Supabase-Fundament mit Schema, Row Level Security, Pseudonymen und Tests (#4)
- KI-Proof-of-Concept Groq gegen Gemini (#5)

## [0.1.0] – 10.11.2026

### Neu

- Projekt-Setup mit Next.js 16, `CLAUDE.md` und Startseite (#1)
- CoFuture-Designsprache, Lizenz und Repo-Setup (#2)

[Unreleased]: https://github.com/Co-Future/CoFuture/compare/v0.11.0...HEAD
[0.11.0]: https://github.com/Co-Future/CoFuture/compare/v0.10.1...v0.11.0
[0.10.1]: https://github.com/Co-Future/CoFuture/compare/v0.10.0...v0.10.1
[0.10.0]: https://github.com/Co-Future/CoFuture/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/Co-Future/CoFuture/compare/v0.8.1...v0.9.0
[0.8.1]: https://github.com/Co-Future/CoFuture/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/Co-Future/CoFuture/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/Co-Future/CoFuture/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/Co-Future/CoFuture/compare/v0.6.1...v0.7.0
[0.6.1]: https://github.com/Co-Future/CoFuture/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/Co-Future/CoFuture/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/Co-Future/CoFuture/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Co-Future/CoFuture/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Co-Future/CoFuture/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Co-Future/CoFuture/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Co-Future/CoFuture/releases/tag/v0.1.0
