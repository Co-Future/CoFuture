import { describe, expect, it } from "vitest";
import { emlToText, limitThread, looksLikeEml, pseudonymize, restoreNames, splitThread } from "@/lib/email/parse";

// Invented thread, no real people.
const outlook = `Hallo Frau Berger,

danke für die schnelle Rückmeldung. Können Sie mir bis Freitag, 11.12.2026, ein Angebot schicken?
Rufen Sie mich gern an: 0531 1234567.

Viele Grüße
Jonas Keller

Von: Lea Berger <lea.berger@beispiel-gmbh.de>
Gesendet: Montag, 30. November 2026 10:12
An: Jonas Keller <j.keller@kunde-ag.de>
Betreff: AW: Wartungsvertrag

Hallo Herr Keller,

gern verlängern wir den Vertrag. Brauchen Sie weiterhin den Notdienst am Wochenende?
Kontakt in der Buchhaltung: buchhaltung@beispiel-gmbh.de

Beste Grüße
Lea Berger`;

describe("splitThread", () => {
  it("splits an Outlook thread into messages, newest first, with sender and date", () => {
    const messages = splitThread(outlook);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({ id: "M1", from: null });
    expect(messages[1].to).toEqual(["Jonas Keller <j.keller@kunde-ag.de>"]);
    expect(messages[0].body).toContain("bis Freitag, 11.12.2026");
    expect(messages[1]).toMatchObject({ id: "M2", from: "Lea Berger <lea.berger@beispiel-gmbh.de>", date: "Montag, 30. November 2026 10:12" });
    expect(messages[1].body.startsWith("Hallo Herr Keller")).toBe(true);
  });

  it("understands 'Am … schrieb …:' and removes quote markers", () => {
    const messages = splitThread("Passt, danke.\n\nAm 30.11.2026 um 10:12 schrieb Lea Berger <lea@beispiel.de>:\n> Termin ist am Dienstag.\n> Gruß Lea");
    expect(messages.map((m) => m.from)).toEqual([null, "Lea Berger <lea@beispiel.de>"]);
    expect(messages[1].body).toBe("Termin ist am Dienstag.\nGruß Lea");
  });

  it("keeps the newest messages when a thread is too long", () => {
    const long = [{ id: "M1", from: null, date: null, body: "a".repeat(900) }, { id: "M2", from: null, date: null, body: "b".repeat(900) }];
    expect(limitThread(long, 1000).map((m) => m.id)).toEqual(["M1"]);
  });
});

describe("eml", () => {
  const eml = [
    "From: =?UTF-8?Q?J=C3=B6rg_M=C3=BCller?= <joerg@beispiel.de>",
    "Date: Tue, 1 Dec 2026 09:00:00 +0100",
    "Subject: Lieferung",
    "MIME-Version: 1.0",
    'Content-Type: multipart/alternative; boundary="xyz"',
    "",
    "--xyz",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: quoted-printable",
    "",
    "Die Lieferung kommt sp=C3=A4ter.",
    "--xyz",
    "Content-Type: text/html",
    "",
    "<p>Die Lieferung kommt später.</p>",
    "--xyz--",
  ].join("\r\n");

  it("detects an .eml and reads the plain-text part with decoded headers", () => {
    expect(looksLikeEml(eml)).toBe(true);
    expect(looksLikeEml(outlook)).toBe(false);
    const text = emlToText(eml);
    expect(text).toContain("Von: Jörg Müller <joerg@beispiel.de>");
    expect(text).toContain("Die Lieferung kommt später.");
    expect(splitThread(eml)[0]).toMatchObject({ from: "Jörg Müller <joerg@beispiel.de>" });
  });
});

describe("pseudonymize", () => {
  it("replaces senders, names in the text, other addresses and phone numbers", () => {
    const { messages, people } = pseudonymize(splitThread(outlook));
    const all = messages.map((m) => `${m.from ?? ""} ${m.body}`).join("\n");
    expect(all).not.toMatch(/Berger|Keller|Jonas|Lea\b|@|1234567/);
    expect(people).toEqual({ "Person A": "Lea Berger", "Person B": "Jonas Keller" });
    expect(messages[1].from).toBe("Person A");
    expect(messages[1].body).toContain("Kontakt in der Buchhaltung: [E-Mail]");
    expect(messages[0].body).toContain("[Telefon]");
    expect(messages[0].body).toContain("11.12.2026"); // dates stay
  });

  it("puts names back into what the model wrote", () => {
    expect(restoreNames("Person A fragt nach dem Notdienst, Person B antwortet.", { "Person A": "Lea Berger", "Person B": "Jonas Keller" })).toBe(
      "Lea Berger fragt nach dem Notdienst, Jonas Keller antwortet.",
    );
  });
});

describe("restoreNames with salutation", () => {
  it("uses the last name after Herr or Frau", () => {
    expect(restoreNames("Hallo Herr Person B, danke an Frau Person A und Person A.", { "Person A": "Lea Berger", "Person B": "Jonas Keller" })).toBe(
      "Hallo Herr Keller, danke an Frau Berger und Lea Berger.",
    );
  });
});
