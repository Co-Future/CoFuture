/**
 * Removes source ids the model wrote into a text although the prompt forbids it: "(G1, G2)" groups and
 * bare ids like "Q3". The ids belong in their own field; in the text they mean nothing to readers.
 */
export function stripSourceIds(text: string, prefix: "A" | "B" | "E" | "G" | "M" | "Q"): string {
  const group = new RegExp(`\\s*\\((?:${prefix}\\d+(?:\\s*[,/und]+\\s*)?)+\\)`, "g");
  const bare = new RegExp(`\\b${prefix}\\d+\\b`, "g");
  // Only spaces and tabs collapse: line breaks of drafts stay.
  return text.replace(group, "").replace(bare, "").replace(/[ \t]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").trim();
}
