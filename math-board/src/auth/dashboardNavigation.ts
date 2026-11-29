export function getDashboardTaskAction(role: unknown): {
  label: "Задачи" | "К задачам";
  path: "/tasks" | "/mathboard";
} {
  return role === "teacher"
    ? { label: "Задачи", path: "/tasks" }
    : { label: "К задачам", path: "/tasks" };
}
