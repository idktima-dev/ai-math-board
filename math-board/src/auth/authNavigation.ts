const AUTH_DESTINATION_KEY = "math-ai-solver-auth-destination";

export function saveAuthDestination(destination: string): void {
  const safeDestination =
    destination === "/mathboard" || destination === "/dashboard"
      ? destination
      : "/dashboard";
  window.sessionStorage.setItem(AUTH_DESTINATION_KEY, safeDestination);
}

export function consumeAuthDestination(): string {
  const destination = window.sessionStorage.getItem(AUTH_DESTINATION_KEY);
  window.sessionStorage.removeItem(AUTH_DESTINATION_KEY);
  return destination === "/mathboard" || destination === "/dashboard"
    ? destination
    : "/dashboard";
}

export function getOAuthError(): string | null {
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const description =
    params.get("error_description") ??
    hash.get("error_description") ??
    params.get("error") ??
    hash.get("error");
  return description;
}

export function navigate(path: string): void {
  window.location.assign(path);
}

export function getMathBoardBackPath(search: string): "/tasks" | "/dashboard" {
  const params = new URLSearchParams(search);
  return params.get("taskId") &&
      (params.get("from") === "tasks" ||
        params.get("from") === "student-tasks")
    ? "/tasks"
    : "/dashboard";
}
