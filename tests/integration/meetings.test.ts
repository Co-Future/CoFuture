import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { runTranscribeJobs } from "@/lib/jobs/transcribe";
import { setUpTeam, signUp, type TestUser } from "./helpers";

/** Besprechungen: rights, agenda, and one real run with the German test recording. */
describe("meetings", () => {
  let lead: TestUser;
  let member: TestUser;
  let guest: TestUser;
  let teamId: string;
  let meetingId: string;

  beforeAll(async () => {
    [lead, member, guest] = await Promise.all([signUp("mt-lead"), signUp("mt-member"), signUp("mt-guest")]);
    ({ teamId } = await setUpTeam(lead, [{ user: member }, { user: guest, role: "guest" }], "Meetings"));
  });

  it("members create meetings, guests not; everyone in the team adds agenda points", async () => {
    const { data, error } = await member.client.from("meetings").insert({ team_id: teamId, title: "Wochenrunde", created_by: member.userId }).select("id").single();
    expect(error).toBeNull();
    meetingId = data!.id;
    expect((await guest.client.from("meetings").insert({ team_id: teamId, title: "X", created_by: guest.userId })).error).not.toBeNull();
    expect((await guest.client.from("meeting_agenda_items").insert({ meeting_id: meetingId, body: "Urlaubsplanung", added_by: guest.userId })).error).toBeNull();
    expect((await lead.client.from("meeting_agenda_items").select("body").eq("meeting_id", meetingId)).data).toEqual([{ body: "Urlaubsplanung" }]);
  });

  it("people outside the team see nothing and add nothing", async () => {
    const outsider = await signUp("mt-out");
    expect((await outsider.client.from("meetings").select("id").eq("id", meetingId)).data).toEqual([]);
    expect((await outsider.client.from("meeting_agenda_items").select("id").eq("meeting_id", meetingId)).data).toEqual([]);
    expect((await outsider.client.from("meeting_agenda_items").insert({ meeting_id: meetingId, body: "X", added_by: outsider.userId })).error).not.toBeNull();
  });

  it("only starter or lead hand in a recording, and only their own file", async () => {
    const foreign = `${member.userId}/00000000-0000-4000-8000-000000000000.ogg`;
    expect((await guest.client.rpc("queue_meeting_recording", { p_meeting_id: meetingId, p_path: foreign, p_mime: "audio/ogg" })).error?.code).toBe("42501");
    expect((await lead.client.rpc("queue_meeting_recording", { p_meeting_id: meetingId, p_path: foreign, p_mime: "audio/ogg" })).error?.code).toBe("42501");
  });

  it("transcribes the recording with timestamps and writes a protocol with sources", async () => {
    const path = `${member.userId}/${crypto.randomUUID()}.ogg`;
    const upload = await member.client.storage.from("voice").upload(path, readFileSync("tests/fixtures/answer-de.ogg"), { contentType: "audio/ogg" });
    expect(upload.error).toBeNull();
    const { data: jobId, error } = await member.client.rpc("queue_meeting_recording", { p_meeting_id: meetingId, p_path: path, p_mime: "audio/ogg" });
    expect(error).toBeNull();
    // Agenda closes once the recording is in.
    expect((await member.client.from("meeting_agenda_items").insert({ meeting_id: meetingId, body: "Zu spät", added_by: member.userId })).error).not.toBeNull();
    await runTranscribeJobs({ jobId: jobId! });
    const { data: m } = await member.client.from("meetings").select("status, transcript, protocol").eq("id", meetingId).single();
    expect(m!.status).toBe("done");
    const segments = m!.transcript as { id: string; start: number; text: string }[];
    expect(segments.length).toBeGreaterThan(0);
    expect(segments[0]).toMatchObject({ id: "S1", start: 0 });
    const protocol = m!.protocol as { summary: { segment_ids: string[] }[] };
    expect(protocol.summary.length).toBeGreaterThan(0);
    expect(protocol.summary.every((p) => p.segment_ids.every((id) => segments.some((s) => s.id === id)))).toBe(true);
  }, 180_000);

  it("only starter or lead delete", async () => {
    expect((await guest.client.from("meetings").delete().eq("id", meetingId).select("id")).data).toEqual([]);
    expect((await lead.client.from("meetings").delete().eq("id", meetingId).select("id")).data).toHaveLength(1);
  });
});
