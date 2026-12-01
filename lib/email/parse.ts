// E-mail threads for the summary (roadmap "E-Mail-Zusammenfassung"): read pasted text or an .eml file,
// split it into messages, and replace people with pseudonyms before anything goes to the model.
// No AI here, so everything is unit-testable.

export type EmailMessage = {
  /** M1 is the newest message, as in a mail client. */
  id: string;
  /** Display name or address of the sender, as it appears in the thread. Null if unknown. */
  from: string | null;
  /** Recipients from An/To/Cc lines, as written. Only used to find names to replace. */
  to?: string[];
  date: string | null;
  body: string;
};

export type Pseudonymized = {
  messages: EmailMessage[];
  /** "Person A" → original name, to put names back into what the model wrote. */
  people: Record<string, string>;
};

/** Longer threads are cut: the newest messages stay. */
export const MAX_EMAIL_CHARS = 30_000;

// ---------------------------------------------------------------------------
// .eml (MIME): just enough to get the text out
// ---------------------------------------------------------------------------

function decodeQuotedPrintable(text: string): string {
  const bytes = text
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  return utf8(bytes);
}

/** Interprets a string of byte values (0–255) as UTF-8; leaves it as is if it is not valid UTF-8. */
function utf8(binary: string): string {
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0) & 0xff);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return binary;
  }
}

function decodeBody(body: string, encoding: string | undefined): string {
  const enc = (encoding ?? "").toLowerCase();
  if (enc === "quoted-printable") return decodeQuotedPrintable(body);
  if (enc === "base64") return utf8(atob(body.replace(/\s+/g, "")));
  return body;
}

/** RFC 2047 words like =?UTF-8?Q?M=C3=BCller?= or =?utf-8?B?...?= in headers. */
function decodeHeader(value: string): string {
  return value.replace(/=\?([^?]+)\?([QB])\?([^?]*)\?=/gi, (_, _charset: string, kind: string, text: string) =>
    kind.toUpperCase() === "B" ? utf8(atob(text)) : decodeQuotedPrintable(text.replace(/_/g, " ")),
  );
}

function splitHeaders(raw: string): { headers: Record<string, string>; body: string } {
  const normalized = raw.replace(/\r\n/g, "\n");
  const end = normalized.indexOf("\n\n");
  const head = end === -1 ? normalized : normalized.slice(0, end);
  const body = end === -1 ? "" : normalized.slice(end + 2);
  const headers: Record<string, string> = {};
  let last = "";
  for (const line of head.split("\n")) {
    if (/^\s/.test(line) && last) headers[last] += " " + line.trim();
    else {
      const i = line.indexOf(":");
      if (i > 0) {
        last = line.slice(0, i).trim().toLowerCase();
        headers[last] = line.slice(i + 1).trim();
      }
    }
  }
  return { headers, body };
}

/** True if the text starts with mail headers, i.e. it is an .eml file rather than a pasted thread. */
export function looksLikeEml(text: string): boolean {
  const head = text.slice(0, 2000);
  return /^(received|return-path|mime-version|message-id|from|date|subject|delivered-to):/im.test(head) && /^mime-version:/im.test(head);
}

/** Text of an .eml: the first text/plain part (or the stripped HTML part), with From and Date of the mail on top. */
export function emlToText(raw: string): string {
  const { headers, body } = splitHeaders(raw);
  const text = mimeText(headers, body) ?? body;
  const top = [
    headers.from ? `Von: ${decodeHeader(headers.from)}` : null,
    headers.to ? `An: ${decodeHeader(headers.to)}` : null,
    headers.date ? `Gesendet: ${headers.date}` : null,
    headers.subject ? `Betreff: ${decodeHeader(headers.subject)}` : null,
  ].filter(Boolean);
  return `${top.join("\n")}\n\n${text.trim()}`;
}

function mimeText(headers: Record<string, string>, body: string): string | null {
  const type = headers["content-type"] ?? "text/plain";
  const boundary = /boundary="?([^";]+)"?/i.exec(type)?.[1];
  if (boundary && /^multipart\//i.test(type)) {
    const parts = body.split(`--${boundary}`).slice(1).filter((p) => !p.startsWith("--"));
    let html: string | null = null;
    for (const part of parts) {
      const { headers: h, body: b } = splitHeaders(part.replace(/^\r?\n/, ""));
      const t = h["content-type"] ?? "text/plain";
      if (/^multipart\//i.test(t)) {
        const inner = mimeText(h, b);
        if (inner) return inner;
      } else if (/^text\/plain/i.test(t)) return decodeBody(b, h["content-transfer-encoding"]);
      else if (/^text\/html/i.test(t) && html === null) html = htmlToText(decodeBody(b, h["content-transfer-encoding"]));
    }
    return html;
  }
  const decoded = decodeBody(body, headers["content-transfer-encoding"]);
  return /^text\/html/i.test(type) ? htmlToText(decoded) : decoded;
}

function htmlToText(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n");
}

// ---------------------------------------------------------------------------
// Splitting a thread into messages
// ---------------------------------------------------------------------------

const HEADER_START = /^(?:von|from):\s*(.+)$/i;
const DATE_LINE = /^(?:gesendet|datum|date|sent):\s*(.+)$/i;
const HEADER_LINE = /^(?:an|to|cc|bcc|betreff|subject|gesendet|datum|date|sent):/i;
const RECIPIENTS = /^(?:an|to|cc):\s*(.+)$/i;

/** "A <a@x.de>; B <b@y.de>, c@z.de" → ["A <a@x.de>", "B <b@y.de>", "c@z.de"]. */
function splitRecipients(value: string): string[] {
  const found = value.match(/[^,;<>]*<[^>]+>|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [];
  return found.map((r) => r.trim()).filter(Boolean);
}
const WROTE = /^(?:am|on)\s+(.+?)\s+(?:schrieb|wrote)\s+(.+?):\s*$/i;
const ORIGINAL = /^-{2,}\s*(?:original message|ursprüngliche nachricht|weitergeleitete nachricht|forwarded message)\s*-{2,}$/i;

/** Splits a pasted thread or .eml into messages, newest first. Quote markers ("> ") are removed. */
export function splitThread(input: string): EmailMessage[] {
  const text = (looksLikeEml(input) ? emlToText(input) : input).replace(/\r\n/g, "\n");
  const lines = text.split("\n").map((l) => l.replace(/^(?:>\s?)+/, ""));
  type Draft = { from: string | null; to: string[]; date: string | null; lines: string[] };
  const fresh = (from: string | null = null, date: string | null = null): Draft => ({ from, to: [], date, lines: [] });
  const drafts: Draft[] = [fresh()];
  const current = () => drafts.at(-1)!;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const wrote = WROTE.exec(line);
    if (ORIGINAL.test(line)) {
      drafts.push(fresh());
      continue;
    }
    if (wrote) {
      drafts.push(fresh(wrote[2].trim(), wrote[1].trim()));
      continue;
    }
    const from = HEADER_START.exec(line);
    if (from) {
      // A header block opens a new message unless the current one is still empty (headers of the newest mail).
      if (current().lines.some((l) => l.trim()) || current().from) drafts.push(fresh());
      current().from = from[1].trim();
      continue;
    }
    const date = DATE_LINE.exec(line);
    if (date && current().from && !current().lines.some((l) => l.trim())) {
      current().date = date[1].trim();
      continue;
    }
    if (HEADER_LINE.test(line) && current().from && !current().lines.some((l) => l.trim())) {
      const recipients = RECIPIENTS.exec(line);
      if (recipients) current().to.push(...splitRecipients(recipients[1]));
      continue;
    }
    current().lines.push(lines[i]);
  }

  return drafts
    .map((d) => ({ ...d, body: d.lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() }))
    .filter((d) => d.body.length > 0)
    .map((d, i) => ({ id: `M${i + 1}`, from: d.from, to: d.to, date: d.date, body: d.body }));
}

/** Keeps the newest messages within the length limit (cuts the oldest one if needed). */
export function limitThread(messages: EmailMessage[], max = MAX_EMAIL_CHARS): EmailMessage[] {
  const kept: EmailMessage[] = [];
  let used = 0;
  for (const m of messages) {
    if (used + m.body.length > max) {
      const room = max - used;
      if (room > 500) kept.push({ ...m, body: `${m.body.slice(0, room)} …` });
      break;
    }
    kept.push(m);
    used += m.body.length;
  }
  return kept;
}

// ---------------------------------------------------------------------------
// Pseudonyms: names, addresses, phone numbers and IBANs never reach the model
// ---------------------------------------------------------------------------

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE = /(?<![\w])(?:\+\d{1,3}[\s/-]?)?(?:\(0\)\s?)?\d{2,5}[\s/-]?\d{3,}(?:[\s-]?\d{2,})*(?![\w])/g;
const IBAN = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/g;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "Max Muster <max@firma.de>" → { name: "Max Muster", address: "max@firma.de" }. */
function parseSender(raw: string): { name: string | null; address: string | null } {
  const address = raw.match(EMAIL)?.[0]?.toLowerCase() ?? null;
  const name = raw
    .replace(EMAIL, "")
    .replace(/[<>"'[\]()]/g, "")
    .replace(/^mailto:/i, "")
    .trim();
  return { name: name.length >= 2 ? name : null, address };
}

/**
 * Replaces every sender (name and address) with "Person A", "Person B" … in the order they appear,
 * also inside the texts (full name, first and last name). Other addresses become [E-Mail], phone
 * numbers [Telefon], IBANs [IBAN]. The mapping stays on the server and puts names back afterwards.
 */
export function pseudonymize(messages: EmailMessage[]): Pseudonymized {
  const labels = new Map<string, string>(); // key (address or name) → label
  const people: Record<string, string> = {};
  const nameParts: [string, string][] = []; // [name or part, label]

  const labelFor = (raw: string | null): string | null => {
    if (!raw) return null;
    const { name, address } = parseSender(raw);
    const key = address ?? name?.toLowerCase();
    if (!key) return null;
    let label = labels.get(key) ?? (name ? labels.get(name.toLowerCase()) : undefined);
    if (!label) {
      label = `Person ${String.fromCharCode(65 + (Object.keys(people).length % 26))}`;
      people[label] = name ?? address!;
    }
    labels.set(key, label);
    if (name) {
      labels.set(name.toLowerCase(), label);
      nameParts.push([name, label]);
      for (const part of name.split(/[\s,]+/)) if (part.length >= 3 && /^\p{Lu}/u.test(part)) nameParts.push([part, label]);
    }
    if (address) labels.set(address, label);
    return label;
  };

  const withLabels = messages.map((m) => ({ ...m, fromLabel: labelFor(m.from) }));
  // Recipients after all senders, so senders keep the first letters.
  for (const m of messages) for (const r of m.to ?? []) labelFor(r);
  // Longest first, so "Max Muster" is replaced before "Max".
  const byLength = [...nameParts].sort((a, b) => b[0].length - a[0].length);

  const clean = (text: string) => {
    let out = text.replace(EMAIL, (a) => labels.get(a.toLowerCase()) ?? "[E-Mail]");
    for (const [part, label] of byLength) out = out.replace(new RegExp(`(?<![\\p{L}])${escape(part)}(?![\\p{L}])`, "gu"), label);
    return out.replace(IBAN, "[IBAN]").replace(PHONE, (m) => (m.replace(/\D/g, "").length >= 7 ? "[Telefon]" : m));
  };

  return {
    messages: withLabels.map((m) => ({ id: m.id, from: m.fromLabel, date: m.date, body: clean(m.body) })),
    people,
  };
}

/**
 * Puts the original names back into a text the model wrote. After "Herr" or "Frau" only the last
 * name: "Hallo Herr Person B" becomes "Hallo Herr Keller", not "Herr Jonas Keller".
 */
export function restoreNames(text: string, people: Record<string, string>): string {
  return Object.entries(people)
    .sort((a, b) => b[0].length - a[0].length)
    .reduce((out, [label, name]) => {
      const last = name.includes("@") ? name : (name.split(/\s+/).at(-1) ?? name);
      return out
        .replace(new RegExp(`\\b(Herrn?|Frau|Hr\\.|Fr\\.)\\s+${label}\\b`, "g"), `$1 ${last}`)
        .replaceAll(label, name);
    }, text);
}
