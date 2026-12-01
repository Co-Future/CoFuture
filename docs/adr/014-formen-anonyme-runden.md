# ADR 014: Vier Formen, anonyme Runden und nachvollziehbare Beschlüsse

**Status:** Konzept freigegeben von Constantin am 30.11.2026. Die vier Formen mit Namen (10a) und anonyme Runden (10b) sind umgesetzt. Die Ergebnisse im Wissensspeicher (10c, Pflicht) sind offen. Die abschließende Prüfung der Zugriffsrechte vor 10b hat Luca am 01.12.2026 zurückgestellt (siehe [Umsetzung 10b](#umsetzung-10b)). Ergänzt [ADR 012](012-austausch-mehrere-fragen.md) und [ADR 013](013-wissensspeicher.md) und ersetzt sie für umgesetzte Teile, wo sie sich widersprechen. Für offene Teile gelten ADR 012 und 013 weiter.

## Kontext

Heute gibt es nur eine Form: den Austausch mit freien Antworten. Es fehlen:

- passende Formen für kurze Auskünfte, klare Zahlen und gemeinsame Entscheidungen
- anonyme Runden
- feste Bezugsgrößen. „8 von 10“ bezieht sich heute auf das aktuelle Team und ändert sich, wenn jemand kommt oder geht.
- eine Anzeige, wie ein Beschluss entstanden ist

## Entscheidung

### Vier Formen

Beim Start fragt CoFuture „Was möchtest du erreichen?“ und zeigt danach nur passende Einstellungen.

| Form | Zweck | Antworten | Ergebnis | Anonym |
| --- | --- | --- | --- | --- |
| **Frage** | Auskunft holen | frei, Text oder Sprache | Antworten, Status „Geklärt“ | nein |
| **Austausch** | Meinungen und Ideen sammeln | frei, Text oder Sprache | Zusammenfassung mit Quellen, Beschluss möglich | wählbar |
| **Abfrage** | ein klares Bild bekommen | Ja/Nein, Auswahl oder Skala, Kommentar freiwillig | Zahlen, Beschluss möglich | wählbar |
| **Abstimmung** | gemeinsam entscheiden | Ja, Nein oder Enthaltung, Begründung freiwillig | angenommen oder nicht angenommen | wählbar |

- Eine **Frage** geht nur an ausgewählte Personen. Nur sie und die startende Person sehen die Antworten, dafür sofort. Für Fragen an das ganze Team gibt es Austausch und Rückkanal.
- Bei den anderen Formen sind Inhalte und Ergebnisse bis zum Schließen verborgen. Vorher ist nur die Beteiligung sichtbar, die eigene Antwort bleibt sichtbar und änderbar.
- Eine **Abfrage** zeigt ein Meinungsbild, eine **Abstimmung** entscheidet über genau einen Vorschlag. Mehrere Optionen klärt vorher eine Abfrage.
- „Fragerunde“ ist keine eigene Form, sondern ein Austausch mit mehreren Fragen. Eine Statusrunde wird später ein wiederkehrender Austausch.
- Formen können aufeinander aufbauen, zum Beispiel Austausch → Abfrage → Abstimmung. Jeder Schritt ist freiwillig. Vorschläge und offene Punkte werden zum Prüfen übernommen, alle Schritte sind in beide Richtungen verlinkt.
- Listen zeigen Form, „Anonym“ oder „Mit Namen“ und Status, außer bei Fragen auch die Beteiligung.

### Zahlen nachvollziehen

Jede Zahl sagt, was sie zählt:

| Zahl | Beispiel |
| --- | --- |
| Beteiligung | 8 von 10 Gefragten haben mitgemacht |
| Auswahl in einer Abfrage | 6 von 8 Antworten: Dienstag |
| Stimmen in einer Abstimmung | 6 Ja, 1 Nein, 1 Enthaltung |
| Erwähnung im Austausch | 5 von 8 Antworten nennen das Thema |

- Eine Erwähnung ist keine Zustimmung. Im Austausch ordnet die KI die Antworten den Themen zu, der Code zählt sie. Abfragen und Abstimmungen zählt nur der Code.
- Wer gefragt ist, wird beim Start gespeichert. Spätere Änderungen im Team ändern diese Zahl nicht.
- In Abfragen und anonymen Runden bekommen alle Gefragten dieselben Fragen. Beteiligung und Antworten werden zusätzlich je Frage gezählt. Verschiedene Personen je Frage gibt es nur im Austausch mit Namen.
- In Runden mit Namen ist nach dem Schließen sichtbar, wer was geantwortet oder wie abgestimmt hat. Eine Liste der Personen, die nicht mitgemacht haben, gibt es nicht. In kleinen Teams lässt sie sich trotzdem erschließen.
- Abteilungen gehören nicht zu diesem Schritt. Falls sie später kommen, dürfen sie in anonymen Runden keine kleinen Gruppen sichtbar machen.

### Abstimmung

- Stimmberechtigt ist das ganze Team mit der startenden Person, ohne Gäste. Jede Person hat eine Stimme und kann sie bis zum Schließen ändern.
- Vor dem Start stehen Vorschlag, Mehrheitsregel, Mindestbeteiligung und Sichtbarkeit der Namen fest. Danach lassen sie sich nicht mehr ändern. Vorschlag für die Mindestbeteiligung: 50 %.
- Enthaltungen zählen zur Beteiligung, aber nicht zur Mehrheit.

| Regel | Angenommen, wenn die Mindestbeteiligung erreicht ist und |
| --- | --- |
| einfache Mehrheit | es mehr Ja- als Nein-Stimmen gibt |
| zwei Drittel | mindestens zwei Drittel der Ja- und Nein-Stimmen Ja sind und es mindestens ein Ja gibt |
| einstimmig | es mindestens ein Ja und kein Nein gibt |

Bei Gleichstand ist der Vorschlag nicht angenommen. In anonymen Abstimmungen gilt zusätzlich die Schwelle von 5 Teilnehmenden.

### So kam der Beschluss zustande

Jeder Beschluss zeigt seinen Weg:

1. **Per Abstimmung:** Das Team entscheidet. Die startende Person oder die Teamleitung ergänzt nur die Begründung und hält den Beschluss fest. Der Text bleibt wie abgestimmt. Wird der Vorschlag nicht angenommen, entsteht daraus kein Beschluss. AsyncMeet entscheidet nichts.
2. **Nach Austausch oder Abfrage:** Die startende Person oder die Teamleitung entscheidet. Sichtbar sind ihr Name und die Grundlage. Das gilt nicht als Abstimmung des Teams.

Gespeichert und angezeigt werden:

- immer: Weg, Beteiligung, Begründung, wer den Beschluss wann festgehalten hat, und vorherige Schritte
- bei Abstimmungen zusätzlich: Ja, Nein, Enthaltungen, Mehrheitsregel, Mindestbeteiligung und Ergebnis

Beispiel: „Abstimmung, anonym. 8 von 10 haben mitgemacht, 6 Ja, 1 Nein, 1 Enthaltung. Zwei Drittel nötig, 6 von 7 Ja- und Nein-Stimmen (86 %) sind Ja. Angenommen.“

Diese Angaben bleiben unverändert, auch wenn sich das Team ändert. Verlinkte Schritte und der Wissensspeicher zeigen nur, was man im Original sehen darf. Ein Beschluss darf keine Inhalte gezielter Fragen für andere sichtbar machen.

### Anonyme Runden

Anonym heißt: In der App sieht niemand, wer was geantwortet hat, auch nicht die Leitung oder die startende Person. Die Datenbank setzt das durch, nicht die Oberfläche.

- „Anonym“ oder „Mit Namen“ steht vor dem Start fest und ist beim Antworten deutlich sichtbar.
- **Voreinstellung:** Austausch und Abfrage mit Namen, Abstimmung anonym. Bei weniger als 5 Stimmberechtigten geht eine Abstimmung nur mit Namen, das steht vor dem Start dabei.
- **Schwelle:** Anonym geht ab 5 Gefragten, in Abstimmungen ab 5 Stimmberechtigten. Inhalte erscheinen ab 5 Teilnehmenden und nur für Fragen mit mindestens 5 Antworten. Sonst bleiben sie verborgen: Es gibt keine Auswertung, keinen Eintrag im Wissensspeicher und keinen Beschluss aus diesen Inhalten.
- **Keine Profile:** Es gibt keine „Antworten je Person“, kein Pseudonym über mehrere Fragen, keine Zeitpunkte und keine Reihenfolge nach Eingang. Auch Rückfragen sind anonym.
- **Belegbar:** Aussagen verweisen auf anonyme Antworten. Quell-IDs gelten nur innerhalb einer Frage. Einzelstimmen bleiben sichtbar.
- **Zuordnung:** Solange die Runde offen ist, speichert ein geschützter Bereich, welche Antwort zu wem gehört. So gibt es keine doppelten Antworten, und die eigene bleibt änderbar. Beim Schließen wird die Zuordnung gelöscht, auch in Transkriptions-Jobs und Audiopfaden.
- **Grenzen:** Schreibstil oder Details können jemanden verraten. Ein einstimmiges Ergebnis mit voller Beteiligung zeigt, wie alle abgestimmt haben. Ein Hinweis vor dem Absenden sagt das. CoFuture verspricht keine absolute Anonymität.

### Wissensspeicher

Ins Wissen kommen nur Ergebnisse geschlossener Runden, nie einzelne Antworten oder Stimmen. Das gilt auch für Runden mit Namen. Suche und Frage mit Belegen aus ADR 013 bleiben, dazu kommen neue Arten von Einträgen.

| Form | Eintrag im Wissensspeicher |
| --- | --- |
| **Frage** | keiner, die Antworten sind nur für die Beteiligten |
| **Austausch** | wie in ADR 013: Zusammenfassungen und Themengruppen |
| **Abfrage** | neu: Ergebnis je Frage mit Auswahl, Zahl der Antworten und Beteiligung |
| **Abstimmung** | neu: Vorschlag, Beteiligung, Stimmen, Mehrheitsregel, Mindestbeteiligung und Ergebnis, auch wenn der Vorschlag nicht angenommen wurde |
| **Beschluss** | wie in ADR 013 mit Begründung, neu: wie er zustande kam |

- **Keine leeren Ergebnisse:** Fragen ohne Antworten und Abstimmungen ohne Stimmen ergeben keinen Eintrag.
- **Kommentare:** Freiwillige Kommentare in Abfragen und Begründungen zu einer Stimme kommen nicht in den Wissensspeicher. Die Begründung des Beschlusses bleibt enthalten.
- **Getrennte Einträge:** Abstimmung und Beschluss sind eigene, verlinkte Einträge. Das Ergebnis einer Abstimmung steht schon vor dem Beschluss im Wissen und gilt nicht selbst als Beschluss.
- **Zahlen:** Der Code berechnet sie, gespeichert werden sie als feste Werte. In einer KI-Antwort gleicht der Code Zahlen und Ergebnis mit der zitierten Quelle ab. Aussagen mit Abweichungen werden verworfen. Die Frage „Wie wurde das beschlossen?“ lässt sich so mit Belegen beantworten.
- **Anonyme Runden:** Die Datenbank prüft die Schwelle für Runde und Frage, **bevor** sie einen Eintrag anlegt. Ohne Eintrag gibt es auch keinen Suchindex, keinen Vektor und keine Daten für die KI-Antwort. Verstecken in der Oberfläche reicht nicht. Einträge enthalten weder Namen von Teilnehmenden noch eine Zuordnung zu Personen. Personenbezogene Details in Zusammenfassungen werden vor dem Speichern entfernt. Einzelstimmen bleiben als Aussage erhalten. Das Restrisiko steht im Hinweis zur Anonymität.
- **Rechte:** Jeder Eintrag hat genau die Sichtbarkeit seines Originals. Das gilt für Stichwortsuche, Suche nach Bedeutung, KI-Antworten und Links zu vorherigen Schritten. Verborgene Schritte zeigen weder Titel noch Zahlen.
- **Bestehende Einträge:** Sie bleiben erhalten, außer die Prüfung der Zugriffsrechte zeigt, dass ein Eintrag korrigiert werden muss. Alte Beschlüsse bekommen keine nachträglich geschätzten Zahlen. Fehlt der Weg, steht dort „nicht erfasst“.

### Gestaltungsprinzipien

Namen als Voreinstellung in Austausch und Abfrage bleiben eine Ausnahme von „Pseudonym als Standard“, wie in ADR 012. Gemeint ist der Anzeigename, den jede Person selbst wählt. Klarnamen gibt es nur mit Zustimmung. Die Ausnahme von „Gleiche Sicht für alle“ gilt weiter für gezielte Fragen im Austausch, Rückfragen und die neue Form Frage. Alle anderen Prinzipien gelten unverändert.

## Folgen

Vor der Umsetzung:

- Die bestehenden Zugriffsrechte für Antworten, Auswertungen, Titel, Beschlüsse und Einträge im Wissensspeicher sind geprüft und bei Bedarf korrigiert, mit Integrationstests. **Vorher gibt es keine anonymen Runden.**
- Zugriffe, Backups, Protokolle und laufende Transkriptions-Jobs sind geklärt. Davon hängt ab, was der Hinweis zur Anonymität versprechen darf.
- Integrationstests für den Wissensspeicher sind geplant: gleiche Rechte wie im Original, beide 5er-Schwellen vor dem Speichern, keine Einträge aus Fragen und keine Namen von Teilnehmenden in Einträgen aus anonymen Runden. Dazu kommen Tests für den Abgleich der Zahlen in KI-Antworten.
- Es ist geklärt, wie personenbezogene Details in anonymen Zusammenfassungen zuverlässig erkannt und entfernt werden. Gelingt das bei einer Zusammenfassung nicht sicher, wird sie nicht im Wissensspeicher gespeichert.
- Datenmodell, API und Aufteilung in kleine PRs sind festgelegt. Bestehende Runden bleiben ein Austausch mit Namen. Fehlende historische Zahlen zur Beteiligung werden nicht nachträglich erfunden.

### Umsetzung 10a

- **Datenmodell:** `rounds.form` ist die Form. `round_question_asked` und `asked_count` halten beim Start fest, wer gefragt ist. Wer später ins Team kommt, sieht Fragen ans ganze Team, antwortet aber nicht mehr mit. `freeze_round_result()` speichert die Zahlen beim Schließen. Sie bleiben auch erhalten, wenn ein Konto gelöscht wird.
- **Schreiben nur über Funktionen:** `create_round()` startet jede Form, `save_answers()` prüft jede Auswahl. Schließen und Speichern können sich nicht überholen, weil beide dieselbe Zeile sperren.
- **Abstimmung:** Das Ergebnis berechnet die Datenbank mit `vote_is_accepted()`. `voteOutcome()` in `lib/rounds/forms.ts` nutzt dieselben Regeln, um es zu erklären. `decide_round()` übernimmt den abgestimmten Text und lehnt nicht angenommene Vorschläge ab.
- **Frage:** Sie hat genau einen Text und keine Frist. Sie endet, wenn die fragende Person sie als geklärt markiert.
- **Vorläufig mit Namen:** Solange 10b fehlte, liefen auch Abstimmungen mit Namen. Seit 10b gelten die Voreinstellungen oben.
- **Zugriffsrechte:** Die Migration `round_access` schützt Volltexte, KI-Rohdaten und Titel gezielter Fragen. Beschlusstexte schützt der folgende Nachtrag.

### Umsetzung 10b

Freigabe der Abweichung durch Luca am 01.12.2026: 10b ist umgesetzt, **bevor** die unter „Voraussetzungen“ verlangte Prüfung aller Zugriffsrechte, Backups, Protokolle und Transkriptions-Jobs abgeschlossen ist. Die Prüfung bleibt offen und steht in der [Roadmap](../roadmap.md#10b-anonyme-runden). Bis dahin verspricht der Hinweis keine absolute Anonymität.

- **Datenmodell:** `rounds.is_anonymous` steht beim Start fest, `guard_round_update()` verhindert spätere Änderungen. Die alte Spalte `rounds.anonymous` bleibt unbenutzt. `decisions.is_anonymous` hält fest, ob der Weg anonym war (leer bei älteren Beschlüssen).
- **Start:** `create_round(…, p_anonymous)`. Ohne Angabe ist eine Abstimmung ab 5 Stimmberechtigten anonym, alles andere mit Namen. Fehler: `too_few_for_anonymous` (unter 5 Gefragte), `anonymous_same_people` (nicht alle bekommen dieselben Fragen), `anonymous_not_allowed` (Form Frage). `anonymity_threshold()` liefert die 5.
- **Zuordnung:** Solange die Runde offen ist, bleibt sie in `responses` (RLS: nur die eigene). Beim Schließen rechnet `freeze_round_result()` die Zahlen, danach verschiebt `anonymize_round()` die Antworten nach `anonymous_answers`: ohne Autor, ohne Zeitpunkt, mit zufälliger Kennung `A01`, `A02` … je Frage. `responses` und Transkriptions-Jobs der Runde werden gelöscht. Audiodateien, die noch auf eine Transkription warten, löscht die tägliche Bereinigung nach höchstens 24 Stunden.
- **Lesen:** `anonymous_answers` hat keine Policy. Nur `anonymous_round_answers()` liefert Antworten, und nur für geschlossene Runden mit mindestens 5 Teilnehmenden, für Fragen mit mindestens 5 Antworten und mit Zugriff auf die Frage. Unter der Schwelle setzt `freeze_round_result()` die Zählung der Auswahl auf leer, eine Abstimmung gilt als nicht angenommen.
- **Auswertung und Wissensspeicher:** `enqueue_analysis()` startet die Zusammenfassung eines anonymen Austauschs erst ab 5 Teilnehmenden. Der Job liest nur Fragen mit mindestens 5 Antworten. Einträge im Wissensspeicher entstehen wie bisher aus der Zusammenfassung, also nur oberhalb der Schwellen. Das Entfernen personenbezogener Details aus Zusammenfassungen folgt mit 10c.
- **Beschluss:** `decide_round()` lehnt anonyme Runden unter 5 Teilnehmenden ab (`below_threshold`).
- **Rückfragen:** `round_clarifications_public` zeigt der startenden Person bei anonymen Runden keinen Namen und nur den Tag.
- **Oberfläche:** Auswahl „Mit Namen“ oder „Anonym“ beim Start, Hinweis über den Antwortfeldern, „Anonym“ oder „Mit Namen“ in Listen. Statt „Antworten je Person“ zeigt ein anonymer Austausch „Antworten je Frage“ in zufälliger Reihenfolge.

### Nachtrag: Beschlüsse bei gezielten Fragen (Freigabe durch Constantin, 30.11.2026)

Beschluss und Begründung sind freier Text. Die Datenbank kann nicht erkennen, aus welcher Frage ein Satz stammt. Deshalb gilt:

- **Lesen:** Einen Beschluss sieht nur, wer alle Fragen der Runde sieht. `can_see_decision()` gilt für Tabelle, Realtime, Wissensspeicher (auch KI-Antworten) und Lesebestätigung. Gezählt werden nur Personen, die ihn sehen dürfen. Benachrichtigungen folgen derselben Regel. Wer den Beschluss nicht sieht, bekommt auf der Rundenseite einen neutralen Hinweis. Daraus lässt sich schließen, dass es verborgene Fragen gibt, aber nicht, was darin steht.
- **Beschließen:** Auch Beschluss, Vorschlag und Diktat brauchen Zugriff auf alle Fragen. Sonst könnte eine Teamleitung einen Beschluss schreiben, den sie danach nicht lesen kann. Ist das Konto der startenden Person gelöscht und sieht keine Teamleitung alle Fragen, ist kein Beschluss möglich.
- **Beschluss ans Team:** Er braucht einen neuen Schritt mit Fragen an alle. Der Text wird dort bewusst neu geschrieben und nicht übernommen. Dass jemand Vertrauliches von Hand einträgt, kann die Datenbank nicht verhindern.
- **Gelöschte Konten:** `round_questions.targeted` merkt sich, dass eine Frage gezielt ist. Vorher galt sie als Frage an alle, sobald die Konten aller Zielpersonen gelöscht waren. Waren sie schon vor der Migration gelöscht, lässt sich das nur bei der Form Frage wiederherstellen.
- **Bestehende Beschlüsse** folgen sofort derselben Regel. Runden, deren Fragen alle an das ganze Team gehen, ändern sich nicht.

Verworfen: Beschlüsse an ausgewählte Fragen zu binden (schützt freien Text nicht), Texte je Person zu kürzen und vertrauliche Stellen per KI zu suchen (beides nicht verlässlich).

„Gleiche Sicht für alle“ gilt weiter unter allen, die den Beschluss sehen dürfen: Die Rolle ändert daran nichts. Die Ausnahme für gezielte Fragen umfasst jetzt auch den Beschluss.

Der Arbeitsstand steht in der [Roadmap](../roadmap.md#10-formen-anonyme-runden-und-nachvollziehbare-beschlüsse).
