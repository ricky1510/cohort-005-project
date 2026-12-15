import { MAX_NOTE_LENGTH } from "~/lib/notes";
import { describeDraft, type NoteDraft } from "./lib/draft";

export type { NoteDraft };

/**
 * What the Note form should show for the text in the box: the character
 * count against the limit, and whether Save is worth pressing.
 */
export function noteDraft(draft: string, savedBody: string): NoteDraft {
  return describeDraft(draft, savedBody, MAX_NOTE_LENGTH);
}
