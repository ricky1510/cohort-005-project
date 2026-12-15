import { z } from "zod";
import { describeDraft, noteBodySchema, type NoteDraft } from "./lib/draft";

export type { NoteDraft };

/**
 * What the Note form should show for the text in the box: the character
 * count against the limit, and whether Save is worth pressing.
 */
export function noteDraft(draft: string, savedBody: string): NoteDraft {
  return describeDraft(draft, savedBody);
}

/** The `save-note` form: a Note body, trimmed, non-empty and within the limit. */
export const saveNoteSchema = z.object({ body: noteBodySchema });
