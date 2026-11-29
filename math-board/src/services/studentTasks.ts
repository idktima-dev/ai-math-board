import { getSupabaseClient } from "../lib/supabase";
import type { TaskContent } from "./tasks";

export type StudentTask = {
  id: string;
  title: string;
};

export type StudentTaskAssignment = StudentTask & {
  assignmentId: string;
  assignedAt: string;
};

export type StructuredStudentTask = StudentTask & {
  content: TaskContent;
};

export async function listTeacherStudentAssignments(
  teacherId: string,
  studentId: string,
): Promise<StudentTaskAssignment[]> {
  const { data: assignments, error: assignmentError } = await getSupabaseClient()
    .from("student_tasks")
    .select("id, task_id, assigned_at")
    .eq("teacher_id", teacherId)
    .eq("student_id", studentId)
    .order("assigned_at", { ascending: false });
  if (assignmentError) {
    throw new Error(mapAssignmentError(assignmentError, "load"));
  }
  if (!assignments?.length) return [];

  const taskIds = assignments.flatMap((assignment) =>
    typeof assignment.task_id === "string" ? [assignment.task_id] : []
  );
  if (!taskIds.length) return [];

  const { data: tasks, error: taskError } = await getSupabaseClient()
    .from("tasks")
    .select("id, title")
    .eq("teacher_id", teacherId)
    .in("id", taskIds);
  if (taskError) throw new Error(mapAssignmentError(taskError, "load"));

  const tasksById = new Map(
    (tasks ?? []).flatMap((task) =>
      typeof task.id === "string" && typeof task.title === "string"
        ? [[task.id, task.title] as const]
        : []
    ),
  );
  return assignments.flatMap((assignment) => {
    if (
      typeof assignment.id !== "string" ||
      typeof assignment.task_id !== "string" ||
      typeof assignment.assigned_at !== "string"
    ) {
      return [];
    }
    const title = tasksById.get(assignment.task_id);
    return title
      ? [{
        assignmentId: assignment.id,
        id: assignment.task_id,
        title,
        assignedAt: assignment.assigned_at,
      }]
      : [];
  });
}

export async function searchAssignableTeacherTasks(
  teacherId: string,
  studentId: string,
  search: string,
): Promise<StudentTask[]> {
  const [tasksResult, assignmentsResult] = await Promise.all([
    getSupabaseClient()
      .from("tasks")
      .select("id, title")
      .eq("teacher_id", teacherId)
      .order("title", { ascending: true }),
    getSupabaseClient()
      .from("student_tasks")
      .select("task_id")
      .eq("teacher_id", teacherId)
      .eq("student_id", studentId),
  ]);
  if (tasksResult.error) {
    throw new Error(mapAssignmentError(tasksResult.error, "search"));
  }
  if (assignmentsResult.error) {
    throw new Error(mapAssignmentError(assignmentsResult.error, "search"));
  }

  const assignedTaskIds = new Set(
    (assignmentsResult.data ?? []).flatMap((assignment) =>
      typeof assignment.task_id === "string" ? [assignment.task_id] : []
    ),
  );
  const normalizedSearch = search.trim().toLocaleLowerCase();
  return (tasksResult.data ?? []).flatMap((task) => {
    if (
      typeof task.id !== "string" ||
      typeof task.title !== "string" ||
      assignedTaskIds.has(task.id) ||
      !task.title.toLocaleLowerCase().includes(normalizedSearch)
    ) {
      return [];
    }
    return [{ id: task.id, title: task.title }];
  });
}

export async function assignTeacherTaskToStudent(
  teacherId: string,
  studentId: string,
  taskId: string,
): Promise<void> {
  const { error } = await getSupabaseClient()
    .from("student_tasks")
    .insert({
      teacher_id: teacherId,
      student_id: studentId,
      task_id: taskId,
    });
  if (error) throw new Error(mapAssignmentError(error, "assign"));
}

export async function removeTeacherStudentAssignment(
  teacherId: string,
  studentId: string,
  assignmentId: string,
): Promise<void> {
  const { error } = await getSupabaseClient()
    .from("student_tasks")
    .delete()
    .eq("id", assignmentId)
    .eq("teacher_id", teacherId)
    .eq("student_id", studentId);
  if (error) throw new Error(mapAssignmentError(error, "remove"));
}

export async function listAssignedStudentTasks(
  studentId: string,
): Promise<StudentTask[]> {
  const { data: assignments, error: assignmentError } = await getSupabaseClient()
    .from("student_tasks")
    .select("task_id")
    .eq("student_id", studentId);
  if (assignmentError) {
    throw new Error(mapAssignmentError(assignmentError, "load"));
  }
  const taskIds = Array.from(new Set(
    (assignments ?? []).flatMap((assignment) =>
      typeof assignment.task_id === "string" ? [assignment.task_id] : []
    ),
  ));
  if (!taskIds.length) return [];

  const { data: tasks, error: taskError } = await getSupabaseClient()
    .from("tasks")
    .select("id, title")
    .in("id", taskIds);
  if (taskError) throw new Error(mapAssignmentError(taskError, "load"));

  const titlesById = new Map(
    (tasks ?? []).flatMap((task) =>
      typeof task.id === "string" && typeof task.title === "string"
        ? [[task.id, task.title] as const]
        : []
    ),
  );
  return taskIds.flatMap((id) => {
    const title = titlesById.get(id);
    return title ? [{ id, title }] : [];
  });
}

export async function getAssignedStudentTask(
  studentId: string,
  taskId: string,
): Promise<StructuredStudentTask> {
  const { data: assignment, error: assignmentError } = await getSupabaseClient()
    .from("student_tasks")
    .select("task_id")
    .eq("student_id", studentId)
    .eq("task_id", taskId)
    .maybeSingle();
  if (assignmentError) {
    throw new Error(mapAssignmentError(assignmentError, "load"));
  }
  if (!assignment) {
    throw new Error("Эта задача не назначена вашему аккаунту.");
  }

  const { data: task, error: taskError } = await getSupabaseClient()
    .from("tasks")
    .select("id, title, content")
    .eq("id", taskId)
    .single();
  if (taskError) throw new Error(mapAssignmentError(taskError, "load"));
  if (!isStructuredTask(task)) {
    throw new Error("Задача имеет неизвестный формат.");
  }
  return task;
}

function isStructuredTask(value: unknown): value is StructuredStudentTask {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const task = value as Record<string, unknown>;
  return (
    typeof task.id === "string" &&
    typeof task.title === "string" &&
    typeof task.content === "object" &&
    task.content !== null &&
    !Array.isArray(task.content)
  );
}

function mapAssignmentError(
  error: { code?: string },
  operation: "load" | "search" | "assign" | "remove",
): string {
  if (error.code === "23505") {
    return "Эта задача уже назначена ученику.";
  }
  if (error.code === "42501" || error.code === "PGRST301") {
    return "Недостаточно прав для выполнения операции с назначением.";
  }
  switch (operation) {
    case "load":
      return "Не удалось загрузить назначенные задачи.";
    case "search":
      return "Не удалось найти доступные задачи.";
    case "assign":
      return "Не удалось назначить задачу. Попробуйте ещё раз.";
    case "remove":
      return "Не удалось удалить назначение. Попробуйте ещё раз.";
  }
}
