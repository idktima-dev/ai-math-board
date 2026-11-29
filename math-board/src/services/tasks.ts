import { getSupabaseClient } from "../lib/supabase";

export type TaskContent = Record<string, unknown>;

export type TeacherTask = {
  id: string;
  title: string;
  content: TaskContent;
  created_at: string;
};

export function parseTaskContentJson(value: string): TaskContent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : "";
    throw new Error(`Некорректный JSON задачи.${detail}`, { cause: error });
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("JSON задачи должен быть объектом, а не массивом или null.");
  }
  return parsed as TaskContent;
}

export function normalizeTaskTitle(value: string): string {
  const title = value.trim();
  if (!title) throw new Error("Введите название задачи.");
  return title;
}

export async function listTeacherTasks(
  teacherId: string,
): Promise<TeacherTask[]> {
  const { data, error } = await getSupabaseClient()
    .from("tasks")
    .select("id, title, content, created_at")
    .eq("teacher_id", teacherId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((task) => {
    if (!isTeacherTask(task)) {
      throw new Error("Список содержит задачу с неизвестным форматом.");
    }
    return task;
  });
}

export async function createTeacherTask(
  teacherId: string,
  titleInput: string,
  content: TaskContent,
): Promise<TeacherTask> {
  const title = normalizeTaskTitle(titleInput);
  const { data: existingTasks, error: existingError } = await getSupabaseClient()
    .from("tasks")
    .select("title")
    .eq("teacher_id", teacherId);
  if (existingError) throw new Error(mapTaskDatabaseError(existingError));
  if (
    existingTasks?.some(
      (task) =>
        typeof task.title === "string" &&
      task.title.toLowerCase() === title.toLowerCase(),
    )
  ) {
    throw new Error("У вас уже есть задача с таким названием.");
  }

  const { data, error } = await getSupabaseClient()
    .from("tasks")
    .insert({ teacher_id: teacherId, title, content })
    .select("id, title, content, created_at")
    .single();
  if (error) throw new Error(mapTaskDatabaseError(error));
  if (!isTeacherTask(data)) {
    throw new Error("Не удалось прочитать созданную задачу.");
  }
  return data;
}

export async function deleteTeacherTask(
  teacherId: string,
  taskId: string,
): Promise<void> {
  const { error } = await getSupabaseClient()
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("teacher_id", teacherId);
  if (error) throw new Error(mapTaskDatabaseError(error));
}

export async function getTeacherTask(
  teacherId: string,
  taskId: string,
): Promise<TeacherTask> {
  const { data, error } = await getSupabaseClient()
    .from("tasks")
    .select("id, title, content, created_at")
    .eq("id", taskId)
    .eq("teacher_id", teacherId)
    .single();
  if (error) throw new Error(mapTaskDatabaseError(error));
  if (!isTeacherTask(data)) {
    throw new Error("Задача имеет неизвестный формат.");
  }
  return data;
}

function isTeacherTask(value: unknown): value is TeacherTask {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const task = value as Record<string, unknown>;
  return (
    typeof task.id === "string" &&
    typeof task.title === "string" &&
    typeof task.created_at === "string" &&
    typeof task.content === "object" &&
    task.content !== null &&
    !Array.isArray(task.content)
  );
}

function mapTaskDatabaseError(error: { code?: string; message: string }): string {
  if (error.code === "23505") {
    return "У вас уже есть задача с таким названием.";
  }
  if (error.code === "42501" || error.code === "PGRST301") {
    return "Недостаточно прав для выполнения операции с задачей.";
  }
  return "Не удалось выполнить операцию с задачей. Попробуйте ещё раз.";
}
