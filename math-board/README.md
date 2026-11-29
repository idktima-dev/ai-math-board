# Frontend

The `math-board/` directory contains the browser application: a React and TypeScript UI built with Vite. It owns the sign-in flow, role-protected routes, teacher/student task pages, and the Excalidraw-based math board.

## Structure

- `src/App.tsx` selects the app routes and coordinates the board, task loading, submissions, and review.
- `src/auth/` contains session context, navigation helpers, and role checks.
- `src/pages/` contains login, callback, dashboard, student, and task screens.
- `src/components/` contains the Excalidraw board, route guards, and solution-review UI.
- `src/services/` contains Supabase data access and task/submission helpers.
- `src/types/solutionChecker.ts` defines the frontend's HTTP request and response types.

## Technologies

The frontend uses React 19, TypeScript, Vite, Excalidraw, `@supabase/supabase-js`, KaTeX/`react-katex`, Vitest, and ESLint. Wrangler configuration is included for serving a built frontend as Cloudflare static assets; this README does not instruct or perform a deployment.

## Backend communication

The browser Supabase client handles authentication, database queries, and Storage downloads. It invokes the `check-solution` Edge Function through Supabase Functions. The Edge Function validates requests and calls OpenAI server-side; the OpenAI key must never be placed in frontend configuration. The frontend validates the returned payload before displaying a typeset solution review.

The frontend API types are separately maintained from the backend function's contract. Both are currently synchronized manually; see the root README for the architecture and contract limitations.

## Local development

From the repository root, install the frontend dependencies and start Vite:

```sh
npm ci --prefix math-board
npm --prefix math-board run dev
```

The frontend reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. To run service-backed screens, copy `math-board/.env.example` to `math-board/.env.local` and supply values for a Supabase project you control. The project also needs configured Google OAuth and redirect URLs, the required tables and row-level security policies, and task images in Storage. AI review additionally requires the `check-solution` Edge Function to be available and configured with its server-side OpenAI key.

There are no real credentials in the template. Do not put service-role keys, OpenAI keys, or other privileged credentials in `VITE_*` variables: Vite includes frontend environment values in browser assets.

Frontend tests, lint, and build do not connect to Supabase or OpenAI and do not require credentials:

```sh
npm run test:frontend
npm run lint
npm run build
```

For the complete project test commands and current external-service limitations, see the root [README](../README.md).
