import { describe, expect, it } from "vitest";
import { getDashboardTaskAction } from "./dashboardNavigation";

describe("role-based dashboard task navigation", () => {
  it("sends teachers to task management", () => {
    expect(getDashboardTaskAction("teacher")).toEqual({
      label: "Задачи",
      path: "/tasks",
    });
  });

  it("sends students to their assigned task list", () => {
    expect(getDashboardTaskAction("student")).toEqual({
      label: "К задачам",
      path: "/tasks",
    });
  });
});
