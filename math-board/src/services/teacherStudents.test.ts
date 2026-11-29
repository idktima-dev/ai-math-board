import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTeacherStudents } from "./teacherStudents";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("../lib/supabase", () => ({
  getSupabaseClient: () => ({ from }),
}));

describe("getTeacherStudents", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("filters relationships by teacher and returns only associated profile emails", async () => {
    const relationshipsQuery = { select: vi.fn(), eq: vi.fn() };
    relationshipsQuery.select.mockReturnValue(relationshipsQuery);
    relationshipsQuery.eq.mockResolvedValue({
      data: [{ student_id: "student-1" }, { student_id: "student-2" }],
      error: null,
    });
    const profilesQuery = { select: vi.fn(), in: vi.fn() };
    profilesQuery.select.mockReturnValue(profilesQuery);
    profilesQuery.in.mockResolvedValue({
      data: [
        { id: "student-1", email: "one@example.com" },
        { id: "student-2", email: "two@example.com" },
      ],
      error: null,
    });
    from.mockReturnValueOnce(relationshipsQuery).mockReturnValueOnce(profilesQuery);

    await expect(getTeacherStudents("teacher-1")).resolves.toEqual([
      { id: "student-1", email: "one@example.com" },
      { id: "student-2", email: "two@example.com" },
    ]);
    expect(from).toHaveBeenNthCalledWith(1, "teacher_students");
    expect(relationshipsQuery.eq).toHaveBeenCalledWith(
      "teacher_id",
      "teacher-1",
    );
    expect(from).toHaveBeenNthCalledWith(2, "profiles");
    expect(profilesQuery.in).toHaveBeenCalledWith("id", [
      "student-1",
      "student-2",
    ]);
  });

  it("returns an empty list without querying profiles when no relationships exist", async () => {
    const relationshipsQuery = { select: vi.fn(), eq: vi.fn() };
    relationshipsQuery.select.mockReturnValue(relationshipsQuery);
    relationshipsQuery.eq.mockResolvedValue({ data: [], error: null });
    from.mockReturnValueOnce(relationshipsQuery);

    await expect(getTeacherStudents("teacher-1")).resolves.toEqual([]);
    expect(from).toHaveBeenCalledTimes(1);
  });

  it("reports relationship and profile query errors", async () => {
    const relationshipFailure = { select: vi.fn(), eq: vi.fn() };
    relationshipFailure.select.mockReturnValue(relationshipFailure);
    relationshipFailure.eq.mockResolvedValue({
      data: null,
      error: { message: "relationship query failed" },
    });
    from.mockReturnValueOnce(relationshipFailure);
    await expect(getTeacherStudents("teacher-1")).rejects.toThrow(
      "relationship query failed",
    );

    const relationshipsQuery = { select: vi.fn(), eq: vi.fn() };
    relationshipsQuery.select.mockReturnValue(relationshipsQuery);
    relationshipsQuery.eq.mockResolvedValue({
      data: [{ student_id: "student-1" }],
      error: null,
    });
    const profileFailure = { select: vi.fn(), in: vi.fn() };
    profileFailure.select.mockReturnValue(profileFailure);
    profileFailure.in.mockResolvedValue({
      data: null,
      error: { message: "profile query failed" },
    });
    from
      .mockReturnValueOnce(relationshipsQuery)
      .mockReturnValueOnce(profileFailure);
    await expect(getTeacherStudents("teacher-1")).rejects.toThrow(
      "profile query failed",
    );
  });
});
