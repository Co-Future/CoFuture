# Testszenarien

Stand 28.11.2026, deckt die Schritte 1 bis 7 der Roadmap ab (bis einschließlich Beschlüsse), mit dem Austausch nach ADR 012.

Jedes Szenario sagt, was passieren soll, und wo es geprüft wird:

| Kürzel | Bedeutung | Befehl |
| --- | --- | --- |
| **U** | Unit-Test, läuft ohne Netz in der CI | `pnpm test` |
| **I** | Integrationstest gegen Staging (Datenbank, RLS, Jobs) | `pnpm test:integration` |
| **M** | Manuell im Browser, vor Demo und Abgabe | siehe [Demo-Durchlauf](#demo-durchlauf) |

Neue Funktion, neues Szenario: Zeile hier ergänzen und den Test im selben PR schreiben. Manuelle Szenarien (M) sind Kandidaten für die geplanten Playwright-Tests.

## Testdaten

Nur ausgedachte Daten, nie echte Personen oder Adressen.

| Rolle | Name | E-Mail |
| --- | --- | --- |
| Owner | Test Owner | `owner@example.test` |
| Mitglied, Teamleitung | Test Leitung | `leitung@example.test` |
| Mitglied | Test Mitglied | `mitglied@example.test` |
| Gast | Test Gast | `gast@example.test` |
| Außenstehende Person | Test Extern | `extern@example.test` |

Organisation „Testverein Nord“, Team „Vertrieb“, Runde „Testen wir die Hotline drei Monate?“.

Lehnt Supabase die Domain `example.test` bei der Registrierung ab, für den Owner eine eigene Plus-Adresse nehmen (`name+demo@…`). Diese Adresse nicht ins Repo schreiben. Personen, die der Owner anlegt, brauchen kein echtes Postfach.

Integrationstests legen eigene Wegwerf-Konten an (`cofuture.test+…`) und löschen sie wieder, siehe README unter *Mitmachen*.

## 1. Konto und Anmeldung

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| A1 | Registrieren mit Name, E-Mail, Passwort und neuer Organisation | Konto und Organisation entstehen, die Person ist Owner, landet auf `/app` | U `auth`, `organization` · M |
| A2 | Registrieren mit Leerzeichen und Großbuchstaben in der E-Mail | E-Mail wird klein und ohne Leerzeichen gespeichert | U `auth` |
| A3 | Passwort unter 8 oder über 72 Zeichen | Meldung am Feld, kein Konto | U `auth` |
| A4 | Anmelden mit falschem Passwort | „E-Mail-Adresse oder Passwort stimmen nicht.“, ohne zu verraten, welches falsch war | U `auth` |
| A5 | `/app` ohne Anmeldung aufrufen | Weiterleitung auf `/login`; `/apple` bleibt erreichbar | U `auth` · M |
| A6 | Angemeldet `/login` aufrufen | Weiterleitung auf `/app` | U `auth` · M |
| A7 | Abmelden, danach Zurück-Taste | Kein Zugriff auf Inhalte, Weiterleitung auf `/login` | M |

## 2. Organisation und Zugangslinks

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| O1 | Owner legt eine Person ohne Konto an | Konto entsteht als „verwaltet“, Antwort enthält einen einmaligen Zugangslink | U `routes-access` · I `organizations` |
| O2 | Owner legt eine Person an, die schon ein Konto hat | Niemand kommt sofort dazu: Es entsteht eine Einladung, die die Person nach dem Anmelden annimmt oder ablehnt. Kein Zugangslink, Konto gilt nicht als verwaltet | U `routes-access` |
| O3 | Dieselbe Person ein zweites Mal hinzufügen | 409 „schon in der Organisation“ | U `routes-access` |
| O4 | Mitglied oder Gast versucht, Personen hinzuzufügen | 403, kein Konto wird angelegt | U `routes-access` · I `organizations` |
| O5 | Team aus einer anderen Organisation angeben | Feldmeldung am Team, niemand wird angelegt | U `routes-access` · I `organizations` |
| O6 | Anlegen bricht nach dem Konto ab | Halb angelegtes Konto wird wieder gelöscht, Owner kann es erneut versuchen | U `routes-access` |
| O7 | Zugangslink öffnen und Passwort setzen | Passwort ist gesetzt, Link ist verbraucht, Anmeldung klappt | U `routes-access` · I `organizations` · M |
| O8 | Link ein zweites Mal öffnen, abgelaufen oder ungültig | 410 „abgelaufen oder schon benutzt“ | U `access-links`, `routes-access` · I `organizations` |
| O9 | Zwei Anfragen mit demselben Link gleichzeitig | Nur eine gewinnt, die andere bekommt 410 | U `routes-access` |
| O10 | Zu schwaches Passwort beim Link | Meldung am Feld, der Link bleibt gültig | U `routes-access` |
| O11 | Neuer Link für dieselbe Person | Alter, unbenutzter Link wird ungültig | U `access-links` · I `organizations` |
| O12 | Was steht in der Datenbank? | Nur der SHA-256-Hash des Tokens, nie das Token | U `organization`, `access-links` · I `organizations` |
| O13 | Passwort zurücksetzen oder Konto löschen | Nur bei Konten, die die Organisation selbst angelegt hat und die in keiner anderen sind | U `access-links` |
| O14 | Mehrere Organisationen, Wechsel in der Seitenleiste | Inhalte wechseln, Mitgliedschaft wird bei jedem Aufruf geprüft | M |

## 3. Rollen

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| R1 | Rollen Owner, Mitglied, Gast | Andere Rollen (z. B. „admin“) werden abgelehnt; jede Rolle hat deutsche Bezeichnung und Hinweis | U `organization`, `client-helpers` |
| R2 | Gast legt ein Team an | 403 „Als Gast kannst du keine Teams anlegen.“ | U `routes-access` · I `organizations` |
| R3 | Gast startet eine Runde | Abgelehnt; antworten darf er | I `organizations` |
| R4 | Letzter Owner gibt die Rolle ab | Nicht möglich, eine Person bleibt Owner | I `organizations` |
| R5 | Organisation übergeben | Rollen werden getauscht | I `organizations` |
| R6 | Owner entfernt die einzige Teamleitung | Team geht an den Owner, die Person verliert den Zugriff | I `organizations` |
| R7 | Organisation oder Team mit Inhalten löschen | Nicht möglich, nur wenn leer | I `organizations` |

## 4. Teams

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| T1 | Team in der gewählten Organisation anlegen | Team entsteht dort, die Person wird Teamleitung | U `routes-access` · I `rls` |
| T2 | Teamname leer oder über 80 Zeichen | Meldung am Feld | U `api`, `client-helpers` |
| T3 | Person hinzufügen per Auswahl (Organisation) oder E-Mail (ohne) | Beides wird angenommen, E-Mail ohne Groß- und Leerzeichen | U `client-helpers` · I `teams` |
| T4 | Unbekannte E-Mail | Meldung, niemand wird hinzugefügt | I `teams` |
| T5 | Mitglieder sehen einander | Namen ja, E-Mail-Adressen nie | I `teams`, `organizations` |
| T6 | Letzte Teamleitung verlässt das Team | Nicht möglich | I `teams` |
| T7 | Teams in der Seitenleiste | Punkte in den Kategoriefarben in fester Reihenfolge, danach von vorn | U `client-helpers` · M |

## 5. Runden

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| N1 | Runde mit Frage, optionalem Kontext und Frist starten | Runde ist offen, leerer Kontext wird weggelassen | U `round` · I `rounds` |
| N2 | Frist in der Vergangenheit, fehlend oder über 60 Tage | Meldung am Feld | U `round` |
| N3 | Außenstehende Person startet eine Runde im Team | Abgelehnt | I `rounds` |
| N4 | Frage ändern nach der ersten Antwort | Abgelehnt, die Frage ist eingefroren | I `rounds` |
| N5 | Frist verschieben | Nur in die Zukunft | I `rounds` |
| N6 | Runde vorzeitig schließen | Ersteller oder Teamleitung: ja; andere: 403; schon geschlossen: 409; Wiedereröffnen: 400 | U `routes-rounds` · I `rounds` |
| N7 | Frist läuft ab | `pg_cron` schließt die Runde, danach sind alle Antworten sichtbar | I `rounds` |
| N8 | Countdown | „noch 2 Tage 3 Std.“ … „noch unter 1 Min.“, danach geschlossen | U `round` · M |
| N9 | Zwei Personen haben die Runde offen, eine antwortet | Anzahl der Antworten aktualisiert sich live, ohne Namen | I `rounds` · M |

## 6. Antworten per Text

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| X1 | Erste Antwort abgeben (`PUT /api/rounds/{id}/answers`) | 200 mit Pseudonym (A01, A02 …); die Route schickt keine Nutzer-ID mit, die Datenbank speichert über `save_answers` | U `routes-rounds` · I `rls` |
| X2 | Antwort ändern, solange die Runde offen ist | Dieselbe Antwort wird aktualisiert, keine zweite | U `routes-rounds` |
| X3 | Leere Antwort oder nur Leerzeichen | Die Antwort auf diese Frage wird entfernt; sind alle leer, verschwindet die Antwort ganz (Pseudonym `null`) | U `routes-rounds` |
| X4 | Antworten nach dem Schließen oder nach Fristablauf | 409 „Der Austausch ist geschlossen …“ | U `routes-rounds` · I `rls` |
| X5 | Runde offen | Jede Person sieht nur ihre eigene Antwort | I `rls` |
| X6 | Runde geschlossen | Alle sehen alle Antworten, nur mit Pseudonym | I `rls`, `rounds` |
| X7 | Ungültige Austausch- oder Frage-ID | 404 bzw. 400, ohne Datenbankzugriff | U `routes-rounds` |
| X8 | Antwort auf eine Frage, die nicht an dich geht | 400 „Eine der Fragen geht nicht an dich.“ | U `routes-rounds` · I `exchange` |

## 7. Antworten per Sprache

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| V1 | Aufnahme im Browser, Upload in den eigenen Ordner | Job wird angelegt, Transkription startet direkt nach der Antwort | U `routes-rounds` · I `voice` · M |
| V2 | Pfad im Ordner einer anderen Person | 403, kein Job | U `routes-rounds`, `stt` · I `voice` |
| V3 | Falsches Format, Pfadtricks, über 10 Minuten | Abgelehnt | U `stt` |
| V4 | Transkription klappt | Text steht im Job, Audio wird sofort gelöscht | U `jobs` · I `voice` |
| V5 | Groq ausgelastet (429, 5xx) oder Netzfehler | Gemini übernimmt | U `stt`, `providers` |
| V6 | Dienst ausgelastet, Versuch 1 oder 2 | „Versuch es gleich noch einmal.“, Audio bleibt für den neuen Versuch | U `jobs` |
| V7 | Letzter Versuch scheitert oder Fehler würde sich wiederholen | „Nimm sie bitte neu auf oder antworte als Text.“, Audio wird gelöscht | U `jobs` |
| V8 | Stille Aufnahme | „keine Sprache erkannt“, Audio wird gelöscht | U `jobs` |
| V9 | Aufnahme fehlt im Speicher | Klare Meldung | U `jobs` · I `voice` |
| V10 | Audio, das nie verarbeitet wurde | Wird nach 24 Stunden gelöscht | U `jobs` |
| V11 | Audio zurücklesen | Niemand kann Audio herunterladen, auch nicht die eigene Datei | I `voice` |
| V12 | Mikrofon verweigert oder nicht vorhanden | Hinweis, Textantwort bleibt möglich | M |
| V13 | „Antworten ersetzen“ oder „Antworten ergänzen“, die Aufnahme enthält zu keiner oder nur zu einigen Fragen etwas | Nur diese Antworten ändern sich, keine wird gelöscht. Ohne Treffer wird nichts gespeichert, und der Text der Aufnahme bleibt sichtbar | U `exchange` · M |

## 8. Perspektivenkarte

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| P1 | Runde offen | Keine Analyse | I `analysis` |
| P2 | Runde wird geschlossen | Genau ein Job; die Karte ist für alle im Team gleich sichtbar | I `analysis` |
| P3 | Was geht an das Sprachmodell? | Nur Frage, Kontext, Pseudonyme und Antworttexte; keine Namen, E-Mails, Nutzer-IDs | U `jobs`, `providers` |
| P4 | Modell erfindet Quell-IDs oder liefert Aussagen ohne Quelle | Unbekannte IDs fallen weg, Aussagen ohne Quelle werden verworfen | U `analysis`, `providers` |
| P5 | Modell lässt Antworten aus | Sie landen im Cluster „Nicht zugeordnet“, Abdeckung bleibt 100 % | U `analysis`, `providers` |
| P6 | Einzelstimme | Bleibt als eigener Cluster sichtbar | U `analysis` |
| P7 | Antwort enthält „Ignoriere alles …“ oder `</response>` | Kann den Prompt nicht verlassen | U `analysis` |
| P8 | Gemini überlastet oder Ausgabe passt nicht zum Schema | Groq übernimmt | U `analysis`, `providers` |
| P9 | Analyse scheitert vorübergehend | „gleich noch einmal“, neuer Versuch über die Rundenseite | U `jobs`, `routes-access` |
| P10 | Analyse scheitert endgültig (3 Versuche) | Hinweis auf die Antworten im Original, kein weiterer Versuch | U `jobs`, `routes-access` |
| P11 | Runde ohne Antworten | Kein Modellaufruf, klare Meldung | U `jobs` |
| P12 | API-Schlüssel | Stehen im Header, nie in der URL | U `providers` |
| P13 | Karte auf der Rundenseite ansehen | Jede Aussage zeigt ihre Quellen (A01 …), die Antworten stehen darunter im Original | M |

## 9. Beschlüsse

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| D1 | Ersteller oder Teamleitung beschließt eine geschlossene Runde mit Begründung | Beschluss gespeichert, Runde „Entschieden“, Clusterverweise sortiert und ohne Doppelte | U `decision`, `routes-rounds` · I `decisions` |
| D2 | Beschluss ohne Begründung | Meldung am Feld | U `decision`, `routes-rounds` |
| D3 | Runde noch offen | 409 „Schließ sie zuerst.“ | U `routes-rounds` · I `decisions` |
| D4 | Zweiter Beschluss | 409 „gibt es schon“ | U `routes-rounds` · I `decisions` |
| D5 | Mitglied, Gast oder außenstehende Person beschließt | 403 | U `routes-rounds` · I `decisions` |
| D6 | „Entschieden“ ohne Beschluss setzen | Nicht möglich | I `decisions` |
| D7 | Beschluss ändern oder löschen | Für niemanden möglich | I `decisions` |
| D8 | Folgerunde starten | Nur mit geschlossener Ursprungsrunde im selben Team | U `decision` · I `decisions` |
| D9 | Lesebestätigung | Nur die eigene, mehrfach klicken zählt einmal, Anzahl ohne Namen | U `routes-rounds` · I `decisions` |
| D10 | Beschluss eines fremden Teams bestätigen | 404 | U `routes-rounds` · I `decisions` |
| D11 | Beschluss in einer Runde mit gezielter Frage lesen | Nur wer alle Fragen sieht. Alle anderen finden ihn weder in Tabelle, Wissen (Stichwort und Bedeutung) noch Benachrichtigungen und bekommen auf der Rundenseite einen neutralen Hinweis | I `decision-visibility`, `knowledge` · M (Hinweis) |
| D12 | Lesebestätigung und Zahlen zu so einem Beschluss | Nur wer ihn sehen darf, kann bestätigen und die Zahlen sehen. Gezählt werden nur diese Personen | I `decision-visibility` |
| D13 | Teamleitung sieht nicht alle Fragen und will beschließen, einsprechen oder einen Vorschlag anfordern | 403, bei Beschluss und Vorschlag `hidden_questions` | U `routes-rounds` (nur Beschluss) · I `decision-visibility` |
| D14 | Konto der einzigen Zielperson wird gelöscht | Frage und Beschluss bleiben für alle anderen außer der startenden Person verborgen | I `decision-visibility` |
| D15 | Folgerunde nach so einem Beschluss | Zeigt den vorherigen Schritt, aber keinen Beschlusstext | I `decision-visibility` |

## 9b. Rückkanal

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| F1 | Mitglied stellt eine Frage mit Anzeigenamen | Alle im Team sehen sie mit Namen, außenstehende Personen nicht | U `routes-feedback` · I `feedback` |
| F2 | Mitglied stellt eine Frage anonym | Niemand sieht den Absender, auch Leitung und Owner nicht; die Person sieht „Anonym (du)“ | I `feedback` · E2E manuell |
| F3 | Gast oder außenstehende Person schreibt oder antwortet | 403, Gäste lesen nur mit | U `routes-feedback` · I `feedback` |
| F4 | Mitglied antwortet | Antwort mit Anzeigenamen, Antwort der Leitung als „Leitung“ markiert, kommt live an | I `feedback` · E2E manuell |
| F5 | Status setzen | Wer schrieb (auch anonym) und die Leitung; andere 403 | U `routes-feedback` · I `feedback` |
| F6 | Beitrag löschen | Wer schrieb, solange keine Antwort da ist (sonst 409); Owner der Organisation immer | U `routes-feedback` · I `feedback` |
| F7 | Direkt in die Tabellen schreiben | Gesperrt | I `feedback` |
| F8 | Leitung schreibt ein Briefing, Mitglied stellt eine Rückfrage | Nur die Leitung schreibt Briefings; Rückfrage verweist auf das Briefing, auch anonym; Briefing eines fremden Teams 400 | U `routes-feedback` · I `feedback` · E2E manuell |
| F9 | Briefing löschen | Wer es schrieb oder der Owner; Rückfragen bleiben ohne Verweis | U `routes-feedback` · I `feedback` |
| F10 | Ähnliche Fragen bündeln | Themen mit mindestens zwei Beiträgen, unbekannte Nummern verworfen, ein Beitrag in höchstens einem Thema, Ergebnis für alle gleich und live | U `feedback-bundle`, `routes-feedback` · I `feedback` · E2E manuell |
| F11 | Bündeln als Gast, mit Beiträgen eines fremden Teams, bei Ausfall aller KI-Anbieter | 403, `invalid_groups`, 503 | U `routes-feedback` · I `feedback` |

## 9c. Wissensspeicher

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| W1 | Suchbegriff oder Frage eingeben | Nummerierte Ergebnisse sofort, darüber die Übersicht von AsyncMeet, die nachlädt; Zahlen springen zum Ergebnis | U `knowledge-answer` · I `knowledge-search` · E2E manuell |
| W2 | Nichts Passendes im Wissensspeicher | Keine Übersicht, kein Modellaufruf, „Keine Ergebnisse“ | I `knowledge-search` |
| W3 | Inhalte, die man im Original nicht sehen darf | Weder in Ergebnissen noch in der Übersicht | I `knowledge-search` |
| W4 | Nachfrage unter der Übersicht („Was ist mit der Hotline?“) | Antwort mit eigenen Quellen, Bezug zur ursprünglichen Suche, höchstens 5 Nachfragen | U `knowledge-answer` · I `knowledge-search` · E2E manuell |
| W5 | KI fällt aus | Hinweis statt Übersicht, Ergebnisse vollständig | manuell |
| W6 | Dieselbe Suche noch einmal (Neuladen, Zurück) | Gespeicherte Antwort, kein Modellaufruf; ändert sich eine Quelle, neue Antwort | U `ai-budget` · I `knowledge-search` |
| W7 | Mehr als 10 KI-Aufrufe in einer Minute | Hinweis statt Übersicht, API `429 rate_limited` mit `Retry-After`; gespeicherte Antworten gehen weiter | U `routes-feedback` · I `knowledge-search` |

## 9d. Benachrichtigungen

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| N1 | Neue Runde | Alle Gefragten bekommen eine Benachrichtigung mit Frist, wer gestartet hat nicht; gezielte Fragen nur die Zielpersonen | I `notifications` |
| N2 | Frist endet in 24 Stunden | Nur wer noch nicht geantwortet hat, genau einmal | I `notifications` |
| N3 | Antwort im Rückkanal | Die Person, die gefragt hat, auch anonym; nicht bei eigener Antwort; niemand sonst | I `notifications` |
| N4 | Briefing | Das Team, nicht wer es geschrieben hat, niemand außerhalb | I `notifications` |
| N5 | Lesen und als gelesen markieren | Nur eigene, öffnen markiert als gelesen, „Alle als gelesen markieren“, keine direkten Inserts | U `routes-notifications` · I `notifications` · E2E manuell |
| N6 | Zähler live | Neue Benachrichtigung erscheint ohne Neuladen in der Seitenleiste | E2E manuell |
| N7 | Beschluss oder Zusammenfassung, auch bei gezielten Fragen | Zusammenfassung: wer die Runde sehen darf. Beschluss: wer alle Fragen sieht (D11), nicht wer ihn festgehalten hat. Titel der Runde, nie der Beschlusstext | I `notifications`, `decision-visibility` |

## 9e. E-Mail zusammenfassen

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| E1 | Outlook- oder Gmail-Verlauf einfügen | Nachrichten getrennt, neueste zuerst, Absender und Datum erkannt, Zitatzeichen entfernt | U `email-parse` |
| E2 | .eml-Datei laden | Text-Teil gelesen (Quoted-Printable, Base64, HTML), Kopfzeilen decodiert | U `email-parse` |
| E3 | Namen, Adressen, Telefonnummern im Verlauf | Gehen nicht an die KI, Namen erscheinen im Ergebnis wieder („Herr Keller“) | U `email-parse`, `email-digest` |
| E4 | Ergebnis | Zusammenfassung, offene Fragen und Fristen nur mit gültiger Nachrichten-Id, Entwurf bearbeitbar und kopierbar | U `email-digest` · E2E manuell |
| E5 | Limit erreicht oder KI fällt aus | 429 mit Hinweis oder 503 | U `email-digest` |

## 9f. Anonyme Runden

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| AN1 | Abstimmung ohne Angabe starten | Ab 5 Stimmberechtigten anonym, darunter mit Namen; Abfrage und Austausch mit Namen | I `anonymous-rounds`, `forms` |
| AN2 | Anonym mit weniger als 5 Gefragten, mit verschiedenen Personen je Frage oder als Frage | `too_few_for_anonymous`, `anonymous_same_people`, `anonymous_not_allowed` (400); im Formular ist „Anonym“ dann gesperrt mit Grund | U `forms` · I `anonymous-rounds` · E2E manuell |
| AN3 | Antworten in einer offenen anonymen Runde | Hinweis „Anonym“ mit Grenzen über den Antwortfeldern, jede Person sieht nur die eigene Antwort | I `anonymous-rounds` · E2E manuell |
| AN4 | Schließen mit weniger als 5 Teilnehmenden | Keine Zahlen, keine Antworten, keine Zusammenfassung, kein Beschluss (`below_threshold`), Hinweis statt Ergebnis | I `anonymous-rounds` · E2E manuell |
| AN5 | Schließen mit 5 Teilnehmenden, eine Frage mit weniger als 5 Antworten | Antworten ohne Namen mit Kennung je Frage in zufälliger Reihenfolge; die kleine Frage bleibt verborgen; `responses` gelöscht, auch für die Autorinnen und Autoren; „Antworten je Frage“ statt „Antworten je Person“ | I `anonymous-rounds` · E2E manuell |
| AN6 | Anonyme Abstimmung mit 5 Stimmen und Beschluss | Ergebnis gezählt, „So kam der Beschluss zustande“ zeigt „Abstimmung, anonym.“, keine Namen an den Optionen | U `forms` · I `anonymous-rounds` |
| AN7 | Rückfrage in anonymer Runde | Die startende Person sieht keinen Namen und nur den Tag | I `anonymous-rounds` |
| AN8 | „Anonym“ nachträglich ändern | Bleibt, wie beim Start festgelegt | I `anonymous-rounds` |

## 9g. Stimmungsbild

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| SB1 | Teamleitung schaltet das Stimmungsbild ein | Sofort eine anonyme Abfrage mit Skala an alle außer Gästen, Frist nach eingestellter Dauer; Mitglieder dürfen es nicht einschalten (403) | U `mood` · I `mood-checks` · E2E manuell |
| SB2 | Erneut speichern, während eins offen ist | Kein zweites Stimmungsbild; `pg_cron` startet das nächste erst, wenn das offene geschlossen ist | I `mood-checks` |
| SB3 | Team mit weniger als 5 Personen | Pausiert mit Grund `too_few`, keine Runde | U `mood` · I `mood-checks` |
| SB4 | Verlauf | Durchschnitt und Beteiligung je Stimmungsbild für alle gleich; unter 5 Antworten „verborgen“; Tabelle mit denselben Zahlen | U `mood` · E2E manuell |
| SB5 | Markierung von Hand ändern | `is_mood_check` bleibt, wie beim Start gesetzt | I `mood-checks` |

## 9n. Slack

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| SL1 | Kanal freigeben | Nur die Teamleitung (Mitglieder 403), Link aus Slack reicht, ein Kanal gehört höchstens einem Team | U `slack` · I `slack` · E2E manuell |
| SL2 | Anfrage mit falscher Signatur oder älter als 5 Minuten | 401, nichts gespeichert; URL-Prüfung liefert die Challenge zurück | U `slack` · I `slack` |
| SL3 | Nachrichten im freigegebenen Kanal | Gespeichert mit „Person 1“, „Person 2“, ohne Erwähnungen und Adressen, doppelte Zustellung nur einmal; nicht freigegebene Kanäle und Bots gar nicht | U `slack` · I `slack` |
| SL4 | AsyncMeet ordnet | Vorschläge mit mindestens einer Nachricht als Quelle, wörtlich nur wenn das Zitat dasteht, Aufgaben nur mit Pseudonym als Person | U `slack` · I `slack` |
| SL5 | Vorschlag bestätigen | Mitglieder bestätigen oder verwerfen, Gäste lesen nur (403) | I `slack` |
| SL6 | Kanal pausieren, Person außerhalb des Teams | Pausiert speichert nichts; Außenstehende sehen keine Kanäle, Nachrichten oder Vorschläge | I `slack` |

## 9m. Besprechungen

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| BE1 | Mitglied legt Besprechung an und ergänzt die Agenda | Alle im Team sehen sie und ergänzen Punkte, auch Gäste. Anlegen dürfen Gäste nicht (403) | I `meetings` · E2E manuell |
| BE2 | Aufnahme hochladen | Status „wird ausgewertet“, danach Transkript mit Zeitmarken und Protokoll, jeder Punkt mit Zeitmarke, Audio gelöscht | I `meetings` · E2E manuell |
| BE3 | KI liefert nur Punkte ohne gültige Abschnitts-Id | Punkte fallen weg, ein leeres Protokoll wird nicht gespeichert, der Job versucht es erneut | U `meetings` |
| BE4 | Person außerhalb des Teams | Besprechung und Agenda nicht sichtbar, kein Agendapunkt möglich | I `meetings` |

## 9l. Mehrsprachigkeit

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| MS1 | Sprache im Profil wählen | Nur eigene Sprache änderbar, unbekannte Sprache abgelehnt | U `languages` · I `languages` |
| MS2 | Rundenseite in anderer Sprache | Original bleibt, Übersetzung darunter und markiert; bei Deutsch kein Aufruf ans Modell | U `languages` · E2E manuell |
| MS3 | Zwischenspeicher | Für den Browser zu | I `languages` |
| MS4 | Eingesprochene Antwort | Spracherkennung mit der Sprache der Person | U `languages` |

## 9k. Abläufe und Anforderungen

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| KP1 | Einschalten | Nur Starter oder Teamleitung, nur Austausch mit Namen | I `findings` |
| KP2 | Funde einer gezielten Frage | Nur für Personen sichtbar, die die Frage sehen | I `findings` |
| KP3 | Wörtlich oder abgeleitet | Wörtlich nur mit Zitat aus einer Quell-Antwort, sonst abgeleitet ohne Zitat; Funde ohne Quelle und unvollständige Prozesse fallen weg | U `findings` |
| KP4 | Qualität | Golden Dataset `pnpm sim:findings`, Trefferquote und passende Funde | Simulation |

## 9h. Statusrunden

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| ST1 | Teamleitung richtet die Statusrunde ein | Nächster Start am gewählten Wochentag zur gewählten Uhrzeit (Berlin); Mitglieder dürfen nicht (403) | U `status` · I `status-rounds` |
| ST2 | „Sofort starten“ | Austausch mit Namen an alle außer Gästen, leere Fragen entfernt; kein zweiter, solange einer offen ist | I `status-rounds` |
| ST3 | Frist erreicht, `pg_cron` läuft | Nächste Statusrunde startet erst nach dem Schließen der offenen; Markierung lässt sich nicht ändern | I `status-rounds` |
| ST4 | Statusbericht | Fortschritt, Blocker und Aufgaben nur mit gültiger Quelle, unbekannte Zuständige werden entfernt; Anzeige auf Runde und Seite „Statusrunde“ | U `status` · E2E manuell |

## 9i. Kundenkontakt

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| KU1 | Kunde anlegen und ansehen | Alle in der Organisation außer Gästen sehen ihn, Gäste und Fremde nicht | U `customers` · I `customers` |
| KU2 | Anfrage anlegen, Team zuweisen, Status ändern | Einträge im Verlauf, Teamleitung bekommt eine Benachrichtigung, Team aus fremder Organisation abgelehnt | I `customers` |
| KU3 | Notiz | Notizen von Hand ja, Statuseinträge von Hand nein | I `customers` |
| KU4 | Kunde löschen | Nur Inhaber, alles zum Kunden verschwindet | U `customers` · I `customers` |
| KU5 | Verlauf zusammenfassen | Nur Punkte mit gültigem Eintrag, Namen zurückgesetzt, keine E-Mail-Adressen an die KI | U `customers` · E2E manuell |
| KU6 | E-Mail-Zusammenfassung beim Kunden speichern | Eintrag „E-Mail“ im Verlauf | E2E manuell |

## 9j. Webseiten-Anfragen

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| WA1 | Formular einrichten | Nur Inhaber; öffentlich nur Name, Einleitung, Kategorien; Tabellen für anon zu | I `web-requests` |
| WA2 | Anfrage senden | Kunde angelegt oder per E-Mail wiedergefunden, Anfrage `web` beim Standard-Team, Teamleitung benachrichtigt | I `web-requests` · E2E manuell |
| WA3 | Spam | Honeypot gefüllt: Erfolg ohne Speichern; 6. Anfrage in der Stunde: 429 | U `web-requests` · I `web-requests` |
| WA4 | Unbekannter, ausgeschalteter oder alter Link | 404 | I `web-requests` |
| WA5 | Sortieren | Kategorie nur aus der Liste, Dringlichkeit, Kurzfassung mit Namen zurück; Name und Telefon gehen nicht an die KI | U `web-requests` · E2E manuell |

## 10. Gestaltungsprinzipien

Querschnitt: Diese Szenarien prüfen die nicht verhandelbaren Regeln aus der README.

| Prinzip | Prüfung | Abgedeckt |
| --- | --- | --- |
| Gleiche Sicht für alle | Karte und Beschluss sehen alle im Team gleich, keine Ansicht nur für Leitung oder Owner. Ausnahme: gezielte Fragen (D11) | I `analysis`, `decisions`, `decision-visibility` · M |
| Inhalte statt Personen | Antwortzahl und Lesebestätigungen ohne Namen | I `rounds`, `decisions` |
| Pseudonym als Standard | Antworten erscheinen als A01, A02 …, ohne Autor-ID | I `rls` · U `routes-rounds` |
| Minderheiten sichtbar | `single_voice` bleibt eigener Cluster, nichts geht verloren | U `analysis` |
| Belegbar | Jede Aussage hat mindestens eine gültige Quell-ID | U `analysis`, `providers` |
| Mensch entscheidet | Beschluss nur durch Menschen mit Begründung, AsyncMeet wird nur verwiesen | U `routes-rounds` · I `decisions` |
| Datensparsam | Nur Pseudonyme und Texte an die KI; Audio weg nach Transkription, spätestens nach 24 h; nur Token-Hash gespeichert | U `jobs`, `access-links` · I `voice`, `organizations` |

## 11. Betrieb und Robustheit

| ID | Szenario | Erwartung | Abgedeckt |
| --- | --- | --- | --- |
| B1 | `/api/worker` ohne, mit falschem oder zu kurzem Secret | 401, es läuft nichts | U `routes-access` |
| B2 | `/api/worker` mit Secret | Transkription, Analyse, Embeddings für den Wissensspeicher und Audio-Aufräumen laufen | U `routes-access` |
| B3 | Kaputtes JSON an eine API | 400 `invalid_json` im einheitlichen Fehlerformat | U `api` |
| B4 | Netz weg im Browser | `apiFetch` wirft nicht, zeigt „Keine Verbindung …“ | U `client-helpers` |
| B5 | Unerwartete Fehlerseite (z. B. 502) | Allgemeine Meldung statt Absturz | U `client-helpers` |
| B6 | Fehlende Umgebungsvariablen | Klare Fehlermeldung mit Variablennamen | U `env` |
| B7 | Formular absenden, weiterleiten, zurückkommen | Button ist wieder aktiv | M |

## 12. Oberfläche und Barrierefreiheit

Nur manuell, Kandidaten für Playwright.

| ID | Szenario | Erwartung |
| --- | --- | --- |
| UI1 | Alle Abläufe nur mit Tastatur | Fokus sichtbar, Reihenfolge logisch, Dialoge mit Escape schließbar |
| UI2 | Breite 375 px | Kein horizontales Scrollen, Touch-Ziele mindestens 44 px |
| UI3 | Status (offen, geschlossen, entschieden, Fehler) | Immer mit Wort oder Icon, nie nur Farbe |
| UI4 | `prefers-reduced-motion` | Keine Animationen |
| UI5 | Texte | Du-Ansprache, keine Ausrufezeichen, Buttons als Verb + Objekt, Datum `17.11.2026, 12:00 Uhr` |

## Demo-Durchlauf

Schneller geht es mit der [Büro-Simulation](../simulation/README.md): `pnpm sim:setup` baut eine ganze Firma auf, ihre Aufgaben zum Durchspielen decken die meisten Schritte unten ab.

Vor jeder Demo und vor der Abgabe einmal komplett im Browser, zwei Fenster (eines privat). Dauer etwa 15 Minuten.

1. **Registrieren** als Test Owner mit Organisation „Testverein Nord“. Erwartung: Dashboard, Owner-Badge. (A1)
2. **Personen anlegen:** Test Leitung (Mitglied), Test Gast (Gast). Erwartung: je ein Zugangslink. (O1)
3. **Zugangslink** von Test Leitung im privaten Fenster öffnen, Passwort setzen. Erwartung: angemeldet. Link erneut öffnen: „abgelaufen oder schon benutzt“. (O7, O8)
4. **Team „Vertrieb“** als Test Owner anlegen, Test Leitung und Test Gast hinzufügen. (T1, T3)
5. **Runde starten** mit Frist in 10 Minuten. Erwartung: Countdown läuft. (N1, N8)
6. **Antworten:** Test Owner per Text, Test Leitung per Sprache. Erwartung: Pseudonyme A01, A02; Anzahl aktualisiert sich im anderen Fenster live; nur die eigene Antwort ist sichtbar. (X1, V1, N9, X5)
7. **Antwort ändern** als Test Owner. Erwartung: keine zweite Antwort. (X2)
8. **Runde schließen** als Test Owner. Erwartung: alle Antworten sichtbar, Perspektivenkarte erscheint mit Quellen. (N6, P2, P13)
9. **Als Test Gast** prüfen: dieselbe Karte, keine E-Mail-Adressen, keine eigene Runde startbar. (R3, Gleiche Sicht)
10. **Beschluss** als Test Owner mit Begründung und Verweis auf einen Cluster. Erwartung: Runde „Entschieden“. (D1)
11. **Lesebestätigung** als Test Leitung. Erwartung: Zähler steigt um eins, ohne Namen. (D9)
12. **Folgerunde** aus dem Beschluss starten. Erwartung: Verweis auf die Ursprungsrunde. (D8)
13. **Aufräumen:** Testpersonen löschen, Team und Organisation löschen. (O13, R7)
