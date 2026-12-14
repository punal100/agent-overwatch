#!/usr/bin/env node
import { runCli } from "../installer/cli.mjs";
import { formatRemediationHint, installEpipeHandler } from "../harness/tools/cli-ux.mjs";

installEpipeHandler();

try {
  const code = runCli(process.argv.slice(2));
  if (typeof code === "number" && code !== 0) process.exitCode = code;
} catch (err) {
  console.error(`Error: ${err && err.message ? err.message : String(err)}`);
  const hint = err && typeof err.code === "string" ? formatRemediationHint(err.code, { binName: "agent-overwatch" }) : null;
  if (hint) console.error(hint);
  process.exitCode = 1;
}
