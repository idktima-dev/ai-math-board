# Math Board backend

This directory contains the Supabase project configuration, the `check-solution` Edge Function, and the checked-in database migration.

## Edge Function

`supabase/functions/check-solution/index.ts` reads server-side configuration and starts the Deno handler. The handler validates incoming requests, delegates solution review to the OpenAI Responses API integration, validates the response, and returns JSON to the frontend. The function supports image-based and structured task content; Supabase gateway JWT verification is enabled in `supabase/config.toml`.

The function's wire contract is in `supabase/functions/check-solution/solutionChecker.ts`. It mirrors `../shared/solutionChecker.ts` because Supabase deploys the function from its local source tree. The frontend maintains its own HTTP type definitions in `../math-board/src/types/solutionChecker.ts`; these contracts are currently synchronized manually.

## Database scope

`supabase/migrations/20261105170000_student_task_assignments.sql` creates the student-task assignment relation, indexes, grants, and row-level security policies. It references `public.profiles`, `public.tasks`, and `public.teacher_students`, which are prerequisites and are not created by this migration. This directory does not currently provide a complete database bootstrap.

## Local checks

From this directory:

```sh
npm ci
npm test
npm run typecheck
```

The test suite uses Vitest and does not call OpenAI. Type-checking uses Deno and requires Deno to be installed. These checks do not start Supabase, connect to external services, configure credentials, or deploy the function.

The function reads `OPENAI_API_KEY` and optional `OPENAI_MODEL` and `ALLOWED_ORIGIN` values from its server environment. Do not commit environment files or put privileged configuration in the frontend. No real credentials or hosted project linkage are included here.
