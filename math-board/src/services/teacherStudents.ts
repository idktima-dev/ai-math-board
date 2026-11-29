import { getSupabaseClient } from "../lib/supabase";

export type Student = {
  id: string;
  email: string;
};

export async function getTeacherStudents(
  teacherId: string,
): Promise<Student[]> {
  const { data: relationships, error: relationshipsError } =
    await getSupabaseClient()
      .from("teacher_students")
      .select("student_id")
      .eq("teacher_id", teacherId);
  if (relationshipsError) {
    throw new Error(relationshipsError.message);
  }

  const studentIds =
    relationships?.flatMap((relationship) =>
      typeof relationship.student_id === "string" &&
      relationship.student_id.length > 0
        ? [relationship.student_id]
        : [],
    ) ?? [];
  if (studentIds.length === 0) return [];

  const { data: profiles, error: profilesError } = await getSupabaseClient()
    .from("profiles")
    .select("id, email")
    .in("id", studentIds);
  if (profilesError) {
    throw new Error(profilesError.message);
  }

  return (profiles ?? []).flatMap((profile) =>
    typeof profile.id === "string" && typeof profile.email === "string"
      ? [{ id: profile.id, email: profile.email }]
      : [],
  );
}
