# ADR 014: Strukturanalyse neben der Perspektivenkarte

**Status:** Vorgeschlagen, 28.11.2026 (Freigabe durch Constantin oder Luca). Umgesetzt hinter `ANALYSIS_STRUCTURES`, standardmäßig aus.

## Kontext

Die Perspektivenkarte zeigt Meinungen: Konsens, Bedenken, Einzelstimmen. Abläufe, Anwendungsfälle, Probleme und Anforderungen erkennt sie nicht, weil der Prompt nicht danach sucht. Das Konzept dazu steht im Notion-Ticket „Erweiterung KI Pipeline“ (UseCase Konzept, „Kontext Erweiterung Ki Pipeline“).

Das Konzept beschreibt die heutige Pipeline als drei Schritte (extract, cluster, assess). Im Code ist es ein Modellaufruf je Frage (`prompts/v2/perspective-map.ts`), danach prüft `finalizeMap()`. Die Karte ist Grundlage für Beschlüsse (Indizes der Themengruppen) und für den Wissensspeicher (ADR 013). Ein Umbau der Karte würde beides berühren.

## Entscheidung

- **Ergänzen statt umbauen.** Eine Strukturanalyse läuft je Frage im bestehenden Analyse-Job parallel zur Karte (`lib/jobs/analyze.ts`). Sie verändert die Karte nicht. Scheitert sie, wird die Karte trotzdem gespeichert und die Frage in `structures_failed` vermerkt.
- **Zwei Modellaufrufe, jeweils mit Prüfung im Code** (`lib/ai/structures.ts`, `lib/ai/structure-analysis.ts`):
  1. Extrahieren (`prompts/v3/structures-extract.ts`): Prozess (Auslöser, Schritte, Rollen, Schmerzpunkt), Anwendungsfall (Wer, Ziel, Nutzen), Problem (Folge, betroffene Rolle), Anforderung (Grund). Je Feld ein wörtliches Zitat oder ein leeres.
  2. Prüfen: Unbekannte Quell-IDs fallen weg, Elemente ohne Quelle werden verworfen. **Ob ein Feld „wörtlich“ ist, entscheidet der Code:** nur wenn sein Zitat normalisiert in der Quelle steht, sonst „gedeutet“. Prozesse ohne Auslöser oder mit weniger als zwei Schritten gelten als unvollständig und werden nicht aufgefüllt.
  3. Verdichten (`prompts/v3/structures-synthesis.ts`): nur mit den geprüften Elementen, nie mit den vollen Antworten. Themen zuerst, dann Zuordnung, Varianten, User Stories, Schwere als Einschätzung.
  4. Prüfen: Quellen einer Struktur sind die ihrer Teile. Was das Verdichten auslässt, bleibt unverändert erhalten (Einzelstimmen). Die Anzahl der Nennungen zählt der Code. Scheitert das Verdichten, gilt das geprüfte Ergebnis aus Schritt 2.
- **Speicher:** im bestehenden Feld `analyses.map` (`structures`, `structure_overviews`, `structures_failed`, `structures_version`). Keine neue Tabelle. `round_analysis()` gibt die Felder mit derselben Sichtbarkeitsregel wie die Themengruppen weiter (ADR 012), Migration `20261128160000_structure_analysis`.
- **Datensparsam:** An das Modell gehen Frage, Kontext des Austauschs, Pseudonyme und Antworttexte. Beteiligte erscheinen als Rollen, nie als Namen.
- **Messung vor Freigabe:** Golden Dataset `eval/structures/` (ausgedacht), `pnpm eval:structures` mit Schwellen für Belegtreue, Recall, Präzision, Einzelstimmen, Injection, Stabilität und Dauer. Freigeschaltet wird erst, wenn der Bericht alle Schwellen erfüllt.

## Folgen

- Höchstens zwei zusätzliche Modellaufrufe je Frage, parallel zur Karte. Zeitgrenze je Aufruf 45 s.
- Der Kontext des Austauschs geht an die Strukturanalyse, nicht an die Karte. Ob die Karte ihn wieder bekommt, wird getrennt gemessen.
- Noch offen: Austauschtyp und Glossar je Team (mehr Kontext), Strukturen im Wissensspeicher, eigenes Modell je Schritt. Jeweils erst, wenn die Messung zeigt, dass es hilft.
