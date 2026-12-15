import { describe, it, expect } from "vitest";
import { noteDraft, saveNoteSchema } from "../index";
import { MAX_NOTE_LENGTH } from "~/lib/notes";

describe("noteDraft", () => {
  it("counts the characters against the Note limit", () => {
    const draft = noteDraft("generics are neat", "");
    expect(draft.length).toBe(17);
    expect(draft.max).toBe(MAX_NOTE_LENGTH);
  });

  it("lets a new Note be saved", () => {
    expect(noteDraft("first thoughts", "")).toMatchObject({
      empty: false,
      tooLong: false,
      changed: true,
      canSave: true,
    });
  });

  it("does not offer Save for an empty or whitespace-only box", () => {
    expect(noteDraft("", "")).toMatchObject({ empty: true, canSave: false });
    expect(noteDraft("  \n\t ", "")).toMatchObject({
      empty: true,
      canSave: false,
    });
  });

  it("does not offer Save when nothing changed since the last save", () => {
    expect(noteDraft("same note", "same note")).toMatchObject({
      changed: false,
      canSave: false,
    });
  });

  it("ignores surrounding whitespace when comparing with the saved Note", () => {
    expect(noteDraft("same note\n", "same note").changed).toBe(false);
  });

  it("offers Save once the Note is edited", () => {
    expect(noteDraft("same note, edited", "same note").canSave).toBe(true);
  });

  it("accepts a Note exactly at the limit", () => {
    const draft = noteDraft("a".repeat(MAX_NOTE_LENGTH), "");
    expect(draft).toMatchObject({ tooLong: false, canSave: true });
  });

  it("blocks a Note one character over the limit", () => {
    const draft = noteDraft("a".repeat(MAX_NOTE_LENGTH + 1), "");
    expect(draft).toMatchObject({
      length: MAX_NOTE_LENGTH + 1,
      tooLong: true,
      canSave: false,
    });
  });

  it("does not count trailing whitespace towards the limit, as the server does not", () => {
    const draft = noteDraft(`${"a".repeat(MAX_NOTE_LENGTH)}\n\n`, "");
    expect(draft).toMatchObject({
      length: MAX_NOTE_LENGTH,
      tooLong: false,
      canSave: true,
    });
  });
});

describe("saveNoteSchema", () => {
  const parse = (body: string) => saveNoteSchema.safeParse({ body });

  it("trims the Note before it is saved", () => {
    expect(parse("  remember this\n").data).toEqual({ body: "remember this" });
  });

  it("rejects an empty or whitespace-only Note", () => {
    expect(parse(" \n").error?.issues[0].message).toBe(
      "Write something before saving your note."
    );
  });

  it("accepts a Note at the limit once trimmed, and rejects one over it", () => {
    expect(parse(`${"a".repeat(MAX_NOTE_LENGTH)}\n`).success).toBe(true);
    expect(
      parse("a".repeat(MAX_NOTE_LENGTH + 1)).error?.issues[0].message
    ).toBe("Your note is over 2,000 characters, so it was not saved.");
  });

  it("agrees with the draft on what can be saved", () => {
    for (const body of ["", "  ", "ok", "a".repeat(MAX_NOTE_LENGTH + 1)]) {
      expect(parse(body).success).toBe(noteDraft(body, "").canSave);
    }
  });
});
