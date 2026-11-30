/** Where a knowledge hit leads: the exchange, or the thread in the Rückkanal (all filters, so answered threads show). */
export function knowledgeHref(hit: { roundId: string | null; feedbackThreadId: string | null; teamId: string }): string {
  if (hit.feedbackThreadId) return `/app/teams/${hit.teamId}/rueckkanal?filter=alle#beitrag-${hit.feedbackThreadId}`;
  return `/app/runden/${hit.roundId}`;
}
