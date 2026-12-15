import { describe, it, expect } from "vitest";
import * as schema from "~/db/schema";
import { saveNote } from "~/lib/notes.server";
import { toggleBookmark } from "~/lib/bookmarks.server";
import {
  NOW,
  addComment,
  removeComment,
  seedCourse,
  signedOutDecisions,
  studentDecisions,
} from "./fixtures";

async function loadFull(lessonId?: number) {
  const seed = seedCourse();
  const { course, user } = seed.base;
  const page = await seed.viewer.loadLessonPage(
    studentDecisions(course, user.id),
    lessonId ?? seed.lessons.one.id
  );
  if (page?.view !== "full") throw new Error("expected the full view");
  return { seed, page };
}

describe("loadLessonPage", () => {
  it("is null for a lesson that does not exist", async () => {
    const { viewer, base } = seedCourse();
    const page = await viewer.loadLessonPage(
      studentDecisions(base.course, base.user.id),
      9999
    );
    expect(page).toBeNull();
  });

  it("gives someone who cannot view the outline and the reason, not the body", async () => {
    const { viewer, base, lessons, modules } = seedCourse();
    const page = await viewer.loadLessonPage(
      signedOutDecisions(base.course),
      lessons.one.id
    );
    expect(page).toEqual({
      view: "locked",
      course: { id: base.course.id, title: "Test Course", slug: "test-course" },
      curriculum: [
        {
          id: modules.basics.id,
          title: "Basics",
          lessons: [
            { id: lessons.one.id, title: "One" },
            { id: lessons.two.id, title: "Two" },
          ],
        },
        {
          id: modules.next.id,
          title: "Next",
          lessons: [{ id: lessons.three.id, title: "Three" }],
        },
      ],
      module: { id: modules.basics.id, title: "Basics" },
      lesson: { id: lessons.one.id, title: "One" },
      enrolled: false,
      lockedReason: { kind: "signed-out" },
    });
  });

  it("renders the lesson's Markdown to HTML", async () => {
    const { page } = await loadFull();
    expect(page.contentHtml).toContain("<h1");
    expect(page.contentHtml).toContain("Hello");
  });

  it("has no HTML for a lesson without content", async () => {
    const { seed } = await loadFull();
    const { page } = await loadFull(seed.lessons.two.id);
    expect(page.contentHtml).toBeNull();
  });

  it("links the previous and next lessons across modules", async () => {
    const { seed } = await loadFull();
    const { lessons, modules } = seed;
    const { page: first } = await loadFull(lessons.one.id);
    expect(first.prevLesson).toBeNull();
    expect(first.nextLesson).toEqual({
      id: lessons.two.id,
      title: "Two",
      moduleId: modules.basics.id,
      moduleTitle: "Basics",
    });

    const { page: last } = await loadFull(lessons.three.id);
    expect(last.prevLesson?.id).toBe(lessons.two.id);
    expect(last.nextLesson).toBeNull();
  });

  it("marks the lesson in progress for a Student who can take it", async () => {
    const { seed, page } = await loadFull();
    expect(page.lessonStatus).toBe(schema.LessonProgressStatus.InProgress);
    expect(page.lessonProgressMap).toEqual({
      [seed.lessons.one.id]: schema.LessonProgressStatus.InProgress,
    });
  });

  it("keeps a completed lesson completed when it is opened again", async () => {
    const seed = seedCourse();
    const { course, user } = seed.base;
    seed.viewer.markLessonComplete(user.id, seed.lessons.one.id, NOW);
    const page = await seed.viewer.loadLessonPage(
      studentDecisions(course, user.id),
      seed.lessons.one.id
    );
    expect(page?.view === "full" && page.lessonStatus).toBe(
      schema.LessonProgressStatus.Completed
    );
  });

  it("resumes the video from the last position and reports how far was watched", async () => {
    const seed = seedCourse();
    const { course, user } = seed.base;
    const lessonId = seed.lessons.one.id;
    for (const [positionSeconds, createdAt] of [
      [300, "2026-12-01T10:00:00Z"],
      [120, "2026-12-02T10:00:00Z"],
    ] as const) {
      seed.db
        .insert(schema.videoWatchEvents)
        .values({
          userId: user.id,
          lessonId,
          eventType: "pause",
          positionSeconds,
          createdAt,
        })
        .run();
    }
    const page = await seed.viewer.loadLessonPage(
      studentDecisions(course, user.id),
      lessonId
    );
    if (page?.view !== "full") throw new Error("expected the full view");
    expect(page.lastWatchPosition).toBe(120);
    // 300s of a 10-minute video.
    expect(page.watchProgress).toBe(50);
  });

  it("sends the quiz without saying which options are correct", async () => {
    const { seed, page } = await loadFull();
    const { quiz } = seed;
    expect(page.quiz).toEqual({
      id: quiz.id,
      title: "Check",
      passingScore: 0.7,
      questions: [
        {
          id: quiz.choice.id,
          questionText: "Pick one",
          questionType: "multiple_choice",
          position: 0,
          options: [
            { id: quiz.choice.right.id, optionText: "Right" },
            { id: quiz.choice.wrong.id, optionText: "Wrong" },
          ],
        },
        {
          id: quiz.truth.id,
          questionText: "True?",
          questionType: "true_false",
          position: 1,
          options: [
            { id: quiz.truth.right.id, optionText: "True" },
            { id: quiz.truth.wrong.id, optionText: "False" },
          ],
        },
      ],
    });
    expect(page.bestAttempt).toBeNull();
  });

  it("shows the Student's best quiz attempt", async () => {
    const seed = seedCourse();
    const { course, user } = seed.base;
    const { quiz } = seed;
    seed.viewer.submitQuiz(user.id, quiz.id, {
      [quiz.choice.id]: quiz.choice.right.id,
    });
    seed.viewer.submitQuiz(user.id, quiz.id, {
      [quiz.choice.id]: quiz.choice.wrong.id,
    });
    const page = await seed.viewer.loadLessonPage(
      studentDecisions(course, user.id),
      seed.lessons.one.id
    );
    expect(page?.view === "full" && page.bestAttempt).toEqual({
      score: 0.5,
      passed: false,
    });
  });

  it("has no quiz on a lesson without one", async () => {
    const { seed } = await loadFull();
    const { page } = await loadFull(seed.lessons.two.id);
    expect(page.quiz).toBeNull();
    expect(page.bestAttempt).toBeNull();
  });

  it("includes the Student's own Note and Bookmark", async () => {
    const seed = seedCourse();
    const { course, user } = seed.base;
    const lessonId = seed.lessons.one.id;
    saveNote(seed.db, user.id, lessonId, "remember this", NOW);
    toggleBookmark(seed.db, user.id, lessonId, NOW);
    const page = await seed.viewer.loadLessonPage(
      studentDecisions(course, user.id),
      lessonId
    );
    if (page?.view !== "full") throw new Error("expected the full view");
    expect(page.note).toEqual({
      body: "remember this",
      updatedAt: NOW.toISOString(),
    });
    expect(page.bookmarked).toBe(true);
    expect(page.canModerate).toBe(false);
    expect(page.instructorName).toBe("Test Instructor");
  });

  it("threads replies under their question and marks the Instructor", async () => {
    const seed = seedCourse();
    const { course, user, instructor } = seed.base;
    const lessonId = seed.lessons.one.id;
    const question = await addComment(seed.db, {
      lessonId,
      userId: user.id,
      body: "**why?**",
    });
    await addComment(seed.db, {
      lessonId,
      userId: instructor.id,
      body: "because",
      parentId: question.id,
    });
    const page = await seed.viewer.loadLessonPage(
      studentDecisions(course, user.id),
      lessonId
    );
    if (page?.view !== "full") throw new Error("expected the full view");
    expect(page.comments).toHaveLength(1);
    const [thread] = page.comments;
    expect(thread.bodyHtml).toContain("<strong>why?</strong>");
    expect(thread.author.isInstructor).toBe(false);
    expect(thread.replies).toHaveLength(1);
    expect(thread.replies[0].author).toMatchObject({
      name: "Test Instructor",
      isInstructor: true,
      isPlatformAdmin: false,
    });
  });

  it("keeps a deleted question only while it still has replies", async () => {
    const seed = seedCourse();
    const { course, user } = seed.base;
    const lessonId = seed.lessons.one.id;
    const answered = await addComment(seed.db, {
      lessonId,
      userId: user.id,
      body: "answered",
    });
    await addComment(seed.db, {
      lessonId,
      userId: user.id,
      body: "reply",
      parentId: answered.id,
    });
    const lonely = await addComment(seed.db, {
      lessonId,
      userId: user.id,
      body: "lonely",
    });
    await removeComment(seed.db, answered);
    await removeComment(seed.db, lonely);
    const page = await seed.viewer.loadLessonPage(
      studentDecisions(course, user.id),
      lessonId
    );
    if (page?.view !== "full") throw new Error("expected the full view");
    expect(page.comments).toHaveLength(1);
    expect(page.comments[0]).toMatchObject({
      deleted: true,
      body: "",
      bodyHtml: "",
      editedAt: null,
    });
  });

  it("hides a deleted reply", async () => {
    const seed = seedCourse();
    const { course, user } = seed.base;
    const lessonId = seed.lessons.one.id;
    const question = await addComment(seed.db, {
      lessonId,
      userId: user.id,
      body: "q",
    });
    const reply = await addComment(seed.db, {
      lessonId,
      userId: user.id,
      body: "gone",
      parentId: question.id,
    });
    await removeComment(seed.db, reply);
    const page = await seed.viewer.loadLessonPage(
      studentDecisions(course, user.id),
      lessonId
    );
    expect(page?.view === "full" && page.comments[0].replies).toEqual([]);
  });

  it("records no progress for someone who can view but not take the course", async () => {
    const seed = seedCourse();
    const { course, instructor } = seed.base;
    const decisions = studentDecisions(course, instructor.id);
    const page = await seed.viewer.loadLessonPage(
      {
        ...decisions,
        take: { allowed: false, reason: { kind: "not-enrolled" } },
        manage: { allowed: true },
      },
      seed.lessons.one.id
    );
    if (page?.view !== "full") throw new Error("expected the full view");
    expect(page.lessonStatus).toBeNull();
    expect(page.lessonProgressMap).toEqual({});
    expect(page.canModerate).toBe(true);
    expect(seed.db.select().from(schema.lessonProgress).all()).toEqual([]);
  });

  it("reports no watch progress for a lesson without a duration", async () => {
    const seed = seedCourse();
    const { course, user } = seed.base;
    const lesson = seed.db
      .insert(schema.lessons)
      .values({
        moduleId: seed.modules.next.id,
        title: "Untimed",
        position: 1,
        videoUrl: "https://youtu.be/xyz",
      })
      .returning()
      .get();
    seed.db
      .insert(schema.videoWatchEvents)
      .values({
        userId: user.id,
        lessonId: lesson.id,
        eventType: "pause",
        positionSeconds: 30,
      })
      .run();
    const page = await seed.viewer.loadLessonPage(
      studentDecisions(course, user.id),
      lesson.id
    );
    if (page?.view !== "full") throw new Error("expected the full view");
    expect(page.lastWatchPosition).toBe(30);
    expect(page.watchProgress).toBe(0);
  });
});
