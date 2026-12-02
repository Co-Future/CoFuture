import { serverEnv } from "@/lib/env";
import { SttError } from "./index";

/** One passage of a meeting transcript. start in seconds from the beginning of the recording. */
export type Segment = { id: string; start: number; text: string };

const TIMEOUT_MS = 240_000;
const GROQ_MODEL = "whisper-large-v3-turbo";
const GEMINI_MODEL = "gemini-3.5-flash";

/** Joins Whisper's short segments into passages of about 30 seconds, so sources stay readable. */
export function mergeSegments(raw: { start: number; text: string }[], targetSeconds = 30): Segment[] {
  const out: Segment[] = [];
  let current: { start: number; parts: string[] } | null = null;
  for (const s of raw) {
    const text = s.text.trim();
    if (!text) continue;
    if (!current || s.start - current.start >= targetSeconds) {
      if (current) out.push({ id: `S${out.length + 1}`, start: Math.round(current.start), text: current.parts.join(" ") });
      current = { start: s.start, parts: [] };
    }
    current.parts.push(text);
  }
  if (current) out.push({ id: `S${out.length + 1}`, start: Math.round(current.start), text: current.parts.join(" ") });
  return out;
}

/**
 * Meeting transcript with timestamps: Groq Whisper (verbose_json, segments) first, Gemini as fallback
 * (one passage without timestamps). Max. 25 MB, the limit of the bucket and of Groq.
 */
export async function transcribeMeeting(audio: Blob, mime: string, language = "de"): Promise<{ segments: Segment[]; provider: string; model: string; duration: number | null }> {
  const env = serverEnv();
  let lastError: unknown = new SttError("No speech-to-text provider configured.", false);
  if (env.GROQ_API_KEY) {
    try {
      const form = new FormData();
      form.append("file", audio, `meeting.${mime.split("/")[1]?.split(";")[0] ?? "webm"}`);
      form.append("model", GROQ_MODEL);
      form.append("language", language);
      form.append("response_format", "verbose_json");
      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { authorization: `Bearer ${env.GROQ_API_KEY}` },
        body: form,
      });
      if (!res.ok) throw new SttError(`groq ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status === 429 || res.status >= 500);
      const body = (await res.json()) as { duration?: number; text?: string; segments?: { start: number; text: string }[] };
      const segments = mergeSegments(body.segments?.length ? body.segments : [{ start: 0, text: body.text ?? "" }]);
      return { segments, provider: "groq", model: GROQ_MODEL, duration: body.duration ? Math.round(body.duration) : null };
    } catch (error) {
      lastError = error;
      if (error instanceof SttError && !error.retriable) throw error;
    }
  }
  if (env.GEMINI_API_KEY) {
    const data = Buffer.from(await audio.arrayBuffer()).toString("base64");
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: "POST",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: mime.split(";")[0], data } }, { text: "Transkribiere diese Besprechung wörtlich in der gesprochenen Sprache. Gib nur den Text aus." }] }],
        generationConfig: { temperature: 0 },
      }),
    });
    if (!res.ok) throw new SttError(`gemini ${res.status}`, res.status === 429 || res.status >= 500);
    const body = await res.json();
    const text = ((body.candidates?.[0]?.content?.parts ?? []) as { text?: string }[]).map((p) => p.text ?? "").join("");
    return { segments: mergeSegments([{ start: 0, text }]), provider: "gemini", model: GEMINI_MODEL, duration: null };
  }
  throw lastError;
}
