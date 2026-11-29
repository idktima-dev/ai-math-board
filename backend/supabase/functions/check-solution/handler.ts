import type {
  CheckSolutionError as CheckSolutionErrorResponse,
  CheckSolutionRequest,
} from "./solutionChecker.ts";
import { CheckSolutionError } from "./errors.ts";
import { checkWithOpenAI } from "./openAi.ts";
import { validateRequest } from "./validation.ts";

type HandlerConfig = {
  openAiApiKey?: string;
  openAiModel?: string;
  allowedOrigin?: string;
};

type OpenAICheck = (
  request: CheckSolutionRequest,
  apiKey: string | undefined,
  model: string | undefined,
  fetcher?: typeof fetch,
  onStage?: (stage: "first" | "second", event: "started" | "completed") => void,
) => ReturnType<typeof checkWithOpenAI>;

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };
const DEFAULT_LOCAL_ORIGIN = "http://localhost:5173";

function getAllowedOrigin(allowedOrigin: string | undefined): string {
  return allowedOrigin ?? DEFAULT_LOCAL_ORIGIN;
}

function isAllowedOrigin(request: Request, allowedOrigin: string) {
  const origin = request.headers.get("origin");
  return !origin || allowedOrigin === "*" || origin === allowedOrigin;
}

function createCorsHeaders(
  request: Request,
  allowedOrigin: string,
): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Headers":
      "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  });
  const origin = request.headers.get("origin");

  if (allowedOrigin === "*") {
    headers.set("Access-Control-Allow-Origin", "*");
  } else if (origin === allowedOrigin) {
    headers.set("Access-Control-Allow-Origin", allowedOrigin);
  }

  return headers;
}

function respond(
  request: Request,
  config: HandlerConfig,
  body: unknown,
  status = 200,
): Response {
  const headers = createCorsHeaders(
    request,
    getAllowedOrigin(config.allowedOrigin),
  );
  for (const [name, value] of Object.entries(JSON_HEADERS)) {
    headers.set(name, value);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function toErrorResponse(
  error: CheckSolutionError,
): CheckSolutionErrorResponse {
  return { error: { code: error.code, message: error.message } };
}

function diagnosticText(value: string | undefined): string | undefined {
  if (!value) return value;
  return value
    .replace(/Bearer\s+[^\s"'<>]+/gi, "Bearer [REDACTED]")
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "[REDACTED_API_KEY]")
    .replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, "[REDACTED_IMAGE]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
    .slice(0, 2_000);
}

function logDiagnostic(
  requestId: string,
  event: string,
  details: Record<string, unknown> = {},
): void {
  console.info(JSON.stringify({ component: "check-solution", requestId, event, ...details }));
}

function logUnexpectedError(
  requestId: string,
  stage: string,
  error: unknown,
): void {
  const value = error instanceof Error
    ? error
    : new Error("A non-Error value was thrown.");
  console.error(JSON.stringify({
    component: "check-solution",
    requestId,
    event: "unexpected_error",
    stage,
    errorName: value.name,
    errorMessage: diagnosticText(value.message),
    stack: diagnosticText(value.stack),
  }));
}

export function createCheckSolutionHandler(
  config: HandlerConfig,
  openAiCheck: OpenAICheck = checkWithOpenAI,
) {
  return async (request: Request): Promise<Response> => {
    const requestId = crypto.randomUUID();
    const allowedOrigin = getAllowedOrigin(config.allowedOrigin);
    if (!isAllowedOrigin(request, allowedOrigin)) {
      return respond(
        request,
        config,
        {
          error: {
            code: "origin_not_allowed",
            message: "This application origin is not allowed.",
          },
        } satisfies CheckSolutionErrorResponse,
        403,
      );
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: createCorsHeaders(request, allowedOrigin),
      });
    }

    if (request.method !== "POST") {
      return respond(
        request,
        config,
        {
          error: {
            code: "method_not_allowed",
            message: "Use POST to check a solution.",
          },
        } satisfies CheckSolutionErrorResponse,
        405,
      );
    }

    logDiagnostic(requestId, "request_received");
    if (!config.openAiApiKey) {
      logDiagnostic(requestId, "configuration_missing", { secret: "OPENAI_API_KEY" });
      return respond(
        request,
        config,
        toErrorResponse(
          new CheckSolutionError(
            "missing_configuration",
            "The solution checker is not configured. Set the OPENAI_API_KEY Edge Function secret.",
            503,
          ),
        ),
        503,
      );
    }

    let stage = "validation";
    try {
      const input = await validateRequest(request);
      logDiagnostic(requestId, "validation_completed", {
        taskMode: input.taskContent ? "structured" : "image",
        hasTaskImage: Boolean(input.taskImage),
        taskContentBytes: input.taskContent
          ? new TextEncoder().encode(JSON.stringify(input.taskContent)).byteLength
          : 0,
      });
      const result = await openAiCheck(
        input,
        config.openAiApiKey,
        config.openAiModel,
        undefined,
        (currentStage, event) => {
          stage = `openai_${currentStage}`;
          logDiagnostic(requestId, `openai_${event}`, { stage: currentStage });
        },
      );
      stage = "response_serialization";
      const response = respond(request, config, result);
      logDiagnostic(requestId, "response_constructed", {
        result: result.result,
        stepCount: result.steps.length,
      });
      return response;
    } catch (error) {
      if (error instanceof CheckSolutionError) {
        logDiagnostic(requestId, "request_failed", {
          stage,
          code: error.code,
          status: error.status,
        });
        return respond(request, config, toErrorResponse(error), error.status);
      }

      logUnexpectedError(requestId, stage, error);
      return respond(
        request,
        config,
        toErrorResponse(
          new CheckSolutionError(
            "internal_error",
            "The solution checker encountered an unexpected error. Please retry.",
            500,
          ),
        ),
        500,
      );
    }
  };
}
