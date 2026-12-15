import * as schema from "~/db/schema";
import { markdown } from "~/lib/text";
import { createComment, deleteComment } from "~/lib/comments.server";
import { fakeNotifications } from "~/lib/notifications.fake.server";
import { createTestDb, seedBaseData, type TestDb } from "~/test/setup";
import type { CourseDecisions } from "~/modules/permissions/course-permissions.server";
import { createLessonViewer } from "../lesson-viewer.server";

/** The moment the fixtures act at. */
export const NOW = new Date("2026-12-15T10:00:00Z");

export type Decisions = Extract<CourseDecisions, { found: true }>;

/**
 * A course with two modules: "Basics" holds lessons One and Two, "Next"
 * holds Three. Lesson One has a video, Markdown content and a two-question
 * quiz.
 */
export function seedCourse() {
  const db = createTestDb();
  const base = seedBaseData(db);
  const [basics, next] = ["Basics", "Next"].map((title, position) =>
    db
      .insert(schema.modules)
      .values({ courseId: base.course.id, title, position })
      .returning()
      .get()
  );
  const addLesson = (
    moduleId: number,
    title: string,
    extra: Partial<typeof schema.lessons.$inferInsert> = {}
  ) =>
    db
      .insert(schema.lessons)
      .values({ moduleId, title, position: 0, ...extra })
      .returning()
      .get();
  const one = addLesson(basics.id, "One", {
    content: markdown("# Hello"),
    videoUrl: "https://youtu.be/abc",
    durationMinutes: 10,
  });
  const two = addLesson(basics.id, "Two", { position: 1 });
  const three = addLesson(next.id, "Three");
  const quiz = addQuiz(db, one.id);

  return {
    db,
    base,
    viewer: createLessonViewer(db),
    modules: { basics, next },
    lessons: { one, two, three },
    quiz,
  };
}

function addQuiz(db: TestDb, lessonId: number) {
  const quiz = db
    .insert(schema.quizzes)
    .values({ lessonId, title: "Check", passingScore: 0.7 })
    .returning()
    .get();
  const addQuestion = (
    questionText: string,
    questionType: schema.QuestionType,
    position: number
  ) =>
    db
      .insert(schema.quizQuestions)
      .values({ quizId: quiz.id, questionText, questionType, position })
      .returning()
      .get();
  const addOption = (
    questionId: number,
    optionText: string,
    isCorrect: boolean
  ) =>
    db
      .insert(schema.quizOptions)
      .values({ questionId, optionText, isCorrect })
      .returning()
      .get();

  const choice = addQuestion("Pick one", schema.QuestionType.MultipleChoice, 0);
  const choiceRight = addOption(choice.id, "Right", true);
  const choiceWrong = addOption(choice.id, "Wrong", false);
  const truth = addQuestion("True?", schema.QuestionType.TrueFalse, 1);
  const truthRight = addOption(truth.id, "True", true);
  const truthWrong = addOption(truth.id, "False", false);

  return {
    ...quiz,
    choice: { ...choice, right: choiceRight, wrong: choiceWrong },
    truth: { ...truth, right: truthRight, wrong: truthWrong },
  };
}

const ALLOWED = { allowed: true } as const;

export function studentDecisions(
  course: Decisions["course"],
  studentId: number
): Decisions {
  return {
    found: true,
    course,
    person: { id: studentId, role: "student", country: null },
    enrolled: true,
    view: ALLOWED,
    take: ALLOWED,
    manage: {
      allowed: false,
      reason: { kind: "not-owning-instructor-or-platform-admin" },
    },
  };
}

export function signedOutDecisions(course: Decisions["course"]): Decisions {
  const signedOut = { allowed: false, reason: { kind: "signed-out" } } as const;
  return {
    found: true,
    course,
    person: null,
    enrolled: false,
    view: signedOut,
    take: signedOut,
    manage: signedOut,
  };
}

/** Posts a comment the way the Lesson page does, through `createComment`. */
export async function addComment(
  db: TestDb,
  values: {
    lessonId: number;
    userId: number;
    body: string;
    parentId?: number;
  }
) {
  const result = await createComment(
    db,
    values.userId,
    values.lessonId,
    values.parentId ?? null,
    values.body,
    NOW,
    fakeNotifications()
  );
  if (!result.ok) throw new Error(result.error);
  return result.comment;
}

/** Soft-deletes the comment as its author, through `deleteComment`. */
export async function removeComment(
  db: TestDb,
  comment: { id: number; userId: number }
) {
  const result = await deleteComment(
    db,
    comment.id,
    comment.userId,
    false,
    NOW,
    fakeNotifications()
  );
  if (!result.ok) throw new Error(result.error);
  return result.comment;
}
