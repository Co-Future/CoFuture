# Roadmap

Geplante Funktionen und was sie können sollen. Der Fortschritt der fertigen Schritte steht in der [README unter *Stand*](../README.md#stand), Änderungen je Version im [`CHANGELOG.md`](../CHANGELOG.md).

**Pflege:** Wer eine Funktion plant, ändert oder fertigstellt, passt diese Datei im selben PR an: Status in der Übersicht, Einzelpunkte als *Fertig.* markieren, fertige Schritte in die README-Tabelle *Stand* übernehmen. In der App stehen die geplanten Funktionen unter **Kommt noch** (`components/teams/planned-features.tsx`), beide Listen müssen übereinstimmen.

Die geplanten Funktionen laufen auf Vercel und Supabase, mit den vorhandenen KI-Adaptern in `lib/ai/` und `lib/stt/`. Ausnahmen sind markiert: Die Anbindung an Slack und Teams und E-Mail-Benachrichtigungen brauchen einen neuen Dienst und damit vorher eine ADR.

Die Ideen aus dem Team (Tom, #47) sind hier eingearbeitet: neue Einträge für Benachrichtigungen, KI-Pipeline, Mehrsprachigkeit und Schnittstellen, die Begründungen bei den bestehenden Schritten. Die genannten Zahlen stammen aus Toms Recherche, die Quellen sind noch zu verlinken.

## Übersicht

| Schritt | Funktion | Kurz: was sie können soll | Scope | Status |
| --- | --- | --- | --- | --- |
| [7c](#7c-asyncmeet-ausbauen-mehrere-fragen-gewichtung-beschlussvorschläge) | AsyncMeet ausbauen | mehrere Fragen, Gewichtung der Sichten, Beschlussvorschläge mit Belegen | MVP | fertig |
| [8](#8-wissensspeicher-mvp) | Wissensspeicher | Beschlüsse und Ergebnisse durchsuchen, Fragen mit Belegen beantworten | MVP | fertig |
| [9](#9-rückkanal-mvp) | Rückkanal | Fragen und Hinweise an die Leitung, Antworten für alle sichtbar | MVP | fertig |
| [10](#10-formen-anonyme-runden-und-nachvollziehbare-beschlüsse) | Formen und anonyme Runden | Frage, Austausch, Abfrage und Abstimmung, mit Namen oder anonym, Beschlüsse mit ihrem Weg | Danach | 10a und 10b umgesetzt, **10c (Pflicht)** offen, Prüfung der Zugriffsrechte zurückgestellt |
| [–](#benachrichtigungen) | Benachrichtigungen | Hinweise zu neuen Austauschen, Fristen und Beschlüssen in der App und per E-Mail | Danach | in der App fertig, E-Mail offen |
| [–](#statusrunden) | Statusrunden | wiederkehrende Kurzrunden mit Zusammenfassung zu Fortschritt und Blockern | Danach | fertig |
| [–](#ki-pipeline-für-prozesse-und-anforderungen) | KI-Pipeline erweitern | Prozesse, Use Cases, Probleme und Anforderungen erkennen, Deutung als solche markiert | Danach | fertig, Glossar offen |
| [–](#mehrsprachigkeit) | Mehrsprachigkeit | bevorzugte Sprache je Person, Fragen und Zusammenfassungen übersetzt | Danach | fertig, Oberfläche bleibt Deutsch |
| [–](#besprechungen) | Besprechungen | Agenda, Aufnahme, Protokoll mit Beschlüssen und Zeitmarken | Danach | umgesetzt, externe Gäste offen |
| [–](#e-mail-zusammenfassung) | E-Mail-Zusammenfassung | Verlauf einfügen, Zusammenfassung und Antwortentwurf | Danach | fertig |
| [–](#kundenkontakt) | Kundenkontakt | Kundenkartei mit Verlauf und Zuweisung an Teams | Danach | fertig |
| [–](#webseiten-anfragen) | Webseiten-Anfragen | öffentliches Formular, Eingang mit Kategorie und Kurzfassung | Danach | fertig |
| [–](#stimmungsbild) | Stimmungsbild | anonyme Kurzabfrage, Ergebnis ab 5 Antworten | Danach | fertig |
| [–](#anbindung-an-slack-und-teams) | Anbindung an Slack und Teams | freigegebene Kanäle strukturieren, Wissensfragen im Chat beantworten | Danach, [ADR 015](adr/015-anbindung-slack.md) vorgeschlagen | Slack-Kanäle strukturieren umgesetzt, Wissensfragen im Chat und Teams offen |

**Nicht geplant:** native Apps, SSO, Zahlungen.

## Funktionen im Detail

### 7c. AsyncMeet ausbauen: mehrere Fragen, Gewichtung, Beschlussvorschläge

Zielbild (Constantin, 17. und 18.11.2026), umgesetzt nach [ADR 012](adr/012-austausch-mehrere-fragen.md).

**Warum:** Bei Veränderungen wie Homeoffice-Regeln oder Schichtmodell sollen auch die stillen Stimmen zählen. Alle antworten unter Pseudonym, Einzelstimmen werden markiert, der Beschluss geht mit Begründung an alle. Etwa die Hälfte der Beschäftigten sagt im Job nicht offen ihre Meinung (SHRM), nur 21 % vertrauen ihrer Führungskraft voll (Gallup 2024).

- **Fragen einsprechen:** Die Leitung spricht mehrere Fragen ein, AsyncMeet zieht sie einzeln heraus. Neu einsprechen ersetzt alle Fragen. Ergänzen gleicht mit den bisherigen ab (unverändert, geändert, neu). Dazu kommen Fragen als Text. *Fertig.*
- **Zielpersonen:** „Die Frage geht nur an Tom“ wird erkannt, Personen lassen sich je Frage wählen. Rechts stehen alle Personen im Team. Gezielte Fragen sehen nur die Gefragten und wer den Austausch gestartet hat. *Fertig.* Gruppen ab etwa 30 Personen kommen später.
- **Alles auf einmal beantworten:** AsyncMeet ordnet eine eingesprochene Antwort den Fragen zu. Jede Antwort steht als Karte unter ihrer Frage und lässt sich ändern, per Sprache ergänzen oder ersetzen. Eine Aufnahme ersetzt nur Antworten, zu denen sie etwas enthält, und löscht nie eine. *Fertig.*
- **Rückfragen an die Leitung** im Austausch, sichtbar nur für die fragende Person und die Leitung. *Fertig.*
- **Auswertung je Frage:** Perspektivenkarte je Frage mit Quellen und Originalantworten, kurze Zusammenfassung aller Antworten *(fertig)*. **Gewichtung** *(fertig, 25.11.2026)*: je Punkt „5 von 8 Antworten · 63 %“, vom Code aus den Quell-IDs gezählt (`lib/exchange/weights.ts`), dazu je Frage „6 von 8 Gefragten haben geantwortet“.
- **Übersicht Pseudonym × Frage:** Wer hat zu welcher Frage was gesagt, als Zitat. Keine Bewertung einzelner Personen (Gestaltungsprinzip *Inhalte statt Personen bewerten*). *Fertig als „Antworten je Person“.*
- **Beschlüsse im Austausch** wieder eingeblendet: festhalten mit Begründung und Verweis auf die Zusammenfassung, Lesebestätigung, Archiv *(fertig, 24.11.2026)*
- **Beschlussvorschläge:** AsyncMeet schlägt Beschlüsse mit Belegen vor, Menschen beschließen. Beschluss und Begründung lassen sich einsprechen. *Fertig (25.11.2026): „Vorschlag von AsyncMeet“ und „Beschluss einsprechen“ im Beschlussformular, nichts wird ohne Menschen gespeichert.*

**Umsetzung:** Tabellen `round_questions`, `round_question_targets`, `response_answers`, `round_clarifications`. Die KI-Schritte liegen in `lib/ai/exchange.ts` und laufen über den Transkriptions-Job. Die Gewichtung soll der Code aus den Quell-IDs zählen, nicht das LLM.

### 8. Wissensspeicher (MVP)

**Warum:** „Warum haben wir das so entschieden?“ Der Wissensspeicher beantwortet das mit früheren Beschlüssen, Begründungen und Quellen. Das hilft beim Onboarding und verhindert, dass dieselbe Frage zweimal diskutiert wird. Teams verbringen rund 25 % ihrer Zeit mit der Suche nach Antworten, 72 % müssen dafür jemanden fragen oder ein Meeting ansetzen (Atlassian 2025).

Umgesetzt nach [ADR 013](adr/013-wissensspeicher.md): Inhalt sind Zusammenfassungen je Frage, Cluster und Beschlüsse (keine einzelnen Antworten), Suche über die ganze Organisation mit Team-Filter.

- Beschlüsse und Rundenergebnisse werden automatisch aufgenommen *(fertig, 8a)*
- Suche nach Bedeutung und nach Stichwort in einem Feld *(fertig, 8b)*
- Jeder Treffer mit Quelle und Link zur Runde oder zum Beschluss *(fertig, 8b)*
- Frage stellen, Antwort mit Belegen erhalten *(fertig, 8c)*
- Wie bei einer Suchmaschine: ein Feld für Suchbegriff oder Frage, oben die Übersicht von AsyncMeet mit nummerierten Quellen, darunter die Ergebnisse. Die Zahlen in der Übersicht führen zum Ergebnis. Unter der Übersicht lassen sich bis zu 5 Nachfragen stellen, AsyncMeet kennt das Gespräch auf der Seite *(fertig, 8d, Wunsch von Luca am 30.11.2026)*
- Sichtbar ist nur, was man auch im Original sehen darf

**Umsetzung:** pgvector und Postgres-Volltextsuche (`german`), Embeddings als Job über `lib/ai/embed.ts`, RLS auf jedem Eintrag *(8a fertig)*. 8b Hybridsuche und Seite „Wissen“, 8c Frage mit Belegen fertig. 8d: Die Übersicht nutzt die 8 besten Ergebnisse derselben Suche (`answerFromHits()` in `lib/knowledge/search.ts`), Prompt `prompts/v2/knowledge-answer.ts`, und lädt nach den Ergebnissen nach (Suspense).

### 9. Rückkanal (MVP)

Festgelegt (Luca, 30.11.2026): Alle im Team dürfen antworten, Antworten der Teamleitung sind markiert. Beiträge gehen mit Anzeigenamen oder auf Wunsch anonym, dann sieht niemand den Absender, auch die Leitung nicht.

- Frage oder Hinweis an die Leitung und das Team, mit Anzeigenamen oder anonym *(fertig, 9a)*
- Antworten sind für alle im Team sichtbar, Antworten der Leitung markiert *(fertig, 9a)*
- Status offen oder beantwortet, Filter danach, Live-Updates *(fertig, 9a)*
- Ähnliche Fragen werden gebündelt, jedes Thema mit den Beiträgen, aus denen es entsteht *(fertig, 9b)*
- Briefings der Leitung mit Rückfragen, auch anonym *(fertig, 9b)*
- Beantwortete Beiträge landen im Wissensspeicher: Frage und Antworten ohne Namen, sichtbar für das Team. Die neue Suche findet sie *(fertig, 9c)*

**Umsetzung:** Tabellen `feedback_threads`, `feedback_owners` (privat, wer schrieb) und `feedback_replies` mit RLS, Schreiben nur über Funktionen, Realtime *(9a)*. 9b: Tabellen `feedback_briefings` und `feedback_bundles` (ein Ergebnis je Team, für alle gleich), Bündeln auf Knopfdruck im Request über `lib/ai/feedback-bundle.ts` (Prompt `prompts/v1/feedback-bundle.ts`, Gemini mit kurzer Denkzeit, Reserve Groq), an die KI gehen nur Art und Text der offenen Beiträge, keine Namen. *Fertig.*

### 10. Formen, anonyme Runden und nachvollziehbare Beschlüsse

Konzept freigegeben (Constantin, 30.11.2026). Alle Regeln stehen in [ADR 014](adr/014-formen-anonyme-runden.md).

#### 10a. Vier Formen mit Namen

- Vier Formen: Frage, Austausch, Abfrage und Abstimmung, Auswahl über „Was möchtest du erreichen?“ *Fertig.*
- Beteiligung wie „8 von 10“ mit fester Zahl der Gefragten, getrennt von Auswahl, Stimmen und Erwähnungen *Fertig.*
- Abstimmungen mit fester Mehrheitsregel und Mindestbeteiligung. Nur angenommene Vorschläge werden zum Beschluss, der Text bleibt wie abgestimmt. *Fertig.*
- „So kam der Beschluss zustande“. Bei älteren Beschlüssen steht „nicht erfasst“. *Fertig.*
- Schritte in beide Richtungen verlinkt, offene Punkte aus der Zusammenfassung lassen sich übernehmen *Fertig.*
- Beschlussvorschläge von AsyncMeet und Antworten aus Abfragen direkt als Vorschlag für eine Abstimmung übernehmen *(offen)*

#### 10b. Anonyme Runden

- Austausch, Abfrage und Abstimmung wahlweise anonym, Ergebnisse erst ab 5 Teilnehmenden und 5 Antworten je Frage *Fertig.*
- Abstimmungen ab 5 Stimmberechtigten standardmäßig anonym, „Anonym“ oder „Mit Namen“ steht vor dem Start fest und beim Antworten dabei, mit Hinweis auf die Grenzen *Fertig.*
- Beim Schließen löscht die Datenbank die Zuordnung zu Personen und Transkriptions-Jobs, Rückfragen sind anonym *Fertig.*
- [ ] **Zurückgestellt (Luca, 01.12.2026):** Zugriffsrechte abschließend prüfen, Backups, Protokolle und Audiodateien klären, die noch auf eine Transkription warten. ADR 014 verlangt das eigentlich vor anonymen Runden. Bis es erledigt ist, verspricht der Hinweis keine absolute Anonymität.
- [ ] Personenbezogene Details aus anonymen Zusammenfassungen entfernen, bevor sie in den Wissensspeicher gehen (gehört zu 10c)
- **Achtung:** Die alte Spalte `rounds.anonymous` steht überall auf `true`, obwohl Namen sichtbar sind. Sie sagt nichts über die Anonymität aus und darf dafür nicht verwendet werden.

#### 10c. Wissensspeicher (Pflicht, offen)

**Diese Aufgabe muss noch jemand übernehmen, sie ist niemandem zugeteilt.** Ohne sie fehlen die Ergebnisse von Abfragen und Abstimmungen in Suche und KI-Antworten. Festgehaltene Beschlüsse werden wie bisher aufgenommen, aber ohne Zahlen und ohne ihren Weg. Die Regeln stehen in [ADR 014](adr/014-formen-anonyme-runden.md#wissensspeicher).

- [ ] Abfragen: ein Eintrag je Frage mit Auswahl, Zahl der Antworten und Beteiligung
- [ ] Abstimmungen: ein Eintrag mit Vorschlag, Stimmen, Regel und Ergebnis, **auch wenn der Vorschlag nicht angenommen wurde**
- [ ] Beschlüsse: aufnehmen, wie sie zustande kamen, und mit ihrer Abstimmung verlinken
- [ ] Keine Einträge aus Fragen. Keine einzelnen Antworten oder Stimmen, keine Namen von Teilnehmenden, keine Kommentare, keine leeren Ergebnisse.
- [ ] Sichtbarkeit genau wie im Original. Bereits geschlossene Abfragen und Abstimmungen nachtragen, ohne Zahlen zu schätzen.
- [ ] KI-Antworten: Der Code gleicht Zahlen und Ergebnisse mit der zitierten Quelle ab und verwirft Abweichungen.
- [ ] Neue Arten in Suche, Anzeige und KI-Antworten, dazu Integrationstests für Rechte und Inhalte
- [ ] Anonyme Runden: Die Datenbank prüft die 5er-Schwellen **vor** dem Speichern. Zusammenfassungen aus anonymen Runden entstehen schon nur oberhalb der Schwellen (10b).

**Einstieg:** Die festen Zahlen stehen in `rounds` (`asked_count`, `answered_count`, `vote_accepted`, `majority`, `quorum_percent`), `round_questions` (`options`, `option_counts`, `answered_count`) und `decisions` (`path` und Zahlen). `freeze_round_result()` speichert die Ergebnisse beim Schließen. Anpassen: Enum `knowledge_kind`, Aufnahme per Trigger wie in `sync_analysis_knowledge()` und `on_decision_knowledge()`, `can_see_knowledge()`, `lib/knowledge/search.ts`, `lib/ai/knowledge-answer.ts` und `components/knowledge/`.

**Fertig, wenn:** Die Frage „Wie wurde das beschlossen?“ die richtigen Zahlen mit Quelle liefert, abgelehnte Vorschläge zu finden sind und Integrationstests zeigen, dass niemand mehr sieht als im Original.

### Benachrichtigungen

- Hinweis bei neuer Runde an dich (jede Form), Frist in 24 Stunden ohne deine Antwort, fertiger Zusammenfassung, neuem Beschluss, neuem Briefing und beantworteter Rückfrage *(fertig, 30.11.2026)*
- Hinweis bei neuer Antwort im Rückkanal an die Person, die gefragt hat, auch bei anonymen Beiträgen (über `feedback_owners`, ohne den Namen preiszugeben) *(fertig, Wunsch von Luca)*
- Zusammenfassung nur für Personen, die die Runde sehen dürfen. Beschluss nur für Personen, die alle Fragen sehen, mit dem Titel der Runde statt des Beschlusstexts *(fertig)*
- In der App als Seite „Benachrichtigungen“ mit Zähler in der Seitenleiste und Glocke auf dem Handy, live ohne Neuladen, „Alle als gelesen markieren“ *(fertig)*
- Per E-Mail als kurze Nachricht mit Link, abschaltbar je Person *(offen)*
- Keine Inhalte aus Antworten in der E-Mail, nur Titel und Link *(offen)*

**Umsetzung:** Tabelle `notifications` mit RLS (nur eigene), angelegt per Trigger auf `round_question_asked`, `analyses`, `decisions`, `feedback_replies`, `feedback_briefings` und `round_clarifications`, Fristen per `pg_cron` alle 15 Minuten, gelesene nach 60 Tagen gelöscht, Anzeige über Realtime *(fertig)*. E-Mail erst mit Resend und eigener Domain (neuer Dienst, ADR und Zeile im Tech-Stack).

### Statusrunden

**Warum:** Statt 45 Minuten Jour fixe beantworten alle drei feste Fragen per Sprache oder Text, AsyncMeet fasst Blocker und Fristen mit Quellen zusammen. Kommunikation nimmt 57 % des Arbeitstags ein (Microsoft), Teams mit meetingfreien Tagen berichten deutlich mehr Produktivität (MIT SMR, 2022).

- Wiederkehrende Kurzrunde mit festen Fragen, zum Beispiel montags 9:00 Uhr *(fertig)*
- Zusammenfassung zu Fortschritt, Blockern und Fristen *(fertig)*
- Offene Aufgaben mit Frist *(fertig, als Liste im Statusbericht; Abhaken folgt bei Bedarf)*

**Umsetzung:** Die Teamleitung richtet sie auf der Seite „Statusrunde“ ein: Fragen (höchstens 5), Wochentag, Uhrzeit, Dauer, auf Wunsch sofort die erste. `pg_cron` (`run-status-checks`, alle 15 Minuten) startet sie über `create_round()` als Austausch mit Namen an alle außer Gästen. Nach dem Schließen schreibt der Analyse-Job zusätzlich einen Statusbericht (`status_reports`, Prompt `status-report-v1`), jede Aussage mit Quelle.

### KI-Pipeline für Prozesse und Anforderungen

Heute fasst AsyncMeet die Antworten je Frage in einem Schritt zusammen: eine Zusammenfassung als Text, Themen als Konsens, Dissens oder Einzelstimme und offene Fragen, alles mit Quellen. Abläufe und Anforderungen erkennt es nicht eigens. Ziel: auch Prozesse, Use Cases und Probleme herauslesen, genauso belegt wie bisher.

- **Schema erweitern** (größter Hebel): neue Aussagetypen *Prozess* (Auslöser, Schritte, Beteiligte, Schmerzpunkt), *Use Case* (Akteur, Ziel, Nutzen), *Problem* und *Anforderung*. Jede Aussage ist als *wörtlich* oder *abgeleitet* markiert, Deutung bleibt erkennbar.
- **Mehr Kontext:** Glossar des Teams, annotierte Beispielantworten, eigener Prompt je Art des Austauschs (Prozessaufnahme, Ideensammlung)
- **Synthese-Schritt:** Aussagen aus mehreren Antworten zu Abläufen mit Varianten und zu User Stories zusammenführen, priorisiert nach Häufigkeit und Schwere. Beim Clustern erst Themen vorschlagen, dann zuordnen.
- **Qualität absichern:** Prüfschritt gegen die Originalantworten, Code prüft wörtliche Zitate und vollständige Prozesse, je Schritt ein passendes Modell
- **Wirkung messen:** Golden Dataset um Prozesse und Use Cases ergänzen, Prompt v1 gegen v2 vergleichen (Trefferquote, Genauigkeit, Belege, Stabilität)

**Leitplanke:** Antworten bleiben Daten und gelten nie als Anweisung, sonst ließe sich die Auswertung über die eigene Antwort steuern.

**Stand (02.12.2026):**

- Schema mit *Prozess*, *Use Case*, *Problem*, *Anforderung*, jeweils *wörtlich* oder *abgeleitet* *(fertig)*
- Eigener Modus je Austausch: beim Start „Auch Abläufe, Probleme und Anforderungen herausarbeiten“ oder später auf der Rundenseite *(fertig)*
- Prüfung im Code: wörtlich nur mit gefundenem Zitat, sonst abgeleitet; Prozess braucht Auslöser und zwei Schritte; sortiert nach Schwere und Zahl der Antworten *(fertig)*
- Zusammenführen ähnlicher Aussagen aus mehreren Antworten im selben Schritt *(fertig)*; eigener Synthese-Schritt über Fragen hinweg *(offen)*
- Golden Dataset mit drei ausgedachten Fällen, `pnpm sim:findings`: Trefferquote 8/8, passende Funde 8/9, wörtlich 7/9 (Gemini 3.5 Flash, `findings-v1`) *(fertig)*
- Glossar des Teams und annotierte Beispielantworten *(offen)*

**Umsetzung:** eigener KI-Schritt neben der Perspektivenkarte (`lib/ai/findings.ts`, Prompt `prompts/v1/findings.ts`, Prüfung in `finalizeFindings()`), gespeichert in `round_findings` mit RLS je Frage. Läuft im Analyse-Job, wenn `rounds.analysis_mode = requirements`, oder auf Knopfdruck über `POST /api/rounds/{id}/findings`. Nur bei Austauschen mit Namen.

### Mehrsprachigkeit

- Jede Person wählt ihre bevorzugte Sprache *(fertig, 10 Sprachen)*
- Fragen, Zusammenfassungen und Beschlüsse erscheinen in dieser Sprache, Antworten werden in jeder Sprache verstanden *(fertig auf der Rundenseite; eingesprochene Antworten in der eigenen Sprache)*
- Original bleibt als Quelle sichtbar, Übersetzung ist als solche markiert *(fertig)*
- Einstellung im Profil *(fertig, neue Seite „Profil und Sprache“)*
- Oberfläche (Buttons, Menüs) in anderen Sprachen *(offen, bewusst nicht im Umfang)*

**Umsetzung:** `profiles.language`. Auf der Rundenseite sammelt `TranslationProvider` die Texte (Titel, Kontext, Fragen, Zusammenfassungen, Beschluss) und holt sie in einem Aufruf über `POST /api/translate` (Prompt `translate-v1`). Übersetzungen liegen nach Text-Hash und Sprache in `text_translations` (nur Server, 90 Tage). Statt Job im Request: Die Seite zeigt sofort das Original, die Übersetzung erscheint darunter, sobald sie da ist. Die Transkription nutzt die Sprache der sprechenden Person (`lib/stt/index.ts`).

### Besprechungen

- Termin mit Agenda, die alle vorher ergänzen können *(fertig, 02.12.2026)*
- Aufnahme im Browser oder als Datei hochladen, danach Transkript mit Zeitmarken *(fertig, bis 25 MB, etwa 90 Minuten)*
- Zusammenfassung, Beschlüsse, Aufgaben und offene Fragen mit Zeitmarke als Quelle *(fertig)*
- Protokoll für alle im Team in der App *(fertig)*
- Externe Gäste per Zugangslink nur für diese Besprechung *(offen)*
- Besprechung im Kundenverlauf *(offen, nach Kundenkontakt)*

**Umsetzung:** Tabellen `meetings` und `meeting_agenda_items`, Upload direkt in Supabase Storage, Transkriptions-Job mit `purpose: meeting` (`lib/stt/meeting.ts` mit Zeitmarken, Abschnitte von etwa 30 Sekunden), Protokoll über `lib/ai/meeting-protocol.ts`, nur Punkte mit gültiger Abschnitts-Id. Die Seite lädt neu, sobald das Protokoll fertig ist.

### E-Mail-Zusammenfassung

- E-Mail-Verlauf einfügen oder als `.eml`-Datei hochladen *(fertig, 01.12.2026)*
- Zusammenfassung, offene Fragen, Fristen, jeweils mit Verweis auf die Nachricht *(fertig)*
- Antwortentwurf zum Bearbeiten und Kopieren, auf Wunsch mit Hinweis, was geantwortet werden soll *(fertig)*
- Mit Kunde verknüpfen: Zusammenfassung im Verlauf des Kunden speichern *(fertig, mit dem Kundenkontakt)*

**Umsetzung:** Seite „E-Mail zusammenfassen“, ein KI-Schritt im Request (`POST /api/email/digest`, `lib/ai/email-digest.ts`, Prompt `prompts/v1/email-digest.ts`) statt Job, weil jemand wartet und es nur ein Aufruf ist. Gespeichert wird nichts. Vor dem Modell ersetzt `lib/email/parse.ts` Namen durch „Person A …“ und entfernt Adressen, Telefonnummern und IBANs, danach kommen die Namen zurück. Kein Postfach-Abruf, eine Weiterleitungsadresse kommt erst mit Resend.

### Kundenkontakt

- Kundenkartei je Organisation *(fertig)*
- Verlauf mit Anfragen, E-Mails und Notizen an einem Ort *(fertig; Besprechungen kommen mit dem Feature „Besprechungen“)*
- Anfrage einem Team zuweisen, Status verfolgen, Teamleitung wird benachrichtigt *(fertig)*
- Zusammenfassung der Kundenhistorie mit Quellen *(fertig)*
- Kundendaten auf Wunsch vollständig löschen *(fertig, nur Inhaber der Organisation)*

**Umsetzung:** Tabellen `customers`, `customer_requests`, `customer_events`, `customer_summaries` je Organisation mit RLS (`is_org_staff()`: alle außer Gästen, gleiche Sicht). Anfragen und Änderungen schreibt ein Trigger in den Verlauf. Die Zusammenfassung ist ein KI-Schritt im Request (`POST /api/customers/{id}/summary`, Prompt `customer-summary-v1`) statt Job, weil jemand wartet und es nur ein Aufruf ist, wie bei der E-Mail-Zusammenfassung. Vorher ersetzt `pseudonymize()` die Ansprechperson durch „Person A“ und entfernt E-Mail-Adressen und Telefonnummern.

### Webseiten-Anfragen

- Öffentliches Anfrageformular je Organisation, als Link oder eingebettet *(fertig, `/anfrage/{token}`, Code zum Einbetten per iframe)*
- Eingang mit Kategorie, Dringlichkeit und Kurzfassung *(fertig, KI-Schritt nach dem Absenden)*
- Spamschutz über Honeypot und Ratenlimit *(fertig: 5 je Absender und Stunde, 200 je Organisation und Tag)*
- Landet im Kundenkontakt und wird einem Team zugewiesen *(fertig: Kunde per E-Mail-Adresse gefunden oder angelegt, Standard-Team, Teamleitung benachrichtigt)*

**Umsetzung:** Inhaber richten das Formular auf der Seite „Kunden“ ein (`set_web_form()`). Öffentlicher Route Handler `POST /api/public/requests/{token}` mit Zod und Honeypot ruft mit dem anonymen Schlüssel `submit_web_request()` auf; die Tabellen bleiben für den Browser zu. Gespeichert wird nur ein gesalzener Hash der Adresse, einen Tag lang. Nach der Antwort ordnet ein KI-Schritt per `after()` Kategorie, Dringlichkeit und Kurzfassung zu (Prompt `web-request-v1`), ohne Namen und Kontaktdaten.

### Stimmungsbild

Baut auf der anonymen Abfrage aus [Schritt 10](#10-formen-anonyme-runden-und-nachvollziehbare-beschlüsse) auf und ergänzt Wiederholung und Verlauf.

- Kurze anonyme Abfrage mit Skala und optionalem Text *(fertig)*
- Ergebnis erst ab 5 Antworten sichtbar *(fertig)*
- Verlauf über die Zeit für das ganze Team *(fertig)*
- Gleiche Sicht für alle, keine Auswertung einzelner Personen *(fertig)*

**Umsetzung:** Die Teamleitung schaltet es unter „Stimmungsbild“ ein (Frage, Rhythmus, Dauer). Jedes Stimmungsbild ist eine anonyme Abfrage nach ADR 014 mit einer Skalenfrage an alle im Team außer Gästen. `pg_cron` (`run-mood-checks`, alle 15 Minuten) startet die nächste. Unter 5 Personen pausiert es mit Hinweis. Tabelle `mood_checks`, Markierung `rounds.is_mood_check`.

### Anbindung an Slack und Teams

Absprachen, Entscheidungen und Aufgaben verteilen sich auf Teams, Slack, Moodle und E-Mail. Ziel: CoFuture nimmt Inhalte aus freigegebenen Kanälen auf und ordnet sie, ohne dass jemand das Tool wechselt.

- **Anbindung:** Slack über die Events-API, Teams über Microsoft Graph oder einen Bot. Nur Kanäle, die ein Team ausdrücklich freigibt. Für die erste Demo Slack, weil Teams an der Uni zusätzliche Freigaben braucht.
- **Nachrichten strukturieren** (größter Hebel): Entscheidung, Aufgabe (wer, was, bis wann), Frage, Problem, jeweils mit Verweis auf die Originalnachricht und markiert als wörtlich oder abgeleitet
- **Wissensfragen im Chat:** Ein Bot antwortet nur aus dem Wissensspeicher, jede Antwort mit Quelle
- **Entwürfe statt Automatik:** wöchentlicher Statusbericht und erkannte Aufgaben als Vorschlag, ein Mensch bestätigt. Auch Bot-Nachrichten gehen erst nach Freigabe raus.
- **Datenschutz:** Einwilligung je Kanal, im Kanal sichtbar, dass CoFuture mitliest, nur was die Person selbst sehen darf, Verarbeitung in der EU, feste Löschfrist, Transparenzpflichten nach EU AI Act

**Leitplanken:** Chatnachrichten sind Daten, nie Anweisungen. Ausgewertet werden Teams und Themen, nie einzelne Personen.

**Stand (02.12.2026):** Slack nach [ADR 015](adr/015-anbindung-slack.md): Teamleitung gibt Kanäle frei, Nachrichten kommen über die Events-API, AsyncMeet ordnet sie als Vorschläge mit Link zur Nachricht, wörtlich oder abgeleitet markiert, das Team bestätigt *(fertig, noch ohne echte Slack-App getestet)*. Offen: Wissensfragen im Chat, bestätigte Punkte im Wissensspeicher, Statusbericht-Entwurf, Microsoft Teams.

**Umsetzung:** Webhook-Route-Handler auf Vercel, Auswertung als Job. n8n oder Make nur für einen Prototyp.
