import { describe, expect, it } from "vitest";
import { isStudentRole, isTeacherRole } from "./authorization";

describe("teacher page authorization", () => {
  it("allows only the teacher role", () => {
    expect(isTeacherRole("teacher")).toBe(true);
    expect(isTeacherRole("student")).toBe(false);
    expect(isTeacherRole(undefined)).toBe(false);
    expect(isTeacherRole("admin")).toBe(false);
  });

  it("recognizes only the student role for assigned-task access", () => {
    expect(isStudentRole("student")).toBe(true);
    expect(isStudentRole("teacher")).toBe(false);
    expect(isStudentRole(undefined)).toBe(false);
    expect(isStudentRole("admin")).toBe(false);
  });
});
