# CoFuture

**Entscheidungen, die alle verstehen.** Zusammenarbeit neu denken. Mit KI.

[![CI](https://github.com/Co-Future/CoFuture/actions/workflows/ci.yml/badge.svg)](https://github.com/Co-Future/CoFuture/actions/workflows/ci.yml) ![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-1D4E89) ![Next.js 16](https://img.shields.io/badge/Next.js-16-1D4E89) ![Supabase](https://img.shields.io/badge/Supabase-Frankfurt-1D4E89)

CoFuture ist eine Plattform für Kommunikation und Wissensaustausch zwischen Führung, Mitarbeitenden und Kunden. Die KI fasst zusammen, sortiert und belegt. Entscheiden tun die Menschen.

> **Leitfrage:** Wie kann KI die Kommunikation und den Wissensaustausch zwischen Führung, Mitarbeitenden und Kunden automatisieren, ohne dass Menschen die Entscheidung abgeben?

> **Diese README ist der Einstieg** für Ziel, Scope und Stand. Alles Technische steht in [`docs/`](docs/README.md), jede Information an genau einem Ort. Wer etwas fertigstellt oder den Plan ändert, passt README, Doku und [`CHANGELOG.md`](CHANGELOG.md) im selben PR an.

**Inhalt:** [Überblick](#überblick) · [Stand](#stand) · [Dokumentation](#dokumentation) · [Mitmachen](#mitmachen)

**Version:** siehe [`CHANGELOG.md`](CHANGELOG.md) und [Releases](https://github.com/Co-Future/CoFuture/tags) · [Semantic Versioning](docs/versioning.md)

---

## Überblick

### Problem

- Meetings kosten viel Zeit, sind schwer zu koordinieren, und oft reden nur wenige.
- Protokolle, Beschlüsse und Aufgaben gehen verloren.
- Kundenanfragen und E-Mails sind verstreut, es fehlt eine gemeinsame Historie.
- Wissen steckt in Köpfen, Postfächern und Chats statt an einem durchsuchbaren Ort.
- Stille Perspektiven gehen unter, Entscheidungen sind schwer nachvollziehbar.

### Kernfeature: AsyncMeet

Asynchroner **Austausch** statt Live-Meetings ([ADR 012](docs/adr/012-austausch-mehrere-fragen.md)):

1. Die Leitung spricht ihre Fragen in einem Rutsch ein. AsyncMeet zieht die einzelnen Fragen heraus und erkennt, an wen eine Frage nur gehen soll. Fragen lassen sich ändern, per Sprache ergänzen oder als Text hinzufügen. Eine Frist ist optional.
2. Alle Gefragten antworten per **Sprache oder Text**, wann und wo es passt. AsyncMeet ordnet eine eingesprochene Antwort den Fragen zu, jede Antwort steht als Karte unter ihrer Frage und lässt sich prüfen und ergänzen.
3. Sprachaufnahmen werden transkribiert, das Audio wird danach gelöscht.
4. Rückfragen an die Leitung stehen im Austausch selbst. Sie sehen nur die fragende Person und die Leitung. Eine Frage nur für bestimmte Personen sehen nur diese und die Leitung.
5. AsyncMeet erstellt **je Frage eine Perspektivenkarte**: Themen, Konsens, Dissens, Einzelstimmen, jede Aussage mit Quelle und Gewichtung („5 von 8 Antworten“).
6. AsyncMeet schlägt Beschlüsse mit Belegen vor. Das Team beschließt mit Begründung, der Beschluss geht an alle, bei gezielten Fragen nur an Personen, die alle Fragen sehen. Offene Punkte klärt ein Folge-Austausch.
7. Zusammenfassungen und Beschlüsse landen im **Wissensspeicher**. Alle können ihn durchsuchen und Fragen stellen, die Antwort kommt mit Quellen.

Neben dem Austausch gibt es drei weitere Formen: **Frage** an einzelne Personen, **Abfrage** mit gezählten Antworten und **Abstimmung** über einen Vorschlag. Austausch, Abfrage und Abstimmung laufen mit Namen oder anonym, anonyme Ergebnisse erst ab 5 Teilnehmenden. Jeder Beschluss zeigt, wie er zustande kam, bei älteren steht „nicht erfasst“ ([ADR 014](docs/adr/014-formen-anonyme-runden.md)).

### Gestaltungsprinzipien

| Prinzip | Bedeutung |
| --- | --- |
| Gleiche Sicht für alle | Keine Auswertungen, die nur Führungskräfte sehen. Rollen ändern, was man tun darf, nie was man sieht. Ausnahme: Fragen nur für bestimmte Personen und Rückfragen sehen nur die Beteiligten ([ADR 012](docs/adr/012-austausch-mehrere-fragen.md)). |
| Inhalte statt Personen bewerten | Die KI prüft Fristen, Vollständigkeit und offene Aufgaben, nie die Leistung einzelner. |
| Pseudonym als Standard | Jede Person wählt ihren Anzeigenamen selbst, Klarnamen nur mit Zustimmung. Im Austausch erscheint dieser Name statt A01 (ADR 012), an die KI gehen nur Pseudonyme. |
| Minderheiten sichtbar | Einzelstimmen werden markiert, nicht herausgemittelt. |
| Belegbar | Jede KI-Aussage verweist auf mindestens eine Originalquelle, sonst wird sie verworfen. |
| Mensch entscheidet | Die KI bereitet vor, Menschen beschließen. |
| Datensparsam | An die KI gehen nur Pseudonyme und Texte. Alle Daten liegen in der EU. |

### Scope

| | Inhalt |
| --- | --- |
| **MVP** | Login, Organisationen und Teams, Dialogrunden, Antworten per Sprache und Text, Perspektivenkarte mit Quellen, Beschlüsse, Wissensspeicher, Rückkanal |
| **Danach** (MoSCoW) | Schon umgesetzt: vier Formen, anonyme Runden und nachvollziehbare Beschlüsse, E-Mail-Zusammenfassung, Stimmungsbild, Statusrunden, Kundenkontakt, Webseiten-Anfragen, Abläufe und Anforderungen herausarbeiten, Mehrsprachigkeit, Besprechungen mit Protokoll, Slack-Kanäle ordnen. Offen: Abfragen und Abstimmungen im Wissensspeicher (Pflicht), Benachrichtigungen per E-Mail, Wissensfragen im Chat und Microsoft Teams ([Roadmap](docs/roadmap.md)) |
| **Mandanten** | Organisationen bündeln Personen und Teams. Eine Person kann in mehreren sein, mit der Rolle Owner, Mitglied oder Gast ([ADR 011](docs/adr/011-zugang-organisationen-einladungen.md)). |
| **Nicht geplant** | Native Apps, SSO, Zahlungen |
| **Erfolgskriterien** | End-to-End-Demo läuft, Analyse von 30 Antworten unter 60 s, 100 % der Antworten in der Karte abgedeckt, DSGVO-konform |
| **Rahmen** | KI-Kosten unter 50 € gesamt, kostenlose Hosting-Tarife, Abgabe 05.02.2027 |

---

## Stand

Stand 30.11.2026, Version 0.12.0 ([`CHANGELOG.md`](CHANGELOG.md)). AsyncMeet läuft von Anfang bis Ende: Organisation anlegen, Personen aufnehmen, Team anlegen, Austausch mit einer oder mehreren Fragen starten, per Text oder Sprache antworten, AsyncMeet fasst je Frage mit Quellen und Gewichtung zusammen, schlägt Beschlüsse vor, das Team beschließt mit Begründung. Zusammenfassungen und Beschlüsse landen im Wissensspeicher und lassen sich durchsuchen und befragen. Im Rückkanal stellt das Team Fragen und Hinweise, auf Wunsch anonym, die Leitung schreibt Briefings, und AsyncMeet bündelt ähnliche Fragen. Damit sind alle Schritte des MVP umgesetzt. Nach 0.12.0 kamen auf `main` die vier Formen mit Namen, nachvollziehbare Beschlüsse, strengere Zugriffsrechte und die neue Wissenssuche dazu. Sie sind noch nicht Teil eines Releases.

| Schritt | Inhalt | Status |
| --- | --- | --- |
| 1 | Supabase-Fundament: Schema, Row Level Security, Pseudonyme, Tests | fertig |
| 2 | KI-Proof-of-Concept Groq vs. Gemini ([Bericht](eval/poc/REPORT.md)) | fertig |
| 3 | Registrieren, Anmelden, geschützter Bereich, Teams und Mitglieder | fertig |
| 3b | Organisationen, Personen anlegen, einmalige Zugangslinks ([ADR 011](docs/adr/011-zugang-organisationen-einladungen.md)) | fertig |
| 3c | App-Navigation: Seitenleiste mit Organisations-Menü, persönliches Dashboard, Team-Dashboards | fertig |
| 3d | Rollen Owner, Mitglied, Gast; Organisation und Team übergeben oder löschen (wenn leer); Konten der Organisation löschen, Passwort zurücksetzen | fertig |
| 3e | Einladungen mit Bestätigung: Wer schon ein Konto hat, nimmt die Einladung an oder lehnt ab; Owner ziehen offene Einladungen zurück. Zugangslinks nur noch für Konten der Organisation | fertig |
| 4 | Runden mit Frist, Textantworten, automatisches Schließen, Live-Updates | fertig |
| 5 | Sprachantworten: Aufnahme im Browser (bis 10 Min.), Transkription im Hintergrund, Audio wird gelöscht. Auch die Frage einer Runde lässt sich einsprechen, AsyncMeet schlägt Frage und Kontext vor | fertig |
| 6 | Perspektivenkarte: Analyse im Hintergrund, Quellenprüfung, Anzeige auf der Rundenseite | fertig |
| 7 | Beschlüsse: Beschluss mit Begründung, Folgerunden, Lesebestätigung, Oberfläche | fertig |
| 7c | Austausch mit mehreren Fragen: einsprechen und abgleichen, mehrere Zielpersonen je Frage, Prüfschritt mit eigenen Fragen, Antworten je Frage zusammengefasst, Rückfragen, Zusammenfassung je Frage und Antworten je Person, Frist optional, Gewichtung je Punkt, Beschlüsse mit Vorschlag von AsyncMeet und Diktat ([ADR 012](docs/adr/012-austausch-mehrere-fragen.md)) | fertig |
| 8 | Wissensspeicher: Speicher mit Rechten wie im Original, Suche nach Stichwort und Bedeutung über die Organisation, ein Suchfeld wie bei einer Suchmaschine: oben die Übersicht von AsyncMeet mit Quellen, darunter die Ergebnisse (Seite „Wissen“) ([Roadmap](docs/roadmap.md#8-wissensspeicher-mvp), [ADR 013](docs/adr/013-wissensspeicher.md)) | fertig |
| 9 | Rückkanal: Fragen und Hinweise ans Team mit Anzeigenamen oder anonym, Antworten für alle sichtbar, Status offen oder beantwortet, live (9a). Briefings der Leitung mit Rückfragen, AsyncMeet bündelt ähnliche offene Fragen mit Belegen (9b), beantwortete Beiträge im Wissensspeicher (9c) ([Roadmap](docs/roadmap.md#9-rückkanal-mvp)) | fertig |
| – | Mehrsprachigkeit: bevorzugte Sprache im Profil, Übersetzung unter dem Original auf der Rundenseite, Spracherkennung in der eigenen Sprache ([Roadmap](docs/roadmap.md#mehrsprachigkeit)) | fertig |
| – | KI-Pipeline erweitern: Abläufe, Anwendungsfälle, Probleme und Anforderungen mit „wörtlich“ oder „abgeleitet“, Golden Dataset ([Roadmap](docs/roadmap.md#ki-pipeline-für-prozesse-und-anforderungen)) | fertig |
| – | Statusrunden: wiederkehrender Austausch per `pg_cron`, Statusbericht mit Fortschritt, Blockern und Aufgaben ([Roadmap](docs/roadmap.md#statusrunden)) | fertig |
| – | Webseiten-Anfragen: öffentliches Formular je Organisation, Honeypot und Limit, Kategorie, Dringlichkeit und Kurzfassung, landet im Kundenkontakt ([Roadmap](docs/roadmap.md#webseiten-anfragen)) | fertig |
| – | Kundenkontakt: Kundenkartei mit Verlauf, Anfragen mit Team und Status, Zusammenfassung mit Quellen, E-Mail-Zusammenfassung beim Kunden speichern ([Roadmap](docs/roadmap.md#kundenkontakt)) | fertig |
| – | Stimmungsbild: anonyme Kurzabfrage mit Skala, Wiederholung per `pg_cron`, Verlauf für das ganze Team, Ergebnis ab 5 Antworten ([Roadmap](docs/roadmap.md#stimmungsbild)) | fertig |
| – | Benachrichtigungen in der App: neue Runde an dich, Frist, Zusammenfassung, Beschluss, Briefing, Antworten im Rückkanal und auf Rückfragen, live mit Zähler ([Roadmap](docs/roadmap.md#benachrichtigungen)). E-Mail folgt | fertig |
| – | E-Mail zusammenfassen: Verlauf oder .eml, Zusammenfassung, offene Fragen und Fristen mit Quelle, Antwortentwurf; ohne Namen an die KI, nichts gespeichert ([Roadmap](docs/roadmap.md#e-mail-zusammenfassung)) | fertig |
| 10 | Formen (Frage, Austausch, Abfrage, Abstimmung), anonyme Runden und nachvollziehbare Beschlüsse ([ADR 014](docs/adr/014-formen-anonyme-runden.md)) | 10a vier Formen und 10b anonyme Runden umgesetzt. **Offen:** 10c Wissensspeicher, Prüfung der Zugriffsrechte (zurückgestellt) |

### Offene Aufgaben im Betrieb

**Zuständigkeit:** Wer frei ist, übernimmt die nächste offene Aufgabe von oben (zuerst diese Liste, dann der nächste Schritt der [Roadmap](docs/roadmap.md#übersicht)). Vorher kurz im Teamchat sagen, was man nimmt, damit niemand doppelt arbeitet.

- [x] Gemini lief fast nie: Ohne kurze Denkzeit brauchte es bis zu 95 s und lief ins Zeitlimit. Behoben mit `thinking: "low"`.
- [ ] Groq als Reserve reicht nicht für mehrere Fragen: Der Gratis-Tarif erlaubt nur 1.000 Ausgabe-Token pro Minute, eine Karte braucht etwa 700. Mit Gemini als Erstem und dem bezahlten Tarif ab 07.01.2027 prüfen, ob das noch auftritt.
- [x] Release 0.12.0 mit allen Schritten bis 9 ([Ablauf](docs/versioning.md#release)).
- [ ] **Pflicht, noch niemand zugeteilt: Abfragen und Abstimmungen in den Wissensspeicher bringen (Schritt 10c).** Heute landen ihre Ergebnisse dort nicht. Nur festgehaltene Beschlüsse werden wie bisher übernommen, ohne Zahlen und ohne ihren Weg. Aufgabe und Abnahme stehen in der [Roadmap](docs/roadmap.md#10c-wissensspeicher-pflicht-offen).
- [x] Zugriffsrechte für Antworten, KI-Rohdaten und Titel gezielter Fragen korrigiert (#58, Migration `round_access`).
- [x] Beschlüsse geschützt: Nur wer alle Fragen einer Runde sieht, sieht ihren Beschluss, auch im Wissensspeicher. Gezielte Fragen bleiben auch nach dem Löschen von Konten geschützt ([ADR 014](docs/adr/014-formen-anonyme-runden.md), Migration `decision_visibility`).
- [ ] Alle Zugriffsrechte, Backups, Protokolle und wartende Audiodateien für anonyme Runden prüfen. Laut ADR 014 vor 10b nötig, auf Wunsch von Luca am 01.12.2026 nach hinten gestellt.
- [ ] Zugriffsrechte und vier Formen fertig testen: Integrationstests `round-access` und `forms` gegen Staging (die CI führt sie nicht aus) und jede Form im Browser. Beides war beim Merge von #57 und #58 noch offen.
- [ ] Vercel-Schutz für Preview-Links ausschalten, damit alle sie ohne Vercel-Login öffnen können.
- [x] Integrationstests für die Organisations-Funktionen (`tests/integration/organizations.test.ts`).
- [ ] `pg_cron` ruft `/api/worker` als Sicherheitsnetz auf, sobald die Produktions-URL fest steht.
- [x] Büro-Simulation zum Testen in der App: 21 Personen, 5 Teams, 11 Runden, Live-Modus ([`simulation/`](simulation/README.md)).
- [x] Testszenarien mit Zuordnung zu den Tests angelegt ([`docs/testszenarien.md`](docs/testszenarien.md)).
- [ ] Testszenarien ergänzen: Es fehlen unter anderem Abfrage, Abstimmung, gezielte Fragen, Gewichtung, Beschlussvorschläge und die Wissenssuche.
- [ ] Playwright-E2E-Tests im Repo (Grundlage: manuelle Szenarien und Demo-Durchlauf in `docs/testszenarien.md`).
- [ ] Messung: Auswertung von 30 Antworten unter 60 s (Erfolgskriterium), zum Beispiel mit der Büro-Simulation.
- [x] Zuständigkeiten: Jede Person übernimmt, was als Nächstes ansteht (siehe oben).

Zurückgestellt (Luca, 30.11.2026), kommt zum Schluss:

- [ ] Prod-Datenbank `cofuture-prod` einrichten. Dort sind noch keine Migrationen, die App läuft gegen Staging.
- [ ] Demo-Organisation um Rückkanal, Briefing und neue Formen ergänzen, sobald wir sie für eine Vorführung brauchen.

---

## Dokumentation

Alles Technische steht in [`docs/`](docs/README.md), jede Information an genau einem Ort:

| Thema | Wo |
| --- | --- |
| Geplante Funktionen und Ideen | [`docs/roadmap.md`](docs/roadmap.md) |
| Tech-Stack | [`docs/tech-stack.md`](docs/tech-stack.md) |
| Architektur, Ablauf eines Austauschs, Datenmodell, Regeln im Code, Repo-Struktur | [`docs/architecture.md`](docs/architecture.md) |
| API-Endpunkte | [`docs/api.md`](docs/api.md) |
| Lokal einrichten, Umgebungsvariablen, Befehle | [`docs/setup.md`](docs/setup.md) |
| Betrieb: Umgebungen, Datenbank ändern, Testkonten, KI-Pipeline | [`docs/operations.md`](docs/operations.md) |
| Testszenarien und Büro-Simulation | [`docs/testszenarien.md`](docs/testszenarien.md), [`simulation/`](simulation/README.md) |
| Anwendungsbeispiel | [`docs/use-cases.md`](docs/use-cases.md) |
| Entscheidungen (ADR) | [`docs/adr/`](docs/adr/README.md) |
| Versionen und Releases | [`docs/versioning.md`](docs/versioning.md), [`CHANGELOG.md`](CHANGELOG.md) |

Schnellstart: `corepack pnpm install`, `.env.example` nach `.env.local` kopieren und füllen, `corepack pnpm dev`. Details in [`docs/setup.md`](docs/setup.md).

---

## Mitmachen

1. Branch von `main`: `feat/…`, `fix/…`, `docs/…`, `chore/…`, bei Roadmap-Schritten mit Nummer (`feat/7-beschluesse`)
2. Kleine Commits nach [Conventional Commits](https://www.conventionalcommits.org/de/)
3. Pull Request mit Vorlage. Freigabe durch Constantin oder Luca, CI muss grün sein.
4. Squash-Merge, Branch wird gelöscht. README, Doku und `CHANGELOG.md` im selben PR aktualisieren ([was muss ich anpassen?](docs/README.md#was-muss-ich-anpassen)).
5. Versionen und Releases nach [`docs/versioning.md`](docs/versioning.md).

Alle Regeln, auch für Claude Code: [`CLAUDE.md`](CLAUDE.md). Designsprache: [`CLAUDE.md#designsprache`](CLAUDE.md#designsprache), Tokens in [`app/globals.css`](app/globals.css).

Entstanden im Seminar „Zurück in die Digitale Zukunft“, Kategorie Arbeit.

## Lizenz

[MIT](LICENSE) © 2026 CoFuture-Team
