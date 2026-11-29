import {
  convertToExcalidrawElements,
  CaptureUpdateAction,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type {
  SceneElementSummary,
  SolutionFeedback,
} from "../types/solutionChecker";
import {
  isAiFeedbackAnnotation,
  replaceAiFeedbackAnnotations,
} from "./solutionAnnotationsCore";

const FEEDBACK_STYLE = {
  error: { label: "Error", color: "#b42318", background: "#fee4e2" },
  suggestion: { label: "Suggestion", color: "#b54708", background: "#fef0c7" },
  positive: { label: "Correct", color: "#067647", background: "#d1fadf" },
  note: { label: "Note", color: "#175cd3", background: "#d1e9ff" },
} as const;

const MAX_ANCHOR_DISTANCE = 1_000;

function hasReliableAnchor(
  feedback: SolutionFeedback,
  sceneElements: SceneElementSummary[],
): feedback is SolutionFeedback & { x: number; y: number } {
  if (feedback.x === null || feedback.y === null || sceneElements.length === 0) {
    return false;
  }

  const x = feedback.x;
  const y = feedback.y;
  return sceneElements.some((element) => {
    const centerX = element.x + element.width / 2;
    const centerY = element.y + element.height / 2;
    return Math.hypot(x - centerX, y - centerY) <= MAX_ANCHOR_DISTANCE;
  });
}

export function addFeedbackAnnotations(
  api: ExcalidrawImperativeAPI,
  feedback: SolutionFeedback[],
  sceneElements: SceneElementSummary[],
): number[] {
  const anchoredFeedback = feedback.flatMap((item, index) =>
    hasReliableAnchor(item, sceneElements) ? [{ item, index }] : []
  );
  const annotationElements = anchoredFeedback.length > 0
    ? convertToExcalidrawElements(
      anchoredFeedback.map(({ item, index }) => {
        const style = FEEDBACK_STYLE[item.type];
        return {
          type: "text" as const,
          text: `${style.label}: ${item.text}`,
          x: item.x + 12,
          y: item.y + 12,
          width: 320,
          fontSize: 16,
          strokeColor: style.color,
          backgroundColor: style.background,
          fillStyle: "solid" as const,
          roughness: 0,
          customData: {
            mathBoardAiFeedback: true,
            mathBoardFeedbackIndex: index,
          },
        };
      }),
      { regenerateIds: true },
    )
    : [];

  const existingElements = api.getSceneElements();
  const updatedElements = replaceAiFeedbackAnnotations(
    existingElements,
    annotationElements,
  );
  if (updatedElements.length !== existingElements.length || annotationElements.length > 0) {
    api.updateScene({
      elements: updatedElements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  }
  return anchoredFeedback.map(({ index }) => index);
}

export function clearFeedbackAnnotations(api: ExcalidrawImperativeAPI): void {
  api.updateScene({
    elements: api.getSceneElements().filter(
      (element) => !isAiFeedbackAnnotation(element),
    ),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}
