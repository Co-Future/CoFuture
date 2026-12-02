import { describe, expect, it } from "vitest";
import { finalizeProtocol } from "@/lib/ai/meeting-protocol";
import { mergeSegments } from "@/lib/stt/meeting";
import { meetingRecordingSchema } from "@/lib/validation/meeting";

describe("Besprechungen", () => {
  it("merges Whisper segments into passages of about 30 seconds", () => {
    const out = mergeSegments([
      { start: 0, text: " Hallo zusammen." },
      { start: 12.4, text: "Erster Punkt." },
      { start: 31, text: "Zweiter Punkt." },
      { start: 40, text: " " },
      { start: 65.6, text: "Ende." },
    ]);
    expect(out).toEqual([
      { id: "S1", start: 0, text: "Hallo zusammen. Erster Punkt." },
      { id: "S2", start: 31, text: "Zweiter Punkt." },
      { id: "S3", start: 66, text: "Ende." },
    ]);
  });

  it("keeps only protocol points with known passages", () => {
    const p = finalizeProtocol(
      {
        summary: [{ text: "Budget besprochen (S1)", segment_ids: ["s1"] }, { text: "Erfunden", segment_ids: ["S9"] }],
        decisions: [{ text: "Wir starten im März", segment_ids: ["2"] }],
        tasks: [{ text: "Angebot einholen", owner: "Lena", due: "bis Freitag", segment_ids: ["S02"] }, { text: "Ohne Quelle", owner: "", due: "", segment_ids: [] }],
        open_questions: [],
      },
      ["S1", "S2"],
    );
    expect(p.summary).toEqual([{ text: "Budget besprochen", segment_ids: ["S1"] }]);
    expect(p.decisions).toEqual([{ text: "Wir starten im März", segment_ids: ["S2"] }]);
    expect(p.tasks).toEqual([{ text: "Angebot einholen", owner: "Lena", due: "bis Freitag", segment_ids: ["S2"] }]);
  });

  it("accepts only own-style storage paths and audio types", () => {
    const path = "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.webm";
    expect(meetingRecordingSchema.safeParse({ path, mime: "audio/webm" }).success).toBe(true);
    expect(meetingRecordingSchema.safeParse({ path: "../x.webm", mime: "audio/webm" }).success).toBe(false);
    expect(meetingRecordingSchema.safeParse({ path, mime: "video/mp4" }).success).toBe(false);
  });
});
