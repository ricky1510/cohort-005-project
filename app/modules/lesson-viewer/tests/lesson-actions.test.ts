import { describe, it, expect } from "vitest";
import * as schema from "~/db/schema";
import { addComment, seedCourse } from "./fixtures";

const NOW = new Date("2026-12-15T10:00:00Z");

describe("markLessonComplete", () => {
  it("records the lesson as completed at the given time", () => {
    const { viewer, base, lessons } = seedCourse();
    const progress = viewer.markLessonComplete(
      base.user.id,
      lessons.two.id,
      NOW
    );
    expect(progress).toMatchObject({
      userId: base.user.id,
      lessonId: lessons.two.id,
      status: schema.LessonProgressStatus.Completed,
      completedAt: NOW.toISOString(),
    });
  });

  it("completes a lesson already in progress, keeping one record", () => {
    const { viewer, base, lessons, db } = seedCourse();
    const first = viewer.markLessonComplete(base.user.id, lessons.two.id, NOW);
    const later = new Date("2026-12-16T10:00:00Z");
    const second = viewer.markLessonComplete(
      base.user.id,
      lessons.two.id,
      later
    );
    expect(second.id).toBe(first.id);
    expect(second.completedAt).toBe(later.toISOString());
    expect(db.select().from(schema.lessonProgress).all()).toHaveLength(1);
  });
});

describe("findLessonComment", () => {
  it("finds a comment on this lesson", () => {
    const { viewer, base, lessons, db } = seedCourse();
    const comment = addComment(db, {
      lessonId: lessons.one.id,
      userId: base.user.id,
      body: "hi",
    });
    expect(viewer.findLessonComment(comment.id, lessons.one.id)?.id).toBe(
      comment.id
    );
  });

  it("does not reach a comment on another lesson", () => {
    const { viewer, base, lessons, db } = seedCourse();
    const comment = addComment(db, {
      lessonId: lessons.two.id,
      userId: base.user.id,
      body: "hi",
    });
    expect(
      viewer.findLessonComment(comment.id, lessons.one.id)
    ).toBeUndefined();
    expect(viewer.findLessonComment(9999, lessons.one.id)).toBeUndefined();
  });
});

describe("findLessonQuiz", () => {
  it("finds the quiz on this lesson and nowhere else", () => {
    const { viewer, lessons, quiz } = seedCourse();
    expect(viewer.findLessonQuiz(quiz.id, lessons.one.id)?.id).toBe(quiz.id);
    expect(viewer.findLessonQuiz(quiz.id, lessons.two.id)).toBeUndefined();
    expect(viewer.findLessonQuiz(9999, lessons.one.id)).toBeUndefined();
  });
});

describe("submitQuiz", () => {
  it("scores every correct answer as a pass with an A", () => {
    const { viewer, base, quiz, db } = seedCourse();
    const result = viewer.submitQuiz(base.user.id, quiz.id, {
      [quiz.choice.id]: quiz.choice.right.id,
      [quiz.truth.id]: quiz.truth.right.id,
    });
    expect(result).toMatchObject({
      score: 1,
      passed: true,
      grade: "A",
      totalCorrect: 2,
      totalQuestions: 2,
      questionResults: [
        {
          questionId: quiz.choice.id,
          correct: true,
          selectedOptionId: quiz.choice.right.id,
          correctOptionId: quiz.choice.right.id,
        },
        {
          questionId: quiz.truth.id,
          correct: true,
          selectedOptionId: quiz.truth.right.id,
          correctOptionId: quiz.truth.right.id,
        },
      ],
    });
    const answers = db.select().from(schema.quizAnswers).all();
    expect(answers.map((a) => a.attemptId)).toEqual([
      result?.attemptId,
      result?.attemptId,
    ]);
  });

  it("marks a wrong answer and an unanswered question as incorrect", () => {
    const { viewer, base, quiz, db } = seedCourse();
    const result = viewer.submitQuiz(base.user.id, quiz.id, {
      [quiz.truth.id]: quiz.truth.wrong.id,
    });
    expect(result).toMatchObject({
      score: 0,
      passed: false,
      grade: "F",
      totalCorrect: 0,
      questionResults: [
        {
          questionId: quiz.choice.id,
          correct: false,
          selectedOptionId: null,
          correctOptionId: null,
        },
        {
          questionId: quiz.truth.id,
          correct: false,
          selectedOptionId: quiz.truth.wrong.id,
          correctOptionId: quiz.truth.right.id,
        },
      ],
    });
    // Only answered questions are stored.
    expect(db.select().from(schema.quizAnswers).all()).toHaveLength(1);
    expect(db.select().from(schema.quizAttempts).all()).toMatchObject([
      { userId: base.user.id, quizId: quiz.id, score: 0, passed: false },
    ]);
  });

  it("does not pass at exactly half marks", () => {
    const { viewer, base, quiz } = seedCourse();
    const result = viewer.submitQuiz(base.user.id, quiz.id, {
      [quiz.choice.id]: quiz.choice.right.id,
    });
    expect(result).toMatchObject({ score: 0.5, passed: false, grade: "F" });
  });

  it("is null for a quiz that does not exist", () => {
    const { viewer, base } = seedCourse();
    expect(viewer.submitQuiz(base.user.id, 9999, {})).toBeNull();
  });
});

describe("submitQuiz grading", () => {
  /** A ten-question true/false quiz, so each question is worth 10%. */
  function tenQuestionQuiz() {
    const seed = seedCourse();
    const quiz = seed.db
      .insert(schema.quizzes)
      .values({
        lessonId: seed.lessons.two.id,
        title: "Ten",
        passingScore: 0.7,
      })
      .returning()
      .get();
    const rightAnswers = Array.from({ length: 10 }, (_, position) => {
      const question = seed.db
        .insert(schema.quizQuestions)
        .values({
          quizId: quiz.id,
          questionText: `Q${position}`,
          questionType: schema.QuestionType.TrueFalse,
          position,
        })
        .returning()
        .get();
      const [right] = [true, false].map((isCorrect) =>
        seed.db
          .insert(schema.quizOptions)
          .values({
            questionId: question.id,
            optionText: String(isCorrect),
            isCorrect,
          })
          .returning()
          .get()
      );
      return [question.id, right.id] as const;
    });
    const score = (correct: number) =>
      seed.viewer.submitQuiz(
        seed.base.user.id,
        quiz.id,
        Object.fromEntries(rightAnswers.slice(0, correct))
      );
    return score;
  }

  it.each([
    [10, "A", true],
    [9, "A", true],
    [8, "B", true],
    [7, "C", false],
    [6, "D", false],
    [5, "F", false],
  ])("grades %i of 10 as %s (passed: %s)", (correct, grade, passed) => {
    const score = tenQuestionQuiz();
    expect(score(correct)).toMatchObject({ grade, passed });
  });
});
