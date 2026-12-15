import { z } from "zod";
import { MAX_NOTE_LENGTH } from "~/lib/notes";

/**
 * The Note body the server accepts. The draft below applies the same rules
 * (trim, then non-empty and within the limit), so keep the two together.
 */
export const noteBodySchema = z
  .string()
  .trim()
  .min(1, "Write something before saving your note.")
  .max(
    MAX_NOTE_LENGTH,
    `Your note is over ${MAX_NOTE_LENGTH.toLocaleString("en")} characters, so it was not saved.`
  );

export type NoteDraft = {
  /** Characters typed so far, as the counter shows them. */
  length: number;
  max: number;
  tooLong: boolean;
  empty: boolean;
  /** The draft differs from the Note the Student last saved (stored trimmed). */
  changed: boolean;
  canSave: boolean;
};

export function describeDraft(draft: string, savedBody: string): NoteDraft {
  // Trimmed like noteBodySchema, so trailing newlines never block a save the
  // server would accept.
  const trimmed = draft.trim();
  const tooLong = trimmed.length > MAX_NOTE_LENGTH;
  const empty = trimmed.length === 0;
  const changed = trimmed !== savedBody;
  return {
    length: trimmed.length,
    max: MAX_NOTE_LENGTH,
    tooLong,
    empty,
    changed,
    canSave: !tooLong && !empty && changed,
  };
}
