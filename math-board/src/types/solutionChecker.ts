export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_SCENE_ELEMENTS = 150;
export const MAX_SCENE_TEXT_LENGTH = 300;

export const FEEDBACK_TYPES = [
  "error",
  "suggestion",
  "positive",
  "note",
] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const CHECK_RESULTS = [
  "correct",
  "partially_correct",
  "incorrect",
  "inconclusive",
] as const;
export type CheckResult = (typeof CHECK_RESULTS)[number];

export const CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export const COMMENT_LANGUAGES = ["ru", "en", "uk", "de"] as const;
export type CommentLanguage = (typeof COMMENT_LANGUAGES)[number];

export const STEP_STATUSES = [
  "correct",
  "incorrect",
  "unverifiable",
] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

export const SCENE_ELEMENT_TYPES = [
  "text",
  "freedraw",
  "rectangle",
  "diamond",
  "ellipse",
  "line",
  "arrow",
  "image",
  "frame",
  "magicframe",
  "embeddable",
  "iframe",
] as const;
export type SceneElementType = (typeof SCENE_ELEMENT_TYPES)[number];

export type SceneElementSummary = {
  order: number;
  type: SceneElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
};

export type CheckSolutionRequest = {
  taskImage?: string;
  taskContent?: Record<string, unknown>;
  solutionImage: string;
  commentLanguage: CommentLanguage;
  sceneElements?: SceneElementSummary[];
  taskContext?: string;
};

export type ReviewedSolutionStep = {
  order: number;
  originalText: string;
  expressionLatex: string;
  status: StepStatus;
  comment: string;
  correctionLatex: string | null;
  correctionExplanation: string | null;
  confidence: ConfidenceLevel;
};

export type SolutionFeedback = {
  type: FeedbackType;
  text: string;
  x: number | null;
  y: number | null;
};

export type CheckSolutionResponse = {
  result: CheckResult;
  commentLanguage: CommentLanguage;
  problemStatement: string | null;
  steps: ReviewedSolutionStep[];
  summary: string;
  feedback: SolutionFeedback[];
  correctedSteps: string[];
  warnings: string[];
  confidence: ConfidenceLevel;
};

export type CheckSolutionErrorCode =
  | "invalid_request"
  | "invalid_image"
  | "payload_too_large"
  | "missing_configuration"
  | "openai_rate_limited"
  | "openai_error"
  | "openai_timeout"
  | "model_refusal"
  | "malformed_model_response"
  | "not_found"
  | "method_not_allowed"
  | "origin_not_allowed"
  | "internal_error";

export type CheckSolutionError = {
  error: {
    code: CheckSolutionErrorCode;
    message: string;
  };
};

const MAX_FEEDBACK_ITEMS = 12;
const MAX_CORRECTED_STEPS = 10;
const MAX_REVIEW_STEPS = 30;
const MAX_REVIEW_TEXT_LENGTH = 800;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBoundedCoordinate(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= 100_000
  );
}

export function parseCheckSolutionResponse(
  value: unknown,
): CheckSolutionResponse {
  if (
    !isRecord(value) ||
    !CHECK_RESULTS.includes(value.result as CheckResult) ||
    !COMMENT_LANGUAGES.includes(value.commentLanguage as CommentLanguage) ||
    !(value.problemStatement === null || (
      typeof value.problemStatement === "string" &&
      value.problemStatement.length <= MAX_REVIEW_TEXT_LENGTH
    )) ||
    !Array.isArray(value.steps) ||
    value.steps.length > MAX_REVIEW_STEPS ||
    typeof value.summary !== "string" ||
    value.summary.length === 0 ||
    value.summary.length > 800 ||
    !Array.isArray(value.feedback) ||
    value.feedback.length > MAX_FEEDBACK_ITEMS ||
    !Array.isArray(value.correctedSteps) ||
    value.correctedSteps.length > MAX_CORRECTED_STEPS ||
    !Array.isArray(value.warnings) ||
    value.warnings.length > MAX_REVIEW_STEPS ||
    !CONFIDENCE_LEVELS.includes(value.confidence as ConfidenceLevel)
  ) {
    throw new Error("The solution checker returned an invalid response.");
  }

  const steps = value.steps.map((step, index): ReviewedSolutionStep => {
    if (
      !isRecord(step) ||
      typeof step.order !== "number" ||
      !Number.isInteger(step.order) ||
      step.order < 1 ||
      typeof step.originalText !== "string" ||
      step.originalText.length > MAX_REVIEW_TEXT_LENGTH ||
      typeof step.expressionLatex !== "string" ||
      step.expressionLatex.length > MAX_REVIEW_TEXT_LENGTH ||
      !STEP_STATUSES.includes(step.status as StepStatus) ||
      typeof step.comment !== "string" ||
      step.comment.length > MAX_REVIEW_TEXT_LENGTH ||
      !(step.correctionLatex === null || (
        typeof step.correctionLatex === "string" &&
        step.correctionLatex.length <= MAX_REVIEW_TEXT_LENGTH
      )) ||
      !(step.correctionExplanation === null || (
        typeof step.correctionExplanation === "string" &&
        step.correctionExplanation.length <= MAX_REVIEW_TEXT_LENGTH
      )) ||
      !CONFIDENCE_LEVELS.includes(step.confidence as ConfidenceLevel)
    ) {
      throw new Error(
        `The solution checker returned an invalid step ${index + 1}.`,
      );
    }

    return {
      order: step.order,
      originalText: step.originalText,
      expressionLatex: step.expressionLatex,
      status: step.status as StepStatus,
      comment: step.comment,
      correctionLatex: step.correctionLatex as string | null,
      correctionExplanation: step.correctionExplanation as string | null,
      confidence: step.confidence as ConfidenceLevel,
    };
  });
  if (steps.some((step, index) => step.order !== index + 1)) {
    throw new Error("The solution checker returned steps in an invalid order.");
  }

  const feedback = value.feedback.map((item, index): SolutionFeedback => {
    if (
      !isRecord(item) ||
      !FEEDBACK_TYPES.includes(item.type as FeedbackType) ||
      typeof item.text !== "string" ||
      item.text.length === 0 ||
      item.text.length > 400 ||
      !(
        (item.x === null && item.y === null) ||
        (isBoundedCoordinate(item.x) && isBoundedCoordinate(item.y))
      )
    ) {
      throw new Error(
        `The solution checker returned invalid feedback item ${index + 1}.`,
      );
    }

    return {
      type: item.type as FeedbackType,
      text: item.text,
      x: item.x as number | null,
      y: item.y as number | null,
    };
  });

  const correctedSteps = value.correctedSteps.map((step, index) => {
    if (typeof step !== "string" || step.length === 0 || step.length > 250) {
      throw new Error(
        `The solution checker returned an invalid corrected step ${index + 1}.`,
      );
    }
    return step;
  });
  const warnings = value.warnings.map((warning, index) => {
    if (
      typeof warning !== "string" ||
      warning.length === 0 ||
      warning.length > MAX_REVIEW_TEXT_LENGTH
    ) {
      throw new Error(
        `The solution checker returned an invalid warning ${index + 1}.`,
      );
    }
    return warning;
  });

  const result = value.result as CheckResult;
  const confidence = value.confidence as ConfidenceLevel;
  if (
    (result === "correct" &&
      (steps.some((step) => step.status === "incorrect") ||
        feedback.some((item) => item.type === "error"))) ||
    (steps.some((step) =>
      step.status !== "correct" && step.comment.length === 0
    )) ||
    ((steps.length === 0 ||
      steps.every((step) => step.status === "unverifiable")) &&
      (result !== "inconclusive" ||
        confidence !== "low" ||
        warnings.length === 0))
  ) {
    throw new Error("The solution checker returned an inconsistent assessment.");
  }

  return {
    result,
    commentLanguage: value.commentLanguage as CommentLanguage,
    problemStatement: value.problemStatement as string | null,
    steps,
    summary: value.summary,
    feedback,
    correctedSteps,
    warnings,
    confidence,
  };
}
