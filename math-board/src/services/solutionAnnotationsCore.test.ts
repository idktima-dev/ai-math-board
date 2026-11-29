import { describe, expect, it } from "vitest";
import {
  getVisibleFeedbackIndices,
  removeAiFeedbackAnnotations,
  replaceAiFeedbackAnnotations,
} from "./solutionAnnotationsCore";
import { createSubmissionGate } from "./submissionGate";

describe("AI annotation preservation", () => {
  it("removes generated notes without changing user elements", () => {
    const userText = {
      id: "student-work",
      text: "x + 2 = 4",
      customData: { color: "blue" },
    };
    const aiNote = {
      id: "generated-note",
      text: "Error: sign",
      customData: { mathBoardAiFeedback: true },
    };
    const remaining = removeAiFeedbackAnnotations([userText, aiNote]);

    expect(remaining).toEqual([userText]);
    expect(remaining[0]).toBe(userText);
  });

  it("replaces old AI notes without changing student element references", () => {
    const userText = {
      id: "student-work",
      text: "x + 2 = 4",
      customData: { color: "blue" },
    };
    const oldNote = {
      id: "old-note",
      text: "Error: sign",
      customData: { mathBoardAiFeedback: true },
    };
    const newNote = {
      id: "new-note",
      text: "Suggestion: simplify",
      customData: { mathBoardAiFeedback: true },
    };
    const updated = replaceAiFeedbackAnnotations([userText, oldNote], [
      newNote,
    ]);

    expect(updated).toEqual([userText, newNote]);
    expect(updated[0]).toBe(userText);
  });

  it("tracks only unique, valid AI feedback annotations on the scene", () => {
    expect(
      getVisibleFeedbackIndices([
        {
          customData: {
            mathBoardAiFeedback: true,
            mathBoardFeedbackIndex: 2,
          },
        },
        {
          customData: {
            mathBoardAiFeedback: true,
            mathBoardFeedbackIndex: 2,
          },
        },
        {
          customData: {
            mathBoardAiFeedback: true,
            mathBoardFeedbackIndex: -1,
          },
        },
        { customData: { mathBoardFeedbackIndex: 1 } },
      ]),
    ).toEqual([2]);
  });
});

describe("duplicate submission protection", () => {
  it("allows only one submission until the active request releases its gate", () => {
    const gate = createSubmissionGate();

    expect(gate.tryAcquire()).toBe(true);
    expect(gate.tryAcquire()).toBe(false);
    gate.release();
    expect(gate.tryAcquire()).toBe(true);
    gate.release();
  });
});
