import type { Metadata } from "next";
import { EmailDigestTool } from "@/components/email/email-digest";

export const metadata: Metadata = { title: "E-Mail zusammenfassen – CoFuture" };

export default function EmailPage() {
  return (
    <div className="max-w-[880px]">
      <h1 className="text-h1">E-Mail zusammenfassen</h1>
      <p className="mt-2 mb-6 max-w-[680px] text-body-lg text-ink-muted">
        Füg einen E-Mail-Verlauf ein oder lade eine .eml-Datei. AsyncMeet fasst zusammen, zeigt offene Fragen und Fristen mit Quelle
        und schreibt einen Antwortentwurf, den du anpasst und selbst versendest.
      </p>
      <EmailDigestTool />
    </div>
  );
}
