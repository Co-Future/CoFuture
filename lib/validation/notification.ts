import { z } from "zod";

/** Mark the given notifications as read, or all when ids is left out. */
export const markReadSchema = z.object({ ids: z.array(z.uuid()).min(1).max(100).optional() });
