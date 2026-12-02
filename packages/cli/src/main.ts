#!/usr/bin/env node

import { createProgram } from "./program.js";

createProgram()
  .parseAsync(process.argv)
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "DISON CLI failed");
    process.exitCode = 1;
  });
