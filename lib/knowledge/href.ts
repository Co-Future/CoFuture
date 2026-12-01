/** Where a knowledge hit leads: the exchange, or the thread in the Rückkanal (all filters, so answered threads show). */
export function knowledgeHref(hit: { roundId: string | null; feedbackThreadId: string | null; teamId: string }): string {
  if (hit.feedbackThreadId) return `/app/teams/${hit.teamId}/rueckkanal?filter=alle#beitrag-${hit.feedbackThreadId}`;
  return `/app/runden/${hit.roundId}`;
}

/** How each kind of knowledge item is named in the app and for AsyncMeet. */
export const KNOWLEDGE_KIND_LABEL = {
  overview: "Zusammenfassung",
  cluster: "Themengruppe",
  decision: "Beschluss",
  feedback: "Rückkanal",
} as const;
