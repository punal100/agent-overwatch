#!/usr/bin/env node
import { runCli } from "../installer/cli.mjs";

try {
  const code = runCli(process.argv.slice(2));
  if (typeof code === "number" && code !== 0) process.exitCode = code;
} catch (err) {
  console.error(`Error: ${err && err.message ? err.message : String(err)}`);
  process.exitCode = 1;
}
