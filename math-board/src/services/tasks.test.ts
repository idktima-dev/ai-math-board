import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTeacherTask,
  deleteTeacherTask,
  getTeacherTask,
  listTeacherTasks,
  normalizeTaskTitle,
  parseTaskContentJson,
} from "./tasks";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("../lib/supabase", () => ({
  getSupabaseClient: () => ({ from }),
}));

const taskContent = { type: "math_task", unknownFutureField: { keep: true } };

function queryChain(result: unknown) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    insert: vi.fn(),
    single: vi.fn(),
    delete: vi.fn(),
  };
  for (const name of ["select", "eq", "order", "insert", "delete"] as const) {
    query[name].mockReturnValue(query);
  }
  query.single.mockResolvedValue(result);
  return query;
}

describe("teacher task helpers", () => {
  beforeEach(() => vi.resetAllMocks());

  it("accepts JSON objects and preserves unknown fields", () => {
    expect(parseTaskContentJson(JSON.stringify(taskContent))).toEqual(taskContent);
    expect(() => parseTaskContentJson("{broken")).toThrow(/Некорректный JSON/);
    expect(() => parseTaskContentJson("[]")).toThrow(/должен быть объектом/);
    expect(() => parseTaskContentJson("null")).toThrow(/должен быть объектом/);
  });

  it("trims and requires a task title", () => {
    expect(normalizeTaskTitle("  Algebra  ")).toBe("Algebra");
    expect(() => normalizeTaskTitle("  ")).toThrow(/Введите название/);
  });

  it("lists only rows selected for the current teacher and orders newest first", async () => {
    const query = queryChain({
      data: [
        {
          id: "task-1",
          title: "Test",
          content: taskContent,
          created_at: "2026-01-01",
        },
      ],
      error: null,
    });
    query.order.mockResolvedValue({
      data: [
        {
          id: "task-1",
          title: "Test",
          content: taskContent,
          created_at: "2026-01-01",
        },
      ],
      error: null,
    });
    from.mockReturnValue(query);

    await expect(listTeacherTasks("teacher-1")).resolves.toHaveLength(1);
    expect(query.eq).toHaveBeenCalledWith("teacher_id", "teacher-1");
    expect(query.order).toHaveBeenCalledWith("created_at", {
      ascending: false,
    });
  });

  it("uses the authenticated teacher ID for creation and maps duplicate titles", async () => {
    const duplicateQuery = queryChain({
      data: [{ title: "Algebra" }],
      error: null,
    });
    duplicateQuery.eq.mockResolvedValue({ data: [{ title: "Algebra" }], error: null });
    from.mockReturnValueOnce(duplicateQuery);
    await expect(
      createTeacherTask("teacher-1", " algebra ", taskContent),
    ).rejects.toThrow("У вас уже есть задача с таким названием.");

    const uniqueQuery = queryChain({
      data: [],
      error: null,
    });
    uniqueQuery.eq.mockResolvedValue({ data: [], error: null });
    const insertQuery = queryChain({
      data: {
        id: "task-2",
        title: "Algebra",
        content: taskContent,
        created_at: "2026-01-01",
      },
      error: null,
    });
    from.mockReturnValueOnce(uniqueQuery).mockReturnValueOnce(insertQuery);
    await createTeacherTask("teacher-1", " Algebra ", taskContent);
    expect(insertQuery.insert).toHaveBeenCalledWith({
      teacher_id: "teacher-1",
      title: "Algebra",
      content: taskContent,
    });
  });

  it("maps a concurrent case-insensitive unique-index conflict to the friendly duplicate error", async () => {
    const uniqueQuery = queryChain({ data: [], error: null });
    uniqueQuery.eq.mockResolvedValue({ data: [], error: null });
    const insertQuery = queryChain({
      data: null,
      error: { code: "23505", message: "duplicate key value" },
    });
    from.mockReturnValueOnce(uniqueQuery).mockReturnValueOnce(insertQuery);
    await expect(
      createTeacherTask("teacher-1", "Algebra", taskContent),
    ).rejects.toThrow("У вас уже есть задача с таким названием.");
  });

  it("maps task permission failures to a safe Russian message", async () => {
    const query = queryChain({ data: [], error: null });
    query.eq.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "permission denied for table tasks" },
    });
    from.mockReturnValueOnce(query);
    await expect(
      createTeacherTask("teacher-1", "Algebra", taskContent),
    ).rejects.toThrow("Недостаточно прав для выполнения операции с задачей.");
  });

  it("filters task deletion and task loading by task and teacher IDs", async () => {
    const deleteQuery = queryChain({ error: null });
    deleteQuery.eq
      .mockReturnValueOnce(deleteQuery)
      .mockReturnValueOnce(Promise.resolve({ error: null }));
    from.mockReturnValueOnce(deleteQuery);
    await deleteTeacherTask("teacher-1", "task-1");
    expect(deleteQuery.eq).toHaveBeenNthCalledWith(1, "id", "task-1");
    expect(deleteQuery.eq).toHaveBeenNthCalledWith(2, "teacher_id", "teacher-1");

    const loadQuery = queryChain({
      data: {
        id: "task-1",
        title: "Test",
        content: taskContent,
        created_at: "2026-01-01",
      },
      error: null,
    });
    from.mockReturnValueOnce(loadQuery);
    await expect(getTeacherTask("teacher-1", "task-1")).resolves.toMatchObject({
      content: taskContent,
    });
    expect(loadQuery.eq).toHaveBeenNthCalledWith(1, "id", "task-1");
    expect(loadQuery.eq).toHaveBeenNthCalledWith(2, "teacher_id", "teacher-1");
  });
});
