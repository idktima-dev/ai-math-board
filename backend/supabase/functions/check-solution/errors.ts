import type { CheckSolutionErrorCode } from "./solutionChecker.ts";

export class CheckSolutionError extends Error {
  constructor(
    readonly code: CheckSolutionErrorCode,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "CheckSolutionError";
  }
}
