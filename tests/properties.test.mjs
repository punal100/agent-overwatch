import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_HARNESS_CONFIG,
  MANIFEST_FILENAME,
  loadHarnessConfig,
  validateHarnessConfig,
  HarnessConfigError,
  inspectManagedBlock,
  reconcileManagedBlock,
  readToolManifest,
  sha256Text,
  sha256File,
} from "../harness/tools/harness-config.mjs";
import {
  scanTextForPrivacy,
  scanFileTextForPrivacy,
  compilePrivacyAllow,
  isFindingAllowedByConfig,
  isPlaceholderPath,
  HARD_ZERO_TOLERANCE_KINDS,
} from "../harness/tools/privacy-scan.mjs";
import { auditHardcodedValues, auditDiataxis, auditDocs, auditDiff, auditRequirementBlocks, detectLineEncodingCorruption } from "../harness/tools/audit-guard.mjs";
import { auditBuildCacheEnv, auditCronGovernance, classifyStaleWorktrees, DEFAULT_T3_CRON_INTERVAL_MS, runAudit, trimSnippet } from "../harness/tools/overwatch.mjs";
import { initRepo, adoptRepo, upgradeRepo, checkGitSafety, runAuditSubprocess } from "../installer/install.mjs";
import {
  detectCaseCollisions,
  detectCaseRenameDrift,
  classifyRcloneError,
  evaluateGuards,
  buildSyncReceipt,
  buildBundleCompletePayload,
  parseDedupeOutput,
} from "../harness/tools/drive-code-sync.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const AUDIT_GUARD_BIN = path.join(REPO_ROOT, "harness", "tools", "audit-guard.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

const DEFAULT_SEED = 0x0a6e1320;
const PROP_SEED = Number.parseInt(process.env.OVERWATCH_PROP_SEED || "", 10) || DEFAULT_SEED;

function createRng(seed = PROP_SEED) {
  let state = seed >>> 0;
  return {
    seed: state,
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    bool(prob = 0.5) {
      return this.next() < prob;
    },
    pick(items) {
      return items[this.int(0, items.length - 1)];
    },
    token(len, alphabet = "abcdefghijklmnopqrstuvwxyz0123456789") {
      let out = "";
      for (let i = 0; i < len; i++) out += alphabet[this.int(0, alphabet.length - 1)];
      return out;
    },
  };
}

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  }).trim();
}

function createTempGitRepo(prefix = "overwatch-prop-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  git(dir, ["init", "-b", "main"]);
  git(dir, ["config", "user.email", "prop@example.com"]);
  git(dir, ["config", "user.name", "Prop Runner"]);
  fs.writeFileSync(path.join(dir, "README.md"), "# Property Repo\n", "utf8");
  git(dir, ["add", "README.md"]);
  git(dir, ["commit", "-m", "chore: init"]);
  return dir;
}

function snapshotTree(rootDir) {
  const dirs = [];
  const files = {};
  const symlinks = {};
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git") continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      if (entry.isSymbolicLink()) symlinks[rel] = fs.readlinkSync(full);
      else if (entry.isDirectory()) {
        dirs.push(rel);
        walk(full);
      } else if (entry.isFile()) {
        files[rel] = fs.readFileSync(full, "utf8");
      }
    }
  }
  walk(rootDir);
  dirs.sort();
  return { dirs, files, symlinks };
}

test("property 1: reconcileManagedBlock is strictly idempotent, fence-safe, BOM-safe, and preserves user content + dominant EOL", () => {
  const rng = createRng(PROP_SEED ^ 0x101);
  const fenceChars = ["```", "````", "~~~"];
  for (let trial = 0; trial < 100; trial++) {
    const eol = rng.bool() ? "\r\n" : "\n";
    const hasBom = rng.bool(0.35);
    const hasExistingMarkers = rng.bool(0.75);
    const fence = rng.pick(fenceChars);
    const includeDecoyFence = rng.bool(0.6);

    const prefixLines = [];
    for (let i = 0; i < rng.int(0, 3); i++) prefixLines.push(`# User Prefix ${trial}-${i}`);
    if (includeDecoyFence) {
      prefixLines.push(
        `${fence}markdown`,
        '<!-- overwatch:managed:start version="0.0.0" -->',
        "Decoy fenced example",
        "<!-- overwatch:managed:end -->",
        fence,
      );
    }
    const suffixLines = [];
    for (let i = 0; i < rng.int(0, 3); i++) suffixLines.push(`- Custom Rule ${trial}-${i}`);

    const oldVer = `1.3.${rng.int(0, 1)}`;
    const newVer = `1.3.${rng.int(1, 9)}`;
    const padL = " ".repeat(rng.int(0, 3));
    const padR = "\t".repeat(rng.int(0, 2));

    const docParts = [...prefixLines];
    if (hasExistingMarkers) {
      docParts.push(
        `${padL}<!-- overwatch:managed:start version="${oldVer}" -->${padR}`,
        `Old body ${trial}`,
        `${padL}<!-- overwatch:managed:end -->${padR}`,
      );
    }
    docParts.push(...suffixLines);
    const rawDoc = (hasBom ? "\uFEFF" : "") + docParts.join(eol) + (docParts.length > 0 ? eol : "");

    const newBlockBody = [
      rng.bool() ? "EXTRA PREFIX OUTSIDE MARKERS" : "",
      `  <!-- overwatch:managed:start version="${newVer}" -->  `,
      `# Managed v${newVer} trial ${trial}`,
      "  <!-- overwatch:managed:end -->  ",
      rng.bool() ? "EXTRA SUFFIX OUTSIDE MARKERS" : "",
    ].filter(Boolean).join("\n");

    const r1 = reconcileManagedBlock(rawDoc, newBlockBody, { injectIfMissing: true });
    const r2 = reconcileManagedBlock(r1.content, newBlockBody, { injectIfMissing: true });

    assert.equal(r2.status, "unchanged", `seed=${rng.seed} trial=${trial}: second reconcile must be unchanged`);
    assert.equal(r2.content, r1.content, `seed=${rng.seed} trial=${trial}: strict idempotency failed`);
    assert.equal(r1.content.includes("EXTRA PREFIX OUTSIDE MARKERS"), false, `seed=${rng.seed} trial=${trial}: must slice prefix`);
    assert.equal(r1.content.includes("EXTRA SUFFIX OUTSIDE MARKERS"), false, `seed=${rng.seed} trial=${trial}: must slice suffix`);

    if (hasBom) {
      assert.equal(r1.content.startsWith("\uFEFF"), true, `seed=${rng.seed} trial=${trial}: BOM must stay at index 0`);
      assert.equal(r1.content.slice(1).includes("\uFEFF"), false, `seed=${rng.seed} trial=${trial}: BOM must never appear mid-file`);
    }
    for (const pLine of prefixLines) {
      assert.equal(r1.content.includes(pLine), true, `seed=${rng.seed} trial=${trial}: lost prefix line`);
    }
    for (const sLine of suffixLines) {
      assert.equal(r1.content.includes(sLine), true, `seed=${rng.seed} trial=${trial}: lost suffix line`);
    }
    if (eol === "\r\n" && (prefixLines.length > 0 || suffixLines.length > 0)) {
      assert.equal(r1.content.includes("\r\n"), true, `seed=${rng.seed} trial=${trial}: dominant CRLF lost`);
      assert.equal(r1.content.replace(/\r\n/g, "").includes("\n"), false, `seed=${rng.seed} trial=${trial}: mixed bare LF introduced`);
    }
    assert.equal(sha256Text(r1.content), sha256Text(r1.content.replace(/\r\n/g, "\n")));
  }
});

test("property 2: malformed managed blocks always fail closed with MALFORMED_MANAGED_BLOCK", () => {
  const rng = createRng(PROP_SEED ^ 0x202);
  const validReplacement = '<!-- overwatch:managed:start version="1.3.2" -->\n# Ok\n<!-- overwatch:managed:end -->';
  for (let trial = 0; trial < 60; trial++) {
    const mode = trial % 6;
    const tag = rng.token(6);
    let malformed;
    if (mode === 0) {
      malformed = `<!-- overwatch:managed:start version="1.3.1" -->\nBody ${tag}\n`;
    } else if (mode === 1) {
      malformed = `Body ${tag}\n<!-- overwatch:managed:end -->\n`;
    } else if (mode === 2) {
      malformed = `<!-- overwatch:managed:end -->\n<!-- overwatch:managed:start version="1.3.1" -->\n`;
    } else if (mode === 3) {
      malformed = '<!-- overwatch:managed:start version="1.3.1" -->\n<!-- overwatch:managed:start version="1.3.2" -->\n<!-- overwatch:managed:end -->\n';
    } else if (mode === 4) {
      malformed = '<!-- overwatch:managed:start version="1.3.1" -->\n<!-- overwatch:managed:end -->\n<!-- overwatch:managed:end -->\n';
    } else {
      malformed = `<!-- overwatch:managed:start version="1.3>${tag}" -->\n<!-- overwatch:managed:end -->\n`;
    }
    const info = inspectManagedBlock(malformed);
    assert.equal(info.malformed, true, `seed=${rng.seed} trial=${trial} mode=${mode}: expected malformed=true`);
    assert.throws(
      () => reconcileManagedBlock(malformed, validReplacement, { injectIfMissing: true }),
      (err) => err instanceof HarnessConfigError && err.code === "MALFORMED_MANAGED_BLOCK",
      `seed=${rng.seed} trial=${trial} mode=${mode}: must throw MALFORMED_MANAGED_BLOCK`,
    );
  }
});

test("property 3: ALL 16/16 HARD_ZERO_TOLERANCE_KINDS can never be waived by inline privacy-allow or wildcard privacyAllow and never leak raw tokens in JSON", () => {
  const rng = createRng(PROP_SEED ^ 0x303);
  const wildcardAllow = compilePrivacyAllow(["**", "tests/**", "re:.*"]);
  const hostPrefixes = ["DESKTOP", "desktop", "Laptop", "MACBOOK", "MacBook", "ThinkPad", "Surface", "WIN"];
  const alnum = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const alnumDash = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  const alnumHyphen = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-";
  const nonHexLetters = "GHIJKLMNOPQRSTUVWXYZghijklmnopqrstuvwxyz";
  const coveredKinds = new Set();

  for (let trial = 0; trial < 160; trial++) {
    const kindCase = trial % 16;
    let rawSecret;
    let expectedKind;
    let ctx = { allowTokens: [], identities: [] };
    const innerSecrets = [];

    if (kindCase === 0) {
      rawSecret = "ghp_" + rng.token(28, alnum);
      expectedKind = "github-token";
    } else if (kindCase === 1) {
      rawSecret = ["github", "pat", rng.token(24, alnum)].join("_");
      expectedKind = "github-fine-grained-token";
    } else if (kindCase === 2) {
      const tail = rng.bool() ? "-" : rng.token(1, alnumDash);
      rawSecret = "AIza" + rng.token(34, alnumDash) + tail;
      expectedKind = "google-api-key";
    } else if (kindCase === 3) {
      const tail = rng.bool() ? "-" : rng.token(1, alnumDash);
      rawSecret = ["sk", "-", rng.token(22, alnumDash), tail].join("");
      expectedKind = "openai-style-key";
    } else if (kindCase === 4) {
      const tail = rng.bool() ? "-" : rng.token(1, alnumHyphen);
      rawSecret = ["xox", "b-", rng.token(14, alnumHyphen), tail].join("");
      expectedKind = "slack-token";
    } else if (kindCase === 5) {
      rawSecret = ["AKIA", rng.token(16, "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ")].join("");
      expectedKind = "aws-access-key";
    } else if (kindCase === 6) {
      rawSecret = ["-----BEGIN ", rng.pick(["RSA ", "EC ", ""]), "PRIVATE KEY-----"].join("");
      expectedKind = "private-key-block";
    } else if (kindCase === 7) {
      const tail = rng.bool() ? "-" : rng.token(1, alnumDash);
      rawSecret = ["eyJ", rng.token(10, alnumDash), ".", rng.token(10, alnumDash), ".", rng.token(9, alnumDash), tail].join("");
      expectedKind = "jwt";
    } else if (kindCase === 8) {
      rawSecret = [rng.token(9, "0123456789"), "-", rng.token(18, "abcdefghijklmnopqrstuvwxyz0123456789"), ".apps.googleusercontent.com"].join("");
      expectedKind = "google-oauth-client";
    } else if (kindCase === 9) {
      const varName = rng.pick([["OPENAI", "API_KEY"].join("_"), ["DB", "PASSWORD"].join("_"), ["APP", "SECRET"].join("_")]);
      const secretVal = rng.token(18, alnum);
      rawSecret = `${varName}=${secretVal}`;
      innerSecrets.push(secretVal);
      expectedKind = "assigned-secret";
    } else if (kindCase === 10) {
      const tail = rng.bool() ? "-" : rng.token(1, alnumDash);
      rawSecret = ["1", rng.token(1, nonHexLetters), rng.token(30, alnumDash), tail].join("");
      expectedKind = "real-cloud-folder-id";
    } else if (kindCase === 11) {
      rawSecret = ["https://", rng.token(8), ".", "t3.codes/ws/", rng.token(6)].join("");
      expectedKind = "t3-connect-url";
    } else if (kindCase === 12) {
      rawSecret = [rng.pick(hostPrefixes), rng.token(8, "ABCDEF0123456789abcdef")].join("-");
      expectedKind = "workstation-hostname";
    } else if (kindCase === 13) {
      const sep = rng.bool() ? "=" : " ";
      const corpSlug = `corp${rng.token(4)}`;
      const privateSlug = `priv${rng.token(5)}`;
      innerSecrets.push(corpSlug, `${privateSlug}#max`);
      rawSecret = [`--model${sep}`, corpSlug, "/", `${privateSlug}#max`].join("");
      expectedKind = "private-model-flag";
    } else if (kindCase === 14) {
      const folderToken = rng.token(32, alnumDash);
      innerSecrets.push(folderToken);
      rawSecret = ["https://drive.google.com/drive/folders/", "1", folderToken].join("");
      expectedKind = "real-cloud-folder-url";
    } else {
      const opName = `Operator${rng.token(6, "abcdefghijklmnopqrstuvwxyz")}`;
      rawSecret = opName;
      expectedKind = "operator-identity";
      ctx = { allowTokens: [], identities: [{ label: "operator-identity", re: new RegExp(`\\b${opName}\\b`, "gi") }] };
    }

    assert.equal(HARD_ZERO_TOLERANCE_KINDS.has(expectedKind), true, `OVERWATCH_PROP_SEED=${PROP_SEED} kind=${expectedKind}`);
    coveredKinds.add(expectedKind);
    const line = kindCase === 9
      ? `${rawSecret} # privacy-allow: attempt to bypass zero tolerance`
      : `const x = "${rawSecret}"; // privacy-allow: attempt to bypass zero tolerance`;
    const hits = scanTextForPrivacy(line, ctx);
    const match = hits.find((h) => h.kind === expectedKind);
    assert.ok(match, `OVERWATCH_PROP_SEED=${PROP_SEED} trial=${trial}: inline privacy-allow bypassed ${expectedKind}`);
    assert.equal(
      isFindingAllowedByConfig({ file: "tests/fixture.mjs", hit: match, compiledAllow: wildcardAllow }),
      false,
      `OVERWATCH_PROP_SEED=${PROP_SEED} trial=${trial}: declarative wildcard privacyAllow bypassed ${expectedKind}`,
    );
    const serialized = JSON.stringify(match);
    assert.equal(serialized.includes(rawSecret), false, `OVERWATCH_PROP_SEED=${PROP_SEED} trial=${trial}: raw zero-tolerance token leaked into JSON`);
    for (const innerSecret of innerSecrets) {
      assert.equal(
        serialized.includes(innerSecret),
        false,
        `OVERWATCH_PROP_SEED=${PROP_SEED} trial=${trial}: inner ${expectedKind} value leaked unredacted into JSON`,
      );
    }
  }
  assert.equal(
    coveredKinds.size,
    HARD_ZERO_TOLERANCE_KINDS.size,
    `OVERWATCH_PROP_SEED=${PROP_SEED}: property 3 must cover 100% of HARD_ZERO_TOLERANCE_KINDS (missing: ${[...HARD_ZERO_TOLERANCE_KINDS].filter((k) => !coveredKinds.has(k)).join(", ")})`,
  );
});

test("property 4: declarative privacyAllow isolates matched tokens on the same line (including minified .agent-harness.json)", () => {
  const rng = createRng(PROP_SEED ^ 0x404);
  for (let trial = 0; trial < 50; trial++) {
    const allowedTag = `SynthMount${rng.token(5)}`;
    const realName = `Person${rng.token(6)}`;
    const allowedPath = ["Z:", allowedTag, "alpha.dat"].join("/");
    const leakedPath = ["C:", "Users", realName, "secret-repo"].join("/");
    const compiled = compilePrivacyAllow([{ file: "tests/**", pattern: allowedTag }]);

    for (const file of ["tests/sample.mjs", ".agent-harness.json"]) {
      const singleLine = file === ".agent-harness.json"
        ? `{"privacyAllow":[{"file":"tests/**","pattern":"${allowedTag}"}],"leak":"${leakedPath}"}`
        : `const a = "${allowedPath}"; const b = "${leakedPath}";`;
      const hits = scanTextForPrivacy(singleLine, { allowTokens: [], identities: [] });
      const leakHit = hits.find((h) => h.detail.includes(realName));
      assert.ok(leakHit, `seed=${rng.seed} trial=${trial} file=${file}: must detect real leak on same line`);
      assert.equal(
        isFindingAllowedByConfig({ file, hit: leakHit, compiledAllow: compiled }),
        false,
        `seed=${rng.seed} trial=${trial} file=${file}: allowing sibling token must NEVER waive real leak`,
      );
      if (file === "tests/sample.mjs") {
        const allowedHit = hits.find((h) => h.detail.includes(allowedTag));
        assert.ok(allowedHit, `seed=${rng.seed} trial=${trial}: must detect allowedPath token so positive allow check is non-vacuous`);
        assert.equal(
          isFindingAllowedByConfig({ file, hit: allowedHit, compiledAllow: compiled }),
          true,
          `seed=${rng.seed} trial=${trial}: matching sibling token must be allowed on tests/sample.mjs`,
        );
      }
    }
  }
});

test("property 5: optimized whole-file scanFileTextForPrivacy is formally equivalent to line-by-line scanTextForPrivacy", () => {
  const rng = createRng(PROP_SEED ^ 0x505);
  const cleanPool = [
    "export function helper(a, b) { return a + b; }",
    "const cfg = { cockpit: 't3', mode: 'mcp' };",
    "See C:/path/to/repo and /home/user/project for examples.",
    "Contact dev@example.com or visit https://github.com/org/repo",
    "const regex = /foo\\bar/g;",
    "",
  ];
  for (let trial = 0; trial < 80; trial++) {
    const eol = rng.bool() ? "\r\n" : "\n";
    const opName = `UniqueOp${rng.token(5)}`;
    const scanCtx = {
      identities: [{ label: "operator-identity", re: new RegExp(`\\b${opName}\\b`, "gi") }],
      allowTokens: ["agent-overwatch"],
    };
    const lines = [];
    const lineCount = rng.int(1, 25);
    for (let i = 0; i < lineCount; i++) {
      if (rng.bool(0.75)) {
        lines.push(rng.pick(cleanPool));
      } else {
        const leakKind = rng.int(0, 7);
        if (leakKind === 0) lines.push(`const p = "${["C:", "Users", `Real${rng.token(4)}`, "app"].join("\\")}";`);
        else if (leakKind === 1) lines.push(`const h = "${["", "Users", `Real${rng.token(4)}`, "src"].join("/")}";`);
        else if (leakKind === 2) lines.push(`const u = "${["\\\\?\\UNC", `nas${rng.token(3)}`, "share", "secret.txt"].join("\\")}";`);
        else if (leakKind === 3) lines.push(`const t = "${["https://sub", rng.token(4), ".t3.codes/ws"].join("")}";`);
        else if (leakKind === 4) lines.push(`const m = "${["--model", [`corp${rng.token(3)}`, "priv#max"].join("/")].join("=")}";`);
        else if (leakKind === 5) lines.push(`const s = "${"ghp_" + rng.token(26)}";`);
        else if (leakKind === 6) lines.push(`const o = "author ${opName}";`);
        else lines.push(`Inspect ${["C:", "Users", "John", `Smith${rng.token(3)}`].join("\\").replace("John\\", "John ")}`);
        if (rng.bool(0.25)) lines[lines.length - 1] += " // privacy-allow: fixture";
      }
    }
    const text = lines.join(eol);
    const fast = scanFileTextForPrivacy(text, scanCtx).map(({ line, hit }) => ({
      line,
      kind: hit.kind,
      detail: hit.detail,
    }));
    const reference = [];
    const splitLines = text.split(/\r?\n/);
    for (let i = 0; i < splitLines.length; i++) {
      for (const hit of scanTextForPrivacy(splitLines[i], scanCtx)) {
        reference.push({ line: i + 1, kind: hit.kind, detail: hit.detail });
      }
    }
    assert.deepEqual(
      fast,
      reference,
      `seed=${rng.seed} trial=${trial}: fast whole-file scan diverged from line-by-line reference`,
    );
  }
  // 1-arg default scanCtx and non-global identity regex must terminate cleanly and detect hits.
  const oneArgHits = scanFileTextForPrivacy(`const x = "${"ghp_" + "a".repeat(28)}";\n`);
  assert.equal(oneArgHits.length, 1);
  assert.equal(oneArgHits[0].hit.kind, "github-token");
  const nonGlobalId = `OpNonGlobal${rng.token(5)}`;
  const nonGlobalHits = scanFileTextForPrivacy(`const a = "${nonGlobalId}";\nconst b = "${nonGlobalId}";\n`, {
    identities: [{ label: "operator-identity", re: new RegExp(nonGlobalId, "i") }],
    allowTokens: [],
  });
  assert.equal(nonGlobalHits.length, 2);

  // P1-D: anchored (^/$) and sticky (/y) custom identity regexes must never miss in scanFileTextForPrivacy.
  const anchoredToken = `OpAnchored${rng.token(5)}`;
  const stickyToken = `OpSticky${rng.token(5)}`;
  const p1dText = `clean line\n${anchoredToken}\nmiddle ${stickyToken}\n`;
  const p1dAnchored = scanFileTextForPrivacy(p1dText, {
    identities: [{ label: "operator-identity", re: new RegExp(`^${anchoredToken}$`, "i") }],
    allowTokens: [],
  });
  assert.equal(p1dAnchored.length, 1, `OVERWATCH_PROP_SEED=${PROP_SEED}: anchored identity regex missed`);
  assert.equal(p1dAnchored[0].line, 2);
  const p1dSticky = scanFileTextForPrivacy(p1dText, {
    identities: [{ label: "operator-identity", re: new RegExp(stickyToken, "iy") }],
    allowTokens: [],
  });
  assert.equal(p1dSticky.length, 0, "sticky /y without offset 0 in line-by-line scanTextForPrivacy matches equivalence");
  const p1dStickyLineStart = scanFileTextForPrivacy(`clean line\n${stickyToken} trailing\n`, {
    identities: [{ label: "operator-identity", re: new RegExp(stickyToken, "iy") }],
    allowTokens: [],
  });
  assert.equal(p1dStickyLineStart.length, 1, `OVERWATCH_PROP_SEED=${PROP_SEED}: sticky /y identity regex at line start missed`);
  assert.equal(p1dStickyLineStart[0].line, 2);
});

test("property 6: UNC variants, literal-$ segments, leading-dot dirs, dotted/spaced usernames are caught while valid env-var paths stay clean", () => {
  const rng = createRng(PROP_SEED ^ 0x606);
  const uncPrefixes = [
    ["\\\\?\\UNC", "\\"],
    ["\\\\.\\UNC", "\\"],
    ["//?/UNC", "/"],
    ["file:////?/UNC", "/"],
  ];
  for (let trial = 0; trial < 80; trial++) {
    const [prefix, sep] = rng.pick(uncPrefixes);
    const host = `corp${rng.token(4)}`;
    const share = rng.bool() ? rng.token(1, "abcdefxyz") : `share${rng.token(3)}`;
    const unc = [prefix, host, share, "secret.txt"].join(sep);
    assert.ok(
      scanTextForPrivacy(unc, { allowTokens: [], identities: [] }).some((f) => f.kind === "unc-share"),
      `seed=${rng.seed} trial=${trial}: missed UNC ${unc}`,
    );

    const trailingLeakUnc = ["\\\\server", "share", "Users", `Real${rng.token(4)}`, "app"].join("\\");
    assert.ok(
      scanTextForPrivacy(trailingLeakUnc, { allowTokens: [], identities: [] }).some((f) => f.kind === "unc-share"),
      `seed=${rng.seed} trial=${trial}: missed trailing-segment UNC ${trailingLeakUnc}`,
    );

    const literalDollar = ["C:", "Users", "jane", `$${rng.pick(["cache", "work", "alice", "test", "$"])}`, "app"].join("\\");
    assert.equal(isPlaceholderPath(literalDollar), false, `seed=${rng.seed} trial=${trial}: literal-$ bypassed ${literalDollar}`);

    const dotDir = ["C:", "Users", "jane", `.${rng.pick(["ssh", "corp", "vault", "secret"])}`].join("\\");
    assert.equal(isPlaceholderPath(dotDir), false, `seed=${rng.seed} trial=${trial}: dot-dir bypassed ${dotDir}`);

    const dottedUser = ["C:", "Users", `john.${rng.token(5)}`, "repo"].join("\\");
    assert.equal(isPlaceholderPath(dottedUser), false, `seed=${rng.seed} trial=${trial}: dotted username bypassed ${dottedUser}`);

    const envTok = rng.pick(["$USER", "$HOME", "%USERNAME%", "${USER}", "$env:USERNAME"]);
    const validEnv = ["C:", "Users", envTok, "project"].join("\\");
    assert.deepEqual(
      scanTextForPrivacy(validEnv, { allowTokens: [], identities: [] }),
      [],
      `seed=${rng.seed} trial=${trial}: false positive on valid env path ${validEnv}`,
    );
  }
});

test("property 7: manifest reader rejects every adversarial path, type, and hash mutation fail-closed", () => {
  const rng = createRng(PROP_SEED ^ 0x707);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-prop-manifest-"));
  try {
    const manifestPath = path.join(tmp, MANIFEST_FILENAME);
    const validHash = "a".repeat(64);
    for (let trial = 0; trial < 60; trial++) {
      const kind = trial % 6;
      let payload;
      if (kind === 0) payload = { files: [] };
      else if (kind === 1) payload = { files: {} };
      else if (kind === 2) payload = { files: { [`../escape-${rng.token(4)}.mjs`]: { sha256: validHash } } };
      else if (kind === 3) payload = { files: { [`scripts\\agent\\${rng.token(4)}.mjs`]: { sha256: validHash } } };
      else if (kind === 4) payload = { files: { [`other/${rng.token(4)}.mjs`]: { sha256: validHash } } };
      else payload = { files: { "scripts/agent/overwatch.mjs": { sha256: rng.token(rng.int(1, 63), "0123456789abcdefg") } } };

      fs.writeFileSync(manifestPath, `${JSON.stringify(payload)}\n`, "utf8");
      const res = readToolManifest(tmp);
      assert.equal(res.valid, false, `seed=${rng.seed} trial=${trial} kind=${kind}: adversarial manifest accepted`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("property 8: dry-run zero-mutation invariant across init, adopt, and upgrade", () => {
  const repo = createTempGitRepo("overwatch-prop-dry-");
  try {
    const beforeInit = snapshotTree(repo);
    const initDry = initRepo({ targetDir: repo, dryRun: true });
    assert.equal(initDry.dryRun, true);
    assert.deepEqual(snapshotTree(repo), beforeInit, "init --dry-run mutated filesystem");

    fs.writeFileSync(path.join(repo, "AGENTS.md"), "# Brownfield Custom\n", "utf8");
    git(repo, ["add", "AGENTS.md"]);
    git(repo, ["commit", "-m", "chore: add brownfield AGENTS"]);
    const beforeAdopt = snapshotTree(repo);
    const adoptDry = adoptRepo({ targetDir: repo });
    assert.equal(adoptDry.dryRun, true);
    assert.deepEqual(snapshotTree(repo), beforeAdopt, "adopt default dry-run mutated filesystem");

    adoptRepo({ targetDir: repo, apply: true });
    // Non-vacuous upgrade dry-run: stage an older unmodified tool + older managed block so upgrade actually plans writes!
    const queryReqsPath = path.join(repo, "scripts", "agent", "query-reqs.mjs");
    fs.writeFileSync(queryReqsPath, "// older v1.3.0 unmodified tool\n", "utf8");
    const mfPath = path.join(repo, MANIFEST_FILENAME);
    const mf = JSON.parse(fs.readFileSync(mfPath, "utf8"));
    mf.files["scripts/agent/query-reqs.mjs"].sha256 = sha256File(queryReqsPath);
    fs.writeFileSync(mfPath, `${JSON.stringify(mf, null, 2)}\n`, "utf8");
    const agentsPath = path.join(repo, "AGENTS.md");
    fs.writeFileSync(agentsPath, fs.readFileSync(agentsPath, "utf8").replace(/version="[^"]+"/, 'version="1.3.0"'), "utf8");
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: stage older tool and managed block for non-vacuous upgrade dry-run"]);
    const beforeUpgrade = snapshotTree(repo);
    const upgDry = upgradeRepo({ targetDir: repo });
    assert.equal(upgDry.dryRun, true);
    assert.ok(upgDry.updated.includes("scripts/agent/query-reqs.mjs"), "upgrade dry-run must actually plan tool update");
    assert.ok(upgDry.updated.includes("AGENTS.md"), "upgrade dry-run must actually plan AGENTS.md update");
    assert.deepEqual(snapshotTree(repo), beforeUpgrade, "upgrade default dry-run mutated filesystem");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("property 9: checkGitSafety enforces subdirectory containment and ignores inherited GIT_DIR", () => {
  const rng = createRng(PROP_SEED ^ 0x909);
  const repo = createTempGitRepo("overwatch-prop-git-");
  const decoy = createTempGitRepo("overwatch-prop-decoy-");
  const prevGitDir = process.env.GIT_DIR;
  try {
    for (let trial = 0; trial < 5; trial++) {
      const subName = `pkg-${rng.token(4)}`;
      const subDir = path.join(repo, "packages", subName);
      fs.mkdirSync(subDir, { recursive: true });
      fs.writeFileSync(path.join(subDir, "AGENTS.md"), `# ${subName}\n`, "utf8");
      git(repo, ["add", "-A"]);
      git(repo, ["commit", "-m", `chore: add ${subName}`]);

      // Dirty an unrelated root file: subdir planned write to AGENTS.md must stay safe even with bogus inherited GIT_DIR.
      fs.appendFileSync(path.join(repo, "README.md"), `edit ${trial}\n`, "utf8");
      process.env.GIT_DIR = path.join(decoy, ".git");
      try {
        const cleanSub = checkGitSafety(subDir, ["AGENTS.md"]);
        assert.equal(cleanSub.ok, true, `trial=${trial}: unrelated root dirty file must not block subdir`);

        // Dirty subdir AGENTS.md: must overlap via --show-prefix even with bogus inherited GIT_DIR.
        fs.appendFileSync(path.join(subDir, "AGENTS.md"), `dirty ${trial}\n`, "utf8");
        const dirtySub = checkGitSafety(subDir, ["AGENTS.md"]);
        assert.equal(dirtySub.ok, false, `trial=${trial}: dirty subdir AGENTS.md must be detected`);
        assert.ok(dirtySub.overlappingDirtyFiles.includes("AGENTS.md"));
      } finally {
        if (prevGitDir === undefined) delete process.env.GIT_DIR;
        else process.env.GIT_DIR = prevGitDir;
      }

      git(repo, ["checkout", "--", "."]);
    }
  } finally {
    if (prevGitDir === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = prevGitDir;
    fs.rmSync(repo, { recursive: true, force: true });
    fs.rmSync(decoy, { recursive: true, force: true });
  }
});

test("property 10: multi-stage hardcodeAudit, strict Diataxis validator, overwatch audit stages, and config immutability", async () => {
  const rng = createRng(PROP_SEED ^ 0xa0a);
  const repo = createTempGitRepo("overwatch-prop-audit-");
  try {
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    // 1. Named UPPER_SNAKE_CASE constants & hardcode-allow pass with 0 findings.
    fs.writeFileSync(
      path.join(repo, "src", "clean.mjs"),
      [
        "const DEFAULT_PORT = 4096;",
        "const RETRY_DELAY_MS = 2500;",
        "const MAX_PAYLOAD_BYTES = 65536;",
        "export function run(x) { return x > MAX_PAYLOAD_BYTES ? DEFAULT_PORT : RETRY_DELAY_MS; }",
        "export function explicit() { return setTimeout(() => {}, 1500); } // hardcode-allow: documented backoff",
      ].join("\n") + "\n",
      "utf8",
    );
    const cleanHc = auditHardcodedValues(repo, { files: ["src/clean.mjs"] });
    assert.equal(cleanHc.ok, true, `clean named constants must produce 0 findings: ${JSON.stringify(cleanHc.findings)}`);

    // 2. Randomized raw ports, raw setTimeout literals, and magic thresholds are caught.
    for (let trial = 0; trial < 10; trial++) {
      const port = rng.int(3001, 9999);
      const delay = rng.int(250, 9500);
      const threshold = rng.int(12345, 59999);
      const rel = `src/bad-${trial}.mjs`;
      fs.writeFileSync(
        path.join(repo, rel),
        [
          `export function start(srv) { return srv.listen(${port}); }`,
          `export function wait(fn) { return setTimeout(fn, ${delay}); }`,
          `export function check(n) { return n > ${threshold}; }`,
        ].join("\n") + "\n",
        "utf8",
      );
      const badHc = auditHardcodedValues(repo, { files: [rel] });
      assert.equal(badHc.ok, false);
      const kinds = new Set(badHc.findings.map((f) => f.kind));
      assert.equal(kinds.has("hardcoded-port"), true);
      assert.equal(kinds.has("magic-timer-literal"), true);
      assert.equal(kinds.has("magic-threshold"), true);
    }

    // 2b. P1-C: Comment-stripping (regex /[/*]/, multiline template `\n src/*\n`, URL //), maxBuffer, fallback ops, arrow funcs, JSX fragments/props, config objects, URI schemes, ReDoS, binary NUL guard.
    const spacedWinPath = ["C:", "Users", "John Smith", "repo"].join("\\\\");
    fs.writeFileSync(
      path.join(repo, "src", "edge-cases.mjs"),
      [
        "export function a(srv) { return srv.listen(8080); // TODO: configurable }",
        "export function b(srv) { /* note */ return srv.listen(8081); }",
        `export const p = "${spacedWinPath}";`,
        "export function c(run, x, y) { return setTimeout(() => run(x, y), 5000); }",
        "export function u(srv) { const url = \"https://example.com/a//b\"; return srv.listen(8089); }",
        "export const reSlashStar = /[/*]/; export function afterRe(srv) { return srv.listen(8082); }",
        "export const tpl = `",
        "  src/*",
        "`;",
        "export function afterTpl(srv) { return srv.listen(8083); }",
        "export const execOpts = { maxBuffer: 500000 };",
        "export function withFallback(n, srv) { const x = n || 1; return srv.listen(8084); }",
      ].join("\n") + "\n",
      "utf8",
    );
    const edgeHc = auditHardcodedValues(repo, { files: ["src/edge-cases.mjs"] });
    assert.equal(edgeHc.ok, false);
    assert.equal(edgeHc.findings.filter((f) => f.kind === "hardcoded-port").length, 6, `expected 6 ports caught: ${JSON.stringify(edgeHc.findings)}`);
    assert.equal(edgeHc.findings.filter((f) => f.kind === "hardcoded-local-path").length, 1);
    assert.equal(edgeHc.findings.filter((f) => f.kind === "magic-timer-literal").length, 1);
    assert.equal(edgeHc.findings.filter((f) => f.kind === "magic-threshold").length, 1, "maxBuffer: 500000 must be caught before CONFIG_DEFAULT_KEY_RE");

    fs.writeFileSync(
      path.join(repo, "src", "clean-p1c.tsx"),
      [
        "export const arrowYear = () => 2026;",
        "export const defaultConfig = { port: 8080 };",
        "export const uriScheme = \"s://api/v1\";",
        "export function Badge() { return <span>2026</span>; }",
        "export function Frag() { return <>2026</>; }",
        "export function Btn(save) { return <button onClick={() => save()}>2026</button>; }",
      ].join("\n") + "\n",
      "utf8",
    );
    const cleanP1c = auditHardcodedValues(repo, { files: ["src/clean-p1c.tsx"] });
    assert.equal(cleanP1c.ok, true, `P1-C non-FP fixtures must produce 0 findings: ${JSON.stringify(cleanP1c.findings)}`);

    // P1-C ReDoS & NUL binary guard: "setTimeout(".repeat(4000) must finish quickly. The bound
    // tolerates CPU contention when the full suite runs files in parallel; catastrophic
    // backtracking takes orders of magnitude longer.
    fs.writeFileSync(path.join(repo, "src", "redos.mjs"), "setTimeout(".repeat(4000) + "\n", "utf8");
    const tRedos = performance.now();
    const redosRes = auditHardcodedValues(repo, { files: ["src/redos.mjs"] });
    const redosMs = performance.now() - tRedos;
    assert.equal(redosRes.ok, true);
    assert.ok(redosMs < 200, `P1-C ReDoS guard failed: took ${redosMs.toFixed(1)}ms (expected < 200ms)`);

    fs.writeFileSync(path.join(repo, "src", "binary.mjs"), Buffer.from([0x63, 0x6f, 0x00, 0x73, 0x72, 0x76]));
    assert.equal(auditHardcodedValues(repo, { files: ["src/binary.mjs"] }).filesScanned, 0, "NUL-byte file must be skipped");

    // 3. P1-J & P1-B: Strict Diataxis gate catches missing quadrants, empty dirs, reference/requirements-only dir, inline-code non-FP, README.md dir EISDIR safety, and CLI diataxisEnforce default.
    fs.mkdirSync(path.join(repo, "docs", "tutorials"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs", "how-to"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs", "reference", "requirements"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs", "explanation"), { recursive: true });
    fs.writeFileSync(path.join(repo, "docs", "reference", "requirements", "operator-words.md"), "# Operator Words\n", "utf8");
    fs.writeFileSync(path.join(repo, "docs", "stray.md"), "# Stray\n", "utf8");
    fs.writeFileSync(path.join(repo, "docs", "README.md"), "# Docs\n", "utf8");
    fs.writeFileSync(path.join(repo, "docs", "tutorials", "start.md"), "# Start\n\n## 1. Run\n\nRun it.\n", "utf8");
    fs.writeFileSync(path.join(repo, "docs", "how-to", "do-it.md"), "# Do It\n\n1. Step one.\n", "utf8");
    const onlyReqsDx = auditDiataxis(repo);
    assert.equal(onlyReqsDx.ok, false);
    assert.ok(onlyReqsDx.errors.some((e) => e.includes("docs/reference/")), "P1-J: reference/ containing only reference/requirements/* must fail empty-reference check");

    fs.writeFileSync(path.join(repo, "docs", "reference", "api.md"), "# API\n\nIn this tutorial you will learn APIs.\n", "utf8");
    const badDx = auditDiataxis(repo);
    assert.equal(badDx.ok, false);
    assert.ok(badDx.errors.some((e) => e.includes("stray.md")));
    assert.ok(badDx.errors.some((e) => e.includes("Empty placeholder")));
    assert.ok(badDx.errors.some((e) => e.includes("Unindexed")));
    assert.ok(badDx.errors.some((e) => e.includes("mixes tutorial prose")));

    // P1-B: CLI audit-guard.mjs honors cfg.diataxisEnforce: true WITHOUT requiring --diataxis.
    fs.writeFileSync(path.join(repo, ".agent-harness.json"), `${JSON.stringify({ diataxisEnforce: true }, null, 2)}\n`, "utf8");
    const cliFailDx = spawnSync(process.execPath, [AUDIT_GUARD_BIN, "--repo", repo], { encoding: "utf8", windowsHide: true });
    assert.equal(cliFailDx.status, 1, `P1-B: audit-guard CLI must enforce diataxisEnforce:true by default:\n${cliFailDx.stdout}\n${cliFailDx.stderr}`);
    assert.match(cliFailDx.stdout, /DIATAXIS_ERROR:/);

    // Fix all Diataxis issues (including inline backtick code span in reference doc!) and verify CLI passes cleanly.
    fs.unlinkSync(path.join(repo, "docs", "stray.md"));
    fs.writeFileSync(
      path.join(repo, "docs", "reference", "api.md"),
      '# API Reference\n\n- `--repo <dir>`: target repository; linter rejects prose like `"in this tutorial"` outside code spans.\n',
      "utf8",
    );
    fs.writeFileSync(
      path.join(repo, "docs", "explanation", "design.md"),
      [
        "# Architecture Explanation",
        "",
        "This document explains why the architecture separates supervision from local execution.",
        "Separating the two planes prevents context bloat and preserves deterministic verification gates.",
        "Each stage enforces explicit invariants so changes can be audited without runtime dependencies.",
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(repo, "docs", "README.md"),
      [
        "# Docs",
        "- [Start](tutorials/start.md)",
        "- [Do It](how-to/do-it.md)",
        "- [API](reference/api.md)",
        "- [Design](explanation/design.md)",
      ].join("\n") + "\n",
      "utf8",
    );
    const cleanDx = auditDiataxis(repo);
    assert.equal(cleanDx.ok, true, `expected clean Diataxis (including inline code span in reference): ${JSON.stringify(cleanDx.errors)}`);
    const cliPassDx = spawnSync(process.execPath, [AUDIT_GUARD_BIN, "--repo", repo], { encoding: "utf8", windowsHide: true });
    assert.equal(cliPassDx.status, 0, `P1-B: audit-guard CLI must pass once Diataxis is fixed:\n${cliPassDx.stdout}\n${cliPassDx.stderr}`);

    // P1-J: directory named README.md must not crash auditDocs or auditDiataxis with EISDIR.
    const eisdirRepo = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-prop-eisdir-"));
    try {
      fs.mkdirSync(path.join(eisdirRepo, "README.md"), { recursive: true });
      fs.mkdirSync(path.join(eisdirRepo, "docs", "README.md"), { recursive: true });
      const eisDocs = auditDocs(eisdirRepo);
      assert.ok(typeof eisDocs.docsCount === "number");
      const eisDx = auditDiataxis(eisdirRepo);
      assert.equal(eisDx.ok, false);
      assert.ok(eisDx.errors.some((e) => e.includes("docs/README.md")));
    } finally {
      fs.rmSync(eisdirRepo, RM_OPTS);
    }

    // 4. Multi-stage overwatch audit runs stage=all cleanly AND catches failures across stages.
    // Remove synthetic bad-* and edge-cases files from src/ so stage=all passes cleanly first.
    for (const fn of fs.readdirSync(path.join(repo, "src"))) {
      if (fn !== "clean.mjs" && fn !== "clean-p1c.tsx") fs.unlinkSync(path.join(repo, "src", fn));
    }
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: clean repo for full stage=all audit"]);
    const allPass = await runAudit({ repo, stage: "all" });
    assert.equal(allPass.ok, true, `expected stage=all pass: ${JSON.stringify(allPass.stages)}`);
    assert.equal(allPass.stages.length, 4);
    assert.deepEqual(allPass.stages.map((s) => s.id), ["privacy", "hardcodes", "diataxis", "invariants"]);

    // Inject failures into hardcodes + invariants and assert stage=all catches both!
    fs.writeFileSync(path.join(repo, "src", "fail-hc.mjs"), "export const go = (s) => s.listen(8123);\n", "utf8");
    fs.writeFileSync(path.join(repo, "AGENTS.md"), '<!-- overwatch:managed:start version="1.3.2" -->\n# missing end\n', "utf8");
    git(repo, ["add", "src/fail-hc.mjs", "AGENTS.md"]);
    const allFail = await runAudit({ repo, stage: "all" });
    assert.equal(allFail.ok, false);
    assert.equal(allFail.stages.find((s) => s.id === "hardcodes").status, "FAIL");
    assert.equal(allFail.stages.find((s) => s.id === "invariants").status, "FAIL");
    assert.equal(allFail.stages.find((s) => s.id === "privacy").status, "FAIL");
    fs.unlinkSync(path.join(repo, "src", "fail-hc.mjs"));
    fs.unlinkSync(path.join(repo, "AGENTS.md"));
    git(repo, ["reset", "--hard", "HEAD"]);

    // P1-H: auditDiff fails closed when git diff errors inside a git repo.
    const badGitRepo = createTempGitRepo("overwatch-prop-baddiff-");
    try {
      fs.writeFileSync(path.join(badGitRepo, ".git", "index"), "corrupted-index-bytes", "utf8");
      const badDiff = auditDiff({ repoRoot: badGitRepo });
      assert.ok(badDiff.error, "P1-H: auditDiff must report error fail-closed when git diff errors");
    } finally {
      fs.rmSync(badGitRepo, RM_OPTS);
    }

    // 5. Config validation rejects invalid hardcodeAudit / diataxisEnforce fail-closed and preserves DEFAULT_HARNESS_CONFIG immutability.
    const loaded = loadHarnessConfig(repo);
    loaded.hardcodeAudit.include.push("mutated-only-in-copy");
    assert.equal(DEFAULT_HARNESS_CONFIG.hardcodeAudit.include.includes("mutated-only-in-copy"), false);
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), hardcodeAudit: { enabled: "yes", include: [], exclude: [], allowPatterns: [] } }),
      HarnessConfigError,
    );
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), diataxisEnforce: "strict" }),
      HarnessConfigError,
    );

    // 6. Partial hardcodeAudit config survives adoptRepo without losing user overrides or dropping defaults.
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ cockpit: "t3", hardcodeAudit: { enabled: false }, diataxisEnforce: true }, null, 2)}\n`,
      "utf8",
    );
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: commit partial hardcodeAudit config"]);
    const adoptMerged = adoptRepo({ targetDir: repo, apply: true });
    assert.equal(adoptMerged.applied, true);
    const mergedCfg = JSON.parse(fs.readFileSync(path.join(repo, ".agent-harness.json"), "utf8"));
    assert.equal(mergedCfg.hardcodeAudit.enabled, false, "user hardcodeAudit.enabled=false must survive adopt");
    assert.equal(mergedCfg.diataxisEnforce, true);
    const loadedMerged = loadHarnessConfig(repo);
    assert.equal(loadedMerged.hardcodeAudit.enabled, false, "loadHarnessConfig must honor partial hardcodeAudit.enabled=false");
    assert.ok(Array.isArray(loadedMerged.hardcodeAudit.include) && loadedMerged.hardcodeAudit.include.length > 0);

    // 7. runAuditSubprocess honors --redact-paths even when failing on a nonexistent repo path.
    const missingRepo = path.join(repo, "does-not-exist-audit");
    const redactedAudit = runAuditSubprocess(missingRepo, { redactPaths: true });
    assert.equal(redactedAudit.ok, false);
    const redactedJson = JSON.stringify(redactedAudit);
    assert.equal(redactedJson.includes(missingRepo), false, "redacted audit fallback must not leak raw target path");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("property 11: hardcodeAudit keeps postfix division, export default regex literals, nested templates, JSX expressions, and comment-only allow markers precise (P1-3)", () => {
  const rng = createRng(PROP_SEED ^ 0x113);
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-prop-hardcode-"));
  const src = path.join(repo, "src");
  fs.mkdirSync(src, { recursive: true });
  const flaggedNumbers = (rel, findings) => findings
    .filter((f) => f.file === rel && f.kind === "magic-threshold")
    .map((f) => Number((f.detail.match(/\((\d+)\)/) || [])[1]))
    .filter((n) => Number.isFinite(n));
  try {
    for (let trial = 0; trial < 8; trial++) {
      const postfix = 11000 + rng.int(0, 7000);
      const decrement = postfix + 1;
      const defaultExport = 21000 + rng.int(0, 7000);
      const template = 31000 + rng.int(0, 7000);
      const jsxExpr = 41000 + rng.int(0, 7000);
      const comparison = 51000 + rng.int(0, 7000);
      const stringMarker = 61000 + rng.int(0, 7000);
      const allowed = 71000 + rng.int(0, 7000);
      const listMarker = 81000 + rng.int(0, 7000);

      const postfixFile = "src/hc-postfix.mjs";
      fs.writeFileSync(path.join(repo, postfixFile), [
        "export function drift(i, a, b) {",
        `  const r = i++ / 2; if (a > ${postfix}) { return a / b; }`,
        `  const s = i-- / 2; if (b > ${decrement}) { return b / a; }`,
        "  return r + s;",
        "}",
        "",
      ].join("\n"), "utf8");
      const postfixNumbers = flaggedNumbers(postfixFile, auditHardcodedValues(repo, { files: [postfixFile] }).findings);
      assert.ok(postfixNumbers.includes(postfix), `seed=${PROP_SEED} trial=${trial}: a++ / b must not open a regex literal (missed ${postfix})`);
      assert.ok(postfixNumbers.includes(decrement), `seed=${PROP_SEED} trial=${trial}: a-- / 2 must not open a regex literal (missed ${decrement})`);

      const defaultFile = "src/hc-default.mjs";
      fs.writeFileSync(path.join(repo, defaultFile), [
        "export default /[/*]/;",
        `if (limit > ${defaultExport}) { hit(); }`,
        "",
      ].join("\n"), "utf8");
      assert.ok(
        flaggedNumbers(defaultFile, auditHardcodedValues(repo, { files: [defaultFile] }).findings).includes(defaultExport),
        `seed=${PROP_SEED} trial=${trial}: export default /[/*]/ must not leak /* into block-comment state`,
      );

      const templateFile = "src/hc-template.mjs";
      fs.writeFileSync(path.join(repo, templateFile), [
        "const label = `outer ${ `inner /* not a comment",
        "tail` } done`;",
        `if (depth > ${template}) { go(); }`,
        "",
      ].join("\n"), "utf8");
      assert.ok(
        flaggedNumbers(templateFile, auditHardcodedValues(repo, { files: [templateFile] }).findings).includes(template),
        `seed=${PROP_SEED} trial=${trial}: nested template literal desynced the comment scanner`,
      );

      const jsxFile = "src/hc-jsx.tsx";
      fs.writeFileSync(path.join(repo, jsxFile), [
        `export function Widget(n) { return <Comp limit={n > ${jsxExpr}} />; }`,
        `export function Guard(b, c) { if (b <c && c > ${comparison}) { return 1; } return 0; }`,
        "",
      ].join("\n"), "utf8");
      const jsxNumbers = flaggedNumbers(jsxFile, auditHardcodedValues(repo, { files: [jsxFile] }).findings);
      assert.ok(jsxNumbers.includes(jsxExpr), `seed=${PROP_SEED} trial=${trial}: JSX attribute expression was erased by tag stripping`);
      assert.ok(jsxNumbers.includes(comparison), `seed=${PROP_SEED} trial=${trial}: "<ident" comparison was mistaken for a JSX tag`);

      const allowFile = "src/hc-allow.mjs";
      fs.writeFileSync(path.join(repo, allowFile), [
        `const marker = "hardcode-allow"; if (x > ${stringMarker}) { y(); }`,
        `if (q > ${allowed}) { r(); } // hardcode-allow: synthetic fixture`,
        `if (q > ${listMarker}) { r(); } // hardcode-allow-list is not a waiver`,
        "",
      ].join("\n"), "utf8");
      const allowNumbers = flaggedNumbers(allowFile, auditHardcodedValues(repo, { files: [allowFile] }).findings);
      assert.ok(allowNumbers.includes(stringMarker), `seed=${PROP_SEED} trial=${trial}: hardcode-allow inside a string literal must not waive findings`);
      assert.ok(allowNumbers.includes(listMarker), `seed=${PROP_SEED} trial=${trial}: hardcode-allow-list must not waive findings`);
      assert.equal(allowNumbers.includes(allowed), false, `seed=${PROP_SEED} trial=${trial}: real comment hardcode-allow must waive its own line`);
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("property 12: reconcileManagedBlock is idempotent on mixed LF + CR CR LF corruption and double-backtick spans never look like managed markers (P1-4)", () => {
  const rng = createRng(PROP_SEED ^ 0x114);
  const eols = ["\r\n", "\n", "\r\r\n", "\r\r\r\n"];
  for (let trial = 0; trial < 16; trial++) {
    const version = `1.${rng.int(0, 9)}.${rng.int(0, 9)}`;
    const block = [
      `<!-- overwatch:managed:start version="${version}" -->`,
      "# Managed",
      `updated ${rng.token(6)}`,
      "<!-- overwatch:managed:end -->",
    ].join("\n");
    const eol = rng.pick(eols);
    const text = [
      "# Repo",
      `- keep ${rng.token(5)}`,
      "",
      ...block.split("\n"),
      "",
      `tail ${rng.token(4)}`,
      "",
    ].join(eol);
    const first = reconcileManagedBlock(text, block);
    const second = reconcileManagedBlock(first.content, block);
    assert.equal(second.status, "unchanged", `seed=${PROP_SEED} trial=${trial} eol=${JSON.stringify(eol)}: second reconcile pass must be unchanged`);
    assert.equal(second.content, first.content, `seed=${PROP_SEED} trial=${trial} eol=${JSON.stringify(eol)}: reconcile must be strictly idempotent`);
    assert.equal(first.content.replace(/\r\n/g, "").includes("\r"), false, `seed=${PROP_SEED} trial=${trial}: stray lone CR survived reconcile`);
    const outputEol = first.content.includes("\r\n") ? "\r\n" : "\n";
    assert.ok(first.content.includes(block.split("\n").join(outputEol)), `seed=${PROP_SEED} trial=${trial}: canonical managed block missing after reconcile`);

    const doc = [
      "# Doc",
      "",
      "``use `<!-- overwatch:managed:start -->` verbatim``",
      `- ${rng.token(4)}`,
      "",
    ].join(eol);
    const info = inspectManagedBlock(doc);
    assert.equal(info.hasStart, false, `seed=${PROP_SEED} trial=${trial}: double-backtick span must not open a managed block`);
    assert.equal(info.malformed, false, `seed=${PROP_SEED} trial=${trial}: double-backtick span must not look malformed`);
  }

  // V3 P2-4: all three EOL shapes mixed inside the SAME document must stay strictly idempotent.
  const mixedBlock = [
    '<!-- overwatch:managed:start version="1.3.3" -->',
    "# Managed",
    "mixed body",
    "<!-- overwatch:managed:end -->",
  ].join("\n");
  const mixedEols = ["\n", "\r\r\n", "\r\r\r\n"];
  const mixed = ["# Repo", "alpha", "", ...mixedBlock.split("\n"), "", "beta", ""]
    .map((line, index) => `${line}${mixedEols[index % 3]}`)
    .join("");
  assert.ok(mixed.includes("\n") && mixed.includes("\r\r\n"), "mixed fixture must combine EOL shapes");
  const mixedFirst = reconcileManagedBlock(mixed, mixedBlock);
  const mixedSecond = reconcileManagedBlock(mixedFirst.content, mixedBlock);
  assert.equal(mixedSecond.status, "unchanged", "mixed-EOL same-document second pass must be unchanged");
  assert.equal(mixedSecond.content, mixedFirst.content, "mixed-EOL same-document reconcile must be strictly idempotent");
  assert.equal(mixedFirst.content.replace(/\r\n/g, "").includes("\r"), false, "mixed-EOL same-document output must contain no lone CR");
});

test("property 13: double-backtick inline code spans are stripped before link, prose, and encoding checks (P1-8)", () => {
  const rng = createRng(PROP_SEED ^ 0x118);
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-prop-inline-"));
  try {
    const docsDir = path.join(repo, "docs");
    for (const dir of ["tutorials", "how-to", "reference", "explanation"]) {
      fs.mkdirSync(path.join(docsDir, dir), { recursive: true });
    }
    const missing = `missing-${rng.token(6)}.md`;
    fs.writeFileSync(path.join(docsDir, "tutorials", "start.md"), "# Start\n\n1. First step\n2. Second step\n", "utf8");
    fs.writeFileSync(path.join(docsDir, "how-to", "operate.md"), "# Operate\n\n- Run verify\n- Read the output\n", "utf8");
    fs.writeFileSync(path.join(docsDir, "reference", "api.md"), [
      "# API",
      "",
      `Use \`\` this note: "in this tutorial" and [broken](${missing}) \`\` verbatim.`,
      "",
    ].join("\n"), "utf8");
    fs.writeFileSync(path.join(docsDir, "explanation", "design.md"), [
      "# Design",
      "",
      "The audit exists so reviewers can see requirement drift before release.",
      "Every finding keeps the requirement block visible instead of silently passing.",
      "Advisory defaults keep first-run noise low while strict mode fails closed for releases.",
      "",
    ].join("\n"), "utf8");
    fs.writeFileSync(path.join(docsDir, "README.md"), [
      "# Docs",
      "",
      "- [Start](tutorials/start.md)",
      "- [Operate](how-to/operate.md)",
      "- [API](reference/api.md)",
      "- [Design](explanation/design.md)",
      "",
    ].join("\n"), "utf8");

    const diataxis = auditDiataxis(repo);
    assert.equal(diataxis.errors.some((e) => /mixes tutorial prose/i.test(e)), false, "double-backtick span must not trigger reference tutorial-prose lint");
    assert.equal(diataxis.errors.some((e) => /broken link/i.test(e)), false, "double-backtick span must not trigger a broken README link");

    const docs = auditDocs(repo, { checkDiataxis: false });
    assert.equal(docs.brokenLinks.some((link) => link.includes(missing)), false, "double-backtick span must not produce a broken-link finding");

    assert.equal(detectLineEncodingCorruption("Subagents: ``2?4 parallel`` scouts"), null);
    assert.equal(detectLineEncodingCorruption("See ``use `code` and [broken](missing.md)`` verbatim"), null);
    assert.ok(detectLineEncodingCorruption("Subagents: 2?4 parallel scouts"), "single '?' corruption outside code spans must still fail");

    const cfg = { requirementBlockAudit: { enabled: true, failOnFindings: false, scanPaths: ["docs"], markers: ["BLOCKED"] } };
    const requirementAudit = auditRequirementBlocks(repo, { cfg });
    assert.equal(requirementAudit.findings.length, 0, "clean docs must produce no requirement findings");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("property 14: auditCronGovernance never false-positives on prohibited, historical, Gemini Web floor, or timeout wording while always flagging positive orchestrator bindings and oversized everyMs intervals", () => {
  const rng = createRng(PROP_SEED ^ 0x13514);
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-prop-cron-"));
  const docRel = "docs/how-to/t3-self-rotation-and-cron.md";
  const docPath = path.join(repo, docRel);
  const sessionPath = path.join(repo, ".cache", "overwatch-session.json");
  const negativePrefixes = [
    "Never",
    "Do not",
    "Don't",
    "Avoid",
    "Forbid",
    "You must not",
    "VIOLATION:",
    "This is an anti-pattern:",
    "Prohibited:",
    "Not bound:",
    "Instead of",
    "Replaced",
    "Updated from",
    "Legacy",
    "Deprecated",
  ];
  const children = [
    "call schedule_task with bindToCurrentThread: true + freshSession: true on the Main Orchestrator.",
    "run bindToCurrentThread: true + freshSession: true against the Main Orchestrator.",
    "bind freshSession: true to the Main Orchestrator.",
  ];
  const codes = (rel) => auditCronGovernance(repo).findings.map((finding) => `${finding.code}@${finding.file}`);
  try {
    fs.mkdirSync(path.dirname(docPath), { recursive: true });
    fs.mkdirSync(path.dirname(sessionPath), { recursive: true });
    for (let iter = 0; iter < 60; iter++) {
      const positive = rng.pick([
        "Create the schedule with bindToCurrentThread: true + freshSession: true on the Main Orchestrator.",
        "Arm the supervisor with bindToCurrentThread: true + freshSession: true on the Main Orchestrator.",
        "Create the schedule with freshSession: true on the Main Orchestrator.",
        "Arm the supervisor with freshSession: true (bindToCurrentThread is irrelevant) on the Main Orchestrator.",
      ]);
      const positiveLines = rng.bool() ? positive.split(" + ") : [positive];
      fs.writeFileSync(docPath, positiveLines.join("\n") + "\n", "utf8");
      assert.equal(codes(docRel).some((code) => code.startsWith("CRON_MAIN_FRESH_SESSION@")), true, `positive cron binding must be flagged: ${positiveLines.join(" | ")}`);

      const negative = `${rng.pick(negativePrefixes)} ${rng.pick(children)}`;
      fs.writeFileSync(docPath, negative + "\n", "utf8");
      assert.deepEqual(auditCronGovernance(repo).findings, [], `prohibition must never be flagged: ${negative}`);

      const interval = rng.int(60000, 7200000);
      fs.writeFileSync(docPath, `Run schedule_task with { type: "interval", everyMs: ${interval} }.\n`, "utf8");
      assert.equal(
        codes(docRel).some((code) => code.startsWith("CRON_T3_INTERVAL_TOO_LONG@")),
        interval > DEFAULT_T3_CRON_INTERVAL_MS,
        `interval ${interval} classification must match the ${DEFAULT_T3_CRON_INTERVAL_MS} ms floor`,
      );

      for (const clean of [
        "Gemini Web supports only a 1-hour (3600000 ms) recurring floor.",
        "Set timeoutMs: 3600000 for the slow probe.",
        "Compute 3600000 / 1000 as a divisor.",
        "Updated from everyMs: 3600000 to everyMs: 1200000.",
        "Legacy note: everyMs: 7200000 is deprecated.",
        "Never call schedule_task with\nbindToCurrentThread: true + freshSession: true on the Main Orchestrator.",
        "| Main Orchestrator | thread-1 | active |\n| Dedicated T3 Cron Supervisor | thread-2 | freshSession: true |",
      ]) {
        fs.writeFileSync(docPath, clean + "\n", "utf8");
        assert.deepEqual(auditCronGovernance(repo).findings, [], `non-cron, table, wrapped-prohibition, or historical text must never be flagged: ${clean}`);
      }
    }

    fs.writeFileSync(docPath, "Run everyMs: 1200000.\n", "utf8");
    for (const role of ["dedicated-supervisor", "none", "main-orchestrator"]) {
      fs.writeFileSync(sessionPath, JSON.stringify({ cronThreadRole: role }, null, 2) + "\n", "utf8");
      assert.equal(
        auditCronGovernance(repo).findings.some((finding) => finding.code === "CRON_MAIN_FRESH_SESSION"),
        role === "main-orchestrator",
        `session role ${role} classification must stay exact`,
      );
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("property 15: auditBuildCacheEnv maps randomized Windows and POSIX cache states to exact finding codes and leaks zero paths when redacted", () => {
  const rng = createRng(PROP_SEED ^ 0x13515);
  const winSep = path.win32.sep;
  for (let iter = 0; iter < 80; iter++) {
    const platform = rng.pick(["win32", "linux"]);
    const sep = platform === "win32" ? winSep : "/";
    const token = rng.token(8);
    const abs = (...parts) => (platform === "win32" ? "D:" + sep + parts.join(sep) : "/" + parts.join(sep));
    const env = {};
    const present = [];
    const expected = [];
    const existing = new Set();

    const cacheStates = platform === "win32"
      ? ["absent", "empty", "os-drive", "relative", "existing", "missing"]
      : ["absent", "empty", "relative", "existing", "missing"];
    const cacheState = rng.pick(cacheStates);
    if (cacheState !== "absent") {
      present.push("GOCACHE");
      if (cacheState === "empty") {
        env.GOCACHE = rng.bool() ? "" : "   ";
        expected.push("CACHE_ENV_EMPTY:GOCACHE");
      } else if (cacheState === "os-drive") {
        env.GOCACHE = "C:" + sep + "cache-" + token;
        existing.add(env.GOCACHE);
        expected.push("CACHE_DIR_ON_OS_DRIVE:GOCACHE");
      } else if (cacheState === "relative") {
        env.GOCACHE = "cache-" + token;
        expected.push("CACHE_DIR_RELATIVE:GOCACHE");
      } else if (cacheState === "existing") {
        env.GOCACHE = abs("cache-" + token);
        existing.add(env.GOCACHE);
      } else {
        env.GOCACHE = abs("missing-" + token);
        expected.push("CACHE_DIR_MISSING:GOCACHE");
      }
    }

    const launcherState = rng.pick([
      "absent",
      "resolved-ccache",
      "resolved-sccache",
      "unquoted-spaces-sccache",
      "quoted-empty",
      "multi-quoted",
      "missing-bare",
      "unquoted-spaces",
      "quoted-existing",
      "quoted-missing",
    ]);
    if (launcherState !== "absent") {
      present.push("RUSTC_WRAPPER");
      if (launcherState === "resolved-ccache") {
        env.RUSTC_WRAPPER = rng.bool() ? "ccache" : "ccache-" + token;
        expected.push(...(env.RUSTC_WRAPPER.startsWith("ccache-") ? ["LAUNCHER_BINARY_MISSING:RUSTC_WRAPPER"] : []));
      } else if (launcherState === "resolved-sccache") {
        env.RUSTC_WRAPPER = "sccache";
        expected.push("SCCACHE_WRAPPER_MISSING_DIR:RUSTC_WRAPPER");
      } else if (launcherState === "unquoted-spaces-sccache") {
        const sccachePath = abs("Program Files", "sccache-" + token, platform === "win32" ? "sccache.exe" : "sccache");
        env.RUSTC_WRAPPER = sccachePath;
        existing.add(sccachePath);
        expected.push("LAUNCHER_UNQUOTED_SPACES:RUSTC_WRAPPER", "SCCACHE_WRAPPER_MISSING_DIR:RUSTC_WRAPPER");
      } else if (launcherState === "quoted-empty") {
        env.RUSTC_WRAPPER = '""';
        expected.push("CACHE_ENV_EMPTY:RUSTC_WRAPPER");
      } else if (launcherState === "multi-quoted") {
        env.RUSTC_WRAPPER = '"' + abs("tools", "ccache-" + token) + '" "--flag"';
        expected.push("LAUNCHER_UNQUOTED_SPACES:RUSTC_WRAPPER", "LAUNCHER_BINARY_MISSING:RUSTC_WRAPPER");
      } else if (launcherState === "missing-bare") {
        env.RUSTC_WRAPPER = "missing-" + token;
        expected.push("LAUNCHER_BINARY_MISSING:RUSTC_WRAPPER");
      } else if (launcherState === "unquoted-spaces") {
        env.RUSTC_WRAPPER = "ccache --flag-" + token;
        expected.push("LAUNCHER_UNQUOTED_SPACES:RUSTC_WRAPPER");
      } else if (launcherState === "quoted-existing") {
        env.RUSTC_WRAPPER = '"' + abs("tools", "ccache-" + token) + '"';
        existing.add(abs("tools", "ccache-" + token));
      } else {
        env.RUSTC_WRAPPER = '"' + abs("tools", "missing-" + token) + '"';
        expected.push("LAUNCHER_BINARY_MISSING:RUSTC_WRAPPER");
      }
    }

    if (rng.bool(0.3)) {
      env.SCCACHE_DIR = rng.bool() ? '""' : "''";
      present.push("SCCACHE_DIR");
      expected.push("CACHE_ENV_EMPTY:SCCACHE_DIR");
      if (launcherState === "absent") {
        env.RUSTC_WRAPPER = "sccache";
        present.push("RUSTC_WRAPPER");
        expected.push("SCCACHE_WRAPPER_MISSING_DIR:RUSTC_WRAPPER");
      }
    }

    const options = {
      platform,
      pathExists: (target) => existing.has(target),
      resolveCommand: (command) => command === "ccache" || command === "sccache",
    };
    const result = auditBuildCacheEnv(env, options);
    assert.deepEqual([...result.checkedVars].sort(), [...present].sort(), "checkedVars must list exactly the configured candidates");
    assert.deepEqual(
      result.findings.map((finding) => `${finding.code}:${finding.envVar}`).sort(),
      [...expected].sort(),
      `iteration ${iter} (${platform}) findings must match the model`,
    );
    assert.deepEqual(auditBuildCacheEnv(env, options), result, "the detector must be deterministic");

    const redacted = auditBuildCacheEnv(env, { ...options, redactPaths: true });
    const redactedJson = JSON.stringify(redacted);
    assert.equal(redactedJson.includes(token), false, "redacted output must not leak configured path values");
    for (const finding of redacted.findings) assert.equal(typeof finding.message, "string");
  }
});

test("property 16: classifyStaleWorktrees partitions randomized topologies disjointly and never marks main, locked, dirty, or active worktrees removable", () => {
  const rng = createRng(PROP_SEED ^ 0x13516);
  for (let iter = 0; iter < 200; iter++) {
    const main = { path: "main-" + iter, main: true, locked: false, prunable: false, missingPath: false, superseded: true, dirtyTracked: rng.int(0, 2), untracked: 0 };
    const worktrees = [main];
    const count = rng.int(0, 8);
    for (let i = 0; i < count; i++) {
      const prunable = rng.bool(0.15);
      worktrees.push({
        path: `wt-${iter}-${i}`,
        main: false,
        locked: !prunable && rng.bool(0.15),
        prunable,
        missingPath: !prunable && rng.bool(0.1),
        superseded: rng.bool(0.5),
        dirtyTracked: rng.int(0, 3),
        untracked: rng.int(0, 2),
      });
    }
    const classified = classifyStaleWorktrees(worktrees);
    const expectedPrunable = worktrees.filter((wt) => !wt.main && (wt.prunable || (!wt.locked && wt.missingPath)));
    const expectedRemovable = worktrees.filter(
      (wt) => !wt.main && !wt.locked && !wt.prunable && !wt.missingPath && wt.superseded && wt.dirtyTracked === 0 && wt.untracked === 0,
    );
    const expectedDirty = worktrees.filter(
      (wt) => !wt.main && !wt.prunable && !wt.missingPath && wt.superseded && (wt.dirtyTracked > 0 || wt.untracked > 0),
    );
    const paths = (list) => list.map((wt) => wt.path).sort();
    assert.deepEqual(paths(classified.prunable), paths(expectedPrunable));
    assert.deepEqual(paths(classified.removable), paths(expectedRemovable));
    assert.deepEqual(paths(classified.dirtySuperseded), paths(expectedDirty));

    const union = [...classified.prunable, ...classified.removable, ...classified.dirtySuperseded];
    assert.equal(new Set(union).size, union.length, "classification categories must be disjoint");
    assert.equal(classified.removable.some((wt) => wt.main || wt.locked || wt.prunable || wt.missingPath || wt.dirtyTracked > 0 || wt.untracked > 0 || !wt.superseded), false);
    assert.deepEqual(classifyStaleWorktrees(worktrees), classified, "classification must be deterministic");
  }
});

test("property 17: trimSnippet keeps bounded ordered tail context plus ranked diagnostic headlines across Node 22/24/25 output", () => {
  const rng = createRng(PROP_SEED ^ 0x1717);
  const rawLimits = [8, 8, 8, 8, 0, 1, 2, 3, 2.9, 12, -5, NaN];
  for (let trial = 0; trial < 180; trial++) {
    const mode = trial % 4;
    const tag = rng.token(6);
    const rawMax = mode === 2 || mode === 3 ? 8 : rng.pick(rawLimits);
    const limit = Number.isFinite(rawMax) ? Math.max(1, Math.floor(rawMax)) : 8;
    let lines;
    let required = [];
    if (mode === 1) {
      const count = rng.int(limit + 1, limit + 12);
      lines = Array.from({ length: count }, (_, i) => `plain info line ${trial}-${i}`);
    } else if (mode === 2) {
      const failureLine = `not ok 1 - core tool hash matches manifest ${tag}`;
      lines = [
        "TAP version 13",
        `# Subtest: agentScripts-${tag}.test.mjs`,
        failureLine,
        "  ---",
        "  duration_ms: 12.34",
        "  type: 'test'",
        `  location: 'scripts/agent/agentScripts.test.mjs:${rng.int(10, 99)}:3'`,
        "  failureType: 'testCodeFailure'",
        "  error: |-",
        `    Hash mismatch for scripts/agent/code-outline.mjs (${tag})`,
        "  code: 'ERR_ASSERTION'",
        "  ...",
        "# tests 1",
        "# suites 0",
        "# pass 0",
        "# fail 1",
        "# cancelled 0",
        "# skipped 0",
        "# todo 0",
        "# duration_ms 123.45",
      ];
      required = [failureLine, "# fail 1"];
    } else if (mode === 3) {
      const nodeMajor = rng.bool() ? "24" : "25";
      const testAtLine = `test at scripts/agent/agentScripts.test.mjs:${rng.int(10, 99)}:3`;
      const errorHeadline = `${" ".repeat(rng.int(0, 4))}AssertionError [ERR_ASSERTION]: Hash mismatch for scripts/agent/code-outline.mjs ${tag}`;
      const failingTestHeadline = `\u2716 hash mismatch check ${tag} (3.21ms)`;
      const failingTestsHeader = "\u2716 failing tests:";
      lines = [
        `\u25B6 scripts/agent/agentScripts.test.mjs (node ${nodeMajor})`,
        failingTestsHeader,
        testAtLine,
        errorHeadline,
        `    expected: '${rng.token(8)}'`,
        `    actual: '${rng.token(8)}'`,
        "    operator: 'strictEqual'",
        "    stack: |-",
        `      at TestContext.<anonymous> (scripts/agent/agentScripts.test.mjs:42:3) [${tag}]`,
        "      at Test.runInAsyncScope (node:internal/test_runner/test:1113:25)",
        "      at Test.processPendingSubtests (node:internal/test_runner/test:788:12)",
        "      at node:internal/test_runner/runner:123:4",
        failingTestHeadline,
        "\u2139 tests 1",
        "\u2139 suites 0",
        "\u2139 pass 0",
        "\u2139 fail 1",
        "\u2139 cancelled 0",
        "\u2139 skipped 0",
        "\u2139 todo 0",
        "\u2139 duration_ms 123.45",
      ];
      required = [errorHeadline, "\u2139 fail 1", failingTestHeadline, failingTestsHeader];
    } else {
      const count = rng.int(limit + 1, limit + 18);
      lines = [];
      for (let i = 0; i < count; i++) {
        const bucket = rng.int(0, 9);
        if (bucket === 0) {
          const errorIndent = " ".repeat(rng.int(0, 4));
          const errorName = rng.bool() ? `TypeError [ERR_${tag}_${i}]` : "Error";
          lines.push(`${errorIndent}${errorName}: synthetic failure ${i}`);
        }
        else if (bucket === 1) lines.push(`\u2139 fail ${i + 1}`);
        else if (bucket === 2) lines.push(`not ok ${i + 1} - case ${tag}-${i}`);
        else if (bucket === 3) lines.push(`\u2716 failing tests: case ${tag}-${i}`);
        else if (bucket === 4) lines.push(`test at tests/case-${tag}-${i}.test.mjs:${i}:1`);
        else if (bucket === 5) lines.push(`# fail ${i + 1}`);
        else if (bucket === 6) lines.push(`# tests ${i + 1}`);
        else if (bucket === 7) lines.push(`FAIL: case ${tag}-${i}`);
        else lines.push(`plain line ${trial}-${i}`);
      }
    }
    const crlf = rng.bool() ? "\r\n" : "\n";
    const split = rng.int(0, lines.length);
    const stdout = lines.slice(0, split).join(crlf);
    const stderr = lines.slice(split).join(crlf);
    const out = trimSnippet(stdout, stderr, rawMax);
    const repeat = trimSnippet(stdout, stderr, rawMax);
    assert.equal(out, repeat, `trial ${trial}: trimSnippet must be deterministic`);
    const outLines = out === "" ? [] : out.split("\n");
    assert.ok(outLines.length <= limit, `trial ${trial}: output ${outLines.length} lines exceeds limit ${limit}`);
    if (lines.length <= limit) {
      assert.deepEqual(outLines, lines, `trial ${trial}: short output must be preserved`);
    } else {
      assert.equal(outLines.length, limit, `trial ${trial}: clipped output must fill limit ${limit}`);
      const indexByLine = new Map(lines.map((line, i) => [line, i]));
      const indices = outLines.map((line) => {
        assert.ok(indexByLine.has(line), `trial ${trial}: output line must come from input`);
        return indexByLine.get(line);
      });
      for (let i = 1; i < indices.length; i++) {
        assert.ok(indices[i] > indices[i - 1], `trial ${trial}: output order must match input order`);
      }
      assert.equal(new Set(indices).size, indices.length, `trial ${trial}: output must not duplicate lines`);
      const tailCount = Math.max(1, Math.floor(limit / 2));
      assert.deepEqual(outLines.slice(-tailCount), lines.slice(-tailCount), `trial ${trial}: tail must be preserved`);
    }
    if (mode === 1) {
      assert.equal(out, lines.slice(-limit).join("\n"), `trial ${trial}: signal-free output must equal slice(-limit)`);
    }
    for (const line of required) {
      assert.ok(outLines.includes(line), `trial ${trial}: expected diagnostic headline to be retained: ${line}`);
    }
  }
});

test("property 18: case collisions, case-rename drift, dirty-tree guards, and sync receipts are deterministic across randomized inputs", () => {
  const rng = createRng(PROP_SEED ^ 0x1818);
  const names = ["alpha", "beta", "gamma", "delta", "readme", "index"];
  const exts = [".js", ".txt", ".md", ""];
  const caseVariant = (text) => text.split("").map((ch) => (rng.bool() ? ch.toUpperCase() : ch.toLowerCase())).join("");

  for (let trial = 0; trial < 120; trial++) {
    const basePaths = [];
    for (let i = 0; i < rng.int(1, 8); i++) basePaths.push(`${rng.pick(names)}${rng.pick(exts)}`);
    const input = [];
    for (const rel of basePaths) {
      input.push(rel);
      if (rng.bool(0.4)) input.push(caseVariant(rel));
    }
    const collisions = detectCaseCollisions(input);
    const expectedMap = new Map();
    for (const rel of input) {
      const lower = rel.toLowerCase();
      if (!expectedMap.has(lower)) expectedMap.set(lower, new Set());
      expectedMap.get(lower).add(rel);
    }
    const expectedCollisions = [];
    for (const [lower, set] of expectedMap.entries()) {
      if (set.size > 1) expectedCollisions.push({ lower, paths: [...set].sort() });
    }
    expectedCollisions.sort((a, b) => (a.lower < b.lower ? -1 : a.lower > b.lower ? 1 : 0));
    assert.deepEqual(collisions, expectedCollisions, `trial ${trial}: collisions must match grouping`);
    assert.deepEqual(detectCaseCollisions(input.map((rel) => ({ path: rel }))), collisions, `trial ${trial}: object input must match string input`);
    if (collisions.length > 0) {
      for (const force of [false, true]) {
        const verdict = evaluateGuards({ fileCount: 20, totalBytes: 100, maxMiB: 250, caseCollisions: collisions, force });
        assert.equal(verdict.ok, false);
        assert.equal(verdict.code, "CASE_COLLISION_ABORT");
        assert.equal(typeof verdict.message, "string");
      }
    }

    const previous = [];
    for (const rel of basePaths) previous.push(caseVariant(rel));
    const current = [];
    for (const rel of previous) current.push(rng.bool(0.5) ? caseVariant(rel) : rel);
    const drift = detectCaseRenameDrift(current, previous);
    const expectedDrift = [];
    const seenPairs = new Set();
    for (const cur of current) {
      for (const prev of previous) {
        if (cur !== prev && cur.toLowerCase() === prev.toLowerCase()) {
          const key = `${cur}\u0000${prev}`;
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            expectedDrift.push({ current: cur, previous: prev });
          }
        }
      }
    }
    expectedDrift.sort((a, b) => (a.current < b.current ? -1 : a.current > b.current ? 1 : a.previous < b.previous ? -1 : a.previous > b.previous ? 1 : 0));
    assert.deepEqual(drift, expectedDrift, `trial ${trial}: case-rename drift must be exact`);
    assert.deepEqual(detectCaseRenameDrift(current, []), []);

    const dirtyCount = rng.int(0, 4);
    const allowDirty = rng.bool();
    const force = rng.bool();
    const guard = evaluateGuards({
      fileCount: 20,
      totalBytes: 1024,
      maxMiB: 250,
      dirtyTrackedCount: dirtyCount,
      allowDirty,
      force,
    });
    if (dirtyCount > 0 && !allowDirty) {
      assert.equal(guard.ok, false, `trial ${trial}: dirty tree must abort`);
      assert.equal(guard.code, "DIRTY_TREE_ABORT", `trial ${trial}: force must not bypass dirty tree`);
    } else {
      assert.equal(guard.ok, true, `trial ${trial}: clean or allow-dirty tree must pass`);
    }

    const receiptPaths = basePaths.map((rel) => `${rng.pick(["src", "docs", "tests"])}/${rel}`);
    const shuffled = [...receiptPaths].sort(() => rng.next() - 0.5);
    const bytes = rng.int(0, 50000);
    const skippedCount = rng.int(0, 9);
    const syncedAt = "2026-12-14T00:00:00.000Z";
    const receipt = buildSyncReceipt({
      head: "abc1234",
      branch: "main",
      dirty: allowDirty,
      mode: rng.bool() ? "copy" : "sync",
      remote: "remote:Projects/App/code",
      files: shuffled.map((rel) => ({ path: rel, bytes: rng.int(1, 500) })),
      bytes,
      skipped: skippedCount,
      skippedByReason: { binary: skippedCount, submodule: 1 },
      syncedAt,
    });
    const expectedSorted = [...receiptPaths].sort();
    const expectedSha = createHash("sha256").update(expectedSorted.join("\n")).digest("hex");
    assert.equal(receipt.schemaVersion, 1);
    assert.equal(receipt.syncedAt, syncedAt);
    assert.equal(receipt.head, "abc1234");
    assert.equal(receipt.branch, "main");
    assert.equal(receipt.dirty, allowDirty);
    assert.equal(receipt.remote, "remote:Projects/App/code");
    assert.equal(receipt.files, receiptPaths.length);
    assert.equal(receipt.bytes, bytes);
    assert.equal(receipt.skipped, skippedCount);
    assert.equal(receipt.manifestSha256, expectedSha);
    assert.deepEqual(Object.keys(receipt.skippedByReason), ["binary", "submodule"]);
    assert.equal(/[^\x00-\x7F]/.test(JSON.stringify(receipt)), false);
    const again = buildSyncReceipt({ files: expectedSorted, syncedAt, head: "abc1234", branch: "main", dirty: allowDirty, mode: receipt.mode, remote: receipt.remote, bytes, skipped: skippedCount, skippedByReason: receipt.skippedByReason });
    assert.equal(again.manifestSha256, expectedSha, `trial ${trial}: manifest hash must not depend on input order or object shape`);
  }
});

test("property 19: rclone error classification, bundle completion payloads, and dedupe parsing are deterministic and path-safe", () => {
  const rng = createRng(PROP_SEED ^ 0x1919);

  const errorFixtures = [
    { kind: "none", retryable: false, exit: 0, text: "" },
    { kind: "upload-limit", retryable: false, exit: 1, texts: ["googleapi: Error 403: Upload limit reached", "storageQuotaExceeded", "googleapi: Error 403: User rate limit exceeded, userRateLimitExceeded (750 GB/day)"] },
    { kind: "rate-limit", retryable: true, exit: 1, texts: ["googleapi: Error 403: User rate limit exceeded, userRateLimitExceeded", "HTTP 429 too many requests", "googleapi: Error 403: Quota exceeded for quota metric 'Queries' and limit 'Queries per minute' of service 'drive.googleapis.com', rateLimitExceeded"] },
    { kind: "auth-expired", retryable: false, exit: 1, texts: ["oauth2: token expired", "invalid_grant"] },
    { kind: "remote-not-found", retryable: false, exit: 1, texts: ["directory not found", "didn't find section in config file"] },
    { kind: "permission-denied", retryable: false, exit: 1, texts: ["googleapi: Error 403: Forbidden", "permission denied"] },
    { kind: "network", retryable: true, exit: 1, texts: ["dial tcp: i/o timeout", "connection refused"] },
    { kind: "unknown", retryable: false, exit: 1, texts: ["mysterious backend failure"] },
  ];
  for (let trial = 0; trial < 100; trial++) {
    const fixture = rng.pick(errorFixtures);
    const baseText = fixture.texts ? rng.pick(fixture.texts) : "";
    const decorated = rng.bool() ? baseText.toUpperCase() : baseText;
    const stderr = rng.bool() ? decorated : "";
    const stdout = stderr ? "" : decorated;
    const classified = classifyRcloneError(stderr, stdout, fixture.exit);
    assert.equal(classified.errorKind, fixture.kind, `trial ${trial}: wrong errorKind for ${decorated}`);
    assert.equal(classified.retryable, fixture.retryable, `trial ${trial}: wrong retryable for ${decorated}`);
    assert.equal(typeof classified.advice, "string");
    assert.ok(classified.advice.length > 0);
    if (fixture.kind === "upload-limit") assert.match(classified.advice, /750 GB\/day/);
    if (fixture.kind === "rate-limit") assert.match(classified.advice, /client_id|cool-down/);
    if (fixture.kind === "auth-expired") assert.match(classified.advice, /rclone config reconnect/);
  }

  for (let trial = 0; trial < 25; trial++) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-prop19-"));
    try {
      const createdAt = "2026-12-14T00:00:00.000Z";
      const expected = new Map();
      const count = rng.int(0, 4);
      for (let i = 0; i < count; i++) {
        const dir = rng.pick(["", "nested", "nested/deep"]);
        const rel = `${dir ? `${dir}/` : ""}file-${i}-${rng.token(3)}.txt`;
        const content = `content-${trial}-${i}-${rng.token(6)}\n`;
        const full = path.join(root, ...rel.split("/"));
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
        expected.set(rel, { bytes: Buffer.byteLength(content), sha256: createHash("sha256").update(content).digest("hex") });
      }
      fs.writeFileSync(path.join(root, ".hidden"), "ignore", "utf8");
      fs.writeFileSync(path.join(root, "scratch.tmp"), "ignore", "utf8");
      fs.writeFileSync(path.join(root, "part.part"), "ignore", "utf8");
      fs.writeFileSync(path.join(root, "_COMPLETE.json"), "{\"old\":true}\n", "utf8");
      const payload = buildBundleCompletePayload(root, { head: "deadbee", createdAt });
      assert.equal(payload.schemaVersion, 1);
      assert.equal(payload.createdAt, createdAt);
      assert.equal(payload.head, "deadbee");
      assert.equal(payload.fileCount, expected.size);
      assert.equal(payload.files.length, expected.size);
      assert.deepEqual(payload.files.map((row) => row.path), [...expected.keys()].sort());
      for (const row of payload.files) {
        assert.equal(row.sha256, expected.get(row.path).sha256);
        assert.equal(row.bytes, expected.get(row.path).bytes);
        assert.equal(row.path.includes("\\"), false);
        assert.equal(path.isAbsolute(row.path), false);
      }
      assert.equal(payload.totalBytes, [...expected.values()].reduce((sum, row) => sum + row.bytes, 0));
      const json = JSON.stringify(payload);
      assert.equal(/[^\x00-\x7F]/.test(json), false);
      assert.equal(json.includes(root), false, `trial ${trial}: payload must never leak absolute bundle paths`);
      assert.equal(json.includes(root.replace(/\\/g, "/")), false);
      assert.equal(json.includes("scratch.tmp"), false);
      assert.equal(json.includes(".hidden"), false);
      assert.deepEqual(buildBundleCompletePayload(root, { head: "deadbee", createdAt }), payload, `trial ${trial}: payload must be deterministic`);
    } finally {
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
  }

  for (let trial = 0; trial < 60; trial++) {
    const groups = rng.int(1, 4);
    const total = rng.int(2, 8);
    const lines = [];
    const samples = [];
    for (let g = 0; g < groups; g++) {
      const groupFiles = rng.int(2, 4);
      lines.push(`${groupFiles} files with duplicate names:`);
      for (let i = 0; i < groupFiles; i++) {
        const rel = `folder-${g}/dup-${trial}-${i}.txt`;
        lines.push(`    ${i + 1}) ${rel} (${rng.int(1, 900)} Bytes)`);
        samples.push(rel);
      }
    }
    const prefix = rng.bool() ? "2026/12/14 12:00:00 INFO : " : "";
    const output = lines.map((line) => prefix + line).join("\n");
    const parsed = parseDedupeOutput(output);
    assert.equal(parsed.hasDuplicates, true, `trial ${trial}: duplicates must be detected`);
    assert.ok(parsed.duplicateCount >= Math.max(2, samples.length - groups), `trial ${trial}: count must be positive`);
    assert.equal(parsed.samples.length > 0, true);
    assert.equal(parsed.samples.every((sample) => sample.includes("dup-")), true);
    assert.ok(parsed.samples.length <= 10);
    const clean = parseDedupeOutput(rng.bool() ? "" : "0 files with duplicate names:\n");
    assert.equal(clean.hasDuplicates, false);
    assert.equal(clean.duplicateCount, 0);
    assert.deepEqual(clean.samples, []);
    if (total < 0) assert.fail("unreachable");
  }
});
