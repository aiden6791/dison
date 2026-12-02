export const directories = [
  "plugins",
  "plugin-data",
  "logs",
  "cache",
  "backups",
  "crash-reports",
  "runtime",
] as const;

export const defaultFiles = {
  "dison.yml": [
    "version: 1",
    "startupTimeoutMs: 30000",
    "shutdownTimeoutMs: 10000",
    "requestTimeoutMs: 10000",
    "maxRestarts: 3",
    "restartWindowMs: 60000",
    "logRetentionDays: 30",
    "pluginFormats: { directory: true, script: true, archive: true }",
    "storage: sqlite",
    "intents: [Guilds]",
    "",
  ].join("\n"),
  ".env": "DISCORD_TOKEN=\n",
  ".gitignore": [
    ".env",
    "logs/",
    "cache/",
    "runtime/",
    "plugin-data/",
    "backups/",
    "crash-reports/",
    "",
  ].join("\n"),
} as const;
