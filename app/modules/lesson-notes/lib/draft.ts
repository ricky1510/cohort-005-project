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

export function describeDraft(
  draft: string,
  savedBody: string,
  max: number
): NoteDraft {
  const trimmed = draft.trim();
  // The server trims before it checks the limit, so the counter does too:
  // otherwise trailing newlines would block a save the server would accept.
  const tooLong = trimmed.length > max;
  const empty = trimmed.length === 0;
  const changed = trimmed !== savedBody;
  return {
    length: trimmed.length,
    max,
    tooLong,
    empty,
    changed,
    canSave: !tooLong && !empty && changed,
  };
}
