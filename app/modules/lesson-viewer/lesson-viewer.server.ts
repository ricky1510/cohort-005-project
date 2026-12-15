import { db as appDb } from "~/db";
import type { CourseDecisions } from "~/modules/permissions/course-permissions.server";
import type { Db } from "./lib/db";
import { loadLessonPage } from "./lib/page";
import { markLessonComplete } from "./lib/progress";
import { computeResult, getQuizById } from "./lib/quiz";
import { getCommentById } from "./lib/thread";

export type LessonPage = NonNullable<
  Awaited<ReturnType<typeof loadLessonPage>>
>;

/**
 * The Lesson page's reads and writes, bound to a database. The app uses
 * `lessonViewer`, which reads the app database; tests build their own against
 * a test database.
 */
export function createLessonViewer(db: Db) {
  return {
    /**
     * Everything the Lesson page shows to this person, or null when the
     * lesson or its module is missing. Someone who cannot view the content
     * gets the locked view: the outline and the reason, never the body.
     */
    loadLessonPage(
      decisions: Extract<CourseDecisions, { found: true }>,
      lessonId: number
    ) {
      return loadLessonPage(db, decisions, lessonId);
    },

    markLessonComplete(studentId: number, lessonId: number, now: Date) {
      return markLessonComplete(db, studentId, lessonId, now);
    },

    /**
     * The comment, if it belongs to this lesson. Scoped so that a comment
     * elsewhere cannot be reached by posting its id to this lesson's route.
     */
    findLessonComment(commentId: number, lessonId: number) {
      const comment = getCommentById(db, commentId);
      return comment?.lessonId === lessonId ? comment : undefined;
    },

    /** The quiz, if it is attached to this lesson. Scoped like comments. */
    findLessonQuiz(quizId: number, lessonId: number) {
      const quiz = getQuizById(db, quizId);
      return quiz?.lessonId === lessonId ? quiz : undefined;
    },

    /** Scores the answers (question id → option id) and records the attempt. */
    submitQuiz(
      studentId: number,
      quizId: number,
      selectedAnswers: Record<number, number>
    ) {
      return computeResult(db, studentId, quizId, selectedAnswers);
    },
  };
}

export const lessonViewer = /* @__PURE__ */ createLessonViewer(appDb);
