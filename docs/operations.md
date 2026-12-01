# Betrieb

Umgebungen, Datenbank ändern, Testkonten, KI-Pipeline, Releases. Wer an diesen Abläufen etwas ändert, passt diese Datei im selben PR an.

**Inhalt:** [Umgebungen](#umgebungen) · [Datenbank ändern](#datenbank-ändern) · [Testkonten](#testkonten) · [KI-Pipeline erweitern](#ki-pipeline-erweitern) · [Release](#release) · [Offene Aufgaben](#offene-aufgaben)

## Umgebungen

Siehe [Tech-Stack → Umgebungen](tech-stack.md#umgebungen).

## Datenbank ändern

1. Neue Datei `supabase/migrations/<JJJJMMTTHHMMSS>_<name>.sql` anlegen. Bestehende Migrationen nie ändern.
2. Auf Staging einspielen (`pnpm db:push` oder über den Supabase-Connector), danach Typen neu erzeugen.
3. Liegt die Version in Supabase anders als der Dateiname, die Datei auf die Version umbenennen.
4. RLS für jede neue Tabelle mitliefern und in `tests/integration/` testen. Testdaten über die Helfer in `tests/integration/helpers.ts` anlegen (`setUpTeam`, `startExchange`, `answer`). Sie nehmen denselben Weg wie die App; direkte Inserts in `rounds` oder `responses` lassen die Rechte seit ADR 012 nicht mehr zu.
5. Migration einspielen, **bevor** der Code auf `main` geht.

## Testkonten

Integrationstests legen Konten `cofuture.test+…@gmail.com` an und löschen sie nach jedem Testfile wieder (braucht `SUPABASE_SECRET_KEY`). Als Sicherheitsnetz löscht der `pg_cron`-Job `purge-test-users` stündlich alle Testkonten, die älter als eine Stunde sind.

## KI-Pipeline erweitern

- Prompts nie überschreiben: neue Version unter `prompts/v2/` anlegen. Jede Analyse speichert ihre `prompt_version`.
- Anbieter und Modelle nur in `lib/ai/llm.ts`, `lib/ai/embed.ts` bzw. `lib/stt/index.ts` ändern.
- Alle KI-Schritte rufen Gemini mit `thinking: "low"` auf, auch neue. Ohne diese Einstellung dachte Gemini 3.5 Flash auf Staging bis zu 95 s nach und lief in jedes Zeitlimit (15 bis 45 s). Mit `low` lieferte die Perspektivenkarte der PoC-Daten in 4 s 14 von 15 Antworten zugeordnet. Der Gratis-Tarif hängt trotzdem manchmal eine Minute in der Warteschlange, dann übernimmt Groq nach dem Zeitlimit. Groq erlaubt im Gratis-Tarif nur 1.000 Ausgabe-Token pro Minute.
- **Wissensspeicher:** Einträge in `knowledge_items` schreiben nur die Trigger auf `analyses` und `decisions`. Fehlende Vektoren holt `runEmbedJobs()` nach (nach jeder Analyse, jedem Beschluss und über `/api/worker`). Wechsel von Embedding-Modell oder Dimension: Konstanten in `lib/ai/embed.ts` und die Spalte anpassen, dann `embedding = null` setzen, der Job berechnet alles neu. Prüfen: `select count(*) from knowledge_items where embedding is null`.
- Ausgaben laufen durch `lib/ai/schema.ts` und `finalizeMap()`, Tests in `tests/unit/analysis.test.ts`. `finalizeMap()` erkennt verkürzte IDs (`A1` → `A01`) und macht aus einem Widerspruch mit nur einer Quelle eine Einzelstimme.
- **Zeitlimits:** Jeder Anbieter bekommt ein Zeitlimit (Transkription 90 s, Fragen und Antworten zuordnen 15 s, Perspektivenkarte 45 s), danach übernimmt die Reserve. Ein Anbieter, der überlastet ist (429, 5xx) oder nicht antwortet, wird zwei Minuten übersprungen.
- **Fehlersuche:** Die Rohantwort des Modells steht in `analysis_job_details.raw` und ist nur mit Serverrechten lesbar, weil sie auch gezielte Fragen enthalten kann (ein Trigger verschiebt sie dorthin). In `analysis_jobs.result` steht, wie viele Antworten das Modell selbst zugeordnet hat (`coveredByModel`) und welche Anbieter vorher ausgefallen sind (`failures`).
- Die Transkription bekommt Frage und Kontext der Runde als Begriffshilfe, damit Fachbegriffe wie im Team geschrieben werden.
- An Gratis-Tarife gehen nur ausgedachte Testdaten.
- **Limit und Zwischenspeicher:** Aufrufe, auf die jemand wartet, laufen über `lib/ai/budget.ts`: `takeAiQuota()` vor dem Modellaufruf, für Antworten aus dem Wissen zusätzlich `readCache()` und `writeCache()`. Der Schlüssel enthält Prompt-Version, Eingabe, Gespräch und die Quellen mit Inhalt. Neue KI-Schritte im Request nutzen dasselbe Muster. Beide Tabellen sind nur für den Server, gelöscht wird nach 7 Tagen (Antworten) und 1 Tag (Zählung).

## Release

Ablauf und Regeln stehen in [`versioning.md`](versioning.md#release).

## Offene Aufgaben

Die offenen Aufgaben im Betrieb stehen in der [README unter *Stand*](../README.md#offene-aufgaben-im-betrieb).
