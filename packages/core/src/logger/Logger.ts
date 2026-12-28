import { appendFile } from "node:fs/promises";
import { resolve } from "node:path";

export type LogLevel = "info" | "warn" | "error";

export class Logger {
  private readonly secrets: readonly string[];

  public constructor(
    private readonly root: string,
    secrets: readonly string[] = [],
  ) {
    this.secrets = [...secrets].sort((a, b) => b.length - a.length);
  }

  public async write(level: LogLevel, message: string): Promise<void> {
    const line = JSON.stringify({
      time: new Date().toISOString(),
      level,
      message: this.redact(message),
    });

    await appendFile(resolve(this.root, "logs", "core.log"), line + "\n", {
      mode: 0o600,
    });

    if (level === "error") {
      console.error(line);
    } else {
      console.log(line);
    }
  }

  private redact(message: string): string {
    let result = message;

    for (const secret of this.secrets) {
      if (secret) {
        result = result.split(secret).join("[REDACTED]");
      }
    }

    return result.replace(/(?:Bot|Bearer)\s+[^\s]+/gi, "[REDACTED]");
  }
}
