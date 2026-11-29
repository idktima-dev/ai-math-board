import { createCheckSolutionHandler } from "./handler.ts";

Deno.serve(
  createCheckSolutionHandler({
    openAiApiKey: Deno.env.get("OPENAI_API_KEY"),
    openAiModel: Deno.env.get("OPENAI_MODEL"),
    allowedOrigin: Deno.env.get("ALLOWED_ORIGIN"),
  }),
);
