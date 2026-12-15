// P12 Lane D: first-time-user CLI UX/discoverability, clig.dev ergonomics, real EPIPE handling,
// reverse-index --help, subcommand --help, stdout/stderr separation, and first-run remediation.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  AGENT_OVERWATCH_REVERSE_INDEX,
  OVERWATCH_REVERSE_INDEX,
  SUBCOMMAND_HELP,
  formatNextStepHint,
  formatRemediationHint,
  formatUnknownCommandError,
  formatUnknownFlagError,
  getSubcommandHelp,
  installEpipeHandler,
  isColorEnabled,
  levenshtein,
  styleText,
  suggestClosest,
} from "../harness/tools/cli-ux.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN_PATH = path.join(REPO_ROOT, "bin", "agent-overwatch.mjs");
const OVERWATCH_PATH = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const CLI_UX_PATH = path.join(REPO_ROOT, "harness", "tools", "cli-ux.mjs");
const ANSI_RE = /\x1b\[/;

function runBin(args, { env = process.env, cwd = REPO_ROOT } = {}) {
  return spawnSync(process.execPath, [BIN_PATH, ...args], {
    cwd,
    env,
    encoding: "utf8",
    windowsHide: true,
  });
}

function runOverwatch(args, { env = process.env, cwd = REPO_ROOT } = {}) {
  return spawnSync(process.execPath, [OVERWATCH_PATH, ...args], {
    cwd,
    env,
    encoding: "utf8",
    windowsHide: true,
  });
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("P12-D: cli-ux pure helpers cover EPIPE-safe color policy, styling, edit distance, and hints", () => {
  assert.equal(typeof installEpipeHandler, "function");
  assert.equal(levenshtein("doctor", "doctr"), 1);
  assert.equal(levenshtein("adpot", "adopt"), 2);
  assert.equal(levenshtein("", "abc"), 3);
  assert.equal(suggestClosest("doctr", ["init", "doctor", "verify"]), "doctor");
  assert.equal(suggestClosest("adpot", ["init", "adopt", "verify"]), "adopt");
  assert.equal(suggestClosest("audti", ["audit", "init"]), "audit");
  assert.equal(suggestClosest("zzzzzz", ["init", "audit"], { maxDistance: 2 }), null);
  assert.equal(suggestClosest("-", ["-h", "--help"]), null);
  assert.equal(suggestClosest("--", ["-h", "--help"]), null);
  assert.equal(suggestClosest("--strct", ["--strict", "--stage"]), "--strict");
  assert.equal(suggestClosest("--yess", ["--yes", "--force"]), "--yes");

  const unknownCmd = formatUnknownCommandError("doctr", ["init", "doctor", "audit"]);
  assert.match(unknownCmd, /Unknown command "doctr"\./);
  assert.match(unknownCmd, /Did you mean `doctor`\?/);
  assert.match(unknownCmd, /Run `agent-overwatch --help` for usage\./);
  const unknownFlag = formatUnknownFlagError("--strct", ["--strict", "--stage"], { command: "audit" });
  assert.match(unknownFlag, /Unknown or unsupported option "--strct" for "audit"\./);
  assert.match(unknownFlag, /Did you mean `--strict`\?/);
  assert.match(unknownFlag, /Run `agent-overwatch --help` for usage\./);

  assert.match(formatRemediationHint("MISSING_CONFIG"), /`agent-overwatch adopt --repo \.`/);
  assert.match(formatRemediationHint("MISSING_CONFIG"), /`agent-overwatch init --repo \.`/);
  assert.match(formatRemediationHint("NOT_GIT_REPO"), /`git init && agent-overwatch init --repo \.`/);
  assert.match(formatRemediationHint("MISSING_RCLONE"), /rclone config/);
  assert.equal(formatRemediationHint("SOMETHING_ELSE"), null);
  for (const command of ["init", "adopt", "upgrade", "doctor", "wakeup"]) {
    const hint = formatNextStepHint(command);
    assert.match(hint, /^Next: run `[^`]+`$/);
  }
  assert.equal(formatNextStepHint("unknown"), null);

  const tty = { isTTY: true };
  assert.equal(isColorEnabled({ argv: [], env: {}, stream: tty }), true);
  assert.equal(isColorEnabled({ argv: ["--no-color"], env: {}, stream: tty }), false);
  assert.equal(isColorEnabled({ argv: [], env: { NO_COLOR: "1" }, stream: tty }), false);
  assert.equal(isColorEnabled({ argv: [], env: { NO_COLOR: "anything" }, stream: tty }), false);
  assert.equal(isColorEnabled({ argv: [], env: { NO_COLOR: "" }, stream: tty }), true);
  assert.equal(isColorEnabled({ argv: ["--json"], env: {}, stream: tty }), false);
  assert.equal(isColorEnabled({ argv: [], env: {}, stream: tty, json: true }), false);
  assert.equal(isColorEnabled({ argv: [], env: {}, stream: { isTTY: false } }), false);
  assert.equal(isColorEnabled({ argv: [], env: {}, stream: null }), false);
  assert.equal(styleText("green", "ok", false), "ok");
  assert.equal(styleText("unknown-kind", "raw", true), "raw");
  assert.equal(styleText("bold", "hi", true), "\x1b[1mhi\x1b[0m");
  assert.match(styleText("cyan", "title", true), ANSI_RE);

  const expectedTasks = ["Start a new repo", "Check health & rules", "Coordinate T3 sessions", "Sync to Drive", "Prepare a release"];
  assert.equal(Array.isArray(AGENT_OVERWATCH_REVERSE_INDEX), true);
  assert.equal(Array.isArray(OVERWATCH_REVERSE_INDEX), true);
  for (const task of expectedTasks) {
    const agentEntry = AGENT_OVERWATCH_REVERSE_INDEX.find((entry) => entry.task === task);
    const overwatchEntry = OVERWATCH_REVERSE_INDEX.find((entry) => entry.task === task);
    assert.ok(agentEntry && typeof agentEntry.command === "string" && agentEntry.command.length > 0, `missing agent-overwatch task ${task}`);
    assert.ok(overwatchEntry && typeof overwatchEntry.command === "string" && overwatchEntry.command.length > 0, `missing overwatch task ${task}`);
  }
  const standaloneUsage = {
    plan: "Usage: node scripts/agent/swarm-plan.mjs ",
    query: "Usage: node scripts/agent/query-reqs.mjs ",
    outline: "Usage: node scripts/agent/code-outline.mjs ",
    record: "Usage: node scripts/agent/record-prompt.mjs ",
  };
  const overwatchRunnerCmds = new Set(["wakeup", "sync", "t3", "oc", "ag"]);
  for (const cmd of ["init", "adopt", "upgrade", "verify", "audit", "doctor", "wakeup", "prompt", "session-record", "sync", "t3", "oc", "ag", "plan", "query", "outline", "record"]) {
    assert.ok(SUBCOMMAND_HELP[cmd], `SUBCOMMAND_HELP missing ${cmd}`);
    const text = getSubcommandHelp(cmd);
    assert.match(text, /Purpose: /);
    if (standaloneUsage[cmd]) {
      assert.equal(text.includes(standaloneUsage[cmd]), true, `${cmd} must show standalone script Usage`);
    } else if (overwatchRunnerCmds.has(cmd)) {
      assert.equal(text.includes(`Usage: node scripts/agent/overwatch.mjs ${cmd}`), true, `${cmd} must show overwatch.mjs Usage`);
    } else {
      assert.equal(text.includes(`Usage: agent-overwatch ${cmd}`), true, `${cmd} must show agent-overwatch Usage`);
    }
    assert.match(text, /Options:/);
    assert.match(text, /Examples:/);
    assert.match(text, /Exit codes:/);
  }
  assert.equal(Object.prototype.hasOwnProperty.call(SUBCOMMAND_HELP, "uninstall"), false, "phantom uninstall must not exist");
});

test("P12-D: agent-overwatch --help leads with task-oriented Reverse Index groups and runnable commands", () => {
  const res = runBin(["--help"]);
  assert.equal(res.status, 0, res.stderr || res.stdout);
  assert.equal(res.stderr, "");
  assert.equal(ANSI_RE.test(res.stdout), false);
  assert.ok(res.stdout.includes("What do you want to do?"), "help must open with task-oriented prompt");
  assert.ok(res.stdout.indexOf("What do you want to do?") < res.stdout.indexOf("Everyday Commands:"), "reverse index must precede full command reference");

  const lines = res.stdout.split(/\r?\n/);
  for (const task of ["Start a new repo", "Check health & rules", "Coordinate T3 sessions", "Sync to Drive", "Prepare a release"]) {
    const line = lines.find((item) => item.trim().startsWith(task));
    assert.ok(line, `help missing task group: ${task}`);
    const command = line.slice(line.indexOf(task) + task.length).trim();
    assert.match(command, /^(?:agent-overwatch\s+\S+|node\s+\S+)/, `task "${task}" must show a runnable command`);
  }
  for (const token of ["init", "adopt", "upgrade", "verify", "audit", "doctor", "prompt", "session-record", "web-handoff", "--strict", "--brief-out", "--no-color"]) {
    assert.ok(res.stdout.includes(token), `global help missing ${token}`);
  }

  const shortHelp = runBin(["-h"]);
  assert.equal(shortHelp.status, 0, shortHelp.stderr);
  assert.equal(shortHelp.stdout, res.stdout);
});

test("P12-D: agent-overwatch <subcommand> --help and -h print focused help and exit 0", () => {
  const commands = [
    "init",
    "adopt",
    "upgrade",
    "doctor",
    "audit",
    "verify",
    "wakeup",
    "prompt",
    "session-record",
    "sync",
    "t3",
    "oc",
    "ag",
    "plan",
    "query",
    "outline",
    "record",
  ];
  const standalonePrefix = {
    plan: "node scripts/agent/swarm-plan.mjs",
    query: "node scripts/agent/query-reqs.mjs",
    outline: "node scripts/agent/code-outline.mjs",
    record: "node scripts/agent/record-prompt.mjs",
  };
  const overwatchCmds = new Set(["wakeup", "sync", "t3", "oc", "ag"]);
  const captured = {};
  for (const cmd of commands) {
    for (const flag of ["--help", "-h"]) {
      const res = runBin([cmd, flag]);
      assert.equal(res.status, 0, `${cmd} ${flag} failed: ${res.stderr}`);
      assert.equal(res.stderr, "");
      assert.equal(ANSI_RE.test(res.stdout), false);
      const expectedUsage = standalonePrefix[cmd]
        ? `Usage: ${standalonePrefix[cmd]}`
        : overwatchCmds.has(cmd)
          ? `Usage: node scripts/agent/overwatch.mjs ${cmd}`
          : `Usage: agent-overwatch ${cmd}`;
      assert.ok(res.stdout.includes(expectedUsage), `${cmd} help missing runnable usage "${expectedUsage}"`);
      for (const label of ["Purpose:", "Options:", "Examples:", "Exit codes:"]) {
        assert.ok(res.stdout.includes(label), `${cmd} help missing ${label}`);
      }
      assert.equal(res.stdout.includes("What do you want to do?"), false, `${cmd} --help must not dump global help`);
      assert.match(res.stdout, /\n  0  /, `${cmd} help must document exit code 0`);
      if (flag === "--help") captured[cmd] = res.stdout;
    }
  }
  const phantom = runBin(["uninstall", "--help"]);
  assert.equal(phantom.status, 1, "phantom uninstall --help must exit 1");
  assert.match(phantom.stderr, /Unknown command "uninstall"/);
  assert.match(captured.init, /--dry-run/);
  assert.match(captured.init, /--cockpit/);
  assert.match(captured.adopt, /--apply/);
  assert.match(captured.upgrade, /--skip-verify/);
  assert.match(captured.verify, /--skip-hooks/);
  assert.match(captured.audit, /--stage/);
  assert.match(captured.audit, /--strict/);
  assert.match(captured.doctor, /--redact-paths/);
  assert.match(captured.doctor, /cron-governance/);
  assert.match(captured.wakeup, /--strict/);
  assert.match(captured.prompt, /web-handoff\s+Pointer-only manual session handoff prompt/);
  assert.match(captured.prompt, /--brief-out/);
  assert.match(captured["session-record"], /--worker-idle-min/);
  assert.match(captured["session-record"], /--cron-role/);
  assert.match(captured["session-record"], /\.cache\/overwatch-session\.json/);
  assert.match(captured.sync, /--remote/);
  assert.match(captured.sync, /--dry-run/);
  assert.match(captured.t3, /status/);
  assert.match(captured.t3, /--plan/);
});

test("P12-D: unknown command and flag typos print Did you mean to stderr only and exit non-zero", () => {
  const commandTypos = [
    ["doctr", "doctor"],
    ["adpot", "adopt"],
    ["audti", "audit"],
  ];
  for (const [typo, suggestion] of commandTypos) {
    const res = runBin([typo]);
    assert.notEqual(res.status, 0, `${typo} must exit non-zero`);
    assert.equal(res.stdout, "", `${typo} must not write stdout`);
    assert.match(res.stderr, new RegExp(`Did you mean \`${suggestion}\`\\?`), res.stderr);
    assert.match(res.stderr, /Run `agent-overwatch --help` for usage\./);
    assert.equal(ANSI_RE.test(res.stderr), false);
  }
  const flagTypos = [
    ["init", "--yess", "--yes"],
    ["init", "--yes-please", "--yes"],
    ["audit", "--strct", "--strict"],
  ];
  for (const [cmd, typo, suggestion] of flagTypos) {
    const res = runBin([cmd, typo]);
    assert.notEqual(res.status, 0, `${cmd} ${typo} must exit non-zero`);
    assert.equal(res.stdout, "", `${cmd} ${typo} must not write stdout`);
    assert.match(res.stderr, /Did you mean/);
    assert.match(res.stderr, new RegExp(`Did you mean \`${escapeRegExp(suggestion)}\`\\?`), res.stderr);
    assert.match(res.stderr, /Run `agent-overwatch --help` for usage\./);
  }
});

test("P12-D: NO_COLOR and --no-color emit zero ANSI codes and are accepted cleanly", () => {
  const noColorEnv = runBin(["--help"], { env: { ...process.env, NO_COLOR: "1" } });
  assert.equal(noColorEnv.status, 0, noColorEnv.stderr);
  assert.equal(noColorEnv.stderr, "");
  assert.equal(ANSI_RE.test(noColorEnv.stdout), false);

  const noColorFlag = runBin(["--no-color", "--help"]);
  assert.equal(noColorFlag.status, 0, noColorFlag.stderr);
  assert.equal(noColorFlag.stderr, "");
  assert.equal(ANSI_RE.test(noColorFlag.stdout), false);
  assert.equal(noColorFlag.stdout.includes("Unknown"), false);

  const tmp = makeTempDir("overwatch-p12-color-");
  try {
    const initDry = runBin(["init", "--repo", tmp, "--dry-run", "--no-color"]);
    assert.equal(initDry.status, 0, initDry.stderr);
    assert.equal(initDry.stderr, "");
    assert.equal(ANSI_RE.test(initDry.stdout), false);
    assert.match(initDry.stdout, /DRY RUN/);

    const helpNoColor = runBin(["audit", "--help", "--no-color"]);
    assert.equal(helpNoColor.status, 0, helpNoColor.stderr);
    assert.equal(ANSI_RE.test(helpNoColor.stdout), false);
    assert.match(helpNoColor.stdout, /Purpose:/);
  } finally {
    cleanup(tmp);
  }
});

test("P12-D: --json outputs clean parseable JSON on stdout with zero ANSI or diagnostic noise", () => {
  const tmp = makeTempDir("overwatch-p12-json-");
  try {
    const initJson = runBin(["init", "--repo", tmp, "--no-docs", "--no-tests", "--cockpit", "t3", "--json"]);
    assert.equal(initJson.status, 0, initJson.stderr || initJson.stdout);
    assert.equal(initJson.stderr, "");
    assert.equal(ANSI_RE.test(initJson.stdout), false);
    assert.equal(initJson.stdout.includes("Next: run"), false);
    const initPayload = JSON.parse(initJson.stdout);
    assert.equal(initPayload.cockpit, "t3");
    assert.equal(initPayload.dryRun, false);

    const doctorJson = runBin(["doctor", "--repo", tmp, "--min-free-gib", "0.01", "--json"]);
    assert.equal(doctorJson.status, 0, doctorJson.stderr || doctorJson.stdout);
    assert.equal(doctorJson.stderr, "");
    assert.equal(ANSI_RE.test(doctorJson.stdout), false);
    const doctorPayload = JSON.parse(doctorJson.stdout);
    assert.equal(doctorPayload.healthy, true);
    assert.equal(doctorJson.stdout.includes("Next: run"), false);

    const auditJson = runBin(["audit", "--repo", tmp, "--stage", "privacy", "--json"]);
    assert.equal(auditJson.status, 0, auditJson.stderr || auditJson.stdout);
    assert.equal(auditJson.stderr, "");
    assert.equal(ANSI_RE.test(auditJson.stdout), false);
    assert.equal(typeof JSON.parse(auditJson.stdout).ok, "boolean");

    const promptJson = runBin(["prompt", "--kind", "web-schedule", "--repo", tmp, "--json"]);
    assert.equal(promptJson.status, 0, promptJson.stderr || promptJson.stdout);
    assert.equal(promptJson.stderr, "");
    assert.equal(ANSI_RE.test(promptJson.stdout), false);
    assert.equal(JSON.parse(promptJson.stdout).kind, "web-schedule");

    const versionJson = runBin(["version", "--json"]);
    assert.equal(versionJson.status, 0, versionJson.stderr);
    assert.equal(versionJson.stderr, "");
    assert.match(JSON.parse(versionJson.stdout).version, /^\d+\.\d+\.\d+$/);
  } finally {
    cleanup(tmp);
  }
});

function runBrokenPipe(args) {
  return new Promise((resolve, reject) => {
    const writer = spawn(process.execPath, args, {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stderr = "";
    let settled = false;
    let sawChunk = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      writer.kill();
      reject(new Error("EPIPE test timed out"));
    }, 15000);
    writer.stderr.setEncoding("utf8");
    writer.stderr.on("data", (data) => {
      stderr += data;
    });
    writer.stdout.on("error", () => {});
    writer.stdout.on("data", () => {
      if (sawChunk) return;
      sawChunk = true;
      // Simulate a downstream reader (for example `head -n 1`) closing the pipe after
      // the first chunk. Closing the read side forces a real EPIPE in the writer process.
      writer.stdout.destroy();
    });
    writer.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    writer.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, signal, stderr, sawChunk });
    });
  });
}

test("P12-D: real EPIPE broken-pipe exits 0 with empty stderr and zero uncaught stack trace", async () => {
  const cliUxUrl = pathToFileURL(CLI_UX_PATH).href;
  const writerScript = [
    `import { installEpipeHandler } from ${JSON.stringify(cliUxUrl)};`,
    "installEpipeHandler();",
    'const chunk = "x".repeat(65536) + "\\n";',
    "let sent = 0;",
    "function pump() {",
    "  while (sent < 500) {",
    "    sent += 1;",
    "    if (!process.stdout.write(chunk)) {",
    '      process.stdout.once("drain", pump);',
    "      return;",
    "    }",
    "  }",
    "}",
    "pump();",
  ].join("\n");

  const result = await runBrokenPipe(["--input-type=module", "-e", writerScript]);
  assert.equal(result.sawChunk, true, "writer must emit at least one chunk before pipe break");
  assert.equal(result.code, 0, `writer must exit 0 on EPIPE (signal=${result.signal}, stderr=${result.stderr})`);
  assert.equal(result.stderr, "", `EPIPE must not print an uncaught stack trace: ${result.stderr}`);
  assert.equal(result.stderr.includes("EPIPE"), false);

  // CLI help piped into a reader that closes after the first chunk must also exit cleanly.
  const cliResult = await runBrokenPipe([BIN_PATH, "--help"]);
  assert.equal(cliResult.sawChunk, true, "CLI help must emit a first chunk");
  assert.equal(cliResult.code, 0, `CLI piped help must exit 0 (signal=${cliResult.signal})`);
  assert.equal(cliResult.stderr, "");
  assert.equal(cliResult.stderr.includes("EPIPE"), false);
});

test("P12-D: first-run empty temp dir prints actionable remediation hints and applied init prints Next hint", () => {
  const emptyDir = makeTempDir("overwatch-p12-empty-");
  try {
    assert.equal(fs.existsSync(path.join(emptyDir, ".agent-harness.json")), false);
    const doctor = runBin(["doctor", "--repo", emptyDir]);
    assert.equal(doctor.status, 1, "fresh empty repo doctor must be unhealthy");
    assert.match(doctor.stdout, /Doctor: FAILED/);
    assert.equal(ANSI_RE.test(doctor.stdout + doctor.stderr), false);
    assert.match(doctor.stderr, /Hint: Not a git repository/);
    assert.match(doctor.stderr, /git init && agent-overwatch init --repo \./);
    assert.match(doctor.stderr, /Hint: Missing \.agent-harness\.json/);
    assert.match(doctor.stderr, /agent-overwatch adopt --repo \./);
    assert.match(doctor.stderr, /agent-overwatch init --repo \./);

    const verify = runBin(["verify", "--repo", emptyDir]);
    assert.equal(verify.status, 1, "fresh empty repo verify must fail");
    assert.match(verify.stdout, /Verify: FAILED/);
    assert.match(verify.stderr, /Hint: Missing \.agent-harness\.json/);
    assert.match(verify.stderr, /git init && agent-overwatch init --repo \./);
  } finally {
    cleanup(emptyDir);
  }

  const initDir = makeTempDir("overwatch-p12-init-");
  try {
    const dry = runBin(["init", "--repo", initDir, "--dry-run", "--cockpit", "t3"]);
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /DRY RUN/);
    assert.equal(dry.stdout.includes("Next: run"), false, "dry-run must not print an applied Next hint");
    assert.equal(fs.readdirSync(initDir).length, 0, "dry-run must write nothing");

    const applied = runBin(["init", "--repo", initDir, "--no-docs", "--no-tests", "--cockpit", "t3"]);
    assert.equal(applied.status, 0, applied.stderr || applied.stdout);
    assert.equal(applied.stderr, "");
    assert.match(applied.stdout, /APPLIED/);
    assert.match(applied.stdout, /Next: run `agent-overwatch verify --repo /);
    assert.equal(ANSI_RE.test(applied.stdout), false);

    const upgrade = runBin(["upgrade", "--repo", initDir, "--apply", "--skip-verify"]);
    assert.equal(upgrade.status, 0, upgrade.stderr || upgrade.stdout);
    assert.equal(upgrade.stderr, "");
    assert.match(upgrade.stdout, /APPLIED/);
    assert.match(upgrade.stdout, /Next: run `agent-overwatch verify --repo /);
  } finally {
    cleanup(initDir);
  }

  const adoptDir = makeTempDir("overwatch-p12-adopt-");
  try {
    const adopted = runBin(["adopt", "--repo", adoptDir, "--apply", "--no-docs", "--no-tests", "--cockpit", "t3"]);
    assert.equal(adopted.status, 0, adopted.stderr || adopted.stdout);
    assert.equal(adopted.stderr, "");
    assert.match(adopted.stdout, /APPLIED/);
    assert.match(adopted.stdout, /Next: run `agent-overwatch verify --repo /);
  } finally {
    cleanup(adoptDir);
  }
});

test("P12-D: adversarial audit regressions (redaction, prototype safety, -- terminator, short typos, quiet passing stderr)", () => {
  // Finding 2: prototype-chain keys rejected in getSubcommandHelp, styleText, and CLI
  assert.equal(getSubcommandHelp("constructor"), null);
  assert.equal(getSubcommandHelp("toString"), null);
  assert.equal(getSubcommandHelp("__proto__"), null);
  assert.equal(styleText("toString", "hello", true), "hello");
  assert.equal(styleText("constructor", "hello", true), "hello");
  for (const protoArg of [
    ["constructor", "--help"],
    ["toString", "--help"],
    ["help", "__proto__"],
  ]) {
    const res = runBin(protoArg);
    assert.notEqual(res.status, 0, `${protoArg.join(" ")} must reject prototype key`);
    assert.equal(res.stdout, "");
  }

  // Finding 3: -- terminator stops --help/--no-color scanning; status --help and help --help work
  assert.equal(isColorEnabled({ argv: ["init", "--", "--no-color"], env: {}, stream: { isTTY: true } }), true);
  assert.equal(isColorEnabled({ argv: ["init", "--", "--json"], env: {}, stream: { isTTY: true } }), true);
  const afterDash = runBin(["init", "--", "--help"]);
  assert.notEqual(afterDash.status, 0, "init -- --help must not treat post-terminator --help as help");
  const globalAfterDash = runBin(["--", "--help"]);
  assert.notEqual(globalAfterDash.status, 0, "-- --help must not print global help");
  const statusHelp = runBin(["status", "--help"]);
  assert.equal(statusHelp.status, 0, statusHelp.stderr);
  assert.match(statusHelp.stdout, /Agent Overwatch status/);
  assert.match(statusHelp.stdout, /Usage: agent-overwatch status/);
  const helpHelp = runBin(["help", "--help"]);
  assert.equal(helpHelp.status, 0, helpHelp.stderr);
  assert.match(helpHelp.stdout, /What do you want to do\?/);

  // Finding 4 & 6: suggestions only propose dispatchable commands and reject unrelated short strings
  assert.equal(suggestClosest("zz", ["ag", "oc", "t3", "init"]), null);
  assert.equal(suggestClosest("foo", ["ag", "oc", "t3", "init"]), null);
  const badWakeup = runBin(["wakeupp"]);
  assert.notEqual(badWakeup.status, 0);
  assert.equal(badWakeup.stderr.includes("Did you mean `wakeup`"), false);
  const badShort = runBin(["zz"]);
  assert.notEqual(badShort.status, 0);
  assert.equal(badShort.stderr.includes("Did you mean"), false);

  // Finding 7: installEpipeHandler idempotency, null safety, and non-EPIPE re-throw
  const listeners = [];
  const fakeStream = {
    on(event, fn) {
      listeners.push({ event, fn });
    },
  };
  assert.doesNotThrow(() => installEpipeHandler([null, undefined, {}, fakeStream]));
  installEpipeHandler([fakeStream]);
  assert.equal(listeners.length, 1, "installEpipeHandler must be idempotent per stream");
  assert.throws(() => listeners[0].fn(Object.assign(new Error("boom"), { code: "EIO" })), /boom/);

  // Finding 1 & 5: --redact-paths redacts Next hint, spaced paths are quoted, and passing runs keep stderr clean
  const baseDir = makeTempDir("overwatch-p12-reg ");
  const spacedRepo = path.join(baseDir, "my spaced repo");
  fs.mkdirSync(spacedRepo, { recursive: true });
  try {
    const initRes = runBin(["init", "--repo", spacedRepo, "--no-docs", "--no-tests", "--cockpit", "t3"]);
    assert.equal(initRes.status, 0, initRes.stderr || initRes.stdout);
    assert.match(initRes.stdout, /Next: run `agent-overwatch verify --repo ".*my spaced repo"`/);

    const doctorRedacted = runBin(["doctor", "--repo", spacedRepo, "--min-free-gib", "0.01", "--redact-paths"]);
    assert.equal(doctorRedacted.status, 0, doctorRedacted.stderr || doctorRedacted.stdout);
    assert.equal(doctorRedacted.stderr, "", "passing doctor must not emit stderr remediation hints");
    assert.equal(doctorRedacted.stdout.includes("my spaced repo"), false, "redacted doctor Next hint must not leak local path");
    assert.match(doctorRedacted.stdout, /Next: run `agent-overwatch verify --repo <repo>`/);

    const auditPass = runBin(["audit", "--repo", spacedRepo, "--stage", "privacy"]);
    assert.equal(auditPass.status, 0, auditPass.stderr || auditPass.stdout);
    assert.equal(auditPass.stderr, "", "passing audit must not emit stderr remediation hints");
  } finally {
    cleanup(baseDir);
  }
});

test("P12-D: help help, bare -- terminator, help -- --help, prototype-chain rejection, and global HELP tokens stay in parity across both entrypoints (R2B-P2-2/R2B-P2-3)", () => {
  const entrypoints = [
    { name: "bin/agent-overwatch.mjs", run: runBin },
    { name: "harness/tools/overwatch.mjs", run: runOverwatch },
  ];

  for (const { name, run } of entrypoints) {
    const globalHelp = run(["--help"]);
    assert.equal(globalHelp.status, 0, `${name} --help failed: ${globalHelp.stderr}`);
    assert.equal(globalHelp.stderr, "");
    assert.equal(globalHelp.stdout.includes("--yes"), true, `${name} --help must list --yes`);
    assert.match(globalHelp.stdout, /alias for doctor/i, `${name} --help must document the status alias`);
    assert.equal(globalHelp.stdout.includes("help [cmd]"), true, `${name} --help must document the help [cmd] verb`);

    const helpHelp = run(["help", "help"]);
    assert.equal(helpHelp.status, 0, `${name} help help failed: ${helpHelp.stderr}`);
    assert.equal(helpHelp.stderr, "", `${name} help help must not write stderr`);
    assert.match(helpHelp.stdout, /What do you want to do\?/);
    assert.equal(helpHelp.stdout, globalHelp.stdout, `${name} help help must print global help`);
    const helpDashHelp = run(["help", "--help"]);
    assert.equal(helpDashHelp.status, 0, `${name} help --help failed: ${helpDashHelp.stderr}`);
    assert.equal(helpHelp.stdout, helpDashHelp.stdout, `${name} help help must match help --help`);

    const helpBareDash = run(["help", "--"]);
    assert.equal(helpBareDash.status, 0, `${name} help -- failed: ${helpBareDash.stderr}`);
    assert.equal(helpBareDash.stdout, globalHelp.stdout, `${name} help -- must print global help`);

    const doctorBareDash = run(["doctor", "--"]);
    assert.equal(doctorBareDash.status, 0, `${name} doctor -- failed: ${doctorBareDash.stderr || doctorBareDash.stdout}`);
    assert.equal(ANSI_RE.test(doctorBareDash.stdout + doctorBareDash.stderr), false);

    const helpAfterDash = run(["help", "--", "--help"]);
    assert.equal(helpAfterDash.status, 1, `${name} help -- --help must fail closed`);
    assert.equal(helpAfterDash.stdout, "", `${name} help -- --help must not write stdout`);
    assert.match(helpAfterDash.stderr, /--help/);

    const helpDoctorDashHelp = run(["help", "doctor", "--help"]);
    assert.equal(helpDoctorDashHelp.status, 0, `${name} help doctor --help failed: ${helpDoctorDashHelp.stderr}`);
    assert.match(helpDoctorDashHelp.stdout, /doctor/i);

    const helpNoColorDoctor = run(["help", "--no-color", "doctor"]);
    assert.equal(helpNoColorDoctor.status, 0, `${name} help --no-color doctor failed: ${helpNoColorDoctor.stderr}`);
    assert.match(helpNoColorDoctor.stdout, /doctor/i);
    assert.equal(ANSI_RE.test(helpNoColorDoctor.stdout), false);

    const helpTypoJsn = run(["help", "--jsn"]);
    assert.equal(helpTypoJsn.status, 1, `${name} help --jsn must fail closed`);
    assert.equal(helpTypoJsn.stdout, "");
    assert.equal(helpTypoJsn.stderr.includes("--json"), false, `${name} help --jsn must not suggest unsupported --json`);

    const helpTypoTargt = run(["help", "--targt"]);
    assert.equal(helpTypoTargt.status, 1, `${name} help --targt must fail closed`);
    assert.equal(helpTypoTargt.stderr.includes("--target"), false, `${name} help --targt must not suggest unsupported --target`);

    const helpJson = run(["help", "--json"]);
    assert.equal(helpJson.status, 1, `${name} help --json must fail closed`);
    assert.equal(helpJson.stdout, "");

    const promptBareDash = run(["prompt", "--kind", "web-schedule", "--"]);
    assert.equal(promptBareDash.status, 0, `${name} prompt --kind web-schedule -- failed: ${promptBareDash.stderr}`);
    assert.ok(promptBareDash.stdout.length > 0);

    for (const rejected of [
      ["help", ""],
      ["help", "", "doctor"],
      ["help", "--", ""],
      ["help", "--help", ""],
      ["help", "-h", ""],
      ["help", "doctor", ""],
      ["help", "help", ""],
      ["help", "--no-color", "doctor", ""],
      ["help", "help", "help"],
      ["help", "--help", "doctor"],
      ["help", "--", "help"],
      ["help", "--", "doctor"],
      ["--help", "--", "foo"],
      ["doctor", "--help", "--", "foo"],
      ["doctor", "--", "foo"],
      ["prompt", "--kind", "web-schedule", "--", "--repo", "."],
      ["prompt", "--kind", "web-schedule", "--", "--target", "."],
      ["session-record", "--", "--repo", "."],
    ]) {
      const res = run(rejected);
      assert.equal(res.status, 1, `${name} ${rejected.join(" ")} must fail closed`);
      assert.equal(res.stdout, "", `${name} ${rejected.join(" ")} must not write stdout`);
    }

    for (const protoArg of [
      ["help", "__proto__"],
      ["help", "constructor"],
      ["help", "toString"],
      ["help", "--", "__proto__"],
      ["help", "--", "constructor"],
      ["help", "--", "toString"],
      ["__proto__", "--help"],
      ["constructor", "--help"],
      ["toString", "--help"],
    ]) {
      const res = run(protoArg);
      assert.equal(res.status, 1, `${name} ${protoArg.join(" ")} must exit 1`);
      assert.equal(res.stdout, "", `${name} ${protoArg.join(" ")} must not write stdout`);
    }
  }
});
