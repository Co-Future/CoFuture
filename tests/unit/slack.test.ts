import { describe, expect, it } from "vitest";
import { finalizeChatFindings } from "@/lib/ai/chat-findings";
import { cleanSlackText, parseSlackPayload, signSlackBody, verifySlackSignature } from "@/lib/integrations/slack";
import { parseSlackChannelLink } from "@/lib/validation/chat";

const secret = "test-signing-secret-0123456789";

describe("verifySlackSignature", () => {
  const body = '{"type":"event_callback"}';
  const now = 1_800_000_000_000;
  const ts = String(now / 1000);

  it("accepts a correct signature", () => {
    expect(verifySlackSignature({ rawBody: body, timestamp: ts, signature: signSlackBody(body, secret, Number(ts)), secret, now })).toBe(true);
  });
  it("rejects a changed body, a wrong secret and old timestamps", () => {
    const sig = signSlackBody(body, secret, Number(ts));
    expect(verifySlackSignature({ rawBody: body + " ", timestamp: ts, signature: sig, secret, now })).toBe(false);
    expect(verifySlackSignature({ rawBody: body, timestamp: ts, signature: sig, secret: secret + "x", now })).toBe(false);
    expect(verifySlackSignature({ rawBody: body, timestamp: ts, signature: sig, secret, now: now + 6 * 60_000 })).toBe(false);
    expect(verifySlackSignature({ rawBody: body, timestamp: null, signature: sig, secret, now })).toBe(false);
  });
});

describe("parseSlackPayload", () => {
  const callback = (event: object) => ({ type: "event_callback", team_id: "T0123ABCD", event });

  it("answers the URL check", () => {
    expect(parseSlackPayload({ type: "url_verification", challenge: "abc" })).toEqual({ kind: "challenge", challenge: "abc" });
  });
  it("takes plain messages from people", () => {
    const r = parseSlackPayload(callback({ type: "message", channel: "C0456EFGH", user: "U1", text: "Wir nehmen Variante B.", ts: "1764633600.000100" }));
    expect(r).toMatchObject({ kind: "message", message: { workspaceId: "T0123ABCD", channelId: "C0456EFGH", text: "Wir nehmen Variante B." } });
  });
  it("ignores bots, edits and joins", () => {
    expect(parseSlackPayload(callback({ type: "message", channel: "C1", bot_id: "B1", text: "x", ts: "1.2" })).kind).toBe("ignored");
    expect(parseSlackPayload(callback({ type: "message", channel: "C1", user: "U1", subtype: "message_changed", ts: "1.2" })).kind).toBe("ignored");
    expect(parseSlackPayload(callback({ type: "message", channel: "C1", user: "U1", subtype: "channel_join", text: "x", ts: "1.2" })).kind).toBe("ignored");
    expect(parseSlackPayload(callback({ type: "reaction_added" })).kind).toBe("ignored");
  });
});

describe("cleanSlackText", () => {
  it("removes mentions, addresses and phone numbers", () => {
    expect(cleanSlackText("<@U123|lars> schick das an max@firma.de oder ruf 0531 1234567 an, siehe <https://x.de|Plan>")).toBe(
      "@jemand schick das an [E-Mail] oder ruf [Telefon] an, siehe Plan",
    );
  });
});

describe("parseSlackChannelLink", () => {
  it("reads both ids from the channel link", () => {
    expect(parseSlackChannelLink("https://app.slack.com/client/T0123ABCD/C0456EFGH")).toEqual({ workspaceId: "T0123ABCD", channelId: "C0456EFGH" });
    expect(parseSlackChannelLink("irgendwas")).toBeNull();
  });
});

describe("finalizeChatFindings", () => {
  const messages = [
    { id: "N1", author: "Person 1", text: "Wir nehmen Variante B für das Release." },
    { id: "N2", author: "Person 2", text: "Ich übernehme die Testplanung bis Freitag." },
  ];
  it("keeps only sourced points and checks literal quotes and owners", () => {
    const out = finalizeChatFindings(
      {
        items: [
          { kind: "decision", text: "Variante B wird genommen (N1).", owner: "", due: "", quote: "Wir nehmen Variante B", message_ids: ["n1"] },
          { kind: "task", text: "Testplanung", owner: "Person 2", due: "Freitag", quote: "erfunden und nicht da", message_ids: ["2"] },
          { kind: "task", text: "Doku schreiben", owner: "Lars", due: "", quote: "", message_ids: ["N9"] },
          { kind: "rumor", text: "Klatsch", owner: "", due: "", quote: "", message_ids: ["N1"] },
        ],
      },
      messages,
    );
    expect(out).toEqual([
      { kind: "decision", text: "Variante B wird genommen.", owner: null, due: null, literal: true, messageIds: ["N1"] },
      { kind: "task", text: "Testplanung", owner: "Person 2", due: "Freitag", literal: false, messageIds: ["N2"] },
    ]);
  });
});
