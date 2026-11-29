export function isTeacherRole(role: unknown): role is "teacher" {
  return role === "teacher";
}

export function isStudentRole(role: unknown): role is "student" {
  return role === "student";
}
