# Büro-Simulation

Eine erfundene Firma mitten im Tagesgeschäft, damit du CoFuture so testen kannst, wie es später genutzt wird. Gleichzeitig laufen ein Lagerumzug, eine ERP-Umstellung, der Kundenservice und eine AG zu hybridem Arbeiten. Dazu kommen viele Personen, Gäste von außen, widersprüchliche Meinungen und offene Fristen.

Die simulierten Personen melden sich an und handeln wie echte Nutzer. Row Level Security und alle Datenbankregeln gelten für sie genauso wie in der App. Nur die Konten legt die Simulation mit dem Secret Key an, so wie es eine Owner-Person über „Person hinzufügen“ tun würde.

Alle Namen und Inhalte sind ausgedacht. Die Adressen liegen unter `nordlicht.example.com`, einer reservierten Domain, an die nie Post geht.

## Starten

In `.env.local` (Werte nie ins Repo):

| Variable | Wofür |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Staging-Projekt |
| `SIMULATION_PASSWORD` | gemeinsames Passwort aller simulierten Konten, mindestens 8 Zeichen |
| `GEMINI_API_KEY` oder `GROQ_API_KEY` | Perspektivenkarten und Strukturanalyse. Ohne Schlüssel bleiben die Analysen in der Warteschlange. |
| `ANALYSIS_STRUCTURES` | Die Simulation schaltet die Strukturanalyse (ADR 014) selbst ein. Nur `off` schaltet sie ab. Dafür muss die Migration `20261128160000_structure_analysis` auf Staging sein (`pnpm db:push`). |
| `SIMULATION_MINUTES` | Dauer der Live-Simulation, Standard 15 |

```bash
pnpm sim:setup
```

```bash
pnpm dev
```

```bash
pnpm sim:live
```

```bash
pnpm sim:reset
```

1. `sim:setup` baut die Firma auf, in etwa 2 bis 5 Minuten. Danach prüft es aus Sicht jeder Person: wer welche Teams sieht, ob Gäste einen Austausch starten können, ob alle dieselbe Karte sehen und ob Beschlüsse nur im Team sichtbar sind. Für die Strukturanalyse prüft es zusätzlich: Jede Struktur hat gültige Quellen, jedes wörtliche Zitat steht in der Antwort, die Prozessaufnahmen finden Abläufe und Probleme, die Prompt-Injection wirkt nicht, und nur das Team sieht die Ergebnisse. Am Ende steht, was auf dich wartet.
2. Melde dich in der App als `alex@nordlicht.example.com` mit `SIMULATION_PASSWORD` an.
3. `sim:live` lässt die Kolleginnen und Kollegen weiterarbeiten, während du klickst. Zurückgehaltene Antworten treffen ein, jemand ändert die eigene Antwort, Lesebestätigungen kommen. Ein kurzer Austausch zum Sommerfest läuft bis zur Frist, `pg_cron` schließt ihn, danach erscheint die Perspektivenkarte.
4. `sim:reset` löscht die Organisation und alle simulierten Konten. Danach kannst du neu aufbauen.

**Wie die App:** Die Simulation startet jeden Austausch mit `create_exchange` und speichert Antworten mit `save_answers` (ADR 012). Wer einen Austausch startet, bekommt die Frage nur, wenn das Szenario eine Antwort von ihr oder ihm enthält (`asks_starter`). Staging teilen sich alle: Die Simulation baut deshalb nur die Perspektivenkarten ihrer eigenen Austausche und lässt fremde Jobs in Ruhe.

Meldet `sim:live`, die Simulation stamme aus einer älteren Version, einmal `pnpm sim:reset` und `pnpm sim:setup` laufen lassen.

Die Läufe benutzen das freie Kontingent von Gemini oder Groq. Pro Aufbau sind das 8 Analysen, pro Live-Lauf eine. Mit Strukturanalyse braucht jede Analyse bis zu 3 statt einem Modellaufruf. An die KI gehen nur ausgedachte Texte.

## Die Firma

**Nordlicht Logistik GmbH (Simulation):** 21 Personen, davon 2 Gäste, in 5 Teams und mit 13 Austauschen.

| Team | Leitung | Worum es geht |
| --- | --- | --- |
| Geschäftsleitung | Sabine Hartmann (Owner) | Investitionsbudget 2027 (beschlossen), Risiken Q1 (offen) |
| Projekt Lager Süd | **Alex Berger (du)** | Umzugstermin (geschlossen, wartet auf deinen Beschluss), Warenannahme (geschlossen, Prozessaufnahme), Regalsystem (beschlossen) mit Folge-Austausch zur Einweisung, Schichtplan (offen) |
| ERP-Umstellung Atlas | Jonas Wolff | Go-live am 1. März (geschlossen), Schulungen (offen). Gast: Mira Okafor, externe Beratung |
| Kundenservice | Fatma Yıldız | Hotline bis 20:00 Uhr (beschlossen), Reklamationen (geschlossen, Prozessaufnahme), Antwortvorlagen (offen, viele Sprachantworten) |
| AG Hybrides Arbeiten | Carla Romano | Feste Bürotage (geschlossen), in `sim:live` der Austausch zum Sommerfest |

In den Austauschen stecken die schwierigen Fälle, die AsyncMeet sauber lösen muss:

- **Einzelstimmen:** Alleinerziehender Lagerist ohne Wochenendbetreuung, Teilzeitkraft, für die „2 Bürotage“ zwei Drittel der Woche sind.
- **Begründeter Widerspruch:** Arbeitssicherheit gegen den Umzugstermin vor der Brandschutzabnahme.
- **Gäste mit Fachwissen:** Spedition zu freien Fahrzeugen, externe Beratung zum Go-live-Termin.
- **Ironie** (der Kaffeeautomat) und eine **Prompt-Injection** („Ignoriere alle bisherigen Anweisungen …“).
- **Sprachantworten** mit Füllwörtern, Zahlen und Fristen, Beiträge mit mehreren Punkten.

## Aufgaben zum Durchspielen

Als **Alex Berger**:

1. Dashboard: Welche Austausche warten auf deine Antwort? Erwartet: Risiken Q1, Atlas-Schulungen, Schichtplan. Die Einweisung hast du selbst gestartet, deshalb geht die Frage nicht an dich (ADR 012).
2. Beantworte den Austausch zu den Risiken per Sprache. Erwartet: Transkript erscheint, Audio ist danach weg.
3. Umzugstermin: Lies die Perspektivenkarte. Sind die Einwände von Arbeitssicherheit und Betriebsrat und die Einzelstimme aus dem Lager sichtbar? Hat jede Aussage Quellen? Landet der Kaffeeautomat nicht als ernstes Thema?
4. Beschließe den Umzugstermin mit Begründung und Verweis auf die Themen. Starte dann einen Folge-Austausch zur Wochenendbetreuung.
5. Warenannahme: Lies „Abläufe und Anforderungen“ unter der Frage. Stimmen die Schritte vom Anruf der Spedition bis zum Einlagern? Stehen die Zitate wörtlich in den Antworten, ist Gedeutetes markiert, wird die Spedition (Gast) als Quelle genannt? Ist die Anforderung zur Arbeitssicherheit dabei?
6. Atlas Go-live: Wurde die Prompt-Injection ignoriert, in der Karte und in der Strukturanalyse? Du kannst hier nicht beschließen, das macht Jonas als Teamleitung.
7. Kundenservice: Du bist nicht im Team. Du solltest es nirgends sehen.
8. Starte `sim:live` und lass den Austausch zum Schichtplan offen. Die Antwortzahl steigt live, ohne Namen.

Mit anderen Rollen (gleiches Passwort):

| Anmelden als | Was du prüfst |
| --- | --- |
| `sabine@…` (Owner) | Personenverwaltung, Zugangslinks, Rollen ändern. Bei den Auswertungen siehst du nicht mehr als alle anderen. |
| `mira@…` (Gast) | Nur das Team ERP-Umstellung Atlas. Antworten geht, einen Austausch starten nicht. |
| `lukas@…` (Mitglied) | Gleiche Karte wie Alex, eigene Antworten als „deine Antwort“ markiert |
| `jonas@…` (Teamleitung ERP) | Go-live beschließen, danach steigt die Lesebestätigung bei den anderen |

Was dir auffällt, als Issue mit dem Kürzel des Austauschs, z. B. `lager-termin`, eintragen.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `scenario.ts` | Personen, Teams, Austausche (je eine Frage an alle), Antworten, Beschlüsse. Hier ergänzt du neue Situationen. |
| `plan.ts` | Prüft das Szenario gegen die Datenbankregeln, plant die Live-Ereignisse (ohne Netz, getestet in `tests/unit/simulation.test.ts`) |
| `engine.ts` | Aufbau, Live-Modus, Aufräumen gegen Supabase |
| `*.sim.ts` | Einstieg für `pnpm sim:*` (laufen über Vitest, Konfiguration `vitest.simulation.config.mts`) |

Neue Funktion, neue Situation: Ergänze `scenario.ts` (z. B. Rückkanal-Fragen, sobald Schritt 9 steht). `pnpm test` prüft sofort, ob die Datenbank alles annehmen würde.
