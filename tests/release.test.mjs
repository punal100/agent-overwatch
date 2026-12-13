import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { verifyReleaseIntegrity } from "../scripts/verify-release.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";
import { listTrackedFiles, scanTrackedFilesForPrivacy, scanTextForPrivacy } from "../harness/tools/privacy-scan.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("release integrity, SemVer tag parity, 100% CLI/config documentation coverage, and tracked-tree privacy pass", () => {
  assert.equal(PACKAGE_VERSION, "1.3.2");
  const okRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: `v${PACKAGE_VERSION}` });
  assert.equal(okRes.ok, true, `release errors: ${okRes.errors.join("; ")}`);
  assert.equal(okRes.privacy.findings.length, 0);
  assert.equal(okRes.privacy.truncated, false);
  assert.ok(okRes.diataxis && okRes.diataxis.ok === true, "strict Diataxis check must pass in verifyReleaseIntegrity");

  const untaggedRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(untaggedRes.ok, true, `allowUntagged errors: ${untaggedRes.errors.join("; ")}`);

  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  assert.equal(pkg.files.includes("examples/"), true, "package files must ship the example sets");

  const v132Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.2.md"), "utf8");
  for (const token of [
    "overwatch.mjs audit",
    "agent-overwatch audit",
    "`hardcodeAudit`",
    "`diataxisEnforce`",
    "tests/properties.test.mjs",
    "`clig.dev`",
    "multi-stage-audit-and-invariants.md",
    "--allow-untagged",
  ]) {
    assert.equal(v132Notes.includes(token), true, `v1.3.2 release notes missing required token: ${token}`);
  }

  const v131Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.1.md"), "utf8");
  for (const token of [
    "overwatch:managed:start",
    "overwatch:managed:end",
    "`cockpit`",
    "`t3.mode`",
    "`verifyHooks`",
    "`privacyAllow`",
    "`forbiddenHarnessTerms`",
    "`.agent-harness.manifest.json`",
    "`overwatch.mjs verify`",
    "overwatch.mjs init",
    "overwatch.mjs adopt",
    "overwatch.mjs upgrade",
    "`.git/index.lock`",
    "`T3: MCP`",
    "`*.t3.codes`",
    "`T3_CORE_TOOL_FILES`",
  ]) {
    assert.equal(v131Notes.includes(token), true, `v1.3.1 release notes missing required token: ${token}`);
  }

  const releaseNotes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.0.md"), "utf8");
  for (const token of [
    "Theo T3 Code Cockpit",
    "`t3-ctl.mjs`",
    "`report.t3`",
    "`overwatch t3 <flags>`",
    "`t3-code-agent`",
    "OpenCode CLI Transport Fallback",
    "`--transport <auto|http|cli>`",
    "`OPENCODE_BIN`",
    "`UNSUPPORTED_SHIM`",
    "Generic Opt-In Swarm Overlay",
    "`swarmEnabled: false`",
    `\`swarmConcurrencyMode: "demand"\``,
    "`swarmMinConcurrentSessions: null`",
    "`swarmMaxConcurrentSessions: null`",
    "`swarm-plan.mjs --phase <active|feature-complete|turn-end> --pressure <none|elevated|severe>`",
    "`SWARM_TOS_VIOLATION`",
    "`schedule_task`",
    "`freshSession: true`",
    "`watch_pull_request`",
    "`theo-t3-recommended/`",
    "`single-harness-non-t3/`",
    "`combined-harness-non-t3/`",
    "`inbox-watchdog.mjs --wait`",
    "`launch --plan`",
    "`AppData/Local`",
    "`examples/README.md`",
    "Carried-Forward Invariants",
  ]) {
    assert.equal(releaseNotes.includes(token), true, `v1.3.0 release notes missing required token: ${token}`);
  }

  const mismatchRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: "v9.9.9" });
  assert.equal(mismatchRes.ok, false);
  assert.match(mismatchRes.errors.join(" "), /does not match package\.json version/);

  // CLI option hygiene and --allow-untagged enforcement.
  const verifyScript = path.join(REPO_ROOT, "scripts", "verify-release.mjs");
  const missingTagVal = spawnSync(process.execPath, [verifyScript, "--tag"], { encoding: "utf8", windowsHide: true });
  assert.equal(missingTagVal.status, 1);
  assert.match(missingTagVal.stderr, /Missing value for --tag/);
  const missingRepoVal = spawnSync(process.execPath, [verifyScript, "--repo", "--allow-untagged"], { encoding: "utf8", windowsHide: true });
  assert.equal(missingRepoVal.status, 1);
  assert.match(missingRepoVal.stderr, /Missing value for --repo/);
  const untaggedCli = spawnSync(process.execPath, [verifyScript, "--tag", `v${PACKAGE_VERSION}`, "--allow-untagged"], { encoding: "utf8", windowsHide: true });
  assert.equal(untaggedCli.status, 0, `expected --tag --allow-untagged exit 0: ${untaggedCli.stderr}`);
  assert.match(untaggedCli.stdout, /untagged-ok/);

  // Negative check: requiring a local git tag that does not exist must fail closed when allowUntagged is false.
  const nonexistentTagRes = verifyReleaseIntegrity({
    repoRoot: REPO_ROOT,
    expectedTag: `v${PACKAGE_VERSION}`,
    allowUntagged: false,
    requireGitTag: true,
  });
  const localTags = spawnSync("git", ["tag", "-l", `v${PACKAGE_VERSION}`], { cwd: REPO_ROOT, encoding: "utf8", windowsHide: true }).stdout.trim();
  if (!localTags) {
    assert.equal(nonexistentTagRes.ok, false, "requireGitTag without local tag must fail closed");
    assert.match(nonexistentTagRes.errors.join(" "), /does not exist locally/);
    const missingLocalTagCli = spawnSync(process.execPath, [verifyScript, "--tag", `v${PACKAGE_VERSION}`], { encoding: "utf8", windowsHide: true });
    assert.equal(missingLocalTagCli.status, 1, "verify-release.mjs --tag vX.Y.Z without --allow-untagged must exit 1 when untagged");
    assert.match(missingLocalTagCli.stderr, /--allow-untagged/);
  }

  // Positive detection: real-looking leaks must fail, documentation placeholders must pass.
  assert.equal(scanTrackedFilesForPrivacy(REPO_ROOT, { trackedOnly: true }).findings.length, 0);
  const fakeLeak = scanTextForPrivacy(
    `Inspect ${["D:", "Projects", "secret-app"].join("/")} and ${["", "home", "realname", "app"].join("/")}`,
    { allowTokens: [], identities: [] },
  );
  assert.ok(fakeLeak.length >= 1, "the scanner must catch a real-looking workstation path");
  assert.equal(scanTextForPrivacy("Inspect C:/path/to/repo and /home/user/project", { allowTokens: [], identities: [] }).length, 0);
  assert.ok(scanTextForPrivacy("token " + "ghp_" + "a".repeat(36), { allowTokens: [], identities: [] }).length >= 1);
  assert.ok(scanTextForPrivacy("host 192.168.1.50", { allowTokens: [], identities: [] }).some((f) => f.kind === "rfc1918-address")); // privacy-allow: synthetic RFC1918 fixture
  const syntheticPrivateFlag = ["--model", ["acme", "rocket#max"].join("/")].join(" ");
  assert.ok(scanTextForPrivacy(syntheticPrivateFlag, { allowTokens: [], identities: [] }).some((f) => f.kind === "private-model-flag"));
  assert.equal(scanTextForPrivacy("--model provider/model#variant", { allowTokens: [], identities: [] }).length, 0);

  // Tracked-set scanning: gitignored scratch files cannot turn the public gate red.
  const tracked = listTrackedFiles(REPO_ROOT);
  assert.ok(Array.isArray(tracked) && tracked.length > 50);
  assert.equal(tracked.some((file) => file.startsWith(".cache/")), false);

  const blockedExternalBrand = String.fromCharCode(103, 115, 100);
  const blockedPrivateBridge = ["gemini", "pc", "agent"].join("-");
  const forbiddenPatterns = [
    {
      label: "forbidden external brand reference",
      re: new RegExp(`\\b${blockedExternalBrand}\\b|open-${blockedExternalBrand}|${blockedExternalBrand}-core`, "i"),
    },
    { label: "private bridge product reference", re: new RegExp(blockedPrivateBridge, "i") },
    { label: "blender reference", re: /\bblender\b/i },
    { label: "workstation hostname", re: /\bDESKTOP-[A-Z0-9]{4,}\b/ },
    { label: "hardcoded cloud folder ID", re: /(?:parentId\s*=\s*['"]|--parent\s+)(?!<)[A-Za-z0-9_-]{25,}/ },
  ];
  for (const rel of tracked) {
    if (rel === "tests/release.test.mjs") continue;
    let buffer;
    try {
      buffer = fs.readFileSync(path.join(REPO_ROOT, rel));
    } catch {
      continue;
    }
    if (buffer.includes(0) || buffer.length > 2 * 1024 * 1024) continue;
    const content = buffer.toString("utf8");
    for (const { label, re } of forbiddenPatterns) {
      assert.equal(re.test(content), false, `${rel} contains forbidden ${label}`);
    }
  }
});
