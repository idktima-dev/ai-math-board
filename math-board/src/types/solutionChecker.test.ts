import { describe, expect, it } from "vitest";
import {
  parseCheckSolutionResponse,
  type CheckSolutionRequest,
  type CheckSolutionResponse,
} from "./solutionChecker";

const request: CheckSolutionRequest = {
  taskContent: { type: "math_task", unknownFutureField: true },
  solutionImage:
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=",
  commentLanguage: "ru",
  sceneElements: [],
};

const response: CheckSolutionResponse = {
  result: "correct",
  commentLanguage: "ru",
  problemStatement: "Решить уравнение.",
  steps: [{
    order: 1,
    originalText: "x = 2",
    expressionLatex: "x=2",
    status: "correct",
    comment: "Решение верное.",
    correctionLatex: null,
    correctionExplanation: null,
    confidence: "high",
  }],
  summary: "Решение верное.",
  feedback: [],
  correctedSteps: [],
  warnings: [],
  confidence: "high",
};

describe("frontend check-solution API contract", () => {
  it("defines the structured-task request independently using the wire format", () => {
    expect(request).toMatchObject({
      taskContent: { type: "math_task", unknownFutureField: true },
      commentLanguage: "ru",
      sceneElements: [],
    });
    expect(request).not.toHaveProperty("taskImage");
  });

  it("accepts backend response fields and rejects unsupported contract changes", () => {
    expect(parseCheckSolutionResponse(response)).toEqual(response);
    expect(() =>
      parseCheckSolutionResponse({ ...response, result: "new_result" })
    ).toThrow(/invalid response/i);
  });
});
