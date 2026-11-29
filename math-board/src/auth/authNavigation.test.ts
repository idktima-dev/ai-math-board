import { describe, expect, it } from "vitest";
import { getMathBoardBackPath } from "./authNavigation";

describe("MathBoard back navigation", () => {
  it("returns to the task list when opened with a selected task", () => {
    expect(getMathBoardBackPath("?taskId=task-1&from=tasks")).toBe("/tasks");
    expect(getMathBoardBackPath("?taskId=task-1&from=student-tasks")).toBe(
      "/tasks",
    );
  });

  it("returns to the dashboard for the student workflow and direct visits", () => {
    expect(getMathBoardBackPath("")).toBe("/dashboard");
    expect(getMathBoardBackPath("?from=tasks")).toBe("/dashboard");
    expect(getMathBoardBackPath("?taskId=task-1")).toBe("/dashboard");
  });
});
