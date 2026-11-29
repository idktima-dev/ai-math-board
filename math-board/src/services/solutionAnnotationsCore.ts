type ElementWithCustomData = {
  customData?: Record<string, unknown>;
};

export function isAiFeedbackAnnotation(
  element: ElementWithCustomData,
): boolean {
  return element.customData?.mathBoardAiFeedback === true;
}

export function removeAiFeedbackAnnotations<T extends ElementWithCustomData>(
  elements: readonly T[],
): T[] {
  return elements.filter((element) => !isAiFeedbackAnnotation(element));
}

export function replaceAiFeedbackAnnotations<T extends ElementWithCustomData>(
  existingElements: readonly T[],
  newAnnotations: readonly T[],
): T[] {
  return [
    ...existingElements.filter((element) => !isAiFeedbackAnnotation(element)),
    ...newAnnotations,
  ];
}

export function getVisibleFeedbackIndices(
  elements: readonly ElementWithCustomData[],
): number[] {
  return [
    ...new Set(
      elements.flatMap((element) => {
        const index = element.customData?.mathBoardFeedbackIndex;
        return isAiFeedbackAnnotation(element) &&
            typeof index === "number" &&
            Number.isInteger(index) &&
            index >= 0
          ? [index]
          : [];
      }),
    ),
  ].sort((left, right) => left - right);
}
