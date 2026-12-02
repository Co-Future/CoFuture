"use client";

import { Mic, Square, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent } from "react";
import { Button, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { createClient } from "@/lib/db/client";
import { MAX_MEETING_BYTES, MAX_MEETING_RECORDING_MS } from "@/lib/validation/meeting";
import { baseMime, VOICE_MIME_TYPES } from "@/lib/validation/voice";

const ICON = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;

/** Records the meeting in the browser or takes an audio file, uploads it to the private bucket and hands it in. */
export function MeetingRecorder({ meetingId }: { meetingId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "recording" | "uploading">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function hand(blob: Blob, mime: string) {
    const type = baseMime(mime);
    if (!(VOICE_MIME_TYPES as readonly string[]).includes(type)) return setError("Dieses Audioformat wird nicht unterstützt. Nimm webm, ogg, mp4, mp3 oder wav.");
    if (blob.size > MAX_MEETING_BYTES) return setError("Die Datei ist größer als 25 MB. Kürze die Aufnahme oder speichere sie mit niedrigerer Qualität.");
    setState("uploading");
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) {
      setState("idle");
      return setError("Deine Sitzung ist abgelaufen. Melde dich neu an.");
    }
    const ext = type === "audio/mpeg" ? "mpeg" : type.split("/")[1];
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const upload = await supabase.storage.from("voice").upload(path, blob, { contentType: type });
    if (upload.error) {
      setState("idle");
      return setError("Die Aufnahme konnte nicht hochgeladen werden. Prüf dein Netz und versuch es noch einmal.");
    }
    const result = await apiFetch(`/api/meetings/${meetingId}/recording`, { method: "POST", body: { path, mime: type } });
    setState("idle");
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 24_000 });
      const chunks: Blob[] = [];
      const startedAt = Date.now();
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timer.current) clearInterval(timer.current);
        void hand(new Blob(chunks, { type: mime }), mime);
      };
      rec.start(10_000);
      recorder.current = rec;
      setState("recording");
      timer.current = setInterval(() => {
        const ms = Date.now() - startedAt;
        setElapsed(ms);
        if (ms >= MAX_MEETING_RECORDING_MS) rec.stop();
      }, 500);
    } catch {
      setError("Kein Zugriff auf das Mikrofon. Erlaube den Zugriff im Browser oder lade eine Datei hoch.");
    }
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void hand(file, file.type || "audio/mpeg");
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? <FormError>{error}</FormError> : null}
      {state === "recording" ? (
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className="inline-flex items-center gap-2 text-body">
            <span aria-hidden className="size-2.5 rounded-full bg-danger" />
            Aufnahme läuft <span className="font-mono">{clock(elapsed)} / {clock(MAX_MEETING_RECORDING_MS)}</span>
          </span>
          <Button type="button" onClick={() => recorder.current?.stop()}>
            <Square {...ICON} />
            Aufnahme beenden und abgeben
          </Button>
        </div>
      ) : state === "uploading" ? (
        <p role="status" className="text-body">
          Aufnahme wird hochgeladen …
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void start()}>
            <Mic {...ICON} />
            Aufnahme starten
          </Button>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border-strong bg-card px-4 text-label hover:bg-sunken">
            <Upload {...ICON} />
            Audiodatei hochladen
            <input type="file" accept="audio/*" onChange={pick} className="sr-only" />
          </label>
        </div>
      )}
      <p className="text-body-sm text-ink-muted">
        Höchstens 90 Minuten oder 25 MB. Sag allen vorher, dass aufgenommen wird. Die Aufnahme wird nach der Auswertung gelöscht, es bleiben
        Transkript und Protokoll.
      </p>
    </div>
  );
}
