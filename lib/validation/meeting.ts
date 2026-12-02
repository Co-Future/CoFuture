import { z } from "zod";
import { VOICE_MIME_TYPES } from "@/lib/validation/voice";

export const meetingSchema = z.object({
  title: z.string().trim().min(1, "Gib der Besprechung einen Titel.").max(200, "Der Titel darf höchstens 200 Zeichen haben."),
  scheduledAt: z.iso.datetime({ offset: true, message: "Der Termin ist ungültig." }).nullable().optional(),
});

export const agendaItemSchema = z.object({
  body: z.string().trim().min(1, "Schreib einen Punkt.").max(300, "Ein Punkt darf höchstens 300 Zeichen haben."),
});

export const meetingRecordingSchema = z.object({
  path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webm|ogg|mp4|mpeg|wav)$/, "Ungültiger Dateipfad."),
  mime: z.enum(VOICE_MIME_TYPES, "Dieses Audioformat wird nicht unterstützt."),
});

/** Bucket and Groq both accept 25 MB; about 90 minutes of browser recording at low bitrate. */
export const MAX_MEETING_BYTES = 25 * 1024 * 1024;
export const MAX_MEETING_RECORDING_MS = 90 * 60_000;
