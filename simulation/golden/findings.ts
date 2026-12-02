// Golden dataset for the extended analysis (roadmap "KI-Pipeline erweitern"). Invented answers only.
// Each case lists what a careful person would extract: kind plus keywords that must appear in the title or details.

export type GoldenCase = {
  name: string;
  question: string;
  responses: { id: string; text: string }[];
  expected: { kind: "process" | "use_case" | "problem" | "requirement"; keywords: string[] }[];
};

export const GOLDEN_FINDINGS: GoldenCase[] = [
  {
    name: "Reklamationen",
    question: "Wie läuft bei euch eine Reklamation ab und was stört euch daran?",
    responses: [
      { id: "A01", text: "Der Kunde ruft an, ich schreibe die Reklamation in eine Excel-Liste und schicke sie per Mail an den Innendienst. Das dauert oft drei Tage." },
      { id: "A02", text: "Im Innendienst prüfen wir die Liste, bestellen Ersatz und rufen den Kunden zurück. Oft fehlt die Auftragsnummer." },
      { id: "A03", text: "Wir brauchen eine Übersicht, wo jede Reklamation gerade steht." },
    ],
    expected: [
      { kind: "process", keywords: ["reklamation"] },
      { kind: "problem", keywords: ["auftragsnummer"] },
      { kind: "requirement", keywords: ["übersicht"] },
    ],
  },
  {
    name: "Urlaubsanträge",
    question: "Was würde euch bei Urlaubsanträgen helfen?",
    responses: [
      { id: "A01", text: "Als Teamleitung will ich auf einen Blick sehen, wer wann im Urlaub ist, damit die Schicht besetzt bleibt." },
      { id: "A02", text: "Die Anträge auf Papier gehen ständig verloren." },
      { id: "A03", text: "Ein Antrag sollte am Handy gehen und automatisch an die Leitung gehen." },
    ],
    expected: [
      { kind: "use_case", keywords: ["urlaub"] },
      { kind: "problem", keywords: ["papier"] },
      { kind: "requirement", keywords: ["handy"] },
    ],
  },
  {
    name: "Onboarding",
    question: "Wie war euer erster Arbeitstag?",
    responses: [
      { id: "A01", text: "Am ersten Tag bekommt man den Laptop von der IT, dann zeigt einem die Teamleitung das Büro, danach Schulung zum Ticketsystem." },
      { id: "A02", text: "Bei mir war der Laptop erst nach einer Woche da, ich konnte nichts machen." },
    ],
    expected: [
      { kind: "process", keywords: ["laptop"] },
      { kind: "problem", keywords: ["laptop"] },
    ],
  },
];
