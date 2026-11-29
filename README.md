# Math AI Solve Problem

A portfolio codebase for an AI-assisted math-work review application. The source is split into a React frontend, a Supabase Edge Function backend, database migration SQL, and TypeScript request/response contracts. This repository does not include service credentials or a configured production environment.

## Architecture

```text
Browser
  └─ math-board/ (React, TypeScript, Vite, Excalidraw)
       ├─ Supabase Auth, database, and Storage client APIs
       └─ check-solution HTTP function call
            └─ backend/supabase/functions/check-solution/
                 ├─ request validation
                 ├─ OpenAI Responses API integration
                 └─ structured review response

backend/supabase/migrations/
  └─ student task assignment table and row-level security policies

shared/solutionChecker.ts
  └─ canonical TypeScript wire contract, mirrored in the Edge Function
```

The frontend owns sign-in and callback handling, role-protected teacher/student routes, task and student workflows, and the math board. It reads and writes Supabase data through the browser client, where database access depends on row-level security. The board can submit canvas work or uploaded solution images; teacher-assigned structured tasks are also supported.

The Edge Function validates requests, calls the OpenAI Responses API, validates its result, and returns a typed review. Supabase gateway JWT verification is enabled in the function configuration. OpenAI credentials are read from the function environment, never from browser code.

The wire contract exists in `shared/solutionChecker.ts` and as a deployment-local copy under the Edge Function. The frontend keeps its own matching HTTP types in `math-board/src/types/solutionChecker.ts`. These copies are intentionally separate for the independently built applications; there is currently no automated shared-contract synchronization test.

## Repository layout

```text
math-board/                         React/Vite frontend and frontend tests
backend/
  supabase/functions/check-solution/ Edge Function, validation, and tests
  supabase/migrations/               checked-in database migration(s)
shared/solutionChecker.ts           canonical request/response contract
```

The checked-in database migration is not a complete database bootstrap. It creates `student_tasks` and its policies, and references `public.profiles`, `public.tasks`, and `public.teacher_students`, which are not created by this migration. Other frontend workflows also rely on Supabase tables, policies, authentication configuration, and Storage resources that are not provisioned here.

## Local checks

Install each application's dependencies once:

```sh
npm ci --prefix math-board
npm ci --prefix backend
```

Then run from the project root:

```sh
npm test
npm run lint
npm run build
npm run typecheck:backend
```

`npm test` runs both frontend and backend unit suites. Backend type-checking requires Deno. These commands do not deploy the application or call Supabase or OpenAI.

## External configuration

The frontend's Supabase client reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from its build environment. The Edge Function reads `OPENAI_API_KEY` and optional `OPENAI_MODEL` and `ALLOWED_ORIGIN` values from its server environment. `math-board/.env.example` contains placeholders only. Do not commit `.env` files, hosted credentials, service-role keys, access tokens, private keys, or production data.

Using sign-in, database-backed pages, file storage, or AI review requires separately provisioned external services and their configuration. No such setup, deployment, or live-service validation is part of this source-only portfolio project.

## Current scope

The codebase includes frontend unit tests and backend request-validation tests. The checked-in migration covers student task assignments only; other database objects and policies described in the frontend documentation are external prerequisites rather than migrations in this repository. No production data, service credentials, or deployment state should be included when publishing.
