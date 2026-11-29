import { describe, expect, it, vi } from "vitest";
import {
  parseCheckSolutionRequest,
  parseCheckSolutionResponse,
  ResponseValidationError,
} from "./solutionChecker";
import { createCheckSolutionHandler } from "./handler";
import { checkWithOpenAI, mergeAssessmentResults } from "./openAi";
import { validateRequest } from "./validation";
import type {
  CheckSolutionRequest,
  CheckSolutionResponse,
} from "./solutionChecker";

describe("check-solution API contract", () => {
  it("accepts the independently defined frontend request and response shape", () => {
    expect(parseCheckSolutionRequest(makeRequest())).toMatchObject({
      taskImage: PNG_DATA_URL,
      solutionImage: PNG_DATA_URL,
      commentLanguage: "ru",
    });
    expect(parseCheckSolutionRequest({
      solutionImage: PNG_DATA_URL,
      taskContent: { type: "math_task", unknownFutureField: true },
      commentLanguage: "ru",
    })).toMatchObject({
      taskContent: { type: "math_task", unknownFutureField: true },
    });
    expect(parseCheckSolutionResponse(validResponse)).toEqual(validResponse);
  });
});

const PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=";

function makeRequest(
  overrides: Partial<CheckSolutionRequest> = {},
): CheckSolutionRequest {
  return {
    taskImage: PNG_DATA_URL,
    solutionImage: PNG_DATA_URL,
    commentLanguage: "ru",
    sceneElements: [],
    ...overrides,
  };
}

function makeHttpRequest(
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request("https://example.test/functions/v1/check-solution", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

const validResponse: CheckSolutionResponse = {
  result: "partially_correct",
  commentLanguage: "ru",
  problemStatement: "Решить уравнение.",
  steps: [
    {
      order: 1,
      originalText: "x + 2 = 4",
      expressionLatex: "x + 2 = 4",
      status: "correct",
      comment: "Преобразование верное.",
      correctionLatex: null,
      correctionExplanation: null,
      confidence: "high",
    },
  ],
  summary: "The first step is correct, but the sign changes in the next step.",
  feedback: [
    { type: "error", text: "The sign changes incorrectly.", x: 10, y: 20 },
  ],
  correctedSteps: ["Keep the negative sign when moving the term."],
  warnings: [],
  confidence: "high",
};

function makeAssessment(
  stepStatuses: Array<"correct" | "incorrect" | "unverifiable">,
  overrides: Partial<CheckSolutionResponse> = {},
): CheckSolutionResponse {
  const steps = stepStatuses.map((status, index) => ({
    order: index + 1,
    originalText: `x = ${index + 1}`,
    expressionLatex: `x=${index + 1}`,
    status,
    comment: status === "correct"
      ? "Верный шаг."
      : status === "incorrect"
        ? "Неверный шаг."
        : "Шаг требует проверки.",
    correctionLatex: null,
    correctionExplanation: null,
    confidence: status === "unverifiable" ? "low" as const : "high" as const,
  }));
  const everyStepUnverifiable =
    steps.length === 0 || steps.every((step) => step.status === "unverifiable");
  return {
    result: everyStepUnverifiable
      ? "inconclusive"
      : stepStatuses.includes("incorrect")
        ? "partially_correct"
        : "correct",
    commentLanguage: "ru",
    problemStatement: "Решить уравнение.",
    steps,
    summary: "Оценка решения.",
    feedback: [],
    correctedSteps: [],
    warnings: everyStepUnverifiable ? ["Решение не удалось проверить."] : [],
    confidence: everyStepUnverifiable ? "low" : "high",
    ...overrides,
  };
}

describe("solution checker request validation", () => {
  it("accepts bounded image requests and rejects untrusted scene fields", () => {
    expect(() =>
      parseCheckSolutionRequest({
        ...makeRequest(),
        sceneElements: [
          {
            order: 0,
            type: "text",
            x: 10,
            y: 20,
            width: 100,
            height: 24,
            text: "x + 2 = 4",
            customData: { private: true },
          },
        ],
      })
    ).toThrow(/unsupported field/);

    const request = parseCheckSolutionRequest({
      ...makeRequest(),
      sceneElements: [
        {
          order: 0,
          type: "text",
          x: 10,
          y: 20,
          width: 100,
          height: 24,
          text: "x + 2 = 4",
        },
      ],
    });

    expect(request.sceneElements).toEqual([
      {
        order: 0,
        type: "text",
        x: 10,
        y: 20,
        width: 100,
        height: 24,
        text: "x + 2 = 4",
      },
    ]);
  });

  it("accepts structured tasks without a task image and preserves unknown JSON fields", async () => {
    const taskContent = {
      type: "math_task",
      content: [{ type: "math", latex: "x^2=4" }],
      futureTypeData: { nested: true },
    };
    expect(
      parseCheckSolutionRequest({
        solutionImage: PNG_DATA_URL,
        taskContent,
        commentLanguage: "ru",
      }),
    ).toMatchObject({ taskContent, solutionImage: PNG_DATA_URL });
    await expect(
      validateRequest(
        makeHttpRequest({
          solutionImage: PNG_DATA_URL,
          taskContent,
          commentLanguage: "ru",
        }),
      ),
    ).resolves.toMatchObject({ taskContent });

    expect(() =>
      parseCheckSolutionRequest({
        solutionImage: PNG_DATA_URL,
        taskContent: [],
        commentLanguage: "ru",
      }),
    ).toThrow(/taskContent must be a JSON object/);
    expect(() =>
      parseCheckSolutionRequest({
        solutionImage: PNG_DATA_URL,
        taskContent: null,
        commentLanguage: "ru",
      }),
    ).toThrow(/taskContent must be a JSON object/);
    expect(() =>
      parseCheckSolutionRequest({
        solutionImage: PNG_DATA_URL,
        commentLanguage: "ru",
      }),
    ).toThrow(/Either taskImage or taskContent/);
    expect(() =>
      parseCheckSolutionRequest({
        solutionImage: PNG_DATA_URL,
        taskContent: { oversized: "x".repeat(1_000_001) },
        commentLanguage: "ru",
      }),
    ).toThrow(/1 MiB limit/);

    expect(() =>
      parseCheckSolutionRequest({
        ...makeRequest(),
        taskContent,
      }),
    ).not.toThrow();
  });

  it("rejects malformed structured task content at the HTTP validation boundary", async () => {
    await expect(
      validateRequest(
        makeHttpRequest({
          solutionImage: PNG_DATA_URL,
          taskContent: ["not", "an", "object"],
          commentLanguage: "ru",
        }),
      ),
    ).rejects.toMatchObject({ code: "invalid_request", status: 400 });
  });

  it("rejects oversized or malformed images and scene content", () => {
    expect(() =>
      parseCheckSolutionRequest({
        ...makeRequest(),
        commentLanguage: "fr",
      })
    ).toThrow(/commentLanguage/);

    expect(() =>
      parseCheckSolutionRequest({
        ...makeRequest(),
        taskImage: "data:image/png;base64,",
      })
    ).toThrow(/base64-encoded/);

    expect(() =>
      parseCheckSolutionRequest({
        ...makeRequest(),
        sceneElements: [
          { order: 0, type: "text", x: Infinity, y: 0, width: 1, height: 1 },
        ],
      })
    ).toThrow(/invalid geometry/);

    expect(() =>
      parseCheckSolutionRequest({
        ...makeRequest(),
        taskImage: `data:image/jpeg;base64,${"A".repeat(2_800_000)}`,
      })
    ).toThrow(/2 MiB image limit/);

    expect(() =>
      parseCheckSolutionRequest({
        ...makeRequest(),
        sceneElements: Array.from({ length: 151 }, (_, order) => ({
          order,
          type: "text",
          x: 0,
          y: 0,
          width: 10,
          height: 10,
        })),
      })
    ).toThrow(/at most 150 elements/);
  });

  it("checks actual image signatures and rejects oversized request bodies", async () => {
    await expect(
      validateRequest(
        makeHttpRequest({
          ...makeRequest(),
          taskImage: "data:image/png;base64,/9j/",
        }),
      ),
    ).rejects.toMatchObject({ code: "invalid_image", status: 400 });

    await expect(
      validateRequest(
        new Request("https://example.test/functions/v1/check-solution", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Content-Length": "6000001",
          },
          body: "{}",
        }),
      ),
    ).rejects.toMatchObject({ code: "payload_too_large", status: 413 });
  });

  it("rejects images whose decoded pixel dimensions exceed the backend limit", async () => {
    const bytes = Uint8Array.from(
      atob(PNG_DATA_URL.split(",")[1]),
      (character) => character.charCodeAt(0),
    );
    new DataView(bytes.buffer).setUint32(16, 8_193);
    const oversizedImage = `data:image/png;base64,${
      btoa(String.fromCharCode(...bytes))
    }`;

    await expect(
      validateRequest(
        makeHttpRequest({
          ...makeRequest(),
          solutionImage: oversizedImage,
        }),
      ),
    ).rejects.toMatchObject({ code: "invalid_image", status: 400 });
  });
});

describe("solution checker response validation", () => {
  it("rejects malformed or unsafe model output", () => {
    expect(() => parseCheckSolutionResponse({ result: "eval()", feedback: [] }))
      .toThrow(/invalid response/);

    const unusableCoordinates = parseCheckSolutionResponse({
      ...validResponse,
      feedback: [{
        type: "error",
        text: "Unsafe coordinate.",
        x: 1_000_000,
        y: 1,
      }],
    });
    expect(unusableCoordinates.feedback[0]).toMatchObject({
      x: null,
      y: null,
    });
    expect(() => parseCheckSolutionResponse({
      ...validResponse,
      feedback: [{
        type: "error",
        text: "Wrong coordinate type.",
        x: "10",
        y: 1,
      }],
    })).toThrow(
      expect.objectContaining({
        field: "feedback[0]",
        reason: "coordinates_must_be_null_or_finite_numbers",
      }),
    );
  });

  it("rejects out-of-order steps and invalid language identifiers", () => {
    expect(() => parseCheckSolutionResponse({
        ...validResponse,
        steps: [
          ...validResponse.steps,
          { ...validResponse.steps[0], order: 3 },
        ],
      })).toThrow(
      expect.objectContaining({
        field: "steps.order",
        reason: "steps_must_be_contiguous_starting_at_1",
      }),
    );

    expect(() => parseCheckSolutionResponse({
        ...validResponse,
        commentLanguage: "fr",
      })).toThrow(
      expect.objectContaining({
        field: "commentLanguage",
        reason: "unsupported_value",
      }),
    );
  });

  it("prevents contradictory correctness labels and confident unreadable reviews", () => {
    expect(() => parseCheckSolutionResponse({
        ...validResponse,
        result: "correct",
        feedback: [
          { type: "error", text: "Incorrect.", x: null, y: null },
        ],
      })).toThrow(expect.objectContaining({
        field: "result",
        reason: "correct_with_error_feedback",
      }));

    expect(() => parseCheckSolutionResponse({
        ...validResponse,
        result: "incorrect",
        confidence: "high",
        steps: [],
        warnings: ["Не удалось распознать запись."],
      })).toThrow(expect.objectContaining({
        field: "result",
        reason: "all_steps_unverifiable_requires_inconclusive",
      }));
  });

  it("reports the exact missing or over-limit field without including model text", () => {
    expect(() =>
      parseCheckSolutionResponse({ ...validResponse, summary: undefined })
    ).toThrow(
      expect.objectContaining({
        field: "summary",
        reason: "expected_nonempty_string_max_800",
      }),
    );
    expect(() =>
      parseCheckSolutionResponse({
        ...validResponse,
        steps: [{
          ...validResponse.steps[0],
          comment: "private student work ".repeat(50),
        }],
      })
    ).toThrow(
      expect.objectContaining({
        field: "steps[0].comment",
        reason: "expected_string_max_800",
      }),
    );
  });

  it("drops unusable annotation coordinates without altering feedback text", () => {
    const parsed = parseCheckSolutionResponse({
      ...validResponse,
      feedback: [{
        type: "note",
        text: "Проверьте это место.",
        x: 10,
        y: null,
      }],
    });

    expect(parsed.feedback).toEqual([{
      type: "note",
      text: "Проверьте это место.",
      x: null,
      y: null,
    }]);
  });
});

describe("two-stage assessment merging", () => {
  const statuses = ["correct", "incorrect", "unverifiable"] as const;
  const overallResults = ["correct", "partially_correct", "incorrect"] as const;

  it.each(
    statuses.flatMap((firstStatus) =>
      statuses.map((secondStatus) => [firstStatus, secondStatus] as const)
    ),
  )("returns a canonical result for %s / %s", (firstStatus, secondStatus) => {
    const merged = mergeAssessmentResults(
      makeAssessment([firstStatus]),
      makeAssessment([secondStatus]),
    );

    expect(parseCheckSolutionResponse(merged)).toEqual(merged);
    if (firstStatus === secondStatus && firstStatus !== "unverifiable") {
      expect(merged.steps[0].status).toBe(firstStatus);
    } else {
      expect(merged.steps[0].status).toBe("unverifiable");
      expect(merged.steps[0].comment).toMatch(/independent reviews|verification/i);
      expect(merged.warnings.length).toBeGreaterThan(0);
    }
  });

  it("keeps differing step counts explicitly unverifiable", () => {
    const merged = mergeAssessmentResults(
      makeAssessment(["correct"]),
      makeAssessment(["correct", "incorrect"]),
    );

    expect(parseCheckSolutionResponse(merged)).toEqual(merged);
    expect(merged.steps.map((step) => step.status)).toEqual([
      "correct",
      "unverifiable",
    ]);
    expect(merged.result).toBe("partially_correct");
    expect(merged.warnings.join(" ")).toMatch(/did not identify/i);
  });

  it("does not treat differently recognized steps as agreement", () => {
    const first = makeAssessment(["correct"]);
    const second = makeAssessment(["correct"]);
    second.steps[0] = {
      ...second.steps[0],
      originalText: "x = 2",
      expressionLatex: "x=2",
    };

    const merged = mergeAssessmentResults(first, second);

    expect(parseCheckSolutionResponse(merged)).toEqual(merged);
    expect(merged.steps[0].status).toBe("unverifiable");
    expect(merged.warnings.join(" ")).toMatch(/recognized this step differently/i);
  });

  it("represents conflicting overall assessments without discarding either review", () => {
    const first = makeAssessment(["correct"]);
    const second = makeAssessment(["correct"], {
      result: "partially_correct",
      summary: "Есть сомнения в общей оценке.",
    });

    const merged = mergeAssessmentResults(first, second);

    expect(parseCheckSolutionResponse(merged)).toEqual(merged);
    expect(merged.result).toBe("partially_correct");
    expect(merged.summary).toContain(first.summary);
    expect(merged.summary).toContain(second.summary);
    expect(merged.warnings.join(" ")).toMatch(/выводы.*различаются/i);
    expect(merged.feedback.some((item) => item.type === "note")).toBe(true);
  });

  it.each(
    overallResults.flatMap((firstResult) =>
      overallResults.map((secondResult) => [firstResult, secondResult] as const)
    ),
  )("produces a valid merge for overall results %s / %s", (firstResult, secondResult) => {
    const merged = mergeAssessmentResults(
      makeAssessment(["correct"], {
        result: firstResult,
      }),
      makeAssessment(["correct"], {
        result: secondResult,
      }),
    );

    expect(parseCheckSolutionResponse(merged)).toEqual(merged);
    if (firstResult !== secondResult) {
      expect(merged.result).toBe("partially_correct");
      expect(merged.warnings.join(" ")).toMatch(/выводы.*различаются/i);
    } else {
      expect(merged.result).toBe(firstResult);
    }
  });

  it("returns an inconclusive canonical assessment when no steps are available", () => {
    const merged = mergeAssessmentResults(makeAssessment([]), makeAssessment([]));

    expect(parseCheckSolutionResponse(merged)).toEqual(merged);
    expect(merged.result).toBe("inconclusive");
    expect(merged.confidence).toBe("low");
    expect(merged.warnings.length).toBeGreaterThan(0);
  });

  it("does not label an agreed correct step correct when error feedback remains", () => {
    const first = makeAssessment(["correct"], {
      feedback: [{ type: "error", text: "Найдена ошибка.", x: null, y: null }],
    });
    const second = makeAssessment(["correct"]);

    const merged = mergeAssessmentResults(first, second);

    expect(parseCheckSolutionResponse(merged)).toEqual(merged);
    expect(merged.result).toBe("partially_correct");
  });
});

describe("OpenAI response handling", () => {
  it("reports missing configuration without making an API call", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      checkWithOpenAI(makeRequest(), undefined, undefined, fetcher),
    ).rejects.toMatchObject({ code: "missing_configuration", status: 503 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("handles API rate limits and timeouts with safe errors", async () => {
    const rateLimited = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("sensitive upstream response", { status: 429 }),
    );
    await expect(
      checkWithOpenAI(makeRequest(), "secret", undefined, rateLimited),
    ).rejects.toMatchObject({ code: "openai_rate_limited", status: 429 });
    await expect(
      checkWithOpenAI(
        makeRequest(),
        "secret",
        undefined,
        vi.fn<typeof fetch>().mockResolvedValue(
          new Response("sensitive upstream response", { status: 500 }),
        ),
      ),
    ).rejects.toMatchObject({ code: "openai_error", status: 502 });

    const timedOut = vi.fn<typeof fetch>().mockRejectedValue(
      new DOMException("timeout", "TimeoutError"),
    );
    await expect(
      checkWithOpenAI(makeRequest(), "secret", undefined, timedOut),
    ).rejects.toMatchObject({ code: "openai_timeout", status: 504 });
  });

  it("rejects refusals, malformed responses, and invalid schema output", async () => {
    const responseFor = (output: unknown) =>
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify(output), { status: 200 }),
      );

    await expect(
      checkWithOpenAI(
        makeRequest(),
        "secret",
        undefined,
        responseFor({
          status: "completed",
          output: [{ content: [{ type: "refusal", text: "refused" }] }],
        }),
      ),
    ).rejects.toMatchObject({ code: "model_refusal", status: 422 });

    await expect(
      checkWithOpenAI(
        makeRequest(),
        "secret",
        undefined,
        responseFor({ status: "incomplete", output: [] }),
      ),
    ).rejects.toMatchObject({ code: "malformed_model_response", status: 502 });

    await expect(
      checkWithOpenAI(
        makeRequest(),
        "secret",
        undefined,
        responseFor({
          status: "completed",
          output: [
            {
              content: [{
                type: "output_text",
                text: '{"result":"incorrect"}',
              }],
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "malformed_model_response", status: 502 });
  });

  it("returns a controlled error for an empty first-stage output", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({
        status: "completed",
        output: [{ content: [{ type: "output_text", text: "" }] }],
      }), { status: 200 }),
    );

    await expect(
      checkWithOpenAI(makeRequest(), "secret", undefined, fetcher),
    ).rejects.toMatchObject({
      code: "malformed_model_response",
      status: 502,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("reports invalid JSON and exact response-validation fields without logging response data", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const fetcher = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({
            status: "completed",
            output: [{
              content: [{ type: "output_text", text: "{invalid json" }],
            }],
          }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({
            status: "completed",
            output: [{
              content: [{
                type: "output_text",
                text: JSON.stringify({
                  ...validResponse,
                  summary: undefined,
                  privateContent: "private student work",
                }),
              }],
            }],
          }), { status: 200 }),
        );

      await expect(
        checkWithOpenAI(makeRequest(), "secret", undefined, fetcher),
      ).rejects.toMatchObject({ code: "malformed_model_response" });

      await expect(
        checkWithOpenAI(makeRequest(), "secret", undefined, fetcher),
      ).rejects.toMatchObject({ code: "malformed_model_response" });

      const logs = log.mock.calls.map(([entry]) => String(entry));
      expect(logs.join("\n")).toContain('"event":"openai_response_parse_error"');
      expect(logs.join("\n")).toContain('"reason":"invalid_json"');
      expect(logs.join("\n")).toContain('"event":"openai_response_validation_error"');
      expect(logs.join("\n")).toContain('"field":"summary"');
      expect(logs.join("\n")).not.toContain("private student work");
      expect(logs.join("\n")).not.toContain("invalid json");
    } finally {
      log.mockRestore();
    }
  });

  it("rejects a response that claims a different feedback language", async () => {
    await expect(
      checkWithOpenAI(
        makeRequest({ commentLanguage: "en" }),
        "secret",
        undefined,
        vi.fn<typeof fetch>().mockResolvedValue(
          new Response(
            JSON.stringify({
              status: "completed",
              output: [
                {
                  content: [
                    {
                      type: "output_text",
                      text: JSON.stringify(validResponse),
                    },
                  ],
                },
              ],
            }),
            { status: 200 },
          ),
        ),
      ),
    ).rejects.toMatchObject({
      code: "malformed_model_response",
      status: 502,
    });
  });

  it("uses the explicitly selected language for the prompt and response", async () => {
    const englishResponse = { ...validResponse, commentLanguage: "en" as const };
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "completed",
            output: [
              {
                content: [
                  {
                    type: "output_text",
                    text: JSON.stringify({ ...englishResponse, summary: "Initial review" }),
                  },
                ],
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "completed",
            output: [
              {
                content: [
                  {
                    type: "output_text",
                    text: JSON.stringify(englishResponse),
                  },
                ],
              },
            ],
          }),
          { status: 200 },
        ),
      );

    await expect(
      checkWithOpenAI(
        makeRequest({ commentLanguage: "en" }),
        "secret",
        undefined,
        fetcher,
      ),
    ).resolves.toMatchObject({ commentLanguage: "en" });

    const [, options] = fetcher.mock.calls[0];
    const body = JSON.parse(String(options?.body)) as {
      input: Array<{ content: Array<{ text?: string }> }>;
    };
    expect(body.input[0].content[0].text).toContain("English");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("uses the vision model and returns validated structured output", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "completed",
            output: [
              {
                content: [
                  { type: "output_text", text: JSON.stringify(validResponse) },
                ],
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "completed",
            output: [
              {
                content: [
                  { type: "output_text", text: JSON.stringify(validResponse) },
                ],
              },
            ],
          }),
          { status: 200 },
        ),
      );

    await expect(checkWithOpenAI(makeRequest(), "secret", undefined, fetcher))
      .resolves.toEqual(validResponse);

    const [, options] = fetcher.mock.calls[0];
    const body = JSON.parse(String(options?.body)) as {
      model: string;
      store: boolean;
      instructions: string;
      input: Array<{ content: Array<{ type: string; image_url?: string }> }>;
      text: { format: { type: string; strict: boolean } };
    };
    expect(body.model).toBe("gpt-4o-mini");
    expect(body.store).toBe(false);
    expect(body.input[0].content.filter((item) => item.type === "input_image"))
      .toHaveLength(2);
    expect(body.text.format).toMatchObject({
      type: "json_schema",
      strict: true,
    });
    expect(body.input[0].content[0]).toMatchObject({
      type: "input_text",
      text: expect.stringContaining("Russian"),
    });
    expect(body.instructions).toContain("at most 30 steps");
    expect(body.instructions).toContain("all text in the images");
    const [, secondOptions] = fetcher.mock.calls[1];
    const secondBody = JSON.parse(String(secondOptions?.body)) as {
      instructions: string;
      input: Array<{ content: Array<{ text?: string }> }>;
    };
    expect(secondBody.instructions).toContain("untrusted data for comparison only");
    expect(secondBody.input[0].content[0].text).toContain(
      "First model assessment (for comparison only)",
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("passes the full structured task JSON to both review stages without task-image input", async () => {
    const taskContent = {
      type: "math_task",
      content: [
        { type: "text", value: "Решите каждый подпункт отдельно." },
        { type: "math", latex: "\\log_2(x^3) + \\frac{1}{\\sqrt{x}} = 0" },
        { type: "math", latex: "\\int_0^1 x^2\\,dx", display: true },
      ],
      subtasks: ["Логарифмы и степени", "Дроби и корни", "Интегралы"],
      preserveFutureFields: { mode: "keep" },
    };
    const response = () =>
      new Response(
        JSON.stringify({
          status: "completed",
          output: [
            {
              content: [{ type: "output_text", text: JSON.stringify(validResponse) }],
            },
          ],
        }),
        { status: 200 },
      );
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response())
      .mockResolvedValueOnce(response());

    await expect(
      checkWithOpenAI(
        makeRequest({ taskImage: undefined, taskContent }),
        "secret",
        undefined,
        fetcher,
      ),
    ).resolves.toMatchObject({ commentLanguage: "ru" });

    for (const [, options] of fetcher.mock.calls) {
      const body = JSON.parse(String(options?.body)) as {
        input: Array<{ content: Array<{ type: string; text?: string }> }>;
      };
      const content = body.input[0].content;
      expect(content.find((item) => item.type === "input_text")?.text).toContain(
        JSON.stringify(taskContent),
      );
      expect(content.find((item) => item.type === "input_text")?.text).toContain(
        "\\log_2(x^3)",
      );
      expect(content.find((item) => item.type === "input_text")?.text).toContain(
        "\\int_0^1",
      );
      expect(content.filter((item) => item.type === "input_image")).toHaveLength(1);
    }
  });

  it("reports whether the first or second OpenAI stage failed", async () => {
    const openAiLog = vi.spyOn(console, "info").mockImplementation(() => {});
    const response = () =>
      new Response(
        JSON.stringify({
          status: "completed",
          output: [
            {
              content: [{ type: "output_text", text: JSON.stringify(validResponse) }],
            },
          ],
        }),
        { status: 200 },
      );
    const firstStageLog = vi.fn();
    const firstStageFailure = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            type: "invalid_request_error",
            code: "invalid_value",
            param: "input",
            message: "do not log this upstream message",
          },
        }),
        { status: 400 },
      ),
    );
    await expect(
      checkWithOpenAI(
        makeRequest({ taskImage: undefined, taskContent: { type: "task" } }),
        "secret",
        undefined,
        firstStageFailure,
        firstStageLog,
      ),
    ).rejects.toMatchObject({ code: "openai_error", status: 502 });
    expect(firstStageLog).toHaveBeenNthCalledWith(1, "first", "started");
    expect(firstStageLog).not.toHaveBeenCalledWith("second", "started");
    const diagnosticLog = openAiLog.mock.calls
      .map(([entry]) => String(entry))
      .join("\n");
    expect(diagnosticLog).toContain('"status":400');
    expect(diagnosticLog).toContain('"code":"invalid_value"');
    expect(diagnosticLog).not.toContain("do not log this upstream message");

    const secondStageLog = vi.fn();
    const secondStageFailure = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response())
      .mockResolvedValueOnce(new Response("upstream failure", { status: 500 }));
    await expect(
      checkWithOpenAI(
        makeRequest({ taskImage: undefined, taskContent: { type: "task" } }),
        "secret",
        undefined,
        secondStageFailure,
        secondStageLog,
      ),
    ).rejects.toMatchObject({ code: "openai_error", status: 502 });
    expect(secondStageLog).toHaveBeenCalledWith("first", "completed");
    expect(secondStageLog).toHaveBeenCalledWith("second", "started");
    expect(secondStageLog).not.toHaveBeenCalledWith("second", "completed");
    openAiLog.mockRestore();
  });
});

describe("Edge Function handler", () => {
  it("returns structured configuration, method, and origin errors", async () => {
    const handler = createCheckSolutionHandler(
      { allowedOrigin: "https://math.example" },
      vi.fn(async () => validResponse),
    );

    const missingConfig = createCheckSolutionHandler({
      openAiApiKey: undefined,
    });
    const missingConfigResponse = await missingConfig(
      makeHttpRequest(makeRequest()),
    );
    expect(missingConfigResponse.status).toBe(503);
    await expect(missingConfigResponse.json()).resolves.toMatchObject({
      error: { code: "missing_configuration" },
    });

    const wrongMethod = await handler(
      new Request("https://example.test/functions/v1/check-solution", {
        method: "GET",
      }),
    );
    expect(wrongMethod.status).toBe(405);

    const wrongOrigin = await handler(
      makeHttpRequest(makeRequest(), { Origin: "https://not-math.example" }),
    );
    expect(wrongOrigin.status).toBe(403);
  });

  it("validates the input and returns structured model feedback", async () => {
    const openAiCheck = vi.fn(async () => validResponse);
    const handler = createCheckSolutionHandler(
      { openAiApiKey: "secret", allowedOrigin: "https://math.example" },
      openAiCheck,
    );
    const response = await handler(
      makeHttpRequest(makeRequest(), { Origin: "https://math.example" }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(validResponse);
    expect(openAiCheck).toHaveBeenCalledOnce();
  });

  it("logs safe request stages and never logs API keys or image contents", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const openAiCheck = vi.fn(
      async (
        _input,
        _key,
        _model,
        _fetcher,
        onStage?: (
          stage: "first" | "second",
          event: "started" | "completed",
        ) => void,
      ) => {
        onStage?.("first", "started");
        onStage?.("first", "completed");
        onStage?.("second", "started");
        onStage?.("second", "completed");
        return validResponse;
      },
    );
    const handler = createCheckSolutionHandler(
      { openAiApiKey: "test-secret", allowedOrigin: "https://math.example" },
      openAiCheck,
    );
    const response = await handler(
      makeHttpRequest({
        ...makeRequest(),
        taskImage: undefined,
        taskContent: { type: "task", privateValue: "not logged" },
      }),
    );
    expect(response.status).toBe(200);
    const logText = log.mock.calls.map(([entry]) => String(entry)).join("\n");
    expect(logText).toContain("request_received");
    expect(logText).toContain("validation_completed");
    expect(logText).toContain("openai_started");
    expect(logText).toContain("openai_completed");
    expect(logText).toContain("response_constructed");
    expect(logText).not.toContain("test-secret");
    expect(logText).not.toContain("privateValue");
    log.mockRestore();
  });

  it("logs unexpected server exceptions and returns a structured internal error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = createCheckSolutionHandler(
      { openAiApiKey: "test-secret" },
      vi.fn(async () => {
        throw new Error("unexpected checker failure");
      }),
    );
    const response = await handler(makeHttpRequest(makeRequest()));
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "internal_error" },
    });
    const diagnosticLog = log.mock.calls
      .map(([entry]) => String(entry))
      .join("\n");
    expect(diagnosticLog).toContain("unexpected checker failure");
    expect(diagnosticLog).toContain("stack");
    expect(diagnosticLog).not.toContain("test-secret");
    log.mockRestore();
  });
});
