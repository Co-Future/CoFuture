import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/types";
import { env, setUpTeam, signUp, startExchange, type TestUser } from "./helpers";

/** Extended analysis: who may switch it on, and findings follow question visibility. */
describe("round findings", () => {
  let lead: TestUser;
  let tom: TestUser;
  let lars: TestUser;
  let teamId: string;
  let roundId: string;
  let questionIds: string[];
  const admin = () =>
    createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

  beforeAll(async () => {
    [lead, tom, lars] = await Promise.all([signUp("fi-lead"), signUp("fi-tom"), signUp("fi-lars")]);
    ({ teamId } = await setUpTeam(lead, [{ user: tom }, { user: lars }], "Findings"));
    ({ roundId, questionIds } = await startExchange(lead, teamId, ["Wie läuft eine Reklamation?", { body: "Tom, was fehlt dir?", targets: [tom.userId] }]));
  });

  it("only starter or lead switch it on", async () => {
    expect((await tom.client.rpc("set_round_analysis_mode", { p_round_id: roundId, p_mode: "requirements" })).error?.code).toBe("42501");
    expect((await lead.client.rpc("set_round_analysis_mode", { p_round_id: roundId, p_mode: "requirements" })).error).toBeNull();
    expect((await lead.client.from("rounds").select("analysis_mode").eq("id", roundId).single()).data?.analysis_mode).toBe("requirements");
  });

  it("findings of a targeted question are only visible to those who see it", async () => {
    const rows = questionIds.map((qid, i) => ({ round_id: roundId, question_id: qid, kind: "problem", title: `Problem ${i}`, basis: "derived", details: { description: "x" }, source_ids: ["A01"] }));
    expect((await admin().from("round_findings").insert(rows)).error).toBeNull();
    expect((await tom.client.from("round_findings").select("title").eq("round_id", roundId)).data).toHaveLength(2);
    expect((await lars.client.from("round_findings").select("title").eq("round_id", roundId)).data).toEqual([{ title: "Problem 0" }]);
  });
});
