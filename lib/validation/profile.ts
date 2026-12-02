import { z } from "zod";
import { LANGUAGE_CODES } from "@/lib/languages";

export const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Gib einen Anzeigenamen ein.").max(80, "Der Anzeigename darf höchstens 80 Zeichen haben."),
  language: z.enum(LANGUAGE_CODES as [string, ...string[]]),
});
