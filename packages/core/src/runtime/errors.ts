import { ZodError } from "zod";

/** Its message is written for the operator and never contains credentials, so it may be printed. */
export class StartupError extends Error {}

/** One bounded line for the redacting logger. */
export function describeError(error: unknown): string {
  const text =
    error instanceof ZodError
      ? error.issues
          .slice(0, 5)
          .map((issue) => `${issue.path.join(".") || "(top level)"}: ${issue.message}`)
          .join("; ")
      : error instanceof Error
        ? error.message || error.name
        : "Unknown error";
  return text.replace(/\s+/g, " ").slice(0, 500);
}
