import { getSupabaseClient } from "../lib/supabase";
import {
  parseCheckSolutionResponse,
  type CheckSolutionErrorCode,
  type CheckSolutionRequest,
  type CheckSolutionResponse,
} from "../types/solutionChecker";

const ERROR_MESSAGES: Record<CheckSolutionErrorCode, string> = {
  invalid_request: "Не удалось подготовить решение к проверке. Попробуйте ещё раз.",
  invalid_image: "Не удалось прочитать изображение задачи или решения.",
  payload_too_large: "Изображения слишком велики для проверки. Уменьшите их размер.",
  missing_configuration: "Проверка решения пока не настроена. Обратитесь к администратору.",
  openai_rate_limited: "Сервис занят. Подождите немного и попробуйте ещё раз.",
  openai_error: "Не удалось проверить решение. Попробуйте ещё раз.",
  openai_timeout: "Проверка заняла слишком много времени. Попробуйте ещё раз.",
  model_refusal: "Сервис не смог оценить это решение.",
  malformed_model_response: "Сервис вернул некорректный ответ. Попробуйте ещё раз.",
  not_found: "Сервис проверки не найден. Обратитесь к администратору.",
  method_not_allowed: "Не удалось отправить запрос на проверку.",
  origin_not_allowed: "Этот адрес приложения не разрешён для проверки.",
  internal_error: "Во время проверки произошла ошибка. Попробуйте ещё раз.",
};

export async function checkSolution(
  request: CheckSolutionRequest,
  signal: AbortSignal,
): Promise<CheckSolutionResponse> {
  const { data, error } = await getSupabaseClient().functions.invoke<unknown>(
    "check-solution",
    {
      body: request,
      signal,
    },
  );

  if (error) {
    if (error.name === "FunctionsHttpError") {
      const code = await getHttpErrorCode(error);
      throw new Error(
        code
          ? ERROR_MESSAGES[code]
          : "Не удалось проверить решение. Попробуйте ещё раз.",
      );
    }
    if (error.name === "FunctionsRelayError") {
      throw new Error("Не удалось подключиться к сервису проверки. Попробуйте ещё раз.");
    }
    throw new Error("Нет связи с сервисом проверки. Проверьте подключение и повторите попытку.");
  }

  try {
    return parseCheckSolutionResponse(data);
  } catch {
    throw new Error("Сервис проверки вернул некорректный ответ. Попробуйте ещё раз.");
  }
}

async function getHttpErrorCode(
  error: Error,
): Promise<CheckSolutionErrorCode | null> {
  const context = "context" in error ? error.context : undefined;
  if (context instanceof Response) {
    try {
      const payload: unknown = await context.clone().json();
      if (
        typeof payload === "object" &&
        payload !== null &&
        "error" in payload &&
        typeof payload.error === "object" &&
        payload.error !== null &&
        "message" in payload.error &&
        typeof payload.error.message === "string"
      ) {
        if (
          "code" in payload.error &&
          typeof payload.error.code === "string" &&
          Object.hasOwn(ERROR_MESSAGES, payload.error.code)
        ) {
          return payload.error.code as CheckSolutionErrorCode;
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}
