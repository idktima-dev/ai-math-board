import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assignTeacherTaskToStudent,
  getAssignedStudentTask,
  listAssignedStudentTasks,
  listTeacherStudentAssignments,
  removeTeacherStudentAssignment,
  searchAssignableTeacherTasks,
} from "./studentTasks";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("../lib/supabase", () => ({
  getSupabaseClient: () => ({ from }),
}));

function query(result: unknown) {
  const builder: Record<string, unknown> = {};
  for (const method of [
    "select",
    "eq",
    "in",
    "order",
    "insert",
    "delete",
  ]) {
    builder[method] = vi.fn(() => builder);
  }
  builder.maybeSingle = vi.fn().mockResolvedValue(result);
  builder.single = vi.fn().mockResolvedValue(result);
  builder.then = (
    resolve: (value: unknown) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(resolve, reject);
  return builder as {
    select: ReturnType<typeof vi.fn>;
    eq: ReturnType<typeof vi.fn>;
    in: ReturnType<typeof vi.fn>;
    order: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    maybeSingle: ReturnType<typeof vi.fn>;
    single: ReturnType<typeof vi.fn>;
  };
}

describe("student task assignments", () => {
  beforeEach(() => vi.resetAllMocks());

  it("loads assignments for the selected student and only the teacher's tasks", async () => {
    const assignments = query({
      data: [
        { id: "assignment-1", task_id: "task-1", assigned_at: "2026-01-02" },
      ],
      error: null,
    });
    const tasks = query({ data: [{ id: "task-1", title: "Algebra" }], error: null });
    from.mockReturnValueOnce(assignments).mockReturnValueOnce(tasks);

    await expect(
      listTeacherStudentAssignments("teacher-1", "student-1"),
    ).resolves.toEqual([{
      assignmentId: "assignment-1",
      id: "task-1",
      title: "Algebra",
      assignedAt: "2026-01-02",
    }]);
    expect(from).toHaveBeenNthCalledWith(1, "student_tasks");
    expect(assignments.eq).toHaveBeenNthCalledWith(1, "teacher_id", "teacher-1");
    expect(assignments.eq).toHaveBeenNthCalledWith(2, "student_id", "student-1");
    expect(from).toHaveBeenNthCalledWith(2, "tasks");
    expect(tasks.eq).toHaveBeenCalledWith("teacher_id", "teacher-1");
    expect(tasks.in).toHaveBeenCalledWith("id", ["task-1"]);
  });

  it("filters autocomplete by title and excludes tasks already assigned", async () => {
    const tasks = query({
      data: [
        { id: "task-1", title: "Quadratic equations" },
        { id: "task-2", title: "Linear equations" },
        { id: "task-3", title: "Quadratic practice" },
      ],
      error: null,
    });
    const assignments = query({
      data: [{ task_id: "task-3" }],
      error: null,
    });
    from.mockReturnValueOnce(tasks).mockReturnValueOnce(assignments);

    await expect(
      searchAssignableTeacherTasks("teacher-1", "student-1", "QUADRATIC"),
    ).resolves.toEqual([{ id: "task-1", title: "Quadratic equations" }]);
    expect(tasks.eq).toHaveBeenCalledWith("teacher_id", "teacher-1");
    expect(assignments.eq).toHaveBeenNthCalledWith(1, "teacher_id", "teacher-1");
    expect(assignments.eq).toHaveBeenNthCalledWith(2, "student_id", "student-1");
  });

  it("inserts assignment IDs supplied by the selected teacher and student", async () => {
    const insert = query({ error: null });
    from.mockReturnValueOnce(insert);

    await expect(
      assignTeacherTaskToStudent("teacher-1", "student-1", "task-1"),
    ).resolves.toBeUndefined();
    expect(from).toHaveBeenCalledWith("student_tasks");
    expect(insert.insert).toHaveBeenCalledWith({
      teacher_id: "teacher-1",
      student_id: "student-1",
      task_id: "task-1",
    });
  });

  it("prevents duplicate assignments with a friendly database conflict error", async () => {
    const insert = query({
      error: { code: "23505", message: "duplicate key value" },
    });
    from.mockReturnValueOnce(insert);

    await expect(
      assignTeacherTaskToStudent("teacher-1", "student-1", "task-1"),
    ).rejects.toThrow("Эта задача уже назначена ученику.");
  });

  it("removes only the selected student's assignment owned by the teacher", async () => {
    const deletion = query({ error: null });
    from.mockReturnValueOnce(deletion);

    await removeTeacherStudentAssignment(
      "teacher-1",
      "student-1",
      "assignment-1",
    );
    expect(deletion.eq).toHaveBeenNthCalledWith(1, "id", "assignment-1");
    expect(deletion.eq).toHaveBeenNthCalledWith(2, "teacher_id", "teacher-1");
    expect(deletion.eq).toHaveBeenNthCalledWith(3, "student_id", "student-1");
  });

  it("lists only task IDs assigned to the current student", async () => {
    const assignments = query({
      data: [{ task_id: "task-1" }, { task_id: "task-2" }],
      error: null,
    });
    const tasks = query({
      data: [
        { id: "task-1", title: "First" },
        { id: "task-2", title: "Second" },
      ],
      error: null,
    });
    from.mockReturnValueOnce(assignments).mockReturnValueOnce(tasks);

    await expect(listAssignedStudentTasks("student-1")).resolves.toEqual([
      { id: "task-1", title: "First" },
      { id: "task-2", title: "Second" },
    ]);
    expect(assignments.eq).toHaveBeenCalledWith("student_id", "student-1");
    expect(tasks.in).toHaveBeenCalledWith("id", ["task-1", "task-2"]);
  });

  it("verifies assignment before loading structured task content", async () => {
    const assignment = query({
      data: { task_id: "task-1" },
      error: null,
    });
    const task = query({
      data: {
        id: "task-1",
        title: "Quadratic equations",
        content: { type: "math_task", unknownFutureField: true },
      },
      error: null,
    });
    from.mockReturnValueOnce(assignment).mockReturnValueOnce(task);

    await expect(getAssignedStudentTask("student-1", "task-1")).resolves
      .toMatchObject({
        id: "task-1",
        content: { type: "math_task", unknownFutureField: true },
      });
    expect(assignment.eq).toHaveBeenNthCalledWith(1, "student_id", "student-1");
    expect(assignment.eq).toHaveBeenNthCalledWith(2, "task_id", "task-1");

    const missingAssignment = query({ data: null, error: null });
    from.mockReturnValueOnce(missingAssignment);
    await expect(
      getAssignedStudentTask("student-1", "task-2"),
    ).rejects.toThrow("Эта задача не назначена вашему аккаунту.");
    expect(from).toHaveBeenCalledTimes(3);
  });
});
