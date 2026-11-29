# AI Math Board

An interactive mathematical whiteboard with AI-assisted solution checking. Students can work on a digital board or submit a photo of handwritten work; the prototype sends the work to a server-side checker and presents a structured review.

## Project Status

**Prototype / In Development**

The application is actively being developed. Core frontend flows and the solution-checking function are implemented, but the project is not a turnkey or production-ready application. Some functionality depends on external Supabase resources that are not provisioned by this repository, and the checked-in database migration is incomplete.

## Project Overview

Students often need feedback on the reasoning between a math problem and its final answer. AI Math Board explores an interactive workspace where students can write or draw a solution, then request step-by-step AI-assisted feedback. Teachers are the other intended users: the frontend includes teacher task and student-assignment flows.

The React frontend provides an Excalidraw-based board. A student can work on the canvas or upload a PNG, JPEG, or WebP solution photo. The current board can load a task image from Supabase Storage or display a structured task assigned through the task workflow. When the user requests a check, the frontend sends the task and solution payload to the `check-solution` Supabase Edge Function. The function validates the request, calls the OpenAI Responses API, validates the model output, and returns a structured review for the frontend to display.

AI-generated feedback is not guaranteed to be correct and should be treated as a prototype aid, not authoritative grading.

## Screenshots and Demo

No application screenshots or demonstration video are currently included. Add genuine captures after configuring a suitable demo environment; do not use production or private user data.

### Application screenshots

<!-- Add screenshots under docs/screenshots/ and replace this note with Markdown image embeds. -->

_Screenshots to be added._

### Demonstration video

<!-- Add a link to a real, publicly viewable demonstration video here when one is available. -->

_Demonstration video to be added._

## Key Features

### Implemented

- An Excalidraw-based mathematical whiteboard that captures canvas work for solution checking.
- Submission of a solution photo in PNG, JPEG, or WebP format, with client-side resizing/compression.
- Loading the default task image from the `Test-Task/Test_Task.png` Supabase Storage object.
- Teacher task creation, listing, and deletion using structured JSON task content.
- Teacher/student pages for viewing linked students and assigning available tasks, plus a student task list.
- Supabase Google OAuth sign-in, session handling, and role-protected routes.
- A `check-solution` Edge Function that validates input, invokes the OpenAI Responses API, and validates structured output.
- A solution review view with typeset formulas, step statuses, comments, corrections, overall feedback, warnings, and confidence.
- Board/review UI language selection in Russian, English, Ukrainian, and German; natural-language AI feedback can be requested in those languages. Authentication and dashboard copy is currently Russian-only.
- Browser print flow for saving the solution review as a PDF.

These features are implemented in source code but require appropriately configured external services and database resources to exercise end to end.

### In Development / Planned

- Complete, reproducible Supabase database setup. Only the student-task assignment migration is checked in; it depends on other tables and policies that are not included.
- A complete local demo setup with the required Supabase Auth provider, database tables and policies, Storage object, and deployed Edge Function.
- Persistent saving of board sessions and submitted work; the board is currently session-only.
- Per-user authorization and cost/rate controls for AI checks beyond the Supabase gateway's JWT verification.
- Automated synchronization or generation of the frontend, backend, and shared API contracts.
- Broader integration and end-to-end testing against a disposable test environment.

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Excalidraw.
- **Formula rendering:** KaTeX and `react-katex`.
- **Frontend integration:** `@supabase/supabase-js` for Supabase Auth, database, Storage, and Edge Function APIs.
- **Backend:** Supabase Edge Functions running on Deno; TypeScript.
- **AI integration:** OpenAI Responses API, called server-side by the Edge Function.
- **Database:** Supabase PostgreSQL, including SQL migration and row-level security policies.
- **Tests and quality tools:** Vitest, ESLint, TypeScript compiler.
- **Hosting configuration:** Wrangler configuration for a Cloudflare Workers static-assets frontend build. This repository does not include a deployment workflow that provisions external services.

## Architecture

```mermaid
flowchart LR
    U[Student or teacher] --> FE[React and TypeScript frontend]
    FE -->|Auth, database queries, Storage| SB[Supabase services]
    SB --> DB[(Supabase PostgreSQL)]
    SB --> ST[Supabase Storage]
    FE -->|Authenticated function request| EF[check-solution Edge Function]
    EF -->|Validate request| V[Request validation]
    V -->|Server-side API request| OA[OpenAI Responses API]
    OA -->|Model response| EF
    EF -->|Validated JSON result| FE
    FE --> UI[Typeset solution review]

    SH[shared/solutionChecker.ts] -. mirrored manually .-> BC[Backend-local contract]
    FT[Frontend HTTP types] -. separate matching types .-> FE
```

The frontend uses the Supabase browser client for sign-in, role/profile and task data, Storage downloads, and invocation of the Edge Function. Supabase gateway JWT verification is enabled for the function. The function reads its OpenAI key from its server environment, not from frontend code.

The repository includes `shared/solutionChecker.ts`, a backend-local copy of that contract, and independently defined frontend HTTP types. They are not imported from a single runtime package; the copies are synchronized manually. Backend tests exercise representative frontend-compatible request and response shapes, but do not automatically prove that every copy remains identical.

The SQL migration enables row-level security for student-task assignments and references existing `profiles`, `tasks`, and `teacher_students` tables. It is not a complete database schema.

## Repository Structure

```text
.
├── README.md
├── package.json                         Root test, lint, build, and type-check scripts
├── .gitignore
├── math-board/
│   ├── README.md                        Frontend-specific setup and boundaries
│   ├── .env.example                     Placeholder-only browser configuration template
│   ├── package.json                     Frontend scripts and dependencies
│   ├── vite.config.ts
│   ├── wrangler.jsonc                   Cloudflare static-assets configuration
│   └── src/
│       ├── App.tsx                      Routes and board/review orchestration
│       ├── auth/                        Session, role, and navigation logic and tests
│       ├── components/                 Board, route guards, review UI, and tests
│       ├── pages/                       Login, dashboard, tasks, students, callback
│       ├── services/                    Supabase access, submissions, and tests
│       ├── types/                       Frontend API types and tests
│       └── i18n.ts                      Board/review translations and tests
├── backend/
│   ├── README.md                        Edge Function and migration notes
│   ├── package.json                     Backend Vitest and Deno type-check scripts
│   └── supabase/
│       ├── config.toml                  Edge Function JWT verification setting
│       ├── functions/check-solution/    Handler, validation, OpenAI integration, tests
│       └── migrations/                  Student-task assignment migration
└── shared/
    └── solutionChecker.ts               Shared request/response contract source
```

## Technical Highlights

- **Frontend/backend boundary:** the frontend invokes a named Supabase Edge Function through the Supabase client. OpenAI credentials remain server-side.
- **Request validation:** the function checks JSON shape and size, supported image formats and signatures, image dimensions, task content, and scene data before processing.
- **Model-output validation:** the response is parsed against a structured result contract before it is returned for rendering.
- **Error handling:** the function maps expected validation, configuration, OpenAI, timeout, and response errors to structured error codes; the frontend maps these to user-facing messages.
- **Database design:** the checked-in SQL defines a student-to-task assignment relation with foreign keys, indexes, grants, and row-level security policies. Its referenced schema prerequisites are not included.
- **Tests:** Vitest covers frontend navigation, authorization, services, and review rendering, and backend validation/handler behavior. The tests do not require live OpenAI calls.
- **Contract boundary:** the API types exist in separate frontend and backend source trees, with a shared contract file for reference. Contract synchronization remains manual.

## Local Development

You can inspect the source and run the unit tests without Supabase or OpenAI credentials. The frontend test, lint, and build commands operate locally; the backend unit tests do not call the OpenAI API. Backend type-checking requires Deno.

Install dependencies from the repository root:

```sh
npm ci --prefix math-board
npm ci --prefix backend
```

Start the Vite development server:

```sh
npm --prefix math-board run dev
```

The server can start without real service credentials, but the application’s Supabase-dependent authentication and data flows require a separately configured project. To exercise those flows, create `math-board/.env.local` from `math-board/.env.example` and provide a Supabase URL and browser anon key. Also configure Google OAuth redirect settings, the database tables and row-level security policies, and the required Storage objects. To exercise AI review, the Supabase function must be available with its server-side `OPENAI_API_KEY` configured. No service credentials are included here; never place a service-role key or OpenAI key in a `VITE_*` variable.

## Testing

Run these commands from the repository root after installing the dependencies above:

```sh
npm test
npm run test:frontend
npm run test:backend
npm run lint
npm run build
npm run typecheck:backend
```

`npm test` runs both Vitest suites. `npm run lint` and `npm run build` target the frontend. `npm run typecheck:backend` invokes `deno check` for the Edge Function and requires Deno. These checks do not deploy the application or connect to live Supabase or OpenAI services.

## Current Limitations

- This is a prototype, not a production-ready learning or grading platform.
- The database setup is partial. The only migration references other tables that are not created in this repository; required RLS policies and Supabase project configuration are external prerequisites.
- The default image-based task depends on a specific object in Supabase Storage.
- Board work is not persisted as a user session or history.
- JWT verification at the Supabase gateway does not add application-level per-user authorization or rate limiting inside the Edge Function.
- Model output can be inaccurate or incomplete; validation checks structure and constraints, not mathematical truth.
- The browser UI is only partly localized: board and review translations exist in four languages, while authentication/dashboard strings are Russian.
- API type definitions are duplicated across frontend and backend and can drift.
- No screenshots or demo video are included yet. No license has been specified.

## Future Improvements

- Add versioned migrations and seed data for all required tables, policies, and storage metadata.
- Provide a documented local integration environment using disposable test credentials and data.
- Add per-user authorization, quotas, and rate limiting for AI review.
- Automate API contract sharing or add a test that verifies all contract definitions stay aligned.
- Persist board sessions and provide a way to revisit previous work.
- Expand integration and end-to-end coverage, including external-service error states.
- Complete localization across authentication, dashboard, teacher, and student flows.
- Evaluate AI feedback quality with representative math problems and clear uncertainty guidance.
- Add reviewed screenshots and a short demonstration video.

## License

No license has been specified.
