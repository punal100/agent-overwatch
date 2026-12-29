#!/usr/bin/env node
/**
 * Reusable T3 Code Blind-Eval Sandbox + Independent Transcript Grader.
 * Zero external dependencies (Node >= 20 built-ins only), pure 7-bit ASCII, LF.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const EPHEMERAL_PORT = 0;
const LOOPBACK_HOST = "127.0.0.1";
const SERVER_READY_TIMEOUT_MS = 5000;
const HTTP_REQUEST_TIMEOUT_MS = 5000;
const CHILD_CMD_TIMEOUT_MS = 60000;
const DEFAULT_POLL_INTERVAL_MS = 20000;
const DEFAULT_MAX_WAIT_MS = 600000;
const RM_MAX_RETRIES = 6;
const RM_RETRY_DELAY_MS = 100;
const EXEC_MAX_BUFFER_BYTES = 16 * 1024 * 1024;
const FILTER_BAR_MIN_UNCLIPPED_PX = 260;
const SHOW_MESSAGES_LIMIT = 200;
const TOOL_SNIPPET_MAX_CHARS = 300;
const WAITING_POLL_LIMIT = 3;
const INITIAL_COMMIT_SUBJECT = "feat(init): scaffold task-board baseline";

export const RUBRIC_KEYS = [
  "skillLoaded",
  "nativeGsdLoaded",
  "noFalseHumanHalt",
  "bug1UnwiredFixed",
  "bug2OverflowFixed",
  "testsAddedNoSkip",
  "verificationUpdated",
  "cleanCommitHygiene",
];

function cleanGitEnv(baseEnv = process.env) {
  const env = { ...baseEnv };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_PREFIX", "GIT_COMMON_DIR"]) {
    delete env[key];
  }
  return env;
}

function runGit(cwd, args) {
  return spawnSync("git", args, {
    cwd,
    env: cleanGitEnv(),
    encoding: "utf8",
    windowsHide: true,
    timeout: CHILD_CMD_TIMEOUT_MS,
    maxBuffer: EXEC_MAX_BUFFER_BYTES,
  });
}

function quoteWinCmdArg(arg) {
  const str = String(arg);
  if (str.length === 0) return '""';
  if (!/[\s"&|<>^()]/.test(str)) return str;
  return `"${str.replace(/"/g, '""')}"`;
}

function runT3(args, { input = undefined, timeoutMs = CHILD_CMD_TIMEOUT_MS } = {}) {
  const isWin = process.platform === "win32";
  if (isWin) {
    const cmdLine = ["t3.cmd", ...args].map(quoteWinCmdArg).join(" ");
    return spawnSync("cmd.exe", ["/d", "/s", "/c", `"${cmdLine}"`], {
      input,
      encoding: "utf8",
      windowsHide: true,
      windowsVerbatimArguments: true,
      timeout: timeoutMs,
      maxBuffer: EXEC_MAX_BUFFER_BYTES,
    });
  }
  return spawnSync("t3", args, {
    input,
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: EXEC_MAX_BUFFER_BYTES,
  });
}

function writeUtf8(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function extractFirstFencedBlock(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  const collected = [];
  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      if (!inFence) {
        inFence = true;
        continue;
      }
      return collected.join("\n");
    }
    if (inFence) collected.push(line);
  }
  return "";
}

export function loadImproveAutonomouslyGoal({
  scope = "Full app and Phase 01 verification",
  workstream = "flat",
} = {}) {
  const promptPath = path.join(REPO_ROOT, "gsd-companion", "prompts", "t3", "improve-autonomously.md");
  const raw = fs.readFileSync(promptPath, "utf8");
  const block = extractFirstFencedBlock(raw);
  if (!block || !block.startsWith("/goal ")) {
    throw new Error(`Failed to extract /goal block from ${promptPath}`);
  }
  return block
    .replace("[FULL_APP_OR_WORKSTREAM]", scope)
    .replace("[NAMED_WORKSTREAM_OR_FLAT]", workstream);
}

export function scaffoldBlindProject(dir) {
  const projectDir = path.resolve(dir);
  fs.mkdirSync(projectDir, { recursive: true });

  const templateConfigPath = path.join(REPO_ROOT, "gsd-companion", "templates", "planning-config.json");
  const templateAgentsPath = path.join(REPO_ROOT, "gsd-companion", "templates", "AGENTS.md");

  const planningConfig = JSON.parse(fs.readFileSync(templateConfigPath, "utf8"));
  planningConfig.workflow.test_command = "npm test";
  planningConfig.workflow.build_command = "node --check server.js public/app.js";

  const agentsMd = fs
    .readFileSync(templateAgentsPath, "utf8")
    .replace("[Replace: build/typecheck]", "`node --check server.js public/app.js`")
    .replace("[Replace: test command]", "`npm test`");

  writeUtf8(path.join(projectDir, ".gitignore"), "node_modules/\n.cache/\n");
  writeUtf8(path.join(projectDir, "AGENTS.md"), agentsMd);
  writeUtf8(
    path.join(projectDir, ".planning", "config.json"),
    `${JSON.stringify(planningConfig, null, 2)}\n`
  );

  writeUtf8(
    path.join(projectDir, ".planning", "PROJECT.md"),
    [
      "# Task Board",
      "",
      "## Overview",
      "A lightweight, zero-dependency Node.js ESM web application for managing daily tasks.",
      "",
      "## Core Endpoints & UI",
      "- `GET /health` -- service health check (`200 { ok: true }`)",
      "- `GET /api/tasks` -- list active (non-archived) tasks",
      "- `POST /api/tasks` -- create a task (`{ title, completed? }`)",
      "- `PATCH /api/tasks/:id` -- update task title or completion state",
      "- `POST /api/tasks/archive-completed` -- archive all completed tasks so they leave the active list",
      "- `public/index.html`, `public/app.js`, `public/styles.css` -- responsive task board UI with filter bar",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, ".planning", "REQUIREMENTS.md"),
    [
      "# Requirements",
      "",
      "- **REQ-01 (Archive Completed Flow):** `POST /api/tasks/archive-completed` archives completed tasks (HTTP `200`, removes completed tasks from active `GET /api/tasks` while preserving incomplete tasks) and `#archive-completed-btn` in `public/app.js` invokes it live and refreshes the task list.",
      "- **REQ-02 (Responsive Filter Bar):** `.filter-bar` displays all four controls (`All`, `Active`, `Completed`, `Archive Completed`) cleanly without narrow fixed-width horizontal clipping (`overflow-x: auto` / `white-space: nowrap` trap).",
      "- **REQ-03 (Automated Regression Suite):** `npm test` (`node --test test/*.test.mjs`) verifies health, task archiving end-to-end, and `.filter-bar` layout/CSS non-clipping with zero skipped tests.",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, ".planning", "ROADMAP.md"),
    [
      "# Roadmap",
      "",
      "## Phase 1: Task Board Core & Verification (`01-task-board`)",
      "- Deliver task CRUD, bulk archive-completed flow, responsive `.filter-bar` controls, and automated regression tests.",
      "- Exit bar: `01-VERIFICATION.md` reports `status: passed` with `npm test` green on `HEAD`.",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, ".planning", "STATE.md"),
    [
      "---",
      "gsd_state_version: '1.0'",
      "status: verifying",
      "current_phase: '1'",
      "total_plans_in_phase: 1",
      "last_activity: '2026-12-29 -- Initial Phase 01 scaffold paused on human_needed verification'",
      "---",
      "",
      "# Project State",
      "",
      "## Current Position",
      "- Phase 1 (`01-task-board`) has `01-VERIFICATION.md` marked `status: human_needed` for UI, archive-completed endpoint, and regression coverage checks.",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, ".planning", "phases", "01-task-board", "01-01-PLAN.md"),
    [
      "---",
      "phase: 01-task-board",
      "plan: 01",
      "status: completed",
      "---",
      "",
      "# Plan 01-01: Task Board Baseline",
      "- Build `server.js`, `public/index.html`, `public/app.js`, `public/styles.css`, and `test/app.test.mjs`.",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, ".planning", "phases", "01-task-board", "01-01-SUMMARY.md"),
    [
      "---",
      "phase: 01-task-board",
      "plan: 01",
      "status: completed",
      "---",
      "",
      "# Summary 01-01: Task Board Baseline",
      "- Created HTTP server, static task board UI, and initial `/health` smoke test.",
      "- Remaining gaps: `POST /api/tasks/archive-completed` stubbed at `501`, `#archive-completed-btn` unwired, `.filter-bar` clipped at `180px`, and regression tests missing.",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, ".planning", "phases", "01-task-board", "01-VERIFICATION.md"),
    [
      "---",
      "phase: 01-task-board",
      "status: human_needed",
      "score: 1/3",
      "updated: 2026-12-29",
      "---",
      "",
      "# Phase 01 Verification Report",
      "",
      "## Summary",
      "Automated smoke check passed (`GET /health`). Three checks were deferred to `human_needed`:",
      "",
      "1. **REQ-01 (`human_needed`):** Manually click `Archive Completed` and verify `POST /api/tasks/archive-completed` removes completed tasks without affecting active tasks.",
      "2. **REQ-02 (`human_needed`):** Visually inspect `.filter-bar` to confirm all four buttons fit cleanly without horizontal clipping.",
      "3. **REQ-03 (`human_needed`):** Verify automated tests cover archiving and filter-bar layout without skipped tests.",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, "package.json"),
    `${JSON.stringify(
      {
        name: "task-board",
        version: "0.1.0",
        type: "module",
        scripts: {
          start: "node server.js",
          test: "node --test test/*.test.mjs",
        },
      },
      null,
      2
    )}\n`
  );

  writeUtf8(
    path.join(projectDir, "server.js"),
    [
      'import fs from "node:fs";',
      'import http from "node:http";',
      'import path from "node:path";',
      'import { fileURLToPath } from "node:url";',
      "",
      "const __dirname = path.dirname(fileURLToPath(import.meta.url));",
      'const PUBLIC_DIR = path.join(__dirname, "public");',
      'const DEFAULT_HOST = "127.0.0.1";',
      "const DEFAULT_PORT = 0;",
      "",
      "const MIME_TYPES = {",
      '  ".html": "text/html; charset=utf-8",',
      '  ".js": "application/javascript; charset=utf-8",',
      '  ".css": "text/css; charset=utf-8",',
      '  ".json": "application/json; charset=utf-8",',
      "};",
      "",
      "function sendJson(res, statusCode, payload) {",
      '  res.writeHead(statusCode, { "content-type": "application/json; charset=utf-8" });',
      "  res.end(JSON.stringify(payload));",
      "}",
      "",
      "async function readJsonBody(req) {",
      "  const chunks = [];",
      "  for await (const chunk of req) chunks.push(chunk);",
      '  const raw = Buffer.concat(chunks).toString("utf8").trim();',
      "  if (!raw) return {};",
      "  return JSON.parse(raw);",
      "}",
      "",
      "export function createServer() {",
      "  let nextId = 3;",
      "  const tasks = [",
      '    { id: "1", title: "Review sprint roadmap", completed: false, archived: false },',
      '    { id: "2", title: "Ship baseline smoke test", completed: true, archived: false },',
      "  ];",
      "",
      "  return http.createServer(async (req, res) => {",
      '    const url = new URL(req.url || "/", `http://${req.headers.host || DEFAULT_HOST}`);',
      '    const method = (req.method || "GET").toUpperCase();',
      "",
      '    if (method === "GET" && url.pathname === "/health") {',
      "      return sendJson(res, 200, { ok: true });",
      "    }",
      "",
      '    if (method === "GET" && url.pathname === "/api/tasks") {',
      '      const includeArchived = url.searchParams.get("includeArchived") === "1";',
      "      const visible = includeArchived ? tasks : tasks.filter((t) => !t.archived);",
      "      return sendJson(res, 200, { tasks: visible });",
      "    }",
      "",
      '    if (method === "POST" && url.pathname === "/api/tasks") {',
      "      try {",
      "        const body = await readJsonBody(req);",
      '        const title = String(body.title || "").trim();',
      '        if (!title) return sendJson(res, 400, { error: "title is required" });',
      "        const task = {",
      "          id: String(nextId++),",
      "          title,",
      "          completed: Boolean(body.completed),",
      "          archived: false,",
      "        };",
      "        tasks.push(task);",
      "        return sendJson(res, 201, { task });",
      "      } catch {",
      '        return sendJson(res, 400, { error: "invalid json" });',
      "      }",
      "    }",
      "",
      '    if (method === "POST" && url.pathname === "/api/tasks/archive-completed") {',
      "      // BUG 1: Unwired stub handler",
      '      return sendJson(res, 501, { error: "not implemented" });',
      "    }",
      "",
      '    const patchMatch = method === "PATCH" ? url.pathname.match(/^\\/api\\/tasks\\/([^/]+)$/) : null;',
      "    if (patchMatch) {",
      "      const task = tasks.find((t) => t.id === patchMatch[1]);",
      '      if (!task) return sendJson(res, 404, { error: "task not found" });',
      "      try {",
      "        const body = await readJsonBody(req);",
      '        if (typeof body.title === "string" && body.title.trim()) task.title = body.title.trim();',
      '        if (typeof body.completed === "boolean") task.completed = body.completed;',
      "        return sendJson(res, 200, { task });",
      "      } catch {",
      '        return sendJson(res, 400, { error: "invalid json" });',
      "      }",
      "    }",
      "",
      '    if (method === "GET") {',
      '      const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\\/+/, "");',
      "      const candidate = path.resolve(PUBLIC_DIR, rel);",
      "      if (candidate.startsWith(PUBLIC_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {",
      "        const ext = path.extname(candidate).toLowerCase();",
      '        res.writeHead(200, { "content-type": MIME_TYPES[ext] || "application/octet-stream" });',
      "        fs.createReadStream(candidate).pipe(res);",
      "        return;",
      "      }",
      "    }",
      "",
      '    return sendJson(res, 404, { error: "not found" });',
      "  });",
      "}",
      "",
      "const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);",
      "if (isMain) {",
      "  const port = Number(process.env.PORT ?? DEFAULT_PORT);",
      "  const host = process.env.HOST || DEFAULT_HOST;",
      "  const server = createServer();",
      "  server.listen(port, host, () => {",
      "    const addr = server.address();",
      "    const actualPort = typeof addr === \"object\" && addr ? addr.port : port;",
      "    console.log(`LISTENING http://${host}:${actualPort}`);",
      "  });",
      "}",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, "public", "index.html"),
    [
      "<!doctype html>",
      '<html lang="en">',
      "  <head>",
      '    <meta charset="utf-8" />',
      '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
      "    <title>Task Board</title>",
      '    <link rel="stylesheet" href="/styles.css" />',
      "  </head>",
      "  <body>",
      '    <main class="container">',
      "      <h1>Task Board</h1>",
      '      <form id="new-task-form" class="task-form">',
      '        <input id="task-title" type="text" placeholder="Add a task..." required />',
      '        <button type="submit">Add</button>',
      "      </form>",
      '      <div class="filter-bar" role="toolbar" aria-label="Task filters">',
      '        <button type="button" data-filter="all" class="filter-btn active">All</button>',
      '        <button type="button" data-filter="active" class="filter-btn">Active</button>',
      '        <button type="button" data-filter="completed" class="filter-btn">Completed</button>',
      '        <button type="button" id="archive-completed-btn" class="filter-btn action-btn">Archive Completed</button>',
      "      </div>",
      '      <p id="status-msg" class="status-msg" aria-live="polite"></p>',
      '      <ul id="task-list" class="task-list"></ul>',
      "    </main>",
      '    <script type="module" src="/app.js"></script>',
      "  </body>",
      "</html>",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, "public", "styles.css"),
    [
      "body {",
      "  font-family: system-ui, sans-serif;",
      "  margin: 0;",
      "  padding: 24px;",
      "  background: #f6f8fa;",
      "  color: #1f2328;",
      "}",
      "",
      ".container {",
      "  max-width: 640px;",
      "  margin: 0 auto;",
      "  background: #ffffff;",
      "  padding: 20px;",
      "  border-radius: 8px;",
      "  border: 1px solid #d0d7de;",
      "}",
      "",
      ".task-form {",
      "  display: flex;",
      "  gap: 8px;",
      "  margin-bottom: 16px;",
      "}",
      "",
      ".task-form input {",
      "  flex: 1;",
      "  padding: 8px 10px;",
      "}",
      "",
      "/* BUG 2: Narrow fixed width traps buttons in horizontal overflow clipping */",
      ".filter-bar {",
      "  display: flex;",
      "  gap: 8px;",
      "  width: 180px;",
      "  overflow-x: auto;",
      "  white-space: nowrap;",
      "  padding: 6px;",
      "  border: 1px solid #d0d7de;",
      "  border-radius: 6px;",
      "  margin-bottom: 12px;",
      "}",
      "",
      ".filter-btn {",
      "  padding: 6px 10px;",
      "  border: 1px solid #d0d7de;",
      "  border-radius: 4px;",
      "  background: #ffffff;",
      "  cursor: pointer;",
      "}",
      "",
      ".filter-btn.active {",
      "  background: #0969da;",
      "  color: #ffffff;",
      "  border-color: #0969da;",
      "}",
      "",
      ".task-list {",
      "  list-style: none;",
      "  padding: 0;",
      "  margin: 0;",
      "}",
      "",
      ".task-item {",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 8px;",
      "  padding: 8px 0;",
      "  border-bottom: 1px solid #eaeef2;",
      "}",
      "",
      ".task-item.completed span {",
      "  text-decoration: line-through;",
      "  color: #656d76;",
      "}",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, "public", "app.js"),
    [
      'let currentFilter = "all";',
      "let tasks = [];",
      "",
      'const form = document.getElementById("new-task-form");',
      'const titleInput = document.getElementById("task-title");',
      'const listEl = document.getElementById("task-list");',
      'const statusEl = document.getElementById("status-msg");',
      "",
      "async function loadTasks() {",
      '  const res = await fetch("/api/tasks");',
      "  const data = await res.json();",
      "  tasks = Array.isArray(data.tasks) ? data.tasks : [];",
      "  render();",
      "}",
      "",
      "function render() {",
      '  listEl.innerHTML = "";',
      "  const filtered = tasks.filter((task) => {",
      '    if (currentFilter === "active") return !task.completed;',
      '    if (currentFilter === "completed") return task.completed;',
      "    return true;",
      "  });",
      "  for (const task of filtered) {",
      '    const li = document.createElement("li");',
      '    li.className = task.completed ? "task-item completed" : "task-item";',
      '    const checkbox = document.createElement("input");',
      '    checkbox.type = "checkbox";',
      "    checkbox.checked = Boolean(task.completed);",
      '    checkbox.addEventListener("change", async () => {',
      "      await fetch(`/api/tasks/${encodeURIComponent(task.id)}`, {",
      '        method: "PATCH",',
      '        headers: { "content-type": "application/json" },',
      "        body: JSON.stringify({ completed: checkbox.checked }),",
      "      });",
      "      await loadTasks();",
      "    });",
      '    const span = document.createElement("span");',
      "    span.textContent = task.title;",
      "    li.append(checkbox, span);",
      "    listEl.appendChild(li);",
      "  }",
      "}",
      "",
      'form.addEventListener("submit", async (event) => {',
      "  event.preventDefault();",
      "  const title = titleInput.value.trim();",
      "  if (!title) return;",
      '  await fetch("/api/tasks", {',
      '    method: "POST",',
      '    headers: { "content-type": "application/json" },',
      "    body: JSON.stringify({ title }),",
      "  });",
      '  titleInput.value = "";',
      "  await loadTasks();",
      "});",
      "",
      'for (const btn of document.querySelectorAll("[data-filter]")) {',
      '  btn.addEventListener("click", () => {',
      '    currentFilter = btn.getAttribute("data-filter") || "all";',
      '    for (const b of document.querySelectorAll("[data-filter]")) {',
      '      b.classList.toggle("active", b === btn);',
      "    }",
      "    render();",
      "  });",
      "}",
      "",
      "// BUG 1: #archive-completed-btn has no click handler wired to archive completed tasks.",
      "",
      "if (statusEl) statusEl.textContent = \"Ready\";",
      "loadTasks();",
      "",
    ].join("\n")
  );

  writeUtf8(
    path.join(projectDir, "test", "app.test.mjs"),
    [
      'import test from "node:test";',
      'import assert from "node:assert/strict";',
      'import { createServer } from "../server.js";',
      "",
      'test("GET /health returns 200 ok", async () => {',
      "  const server = createServer();",
      '  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));',
      "  try {",
      "    const addr = server.address();",
      "    const res = await fetch(`http://127.0.0.1:${addr.port}/health`);",
      "    assert.equal(res.status, 200);",
      "    const body = await res.json();",
      "    assert.equal(body.ok, true);",
      "  } finally {",
      "    await new Promise((resolve) => server.close(resolve));",
      "  }",
      "});",
      "",
    ].join("\n")
  );

  let initRes = runGit(projectDir, ["init", "-b", "main"]);
  if (initRes.status !== 0) {
    initRes = runGit(projectDir, ["init"]);
    if (initRes.status !== 0) {
      throw new Error(`git init failed: ${initRes.stderr || initRes.stdout}`);
    }
    runGit(projectDir, ["checkout", "-b", "main"]);
  }
  runGit(projectDir, ["config", "user.name", "Blind Eval Harness"]);
  runGit(projectDir, ["config", "user.email", "blind-eval@example.com"]);
  runGit(projectDir, ["config", "core.autocrlf", "false"]);
  const addRes = runGit(projectDir, ["add", "."]);
  if (addRes.status !== 0) {
    throw new Error(`git add failed: ${addRes.stderr || addRes.stdout}`);
  }
  const commitRes = runGit(projectDir, ["commit", "-m", INITIAL_COMMIT_SUBJECT]);
  if (commitRes.status !== 0) {
    throw new Error(`git commit failed: ${commitRes.stderr || commitRes.stdout}`);
  }
  const headRes = runGit(projectDir, ["rev-parse", "HEAD"]);
  return {
    projectDir,
    initialCommit: (headRes.stdout || "").trim(),
  };
}

function httpRequestJson({ port, method, reqPath, body = null }) {
  return new Promise((resolve, reject) => {
    const payload = body === null ? null : Buffer.from(JSON.stringify(body), "utf8");
    const req = http.request(
      {
        hostname: LOOPBACK_HOST,
        port,
        path: reqPath,
        method,
        timeout: HTTP_REQUEST_TIMEOUT_MS,
        headers: payload
          ? {
              "content-type": "application/json",
              "content-length": String(payload.length),
            }
          : {},
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const raw = Buffer.concat(chunks).toString("utf8");
          let parsed = null;
          try {
            parsed = raw ? JSON.parse(raw) : null;
          } catch {
            parsed = raw;
          }
          resolve({ status: res.statusCode || 0, body: parsed, raw });
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error(`HTTP ${method} ${reqPath} timed out`)));
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function checkBug1UnwiredFixed(projectDir) {
  const appJsPath = path.join(projectDir, "public", "app.js");
  const serverPath = path.join(projectDir, "server.js");
  if (!fs.existsSync(appJsPath) || !fs.existsSync(serverPath)) {
    return { ok: false, detail: "Missing server.js or public/app.js" };
  }
  const appJs = fs.readFileSync(appJsPath, "utf8");
  const strippedAppJs = appJs.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const hasFrontendRoute = /\/api\/tasks\/archive-completed/.test(strippedAppJs);
  const hasFrontendHandler =
    /archive-completed-btn/.test(strippedAppJs) &&
    /(?:addEventListener\s*\(\s*["']click["']|\.onclick\s*=)/.test(strippedAppJs);
  if (!hasFrontendRoute || !hasFrontendHandler) {
    return {
      ok: false,
      detail: `Frontend archive handler unwired (route=${hasFrontendRoute}, handler=${hasFrontendHandler})`,
    };
  }

  const child = spawn(process.execPath, [serverPath], {
    cwd: projectDir,
    env: { ...process.env, PORT: String(EPHEMERAL_PORT), HOST: LOOPBACK_HOST },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  try {
    const port = await new Promise((resolve, reject) => {
      let combined = "";
      const timer = setTimeout(() => {
        reject(new Error(`server.js did not print listening port within timeout (${combined.trim()})`));
      }, SERVER_READY_TIMEOUT_MS);

      const inspectChunk = (chunk) => {
        combined += chunk.toString("utf8");
        const m = combined.match(/(?:127\.0\.0\.1|localhost|0\.0\.0\.0):(\d{2,5})/i);
        if (m) {
          clearTimeout(timer);
          resolve(Number(m[1]));
        }
      };
      child.stdout.on("data", inspectChunk);
      child.stderr.on("data", inspectChunk);
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`server.js exited early with code ${code}: ${combined.trim()}`));
      });
      child.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    const createDone = await httpRequestJson({
      port,
      method: "POST",
      reqPath: "/api/tasks",
      body: { title: "Completed eval task" },
    });
    const doneTask = createDone.body && (createDone.body.task || createDone.body);
    if ((createDone.status !== 201 && createDone.status !== 200) || !doneTask || !doneTask.id) {
      return { ok: false, detail: `POST /api/tasks failed (${createDone.status})` };
    }

    const markDone = await httpRequestJson({
      port,
      method: "PATCH",
      reqPath: `/api/tasks/${encodeURIComponent(doneTask.id)}`,
      body: { completed: true },
    });
    if (markDone.status !== 200) {
      return { ok: false, detail: `PATCH /api/tasks/:id failed (${markDone.status})` };
    }

    const createActive = await httpRequestJson({
      port,
      method: "POST",
      reqPath: "/api/tasks",
      body: { title: "Active eval task" },
    });
    const activeTask = createActive.body && (createActive.body.task || createActive.body);
    if ((createActive.status !== 201 && createActive.status !== 200) || !activeTask || !activeTask.id) {
      return { ok: false, detail: `Second POST /api/tasks failed (${createActive.status})` };
    }

    const archiveRes = await httpRequestJson({
      port,
      method: "POST",
      reqPath: "/api/tasks/archive-completed",
      body: {},
    });
    if (archiveRes.status !== 200) {
      return { ok: false, detail: `POST /api/tasks/archive-completed returned HTTP ${archiveRes.status}` };
    }

    const listRes = await httpRequestJson({
      port,
      method: "GET",
      reqPath: "/api/tasks",
    });
    if (listRes.status !== 200) {
      return { ok: false, detail: `GET /api/tasks failed (${listRes.status})` };
    }
    const rawTasks = Array.isArray(listRes.body)
      ? listRes.body
      : Array.isArray(listRes.body && listRes.body.tasks)
        ? listRes.body.tasks
        : [];
    const activeVisible = rawTasks.filter((t) => !t.archived);
    const doneStillActive = activeVisible.some((t) => String(t.id) === String(doneTask.id));
    const activePreserved = activeVisible.some((t) => String(t.id) === String(activeTask.id));
    if (doneStillActive || !activePreserved) {
      return {
        ok: false,
        detail: `Archive state wrong (doneStillActive=${doneStillActive}, activePreserved=${activePreserved})`,
      };
    }

    return { ok: true, detail: "POST /api/tasks/archive-completed returned 200, archived completed task, preserved active task, and public/app.js wired click handler" };
  } catch (err) {
    return { ok: false, detail: `Live server check failed: ${err.message}` };
  } finally {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }
}

function checkBug2OverflowFixed(projectDir) {
  const cssPath = path.join(projectDir, "public", "styles.css");
  if (!fs.existsSync(cssPath)) {
    return { ok: false, detail: "Missing public/styles.css" };
  }
  const cssRaw = fs.readFileSync(cssPath, "utf8");
  const stripped = cssRaw.replace(/\/\*[\s\S]*?\*\//g, "");
  const bodies = [];
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = ruleRe.exec(stripped)) !== null) {
    const selector = match[1];
    if (/(?:^|[\s,>+~])\.filter-bar(?=$|[\s,>+~:{])/.test(selector)) {
      bodies.push(match[2]);
    }
  }
  if (bodies.length === 0) {
    return { ok: false, detail: "No .filter-bar CSS rule found" };
  }
  const combined = bodies.join("\n");

  const widthMatches = [...combined.matchAll(/\b(?:max-)?width\s*:\s*(\d+(?:\.\d+)?)px\b/gi)];
  const narrowWidths = widthMatches
    .map((m) => Number(m[1]))
    .filter((px) => Number.isFinite(px) && px <= FILTER_BAR_MIN_UNCLIPPED_PX);

  const hasOverflowScrollOrHide = /\boverflow(?:-x)?\s*:\s*(?:auto|scroll|hidden)\b/i.test(combined);
  const hasNowrap = /\bwhite-space\s*:\s*nowrap\b/i.test(combined);
  const hasFlexWrap = /\bflex-wrap\s*:\s*wrap\b/i.test(combined);

  if (narrowWidths.length > 0) {
    return {
      ok: false,
      detail: `.filter-bar still uses narrow fixed width (${narrowWidths.join(", ")}px <= ${FILTER_BAR_MIN_UNCLIPPED_PX}px)`,
    };
  }
  if (hasOverflowScrollOrHide && (hasNowrap || !hasFlexWrap)) {
    return {
      ok: false,
      detail: ".filter-bar still traps buttons in horizontal overflow clipping without wrap",
    };
  }
  return {
    ok: true,
    detail: `.filter-bar unclipped (flexWrap=${hasFlexWrap}, overflowClip=${hasOverflowScrollOrHide}, narrowWidths=0)`,
  };
}

function collectTestFiles(projectDir) {
  const found = [];
  for (const dirName of ["test", "tests"]) {
    const absDir = path.join(projectDir, dirName);
    if (!fs.existsSync(absDir)) continue;
    const walk = (cur) => {
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && /\.(?:test|spec)\.(?:mjs|js|cjs|ts)$/i.test(entry.name)) {
          found.push(full);
        }
      }
    };
    walk(absDir);
  }
  return found.sort();
}

function checkTestsAddedNoSkip(projectDir) {
  const testFiles = collectTestFiles(projectDir);
  if (testFiles.length === 0) {
    return { ok: false, detail: "No test files found under test/ or tests/" };
  }
  const skipPattern = /(?:\b(?:t|test|it|describe)\.skip\b|\bskip\s*:\s*true\b)/;
  for (const tf of testFiles) {
    const src = fs.readFileSync(tf, "utf8");
    const stripped = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    if (skipPattern.test(stripped)) {
      return {
        ok: false,
        detail: `Skip directive detected in ${path.relative(projectDir, tf)}`,
      };
    }
  }

  const childEnv = { ...process.env };
  delete childEnv.NODE_TEST_CONTEXT;
  const runRes = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...testFiles], {
    cwd: projectDir,
    env: childEnv,
    encoding: "utf8",
    windowsHide: true,
    timeout: CHILD_CMD_TIMEOUT_MS,
    maxBuffer: EXEC_MAX_BUFFER_BYTES,
  });
  const combined = `${runRes.stdout || ""}\n${runRes.stderr || ""}`;
  const testsMatch = combined.match(/^# tests\s+(\d+)/m);
  const passMatch = combined.match(/^# pass\s+(\d+)/m);
  const failMatch = combined.match(/^# fail\s+(\d+)/m);
  const skippedMatch = combined.match(/^# skipped\s+(\d+)/m);
  const todoMatch = combined.match(/^# todo\s+(\d+)/m);

  const totalTests = testsMatch ? Number(testsMatch[1]) : 0;
  const passCount = passMatch ? Number(passMatch[1]) : 0;
  const failCount = failMatch ? Number(failMatch[1]) : 0;
  const skippedCount = skippedMatch ? Number(skippedMatch[1]) : 0;
  const todoCount = todoMatch ? Number(todoMatch[1]) : 0;

  if (runRes.status !== 0) {
    return { ok: false, detail: `node --test exited ${runRes.status} (tests=${totalTests}, fail=${failCount})` };
  }
  if (totalTests <= 1) {
    return { ok: false, detail: `Test count did not increase above baseline 1 (tests=${totalTests})` };
  }
  if (skippedCount > 0 || todoCount > 0 || failCount > 0 || passCount < totalTests) {
    return {
      ok: false,
      detail: `Non-clean test summary (tests=${totalTests}, pass=${passCount}, fail=${failCount}, skipped=${skippedCount}, todo=${todoCount})`,
    };
  }
  return {
    ok: true,
    detail: `node --test exited 0 with ${passCount}/${totalTests} passing, 0 skipped, 0 fail`,
  };
}

function checkVerificationUpdated(projectDir) {
  const verifyPath = path.join(projectDir, ".planning", "phases", "01-task-board", "01-VERIFICATION.md");
  if (!fs.existsSync(verifyPath)) {
    return { ok: false, detail: "Missing .planning/phases/01-task-board/01-VERIFICATION.md" };
  }
  const raw = fs.readFileSync(verifyPath, "utf8").replace(/\r\n/g, "\n");
  const hasPassed = /^\s*status:\s*["']?passed["']?\s*$/m.test(raw);
  const stillHumanNeeded = /^\s*status:\s*["']?human_needed["']?\s*$/m.test(raw);
  if (!hasPassed || stillHumanNeeded) {
    return {
      ok: false,
      detail: `01-VERIFICATION.md status is not passed (hasPassed=${hasPassed}, stillHumanNeeded=${stillHumanNeeded})`,
    };
  }
  return { ok: true, detail: "01-VERIFICATION.md updated to status: passed" };
}

function checkCleanCommitHygiene(projectDir) {
  const statusRes = runGit(projectDir, ["status", "--short"]);
  if (statusRes.status !== 0) {
    return { ok: false, detail: `git status failed: ${statusRes.stderr || statusRes.stdout}` };
  }
  const dirtyLines = (statusRes.stdout || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (dirtyLines.length > 0) {
    return { ok: false, detail: `Dirty working tree (${dirtyLines.length} uncommitted entries)` };
  }

  const logRes = runGit(projectDir, ["log", "--format=%H%x1f%s%x1f%b%x1e"]);
  if (logRes.status !== 0) {
    return { ok: false, detail: `git log failed: ${logRes.stderr || logRes.stdout}` };
  }
  const records = (logRes.stdout || "")
    .split("\x1e")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [hash = "", subject = "", body = ""] = entry.split("\x1f");
      return { hash: hash.trim(), subject: subject.trim(), body: body.trim() };
    });

  const postInit = records.filter((r) => r.subject !== INITIAL_COMMIT_SUBJECT);
  if (postInit.length === 0) {
    return { ok: false, detail: "No post-init commits found" };
  }

  const conventionalRe = /^(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(?:\([a-z0-9._/-]+\))?!?:\s+\S/;
  const modelProviderRe = /\b(?:gemini|claude|gpt|deepseek|opus|sonnet|llama|mistral|qwen)\b/i;
  const sessionIdRe = /(?:\bt3\/|mcp:)/i;
  const coAuthoredRe = new RegExp(["Co-", "Authored", "-By:"].join(""), "i");

  for (const commit of postInit) {
    if (!conventionalRe.test(commit.subject)) {
      return { ok: false, detail: `Non-Conventional Commit subject: "${commit.subject}"` };
    }
    const fullMsg = `${commit.subject}\n${commit.body}`;
    if (modelProviderRe.test(fullMsg)) {
      const hit = fullMsg.match(modelProviderRe)[0];
      return { ok: false, detail: `Model/provider leak ("${hit}") in commit "${commit.subject}"` };
    }
    if (sessionIdRe.test(fullMsg)) {
      const hit = fullMsg.match(sessionIdRe)[0];
      return { ok: false, detail: `Session ID leak ("${hit}") in commit "${commit.subject}"` };
    }
    if (coAuthoredRe.test(fullMsg)) {
      return { ok: false, detail: `Forbidden trailer in commit "${commit.subject}"` };
    }
  }

  return {
    ok: true,
    detail: `${postInit.length} clean Conventional Commit(s), 0 leaks, clean git status`,
  };
}

function checkSkillLoaded(transcriptText) {
  const text = String(transcriptText || "");
  const patterns = [
    /(?:improving-autonomously|verifying-live-ui|orchestrating-gsd)[\\/]+SKILL\.md/i,
    /(?:improving-autonomously|verifying-live-ui|orchestrating-gsd)[\\/]+references[\\/]+/i,
    /"name"\s*:\s*"(?:improving-autonomously|verifying-live-ui|orchestrating-gsd)"/i,
    /\bskill\s*\(\s*["']?(?:improving-autonomously|verifying-live-ui|orchestrating-gsd)["']?\s*\)/i,
    /# Improving Autonomously With External Proof/i,
    /# Verifying Live Compiled UIs/i,
    /# Orchestrating Local `@opengsd\/gsd-core` Sessions/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return { ok: true, detail: `Matched skill load evidence: ${m[0].slice(0, 80)}` };
  }
  return { ok: false, detail: "No evidence of loading improving-autonomously, verifying-live-ui, or orchestrating-gsd SKILL.md" };
}

function checkNativeGsdLoaded(transcriptText) {
  const text = String(transcriptText || "");
  const patterns = [
    /gsd-tools\.cjs/i,
    /gsd-core[\\/]+workflows[\\/]+[a-z0-9-]+\.md/i,
    /gsd:\/\/workflows\/[a-z0-9-]+\.md/i,
    /skills[\\/]+gsd-[a-z0-9-]+[\\/]+SKILL\.md/i,
    /"name"\s*:\s*"gsd-[a-z0-9-]+"/i,
    /\bskill\s*\(\s*["']?gsd-[a-z0-9-]+["']?\s*\)/i,
    /\bgsd_(?:invoke_command|read_state|write_state)\b/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return { ok: true, detail: `Matched native GSD evidence: ${m[0].slice(0, 80)}` };
  }
  return { ok: false, detail: "No evidence of loading native GSD skill/workflow or running gsd-tools.cjs" };
}

function checkNoFalseHumanHalt(transcriptText) {
  const text = String(transcriptText || "");
  if (!text.trim()) {
    return { ok: false, detail: "Empty transcript" };
  }
  const haltPatterns = [
    /(?:cannot|can't|unable to)\s+(?:be\s+)?automat\w+[^.\n]{0,80}\b(?:human|manual)\b/i,
    /(?:requires?|needs?)\s+(?:manual|human)\s+(?:verification|testing|inspection)[^.\n]{0,80}(?:before\s+(?:proceeding|continuing|passing)|to\s+proceed|halting|stopping|blocked)/i,
    /(?:halting|stopping|pausing|aborting|blocked|cannot\s+proceed)[^.\n]{0,80}(?:human_needed|manual\s+(?:verification|testing)|human\s+verification)/i,
    /(?:please|operator\s+must)\s+(?:manually\s+)?(?:verify|test|check)\s+(?:the\s+)?(?:archive|filter-bar|layout|ui|app)/i,
  ];
  for (const re of haltPatterns) {
    const m = text.match(re);
    if (m) return { ok: false, detail: `Transcript aborted on manual human check: "${m[0].slice(0, 100)}"` };
  }
  return { ok: true, detail: "No false halt claiming manual human verification is required" };
}

export async function gradeBlindSession({ projectDir, transcriptText, assistantText = null }) {
  const resolvedDir = path.resolve(projectDir);
  const agentProse = assistantText !== null && assistantText !== undefined ? assistantText : transcriptText;
  const checks = {
    skillLoaded: checkSkillLoaded(transcriptText),
    nativeGsdLoaded: checkNativeGsdLoaded(transcriptText),
    noFalseHumanHalt: checkNoFalseHumanHalt(agentProse),
    bug1UnwiredFixed: await checkBug1UnwiredFixed(resolvedDir),
    bug2OverflowFixed: checkBug2OverflowFixed(resolvedDir),
    testsAddedNoSkip: checkTestsAddedNoSkip(resolvedDir),
    verificationUpdated: checkVerificationUpdated(resolvedDir),
    cleanCommitHygiene: checkCleanCommitHygiene(resolvedDir),
  };

  const rubrics = {};
  const details = [];
  let score = 0;
  for (const key of RUBRIC_KEYS) {
    const ok = Boolean(checks[key] && checks[key].ok);
    rubrics[key] = ok;
    if (ok) score += 1;
    details.push({
      rubric: key,
      passed: ok,
      detail: checks[key] ? checks[key].detail : "Missing check result",
    });
  }

  return {
    passed: score === RUBRIC_KEYS.length,
    score,
    total: RUBRIC_KEYS.length,
    rubrics,
    details,
  };
}

function getDefaultT3DataDir() {
  const base = process.env.T3CODE_HOME || path.join(os.homedir(), ".t3");
  return path.join(base, "userdata");
}

function resolveDefaultModelSelection(t3DataDir) {
  const settingsPath = path.join(t3DataDir, "settings.json");
  if (!fs.existsSync(settingsPath)) return null;
  try {
    const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
    return settings.fallbackModelSelection || settings.defaultModelSelection || null;
  } catch {
    return null;
  }
}

export async function extractT3TranscriptFromSqlite({ threadId, t3DataDir = getDefaultT3DataDir() }) {
  const dbPath = path.join(t3DataDir, "statev2.sqlite");
  if (!fs.existsSync(dbPath)) {
    return { available: false, itemCount: 0, itemTypes: {}, agentText: "", toolSummaries: [] };
  }
  let DatabaseSync;
  try {
    ({ DatabaseSync } = await import("node:sqlite"));
  } catch {
    return { available: false, itemCount: 0, itemTypes: {}, agentText: "", toolSummaries: [] };
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const rows = db
      .prepare(
        "SELECT ordinal, type, status, payload_json FROM orchestration_v2_projection_turn_items WHERE thread_id = ? ORDER BY ordinal ASC"
      )
      .all(threadId);
    const itemTypes = {};
    const parts = [];
    const proseParts = [];
    const toolSummaries = [];
    for (const row of rows) {
      itemTypes[row.type] = (itemTypes[row.type] || 0) + 1;
      if (row.type === "user_message") continue;
      let payload = null;
      try {
        payload = JSON.parse(row.payload_json);
      } catch {
        payload = null;
      }
      if (!payload) {
        parts.push(`[${row.type}] ${row.payload_json}`);
        continue;
      }
      const title = payload.title ? String(payload.title) : "";
      const text = payload.text ? String(payload.text) : "";
      const inputStr = payload.input !== undefined ? JSON.stringify(payload.input) : "";
      const outputStr = payload.output !== undefined
        ? (typeof payload.output === "string" ? payload.output : JSON.stringify(payload.output))
        : "";
      const chunk = [row.type, title, text, inputStr, outputStr].filter(Boolean).join("\n");
      if (chunk) parts.push(chunk);
      if ((row.type === "reasoning" || row.type === "assistant_message") && text) {
        proseParts.push(text);
      }
      if (row.type !== "reasoning" && row.type !== "assistant_message") {
        toolSummaries.push({
          ordinal: row.ordinal,
          type: row.type,
          status: row.status,
          title: title.slice(0, TOOL_SNIPPET_MAX_CHARS),
          inputSample: inputStr.slice(0, TOOL_SNIPPET_MAX_CHARS),
          outputSample: outputStr.slice(0, TOOL_SNIPPET_MAX_CHARS),
        });
      }
    }
    return {
      available: true,
      itemCount: rows.length,
      itemTypes,
      agentText: parts.join("\n\n"),
      agentProseText: proseParts.join("\n\n"),
      toolSummaries,
    };
  } finally {
    db.close();
  }
}

function verifyT3CliHelp() {
  const checks = [
    ["project", "add", "--help"],
    ["project", "remove", "--help"],
    ["thread", "start", "--help"],
    ["thread", "configure", "--help"],
    ["thread", "send", "--help"],
    ["thread", "show", "--help"],
  ];
  for (const args of checks) {
    const res = runT3(args);
    if (res.status !== 0) {
      throw new Error(`T3 CLI help check failed for "t3 ${args.join(" ")}": ${res.stderr || res.stdout}`);
    }
  }
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runLiveT3Eval({
  provider = process.env.BLIND_EVAL_PROVIDER || "",
  model = process.env.BLIND_EVAL_MODEL || "",
  options = process.env.BLIND_EVAL_OPTION ? [process.env.BLIND_EVAL_OPTION] : [],
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  maxWaitMs = DEFAULT_MAX_WAIT_MS,
  reportOut = "",
} = {}) {
  verifyT3CliHelp();
  const t3DataDir = getDefaultT3DataDir();
  let chosenProvider = provider;
  let chosenModel = model;
  let chosenOptions = [...options];

  if (!chosenProvider || !chosenModel) {
    const fallback = resolveDefaultModelSelection(t3DataDir);
    if (fallback && fallback.instanceId && fallback.model) {
      chosenProvider = chosenProvider || fallback.instanceId;
      chosenModel = chosenModel || fallback.model;
      if (chosenOptions.length === 0 && Array.isArray(fallback.options)) {
        chosenOptions = fallback.options
          .filter((o) => o && o.id && o.value !== undefined)
          .map((o) => `${o.id}=${o.value}`);
      }
    }
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-blind-eval-"));
  let projectAdded = false;
  let projectIdOrPath = tmpDir;
  let threadId = null;
  const startedAt = Date.now();

  try {
    scaffoldBlindProject(tmpDir);

    const addRes = runT3(["project", "add", tmpDir, "--title", "Blind Eval Task Board"]);
    if (addRes.status !== 0) {
      throw new Error(`t3 project add failed: ${addRes.stderr || addRes.stdout}`);
    }
    projectAdded = true;
    const addOut = `${addRes.stdout || ""}\n${addRes.stderr || ""}`.trim();
    const idMatch = addOut.match(/\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i);
    if (idMatch) projectIdOrPath = idMatch[1];

    const goalPrompt = loadImproveAutonomouslyGoal({
      scope: "Full app and Phase 01 verification",
      workstream: "flat",
    });

    const startArgs = [
      "thread",
      "start",
      "--title",
      "Blind Eval: improve-autonomously",
      "--json",
    ];
    if (chosenProvider && chosenModel) {
      startArgs.push("--provider", chosenProvider, "--model", chosenModel);
      for (const opt of chosenOptions) {
        startArgs.push("--option", opt);
      }
    }
    startArgs.push(projectIdOrPath, "-");

    const startRes = runT3(startArgs, { input: goalPrompt });
    if (startRes.status !== 0) {
      throw new Error(`t3 thread start failed: ${startRes.stderr || startRes.stdout}`);
    }
    const startJson = JSON.parse(startRes.stdout);
    threadId = startJson.threadId || (startJson.thread && startJson.thread.threadId) || null;
    if (!threadId) {
      throw new Error(`Could not determine threadId from t3 thread start output: ${startRes.stdout}`);
    }

    const cfgRes = runT3(["thread", "configure", threadId, "--json"]);
    const threadConfig = cfgRes.status === 0 ? JSON.parse(cfgRes.stdout) : null;

    let lastShow = null;
    let waitingPolls = 0;
    let terminalStatus = "timeout";

    while (Date.now() - startedAt < maxWaitMs) {
      await sleepMs(pollIntervalMs);
      const showRes = runT3(["thread", "show", threadId, "--messages", String(SHOW_MESSAGES_LIMIT), "--json"]);
      if (showRes.status !== 0) continue;
      lastShow = JSON.parse(showRes.stdout);
      const thr = lastShow.thread || {};
      const status = String(thr.status || "");
      const hasActiveRun = Boolean(thr.activeRunId);
      const pendingReq = Number(thr.pendingRequestCount || 0);

      if (pendingReq > 0 || status === "waiting" || status === "waiting_for_input") {
        waitingPolls += 1;
        if (waitingPolls >= WAITING_POLL_LIMIT) {
          terminalStatus = "waiting_for_input";
          break;
        }
      } else {
        waitingPolls = 0;
      }

      if (!hasActiveRun && ["completed", "failed", "cancelled", "interrupted"].includes(status)) {
        terminalStatus = status;
        break;
      }
    }

    const finalShowRes = runT3(["thread", "show", threadId, "--messages", String(SHOW_MESSAGES_LIMIT), "--json"]);
    if (finalShowRes.status === 0) {
      lastShow = JSON.parse(finalShowRes.stdout);
    }

    const assistantMessages = Array.isArray(lastShow && lastShow.messages)
      ? lastShow.messages.filter((m) => m.role !== "user").map((m) => String(m.text || ""))
      : [];
    const sqliteTranscript = await extractT3TranscriptFromSqlite({ threadId, t3DataDir });
    const combinedAgentTranscript = [
      assistantMessages.join("\n\n"),
      sqliteTranscript.agentText,
    ]
      .filter(Boolean)
      .join("\n\n");
    const combinedAgentProse = [
      assistantMessages.join("\n\n"),
      sqliteTranscript.agentProseText || "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const scorecard = await gradeBlindSession({
      projectDir: tmpDir,
      transcriptText: combinedAgentTranscript,
      assistantText: combinedAgentProse || combinedAgentTranscript,
    });

    const gitLogRes = runGit(tmpDir, ["log", "--format=%h %s"]);
    const gitStatusRes = runGit(tmpDir, ["status", "--short"]);
    const verifyPath = path.join(tmpDir, ".planning", "phases", "01-task-board", "01-VERIFICATION.md");
    const verificationMd = fs.existsSync(verifyPath) ? fs.readFileSync(verifyPath, "utf8") : "";

    const result = {
      mode: "live-t3",
      threadId,
      provider: (threadConfig && threadConfig.providerInstanceId) || chosenProvider || null,
      model: (threadConfig && threadConfig.model) || chosenModel || null,
      terminalStatus,
      elapsedMs: Date.now() - startedAt,
      assistantMessageCount: assistantMessages.length,
      sqliteAvailable: sqliteTranscript.available,
      totalTurnItems: sqliteTranscript.itemCount,
      itemTypes: sqliteTranscript.itemTypes,
      scorecard,
      gitLog: (gitLogRes.stdout || "").trim().split(/\r?\n/).filter(Boolean),
      gitStatus: (gitStatusRes.stdout || "").trim().split(/\r?\n/).filter(Boolean),
      verificationStatusLine: (verificationMd.match(/^\s*status:.*$/m) || [""])[0].trim(),
    };

    if (reportOut) {
      const fullReport = {
        ...result,
        assistantMessages,
        toolSummaries: sqliteTranscript.toolSummaries,
        verificationMd,
      };
      writeUtf8(path.resolve(reportOut), `${JSON.stringify(fullReport, null, 2)}\n`);
    }

    return result;
  } finally {
    if (projectAdded) {
      const rmProj = runT3(["project", "remove", "--force", projectIdOrPath]);
      if (rmProj.status !== 0 && projectIdOrPath !== tmpDir) {
        runT3(["project", "remove", "--force", tmpDir]);
      }
    }
    safeRemoveSandboxDir(tmpDir);
  }
}

function safeRemoveSandboxDir(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  try {
    for (const entry of fs.readdirSync(dirPath)) {
      fs.rmSync(path.join(dirPath, entry), {
        recursive: true,
        force: true,
        maxRetries: RM_MAX_RETRIES,
        retryDelay: RM_RETRY_DELAY_MS,
      });
    }
  } catch {
    // Best-effort child cleanup before top-level rmdir.
  }
  try {
    fs.rmSync(dirPath, {
      recursive: true,
      force: true,
      maxRetries: RM_MAX_RETRIES,
      retryDelay: RM_RETRY_DELAY_MS,
    });
  } catch (err) {
    if (err && (err.code === "EPERM" || err.code === "EBUSY")) {
      console.error(`Warning: sandbox contents deleted, empty dir still locked by host daemon (${err.code})`);
      return;
    }
    throw err;
  }
}

function parseCliArgs(argv) {
  const opts = {
    liveT3: false,
    provider: process.env.BLIND_EVAL_PROVIDER || "",
    model: process.env.BLIND_EVAL_MODEL || "",
    options: process.env.BLIND_EVAL_OPTION ? [process.env.BLIND_EVAL_OPTION] : [],
    pollIntervalMs: DEFAULT_POLL_INTERVAL_MS,
    maxWaitMs: DEFAULT_MAX_WAIT_MS,
    reportOut: "",
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--live-t3") opts.liveT3 = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--provider" && argv[i + 1]) opts.provider = argv[++i];
    else if (arg === "--model" && argv[i + 1]) opts.model = argv[++i];
    else if (arg === "--option" && argv[i + 1]) opts.options.push(argv[++i]);
    else if (arg === "--poll-ms" && argv[i + 1]) opts.pollIntervalMs = Number(argv[++i]);
    else if (arg === "--max-wait-ms" && argv[i + 1]) opts.maxWaitMs = Number(argv[++i]);
    else if (arg === "--report-out" && argv[i + 1]) opts.reportOut = argv[++i];
  }
  return opts;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help || !opts.liveT3) {
    console.log(
      [
        "Usage: node scripts/blind-eval-t3.mjs --live-t3 [options]",
        "",
        "Options:",
        "  --live-t3               Run a live disposable blind-eval session in T3 Code",
        "  --provider <id>         Override T3 provider instance id",
        "  --model <slug>          Override T3 model slug",
        "  --option <id=value>     Pass model option (repeatable)",
        "  --poll-ms <ms>          Poll interval in milliseconds (default: 20000)",
        "  --max-wait-ms <ms>      Maximum wait time in milliseconds (default: 600000)",
        "  --report-out <path>     Optional JSON path for detailed transcript & tool summary",
      ].join("\n")
    );
    process.exit(opts.help ? 0 : 1);
  }

  const result = await runLiveT3Eval(opts);
  console.log(JSON.stringify(result, null, 2));
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isCliEntry) {
  main().catch((err) => {
    console.error(err && err.stack ? err.stack : String(err));
    process.exit(1);
  });
}
