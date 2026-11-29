# Math AI Solver frontend

This standalone React, TypeScript, and Vite application contains the user interface, authentication flow, role-protected teacher/student routes, task workflows, and Excalidraw-based math board.

## Integration boundaries

- `src/lib/supabase.ts` creates the browser Supabase client from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Auth, database queries, and Storage access use Supabase's browser APIs. Database permissions must be enforced by Supabase row-level security.
- `src/services/solutionChecker.ts` invokes the `check-solution` Edge Function. OpenAI access belongs to that server-side function, not this frontend.
- `src/types/solutionChecker.ts` defines the frontend's HTTP request/response types independently of the backend's deployment-local contract.

The board supports canvas work, uploaded solution images, and teacher-assigned structured tasks. Sign-in, database-backed pages, file access, and AI review require external Supabase/OpenAI configuration that is not included in this repository.

## Local checks

From this directory:

```sh
npm ci
npm test
npm run lint
npm run build
```

These checks do not deploy the application or require live service credentials. To run the Vite development server, use `npm run dev`. Service-backed UI flows will remain unavailable unless a developer separately configures a Supabase project.

If creating a local `.env.local`, use `.env.example` as a template. It contains placeholders only. Never put a Supabase service-role key, OpenAI key, or other privileged credential in a `VITE_*` variable: Vite embeds those values in browser assets.
