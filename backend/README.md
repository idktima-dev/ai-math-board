# Backend

The `backend/` directory contains the Supabase project configuration, the `check-solution` Edge Function, and the database migration currently included in this repository.

## Edge Function architecture

`supabase/functions/check-solution/index.ts` reads server-side environment configuration and starts the Deno handler. Supabase gateway JWT verification is enabled in `supabase/config.toml`. The function receives JSON from the browser frontend through Supabase Functions and returns a structured JSON review.

The handler validates the request, calls the OpenAI Responses API integration, validates the resulting review, and maps expected failures to structured error codes and HTTP responses. The OpenAI API key is read from the function environment; it is not part of the frontend or repository configuration.

## Request validation and error handling

The validation layer checks the JSON content type and request size, accepts supported PNG/JPEG/WebP image data, verifies image signatures and dimensions, and validates structured task and canvas data. The response parser checks that model output matches the expected review schema before it is returned.

Expected validation, configuration, OpenAI, timeout, refusal, and malformed-response conditions use typed errors. Diagnostic logging records request/stage information and sanitized error metadata; request images and authorization headers are not intended to be logged. The frontend maps function error codes to UI messages.

Gateway JWT verification is not the same as per-user authorization inside the function. The current function does not implement application-level per-user authorization or rate limiting.

## OpenAI integration

The function calls the OpenAI Responses API server-side. It reads `OPENAI_API_KEY` from the Deno environment, with optional `OPENAI_MODEL` and `ALLOWED_ORIGIN` settings; the implementation has a default model if no model is provided. It sends task/solution content for AI review, then validates and structures the returned result. The AI output may still be mathematically wrong: schema validation does not guarantee correctness.

No OpenAI credentials are included in this repository, and tests do not call the live API.

## Supabase and database

Supabase provides the function gateway, JWT verification, and the frontend's Auth, PostgreSQL, and Storage integration. This directory does not provide complete setup for a Supabase project.

The migration in `supabase/migrations/20261105170000_student_task_assignments.sql` creates the `student_tasks` assignment relation, indexes, grants, and row-level security policies. It references `public.profiles`, `public.tasks`, and `public.teacher_students`, which are not created by this migration. Other frontend workflows also depend on database tables/policies, OAuth configuration, and Storage objects that are not provisioned here. Treat the migration as one schema change, not a complete database bootstrap.

The Edge Function's contract is stored in `supabase/functions/check-solution/solutionChecker.ts`. It mirrors `../shared/solutionChecker.ts`, while the frontend separately defines its HTTP types in `../math-board/src/types/solutionChecker.ts`. These copies are manually synchronized; current tests exercise compatible shapes but do not automatically enforce identical source definitions.

## Tests and type-checking

From the repository root, install backend dependencies and run the local checks:

```sh
npm ci --prefix backend
npm run test:backend
npm run typecheck:backend
```

`npm run test:backend` runs the backend Vitest tests, including validation, error-handling, and function behavior using local code. It does not call OpenAI or connect to a live Supabase project. `npm run typecheck:backend` runs `deno check` and requires Deno to be installed.

No function deployment or database migration is performed by these commands.
