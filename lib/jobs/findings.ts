import { extractFindings } from "@/lib/ai/findings";
import type { MapInput } from "@/lib/ai/perspective-map";
import type { createAdminClient } from "@/lib/db/admin";

type Admin = ReturnType<typeof createAdminClient>;

/** Extracts findings for every question and replaces those stored for the round. Returns how many were stored. */
export async function writeFindings(admin: Admin, roundId: string, inputs: { questionId: string; input: MapInput }[]) {
  const results = await Promise.all(inputs.map(async (i) => ({ questionId: i.questionId, ...(await extractFindings(i.input)) })));
  const rows = results.flatMap((r) =>
    r.findings.map((f, position) => ({
      round_id: roundId,
      question_id: r.questionId,
      kind: f.kind,
      title: f.title,
      basis: f.basis,
      quote: f.quote,
      details: f.details,
      severity: f.severity,
      source_ids: f.source_ids,
      position,
      model: r.model,
      prompt_version: r.promptVersion,
    })),
  );
  const { error: delError } = await admin.from("round_findings").delete().eq("round_id", roundId);
  if (delError) throw delError;
  if (rows.length > 0) {
    const { error } = await admin.from("round_findings").insert(rows);
    if (error) throw error;
  }
  return rows.length;
}
