import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  scanTextForPrivacy,
  scanFileTextForPrivacy,
  extractInlinePrivacyAllow,
  isPlaceholderPath,
  HARD_ZERO_TOLERANCE_KINDS,
} from "../harness/tools/privacy-scan.mjs";
import { checkUiTokenHygiene } from "../harness/tools/code-outline.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTLINE_BIN = path.join(REPO_ROOT, "harness", "tools", "code-outline.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

const ctx = { allowTokens: [], identities: [] };
const ip = (...octets) => octets.join(".");
const email = (local, domain) => [local, domain].join("@");
const slash = (...parts) => parts.join("/");
const winPath = (...parts) => parts.join("/");
const kindsOf = (line, context = ctx) => scanTextForPrivacy(line, context).map((finding) => finding.kind);
const hasKind = (line, kind, context = ctx) => kindsOf(line, context).includes(kind);

function createRng(seed = 0x0a6e1333) {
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

function makeDriveLikeId(seed = 0xa1b2c3d4) {
  const rng = createRng(seed);
  return "1" + rng.token(32, "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789");
}

function makeJwtLike(seed = 0x0f0e0d0c) {
  const rng = createRng(seed);
  return ["eyJ", rng.token(12, "AbCdEfGh0123456789")].join("") + "." + "eyJzdWIiOiIxMjM0NTY3ODkwIn0" + "." + rng.token(16, "abcdefghij0123456789");
}

// W3C SRI digests use exact RFC 4648 lengths: sha256=44, sha384=64, sha512=88.
function padBase64(body, length) {
  return body.length >= length ? body.slice(0, length) : body + "Z".repeat(length - body.length);
}

function validSri(algo, body) {
  if (algo === "sha256") return `sha256-${padBase64(body, 43)}=`;
  if (algo === "sha384") return `sha384-${padBase64(body, 64)}`;
  return `sha512-${padBase64(body, 86)}==`;
}

// ---------------------------------------------------------------------------
// 1. RFC 1918 / CGNAT: octet validation + version-suffix false positives
// ---------------------------------------------------------------------------

test("v1.3.3 privacy: every RFC1918 octet validates 0..255 and genuine private hosts still fail", () => {
  const genuine = [
    ip(10, 0, 0, 0),
    ip(10, 0, 0, 5),
    ip(10, 255, 255, 255),
    ip(192, 168, 0, 1),
    ip(192, 168, 255, 255),
    ip(172, 16, 0, 1),
    ip(172, 20, 10, 20),
    ip(172, 31, 255, 254),
    `${ip(10, 3, 0, 30)}:8080`,
    `http://${ip(192, 168, 1, 10)}/api`,
    `"${ip(10, 20, 30, 40)}"`,
    `(${ip(192, 168, 0, 1)})`,
    `${ip(10, 0, 0, 5)}/24`,
    `${ip(10, 0, 0, 5)}.`,
    `The host is ${ip(192, 168, 1, 10)}.`,
    `host ${ip(192, 168, 1, 50)}`,
    // P1-4: host labels and IP ranges are not package versions.
    `${ip(10, 0, 0, 1)}-host`,
    `${ip(192, 168, 1, 10)}-prod`,
    `Server ${ip(10, 0, 0, 1)}--internal only`,
    `${ip(192, 168, 1, 1)}-50`,
    `${ip(10, 3, 0, 30)}-1`,
  ];
  for (const line of genuine) {
    assert.ok(hasKind(line, "rfc1918-address"), `genuine RFC1918 host must still be flagged: ${line}`);
  }

  const invalidOctets = [
    ip(10, 256, 0, 1),
    ip(10, 999, 999, 999),
    ip(10, 999, 0, 1),
    ip(192, 168, 1, 999),
    ip(192, 168, 999, 1),
    ip(172, 16, 999, 1),
    ip(172, 16, 0, 999),
  ];
  for (const line of invalidOctets) {
    assert.equal(hasKind(line, "rfc1918-address"), false, `octet outside 0..255 must never match: ${line}`);
  }

  // Dotted software/package/TensorRT/OID versions are not private networks.
  const versionLines = [
    `${ip(10, 3, 0, 30)}-1+cuda12.5`,
    ip(10, 0, 1, 2) + ".3",
    ["1", ip(10, 2, 3, 4)].join("."),
    `${ip(192, 168, 1, 2)}-rc1`,
    `v${ip(10, 1, 2, 3)}`,
    `V${ip(192, 168, 1, 2)}`,
    `${ip(10, 3, 0, 30)}.1`,
    `${ip(10, 3, 0, 30)}-debian1`,
    `${ip(10, 1, 2, 3)}-ubuntu22.04`,
    `TensorRT ${ip(10, 3, 0, 30)}-1+cuda12.5`,
    `${ip(10, 0, 0, 5)}abc`,
  ];
  for (const line of versionLines) {
    assert.equal(hasKind(line, "rfc1918-address"), false, `version-looking string must never match: ${line}`);
  }

  // CGNAT follows the same octet and suffix rules.
  for (const line of [ip(100, 64, 0, 1), ip(100, 127, 255, 254), ip(169, 254, 1, 1)]) {
    assert.ok(hasKind(line, "cgnat-address"), `genuine CGNAT host must still be flagged: ${line}`);
  }
  for (const line of [ip(100, 128, 0, 1), ip(100, 63, 0, 1), `${ip(169, 254, 1, 1)}-rc1`, ip(169, 254, 999, 1)]) {
    assert.equal(hasKind(line, "cgnat-address"), false, `non-CGNAT/version string must never match: ${line}`);
  }
});

// ---------------------------------------------------------------------------
// 2. Email: RFC 2606/6761 reserved domains + retina/image asset names
// ---------------------------------------------------------------------------

test("v1.3.3 privacy: reserved RFC 2606/6761 domains and retina asset names never look like emails", () => {
  const reserved = [
    email("qa", "unit.invalid"),
    email("alice", "sub.example"),
    email("bot", "ci.test"),
    email("user", "foo.example.net"),
    email("dev", "example.org"),
    email("user", "foo.localhost"),
    email("git", "github.com"),
    email("ops", "users.noreply.github.com"),
  ];
  for (const line of reserved) {
    assert.deepEqual(scanTextForPrivacy(line, ctx), [], `reserved/example domain must never false-positive: ${line}`);
  }

  const assets = ["icon@2x.png", "logo@3x.svg", "sprite@2x.webp", "hero@4x.avif", "badge@2X.PNG"];
  for (const line of assets) {
    assert.equal(hasKind(line, "email-address"), false, `retina asset filename must never look like an email: ${line}`);
  }

  const realEmails = [
    email("alice", "acme.io"),
    email("dev", "gmail.com"),
    email("ops", "company.co.uk"),
    email("first.last+tag", "sub.company.dev"),
  ];
  for (const line of realEmails) {
    assert.ok(hasKind(line, "email-address"), `genuine email must still be flagged: ${line}`);
    assert.equal(scanTextForPrivacy(line, ctx)[0].detail, line, "genuine email detail must keep the raw value");
  }

  // The retina exception is a tight `\d+x.<asset ext>` check, not a wildcard.
  assert.ok(hasKind(email("icon", "2x.png.exe"), "email-address"), "asset-name exception must not swallow .exe payloads");
});

// ---------------------------------------------------------------------------
// 3. SRI integrity hashes never look like Drive IDs or secrets
// ---------------------------------------------------------------------------

test("v1.3.3 privacy: valid SRI digests hide only Drive-ID-shaped base64 runs, never secrets or paths", () => {
  const driveLike = makeDriveLikeId();
  assert.equal(driveLike.length, 33);

  // Positive control: the same token outside SRI must still fail.
  assert.ok(hasKind(`const id = "${driveLike}";`, "real-cloud-folder-id"), "standalone Drive-like ID must still fail");
  assert.ok(hasKind(driveLike, "real-cloud-folder-id"));

  // Valid 44/64/88-char digests: a Drive-like base64 run after `/` is build metadata.
  for (const algo of ["sha256", "sha384", "sha512"]) {
    const body = `AAAA/${driveLike}+`;
    const digest = validSri(algo, body);
    const html = `<script src="https://cdn.example.org/x.js" integrity="${digest}" crossorigin></script>`;
    assert.deepEqual(scanTextForPrivacy(html, ctx), [], `HTML SRI ${algo} must stay clean: ${html}`);
    const lock = `  "integrity": "${digest}",`;
    assert.deepEqual(scanTextForPrivacy(lock, ctx), [], `lockfile SRI ${algo} must stay clean: ${lock}`);
    const jsx = `const sri = ${JSON.stringify(digest)};`;
    assert.deepEqual(scanTextForPrivacy(jsx, ctx), [], `bare SRI ${algo} must stay clean: ${jsx}`);
    const leading = validSri(algo, `${driveLike}+`);
    assert.deepEqual(scanTextForPrivacy(`integrity="${leading}"`, ctx), [], `digest-leading ID run must stay clean: ${algo}`);
  }

  // Lockfile-style lines carry other fields; they must not become assigned secrets either.
  const lockLine = `    "integrity": "${validSri("sha512", "Zm9vYmFy/" + driveLike + "+")}", "resolved": "https://registry.example.org/pkg/-/pkg-1.0.0.tgz",`;
  assert.deepEqual(scanTextForPrivacy(lockLine, ctx), []);

  // P0-1: SRI-looking prefixes must never smuggle hard secrets or personal paths.
  const secretName = ["PASSWORD", "SECRET", "passwd"];
  const secretValue = ["MyRealProdPassword123", "MyRealProdSecret12345", "SuperSecretValue999"];
  const paddedDigest = "A".repeat(43);
  const sriSmuggling = [
    { line: `sha256-a/${secretName[0]}=${secretValue[0]}`, kind: "assigned-secret" },
    { line: `sha256-a/${secretName[1]}=${secretValue[1]}`, kind: "assigned-secret" },
    { line: `sha512-x/${secretName[2]}=${secretValue[2]}`, kind: "assigned-secret" },
    { line: `sha256-${paddedDigest}=${secretName[0]}=${secretValue[0]}`, kind: "assigned-secret" },
    { line: `sha256-a/AIza${"SyB12345678901234567890123456789012"}`, kind: "google-api-key" },
    { line: `sha256-AKIA${"IOSFODNN7EXAMPLE"}`, kind: "aws-access-key" },
    { line: `sha256-${driveLike}`, kind: "real-cloud-folder-id" },
    { line: `sha256-a=${slash("", "home", "RealVictim", "secrets")}`, kind: "personal-home-path" },
    { line: `sha256-${paddedDigest}=${slash("", "home", "RealVictim", "secrets")}`, kind: "personal-home-path" },
    { line: `sha256-a/${slash("", "Volumes", "CorpSecrets", "")}`, kind: "external-volume-path" },
  ];
  for (const { line, kind } of sriSmuggling) {
    assert.ok(hasKind(line, kind), `P0-1: ${kind} must never hide behind an SRI-shaped prefix: ${line}`);
  }

  // Secrets inside a *valid* digest are still reported: only Drive IDs are suppressed.
  const awsLike = "AKIA" + "ABCDEFGHIJKLMNOP";
  assert.ok(hasKind(`const k = "${awsLike}";`, "aws-access-key"), "standalone AWS key must still fail");
  assert.ok(
    hasKind(`integrity="${validSri("sha256", "AAAA/" + awsLike + "+")}"`, "aws-access-key"),
    "P0-1: AWS-like runs inside a valid digest must still fail",
  );
  const jwtLike = makeJwtLike();
  assert.ok(hasKind(`const t = "${jwtLike}";`, "jwt"), "standalone JWT must still fail");
  assert.ok(
    hasKind(`integrity="${validSri("sha512", "Zm9vYmFy")}" ${jwtLike}`, "jwt"),
    "a JWT elsewhere on an SRI line must still be reported",
  );

  // A Drive ID typed as an integrity attribute value (not a hash) is still a leak.
  assert.ok(
    hasKind(`integrity="${driveLike}"`, "real-cloud-folder-id"),
    "Drive-like integrity values without a shaNNN prefix must still fail",
  );

  // GitHub tokens use `_` (outside base64); they can never hide inside an integrity hash.
  const githubToken = "ghp_" + "a".repeat(36);
  assert.ok(
    hasKind(`integrity="${validSri("sha512", "AAAA/" + githubToken)}"`, "github-token"),
    "non-base64 tokens inserted into an integrity attribute must still fail",
  );

  // Real assignments remain hard failures.
  assert.ok(hasKind(`${["OPENAI", "API_KEY"].join("_")}=${"A".repeat(16)}`, "assigned-secret"));
  assert.ok(hasKind(`${["APP", "SECRET"].join("_")}=${"S".repeat(16)}`, "assigned-secret"));
});

// ---------------------------------------------------------------------------
// 4. private-model-flag: local model files vs private provider/model slugs
// ---------------------------------------------------------------------------

test("v1.3.3 privacy: local model/detector file paths never trigger private-model-flag", () => {
  const localPaths = [
    "--model models/detector.onnx",
    "-m ./weights/best.pt",
    "--model checkpoints/model.safetensors",
    "--model assets/yolov8.bin",
    "--model data/llm.gguf",
    "--model artifacts/net.engine",
    "--model weights/foo.pth",
    "--model=../models/lite.tflite",
    "-m models/foo.keras",
    "--model weights/model.pkl",
    "--model config/model.yaml",
    "--model config/model.yml",
    "--model graph/model.pb",
    "--model run/model.trt",
    "--model run/model.plan",
    "--model run/model.ckpt",
    "--model run/model.mlmodel",
    "--model run/model.weights",
    "--model run/model.joblib",
    "--model run/model.ort",
    "--model run/model.h5",
    "--model run/model.xml",
    "--model run/model.json",
    "--model weights/foo.pth, and then run it",
    "`--model models/detector.onnx`",
    "`--model checkpoints/model.safetensors`",
  ];
  for (const line of localPaths) {
    assert.equal(hasKind(line, "private-model-flag"), false, `local model file must never trigger private-model-flag: ${line}`);
  }

  const privateSlugs = [
    "--model " + slash("custom-router", "my-private-model"),
    "--model " + slash("corp-gateway", "deepseek-custom") + "#max",
    "-m " + slash("internal-proxy", "model-v1"),
    "--model=" + slash("acme", "router") + "#max",
    "--model " + slash("corp", "model") + "#q4",
    "-m " + [".", slash("corp", "router") + "#max"].join("/"),
    "--model " + slash("tenant", "private") + "#fp8",
  ];
  for (const line of privateSlugs) {
    assert.ok(hasKind(line, "private-model-flag"), `private provider/model slug must still fail: ${line}`);
  }

  // `#variant` always means a hosted slug, even when the basename has a model extension.
  assert.ok(hasKind(["--model", ["weights/foo.onnx", "#q4"].join("")].join(" "), "private-model-flag"));

  // Documentation placeholders stay exempt.
  for (const line of ["--model provider/model", "--model your-provider/your-model", "-m vendor/model"]) {
    assert.equal(hasKind(line, "private-model-flag"), false, `documentation placeholder must stay exempt: ${line}`);
  }

  // Zero-tolerance membership is unchanged.
  assert.equal(HARD_ZERO_TOLERANCE_KINDS.has("private-model-flag"), true);
});

// ---------------------------------------------------------------------------
// 5. privacy-allow extraction: offsets, quote state, URLs, headings, regex
// ---------------------------------------------------------------------------

test("v1.3.3 privacy: extractInlinePrivacyAllow reports exact commentStart without quote/URL/prose spoofing", () => {
  const cases = [
    { line: "const s = 1; // privacy-allow: 10.0.0.x", body: "10.0.0.x" },
    { line: "const s = 1; // privacy-allow: fixture", body: "fixture" },
    { line: "color: #fff; /* privacy-allow: 10.0.0.x */", body: "10.0.0.x" },
    { line: "<!-- privacy-allow: 10.0.0.x -->", body: "10.0.0.x" },
    { line: "# privacy-allow: 10.0.0.x", body: "10.0.0.x" },
    { line: "/* privacy-allow: 10.0.0.x */", body: "10.0.0.x" },
    { line: "const x = 1; /* note */ /* privacy-allow: fixture */", body: "fixture" },
    { line: "const u = https://example.org/a // privacy-allow: fixture", body: "fixture" },
    { line: "# Heading then // privacy-allow: fixture", body: "fixture" },
    { line: "color: #1a2b3c; background: #fff; // privacy-allow: fixture", body: "fixture" },
    { line: "const re = /https?:\\/\\//; // privacy-allow: fixture", body: "fixture" },
    { line: "const re = /'/; // privacy-allow: fixture", body: "fixture" },
    { line: "/* don't */ const x = 1; // privacy-allow: fixture", body: "fixture" },
    { line: 'const s = "a\\"b"; // privacy-allow: fixture', body: "fixture" },
    { line: "Don't scan this <!-- privacy-allow: fixture -->", body: "fixture" },
    { line: "it's fine <!-- privacy-allow: fixture -->", body: "fixture" },
    { line: "user's config <!-- privacy-allow: fixture -->", body: "fixture" },
  ];
  for (const { line, body } of cases) {
    const parsed = extractInlinePrivacyAllow(line);
    assert.equal(parsed.matched, true, `must recognize privacy-allow comment: ${line}`);
    assert.equal(parsed.body, body, `body mismatch: ${line}`);
    const expectedStart = line.includes("<!--")
      ? line.indexOf("<!--")
      : line.includes("/* privacy-allow")
        ? line.indexOf("/* privacy-allow")
        : line.startsWith("# privacy-allow")
          ? 0
          : line.indexOf("// privacy-allow");
    assert.equal(parsed.commentStart, expectedStart, `commentStart must be the exact opener index: ${line}`);
  }
  assert.equal(extractInlinePrivacyAllow("const s = 1; // privacy-allow: 10.0.0.x").commentStart, 13);
  assert.equal(extractInlinePrivacyAllow("color: #fff; /* privacy-allow: 10.0.0.x */").commentStart, 13);

  const spoofed = [
    'const s = "10.0.0.x // privacy-allow: 10.0.0.x";',
    "const s = '10.0.0.x // privacy-allow: 10.0.0.x';",
    "const s = `10.0.0.x // privacy-allow: 10.0.0.x`;",
    'const s = "privacy-allow: 10.0.0.x";',
    "// privacy-allow-list: 10.0.0.x",
    "privacy-allow: 10.0.0.x",
    "https://example.org/x",
    "#fff",
    "const x = 1; // NOTE privacy-allow: fixture",
  ];
  for (const line of spoofed) {
    const parsed = extractInlinePrivacyAllow(line);
    assert.equal(parsed.matched, false, `must NOT recognize spoofed/non-comment privacy-allow: ${line}`);
    assert.equal(parsed.commentStart, -1);
  }
});

// ---------------------------------------------------------------------------
// 6. privacy-allow semantics: prefix-only waiving and exact token boundaries
// ---------------------------------------------------------------------------

test("v1.3.3 privacy: inline privacy-allow waives only exact prefix tokens and never duplicates comment hits", () => {
  const a1 = ip(10, 0, 0, 1);
  const a2 = ip(10, 1, 2, 3);
  const a3 = ip(10, 1, 2, 4);
  const a30 = ip(10, 1, 2, 30);

  // Trailing comment waives the exact token before it; repeat inside comment adds no hit.
  assert.deepEqual(scanTextForPrivacy(`const x = "${a1}"; // privacy-allow: ${a1}`, ctx), []);
  assert.deepEqual(scanTextForPrivacy(`host ${a1} # privacy-allow: ${a1}`, ctx), []);
  assert.deepEqual(scanTextForPrivacy(`host ${a1} <!-- privacy-allow: ${a1} -->`, ctx), []);
  assert.deepEqual(scanTextForPrivacy(`const x = "${a1}"; /* privacy-allow: ${a1} */`, ctx), []);

  // Bare reason text keeps historical single-hit behavior.
  assert.deepEqual(scanTextForPrivacy(`const p = "${winPath("D:", "Projects", "secret")}"; // privacy-allow: documentation fixture`, ctx), []);
  assert.equal(
    scanTextForPrivacy(`const a = "${a2}"; const b = "${a3}"; // privacy-allow: fixture`, ctx).length,
    2,
    "a reason-only allow must not waive multiple distinct soft hits",
  );

  // Explicit tokens are boundary-exact.
  assert.equal(
    scanTextForPrivacy(`const a = "${a2}"; // privacy-allow: ${a30}`, ctx).length,
    1,
    "a longer allow token must never waive a shorter hit",
  );
  assert.equal(
    scanTextForPrivacy(`const a = "${a3}"; // privacy-allow: ${a2}`, ctx).length,
    1,
    "a shorter allow token must never waive a longer hit",
  );
  assert.equal(
    scanTextForPrivacy(`const a = "${a2}"; const b = "${a3}"; // privacy-allow: ${a2}`, ctx).length,
    1,
    "explicit allow waives only its matching sibling",
  );
  assert.equal(
    scanTextForPrivacy(`const a = "${a2}"; // privacy-allow: ${ip(10, 9, 9, 9)}`, ctx).length,
    1,
    "an unrelated explicit token must never waive a single soft hit",
  );

  // Paths: child never waives parent; an exact Windows allow waives that Windows hit,
  // while the derived POSIX hit keeps its own token (drive letters are preserved).
  const parent = winPath("C:", "Users", "BobSmith");
  const child = winPath("C:", "Users", "BobSmith", "sub");
  const sibling = winPath("C:", "Users", "BobSmith2");
  assert.ok(scanTextForPrivacy(`const a = "${parent}"; // privacy-allow: ${child}`, ctx).length >= 1);
  assert.deepEqual(
    scanTextForPrivacy(`const a = "${parent}"; // privacy-allow: ${parent}`, ctx).map((f) => f.kind),
    ["personal-home-path"],
    "the exact Windows path is waived; the derived POSIX token remains distinct",
  );
  assert.ok(scanTextForPrivacy(`const a = "${sibling}"; // privacy-allow: ${parent}`, ctx).length >= 1);
  assert.ok(scanTextForPrivacy(`const a = "${child}"; // privacy-allow: ${parent}`, ctx).length >= 1);

  // A comment before the leak never waives trailing leaks.
  assert.equal(
    scanTextForPrivacy(`<!-- privacy-allow: ${a1} --> const x = "${a1}";`, ctx).length,
    1,
    "an allow comment placed before a leak must not waive it",
  );
  assert.equal(
    scanTextForPrivacy(`/* privacy-allow: ${a1} */ const x = "${a1}";`, ctx).length,
    1,
    "a leading block allow must not waive trailing leaks",
  );

  // String-literal spoofing never waives.
  assert.equal(
    scanTextForPrivacy(`const s = "${a1} // privacy-allow: ${a1}"; const p = "${a2}";`, ctx).length,
    3,
    "a privacy-allow token inside a string literal must never waive anything",
  );
  assert.ok(
    scanTextForPrivacy(`const s = "privacy-allow-list"; const p = "${parent}";`, ctx).length >= 1,
    "privacy-allow-list in a string literal must never waive leaks",
  );

  // English apostrophes, URLs, Markdown headings, CSS hex, regex literals, and block comments
  // must all leave the trailing allow comment reachable.
  const prose = [
    `Don't scan ${a1} <!-- privacy-allow: ${a1} -->`,
    `it's ${a1} <!-- privacy-allow: ${a1} -->`,
    `user's ${a1} <!-- privacy-allow: ${a1} -->`,
    `See https://example.org/x then ${a1} // privacy-allow: ${a1}`,
    `# Heading #fff then ${a1} // privacy-allow: ${a1}`,
    `color: #fff; ${a1} /* privacy-allow: ${a1} */`,
    `const re = /'/; const u = /https?:\\/\\//; ${a1} // privacy-allow: ${a1}`,
    `/* don't */ const x = "${a1}"; // privacy-allow: ${a1}`,
  ];
  for (const line of prose) {
    assert.deepEqual(scanTextForPrivacy(line, ctx), [], `trailing allow must survive prose/URL/CSS/regex context: ${line}`);
  }

  // Hard zero-tolerance kinds can never be waived, even with an exactly matching allow body.
  const hardLines = [
    { line: `// privacy-allow: ${"ghp_" + "a".repeat(36)}`, kind: "github-token" },
    { line: `// privacy-allow: ${["https://env42", "t3.codes/ws"].join(".")}`, kind: "t3-connect-url" },
    { line: `// privacy-allow: ${["desktop", "ab12cd34"].join("-")}`, kind: "workstation-hostname" },
    { line: `const x = "--model ${slash("acme", "private")}#max"; // privacy-allow: --model ${slash("acme", "private")}#max`, kind: "private-model-flag" },
    { line: `const u = "${["https://drive.google.com/drive/folders/", "1AbCdEfGhIjKlMn", "OpQrStUvWxYz012345"].join("")}"; // privacy-allow: drive-folder`, kind: "real-cloud-folder-url" },
    { line: `const id = "${["1AbCdEfGhIjKlMn", "OpQrStUvWxYz012345"].join("")}"; // privacy-allow: drive-id`, kind: "real-cloud-folder-id" },
    { line: `${["OPENAI", "API_KEY"].join("_")}=${"A".repeat(16)} # privacy-allow: fixture`, kind: "assigned-secret" },
  ];
  for (const { line, kind } of hardLines) {
    assert.ok(hasKind(line, kind), `inline privacy-allow must never waive hard kind ${kind}`);
  }
  const operatorName = "Operator" + "Widget";
  assert.ok(
    hasKind(
      `const owner = "${operatorName}"; // privacy-allow: ${operatorName}`,
      "operator-identity",
      { allowTokens: [], identities: [{ label: "operator-identity", re: /\bOperatorWidget\b/gi }] },
    ),
    "inline privacy-allow must never waive operator-identity",
  );

  // No duplicate finding inside the comment for a hard token repeated as the allow body.
  assert.equal(
    scanTextForPrivacy(`// privacy-allow: ${"ghp_" + "z".repeat(36)}`, ctx).filter((f) => f.kind === "github-token").length,
    1,
    "a secret repeated inside the privacy-allow comment must produce exactly one finding",
  );
});

// ---------------------------------------------------------------------------
// 6b. V2 remediation regressions (P1-1, P1-2, P1-3, P2-1, P2-3)
// ---------------------------------------------------------------------------

test("v1.3.3 privacy: comment-boundary offsets keep paths immediately after a leading privacy-allow block", () => {
  const allowComment = "<!-- privacy-allow: anything -->";
  const winSecret = ["D:", "Projects", "RealSecret"].join("/");
  assert.ok(hasKind(`${allowComment}${winSecret}`, "personal-windows-path"), "P1-1: path right after --> must fail");
  const winUser = ["C:", "Users", "RealVictim", "secrets"].join("\\");
  assert.ok(hasKind(`${allowComment}${winUser}`, "personal-windows-path"), "P1-1: backslash path right after --> must fail");
  const homeSecret = ["", "home", "RealVictim", "secrets"].join("/");
  assert.ok(hasKind(`${allowComment}${homeSecret}`, "personal-home-path"), "P1-1: POSIX path right after --> must fail");
  const winUserSlash = ["C:", "Users", "RealVictim", "secrets"].join("/");
  const hits = scanTextForPrivacy(`${allowComment}${winUserSlash}`, ctx);
  assert.ok(hits.some((f) => f.kind === "personal-windows-path"), "P1-1: windows path right after --> must fail");
  assert.ok(hits.some((f) => f.kind === "personal-home-path"), "P1-1: derived POSIX hit right after --> must fail");
});

test("v1.3.3 privacy: privacy-allow cannot be spoofed from JS regex literals or Python prefixed strings", () => {
  const a = ip(10, 0, 0, 1);
  const spoofs = [
    `const re = /${a} <!-- privacy-allow: ${a} -->/;`,
    `const re = /${a} # privacy-allow: ${a} /;`,
    `const re = /${a} [// privacy-allow: ${a} ]/;`,
    `const leak = "${a}"; const re = /[/* privacy-allow: ${a} */]/;`,
    `s = f'${a} # privacy-allow: ${a}'`,
    `s = r'${a} # privacy-allow: ${a}'`,
  ];
  for (const line of spoofs) {
    assert.equal(
      extractInlinePrivacyAllow(line).matched,
      false,
      `P1-2: regex/Python spoof must not parse as a privacy-allow comment: ${line}`,
    );
    assert.ok(hasKind(line, "rfc1918-address"), `P1-2: spoofed allow must not waive the leak: ${line}`);
  }
  // P2-3: a genuine trailing comment after a regex literal is still honored.
  const cleanLine = `const re = /'/; const x = "${a}"; // privacy-allow: ${a} (don't flag)`;
  assert.equal(extractInlinePrivacyAllow(cleanLine).matched, true);
  assert.deepEqual(scanTextForPrivacy(cleanLine, ctx), [], "P2-3: valid trailing allow after a regex must still work");
});

test("v1.3.3 privacy: allow tokens match exactly, MACs are explicit, and Windows drive letters are preserved", () => {
  const ceo = `const e = "${email("ceo", "acme.io")}"; // privacy-allow: acme.io`;
  assert.ok(hasKind(ceo, "email-address"), "P1-3: domain-only allow must not waive a longer mailbox");
  const alice = `const e = "${email("alice.smith", "acme.io")}"; // privacy-allow: alice.smith`;
  assert.ok(hasKind(alice, "email-address"), "P1-3: local-part-only allow must not waive a longer mailbox");

  const bobSmith = winPath("C:", "Users", "Bob Smith", "secret");
  const shortBob = winPath("C:", "Users", "Bob");
  assert.ok(
    hasKind(`const p = "${bobSmith}"; // privacy-allow: ${shortBob}`, "personal-windows-path"),
    "P1-3: a shorter spaced-path prefix must not waive a longer path",
  );

  const smithProj = winPath("C:", "Users", "Bob Smith", "proj");
  const jonesProj = winPath("C:", "Users", "Bob Jones", "proj");
  const mixed = scanTextForPrivacy(`const a = "${smithProj}"; const b = "${jonesProj}"; // privacy-allow: ${smithProj}`, ctx);
  assert.ok(mixed.some((f) => f.detail.includes("Bob Jones")), "P1-3: sibling spaced path must still fail");
  assert.equal(
    mixed.some((f) => f.kind === "personal-windows-path" && f.detail.includes("Bob Smith")),
    false,
    "P1-3: the exactly allowed spaced path is waived",
  );

  const mac = ["AA", "BB", "CC", "DD", "EE", "FF"].join("-");
  const otherMac = ["11", "22", "33", "44", "55", "66"].join("-");
  assert.ok(hasKind(`const mac = "${mac}"; // privacy-allow: ${otherMac}`, "mac-address"), "P1-3: wrong MAC allow must not waive");
  assert.ok(
    hasKind(`const ip = "${ip(10, 0, 0, 1)}"; // privacy-allow: ${otherMac}`, "rfc1918-address"),
    "P1-3: a MAC allow token must not waive an unrelated IP",
  );

  // P2-1: `D:/...` never waives `C:/...` or the derived POSIX `/Users/...` hit.
  const victim = winPath("C:", "Users", "RealVictim", "proj");
  const dAllow = winPath("D:", "Users", "RealVictim", "proj");
  assert.ok(hasKind(`const p = "${victim}"; // privacy-allow: ${dAllow}`, "personal-windows-path"), "P2-1: D: allow must never waive C:");
  const posixVictim = winPath("", "Users", "RealVictim", "proj");
  assert.ok(
    hasKind(`const p = "${posixVictim}"; // privacy-allow: ${dAllow}`, "personal-home-path"),
    "P2-1: D: allow must never waive a POSIX path",
  );
});

// ---------------------------------------------------------------------------
// 7. Randomized property checks (seeded, deterministic)
// ---------------------------------------------------------------------------

test("v1.3.3 property: octet, reserved-domain, SRI, and token-boundary invariants hold for random inputs", () => {
  const rng = createRng(0x1337c0de);
  for (let trial = 0; trial < 200; trial++) {
    const octets = [rng.int(0, 255), rng.int(0, 255), rng.int(0, 255), rng.int(0, 255)];
    const base = rng.pick(["10", "192.168", "172.16"]);
    const line = base === "10"
      ? ip(10, octets[1], octets[2], octets[3])
      : base === "192.168"
        ? ip(192, 168, ...octets.slice(2))
        : ip(172, rng.int(16, 31), ...octets.slice(2));
    assert.ok(hasKind(line, "rfc1918-address"), `seed=${rng.seed} trial=${trial}: valid private host missed: ${line}`);

    const badOctet = rng.int(256, 999);
    const slot = rng.int(0, 1);
    const broken = slot === 0 ? ip(10, badOctet, octets[2], octets[3]) : ip(10, octets[1], badOctet, octets[3]);
    assert.equal(hasKind(broken, "rfc1918-address"), false, `seed=${rng.seed} trial=${trial}: octet > 255 matched: ${broken}`);
  }

  const reserved = ["invalid", "example", "test", "example.net", "example.org", "example.com", "localhost"];
  const realTlds = ["acme.io", "gmail.com", "company.co.uk", "sub.company.dev"];
  for (let trial = 0; trial < 200; trial++) {
    const local = rng.token(rng.int(3, 12), "abcdefghijklmnopqrstuvwxyz0123456789._+-");
    const sub = rng.token(rng.int(2, 8), "abcdefghijklmnopqrstuvwxyz0123456789-");
    const reservedLine = email(local.replace(/[+]/g, ""), `${sub}.${rng.pick(reserved)}`);
    assert.equal(hasKind(reservedLine, "email-address"), false, `seed=${rng.seed} trial=${trial}: reserved email flagged: ${reservedLine}`);
    const realLine = email(local.replace(/[+]/g, ""), rng.pick(realTlds));
    assert.ok(hasKind(realLine, "email-address"), `seed=${rng.seed} trial=${trial}: real email missed: ${realLine}`);
  }

  for (let trial = 0; trial < 100; trial++) {
    const driveLike = "1" + rng.token(32, "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789");
    const opener = rng.pick(["+", "/"]);
    const closer = opener === "+" ? "/" : "+";
    const algo = rng.pick(["sha256", "sha384", "sha512"]);
    const digest = validSri(algo, `AAAA${opener}${driveLike}${closer}`);
    const line = `<link integrity="${digest}" rel="stylesheet">`;
    assert.deepEqual(scanTextForPrivacy(line, ctx), [], `seed=${rng.seed} trial=${trial}: SRI false positive: ${line}`);
    assert.ok(hasKind(driveLike, "real-cloud-folder-id"), `seed=${rng.seed} trial=${trial}: standalone ID missed`);
    const forged = `sha256-${driveLike}`;
    assert.ok(hasKind(forged, "real-cloud-folder-id"), `seed=${rng.seed} trial=${trial}: short SRI prefix must not hide an ID`);
  }

  for (let trial = 0; trial < 120; trial++) {
    const last = rng.int(1, 24);
    const allowed = ip(10, 1, 2, last);
    const sameLine = `const a = "${allowed}"; // privacy-allow: ${allowed}`;
    assert.deepEqual(scanTextForPrivacy(sameLine, ctx), [], `seed=${rng.seed} trial=${trial}: exact token not waived`);
    const longer = `${allowed}0`;
    const longerLine = `const a = "${longer}"; // privacy-allow: ${allowed}`;
    assert.equal(
      scanTextForPrivacy(longerLine, ctx).filter((f) => f.kind === "rfc1918-address").length,
      1,
      `seed=${rng.seed} trial=${trial}: prefix allow waived a longer token (${longer} vs ${allowed})`,
    );
  }
});

test("v1.3.3 property: whole-file scan is equivalent to line-by-line scanning with allow comments and SRI", () => {
  const rng = createRng(0x5151a5a5);
  const cleanPool = [
    "export function helper(a, b) { return a + b; }",
    "const cfg = { cockpit: 't3', mode: 'mcp' };",
    "See https://example.org/path for examples.",
    `/* ${"ignore"} this block */`,
    "const re = /https?:\\/\\//;",
    "# Heading with #fff color",
    "",
  ];
  for (let trial = 0; trial < 60; trial++) {
    const opName = `UniqueOp${rng.token(5)}`;
    const scanCtx = {
      identities: [{ label: "operator-identity", re: new RegExp(`\\b${opName}\\b`, "gi") }],
      allowTokens: [],
    };
    const a1 = ip(10, rng.int(0, 255), rng.int(0, 255), rng.int(1, 254));
    const lineCount = rng.int(1, 18);
    const lines = [];
    for (let i = 0; i < lineCount; i++) {
      const mode = rng.int(0, 9);
      if (mode <= 3) {
        lines.push(rng.pick(cleanPool));
      } else if (mode === 4) {
        lines.push(`const p = "${winPath("C:", "Users", `Real${rng.token(4)}`, "app")}"; // privacy-allow: fixture`);
      } else if (mode === 5) {
        lines.push(`const e = "${email(rng.token(6), "acme.io")}";`);
      } else if (mode === 6) {
        lines.push(`const id = "${makeDriveLikeId(rng.int(1, 99999))}";`);
      } else if (mode === 7) {
        lines.push(`<script integrity="${validSri("sha512", "AAAA/" + makeDriveLikeId(rng.int(1, 99999)) + "+")}"></script>`);
      } else if (mode === 8) {
        lines.push(`const h = "${ip(10, rng.int(0, 255), rng.int(0, 255), rng.int(1, 254))}"; // privacy-allow: fixture`);
      } else {
        lines.push(`const m = "--model ${slash("corp" + rng.token(3), "priv")}#max";`);
      }
    }
    const text = lines.join(rng.pick(["\n", "\r\n"]));
    const fast = scanFileTextForPrivacy(text, scanCtx).map(({ line, hit }) => ({ line, kind: hit.kind, detail: hit.detail }));
    const reference = [];
    const splitLines = text.split(/\r?\n/);
    for (let i = 0; i < splitLines.length; i++) {
      for (const hit of scanTextForPrivacy(splitLines[i], scanCtx)) {
        reference.push({ line: i + 1, kind: hit.kind, detail: hit.detail });
      }
    }
    assert.deepEqual(fast, reference, `seed=${rng.seed} trial=${trial}: fast whole-file scan diverged`);
  }
});

// ---------------------------------------------------------------------------
// 8. code-outline --tokens-check: self-scan, block comments, URLs, // comments
// ---------------------------------------------------------------------------

test("v1.3.3 code-outline: token file is never self-scanned and block/line comments cannot flag hex or fonts", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-v133-tokens-"));
  try {
    fs.mkdirSync(path.join(tmp, "ui"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "styles"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, ".agent-harness.json"),
      `${JSON.stringify({ uiTokensFile: "./ui/tokens.css", uiScanDirs: ["ui", "styles"], minUiFontPx: 12 }, null, 2)}\n`,
      "utf8",
    );
    // The token file lives INSIDE uiScanDirs: its own `:root` hex values must never be flagged.
    fs.writeFileSync(
      path.join(tmp, "ui", "tokens.css"),
      ":root {\n  --bg-surface: #111827;\n  --fg-subtle: #f9fafb;\n}\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(tmp, "ui", "comments.css"),
      [
        "/*",
        ".ghost { color: #ff00aa; font-size: 8px; }",
        "*/",
        ".card { color: /* inline note */ #abcdef; }",
        ".tiny { font-size: 9px; }",
        '.sprite { background: url("https://cdn.example.org/sprite@2x.png"); color: #0f0; }',
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(tmp, "ui", "widget.tsx"),
      [
        "// font-size: 8px; color: #ff00aa;",
        "const style = 'font-size: 9px';",
        "export const Widget = () => null;",
      ].join("\n") + "\n",
      "utf8",
    );
    // P1-6: `/*` inside a quoted HTML attribute must never open a permanent block
    // comment that hides the next line's real violations.
    fs.writeFileSync(
      path.join(tmp, "ui", "uploader.tsx"),
      [
        '<input type="file" accept="image/*" />',
        'export const style = { fontSize: "8px", css: "font-size: 8px" };',
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(tmp, "ui", "content-str.css"),
      ['content: "/*";', "color: #ff0000; font-size: 8px;"].join("\n") + "\n",
      "utf8",
    );

    const res = checkUiTokenHygiene(tmp);
    assert.equal(res.tokenCount, 2);
    assert.deepEqual(res.definedTokens, ["--bg-surface", "--fg-subtle"]);
    assert.deepEqual(
      res.rawHex.map((entry) => `${entry.file}:${entry.line}`).sort(),
      ["ui/comments.css:4", "ui/comments.css:6", "ui/content-str.css:2"],
      "only inline-comment siblings, post-URL hex, and post-string hex are real violations",
    );
    assert.deepEqual(
      res.smallFonts.map((entry) => `${entry.file}:${entry.line}:${entry.px}`).sort(),
      ["ui/comments.css:5:9", "ui/content-str.css:2:8", "ui/uploader.tsx:2:8", "ui/widget.tsx:2:9"],
      "multi-line block comments and // comments must not report fonts; string-embedded /* must not hide next-line violations",
    );
    assert.ok(
      res.smallFonts.some((entry) => entry.file === "ui/uploader.tsx" && entry.line === 2),
      "P1-6: line 2 after accept=\"image/*\" must still be scanned",
    );
    assert.ok(
      res.rawHex.some((entry) => entry.file === "ui/content-str.css" && entry.line === 2),
      "P1-6: line 2 after content: \"/*\" must still report raw hex",
    );

    // Injected real violations must still fail --strict (while the self-scan does not false-fail).
    const dirty = spawnSync(process.execPath, [OUTLINE_BIN, "--repo", tmp, "--tokens-check", "--strict"], {
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(dirty.status, 1, "the injected real violations must still fail --strict");
    assert.match(dirty.stdout, /RAW_HEX ui\/comments\.css:4/);
    assert.match(dirty.stdout, /RAW_HEX ui\/comments\.css:6/);
    assert.match(dirty.stdout, /RAW_HEX ui\/content-str\.css:2/);
    assert.match(dirty.stdout, /SMALL_FONT ui\/comments\.css:5/);
    assert.match(dirty.stdout, /SMALL_FONT ui\/uploader\.tsx:2/);
    assert.doesNotMatch(dirty.stdout, /RAW_HEX ui\/tokens\.css/);

    // Remove the real violations: no self-scan, comments ignored, strict passes.
    fs.writeFileSync(path.join(tmp, "ui", "comments.css"), "/*\n.ghost { color: #ff00aa; font-size: 8px; }\n*/\n", "utf8");
    fs.writeFileSync(path.join(tmp, "ui", "widget.tsx"), "// font-size: 8px; color: #ff00aa;\n", "utf8");
    fs.writeFileSync(path.join(tmp, "ui", "uploader.tsx"), '<input type="file" accept="image/*" />\n', "utf8");
    fs.writeFileSync(path.join(tmp, "ui", "content-str.css"), 'content: "/*";\n', "utf8");
    const strictClean = spawnSync(process.execPath, [OUTLINE_BIN, "--repo", tmp, "--tokens-check", "--strict"], {
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(strictClean.status, 0, `self-scan/comment regression must not fail strict: ${strictClean.stdout}${strictClean.stderr}`);
    assert.match(strictClean.stdout, /tokens variables=2, CSS rawHex=0, font<12px=0/);
  } finally {
    fs.rmSync(tmp, RM_OPTS);
  }
});

test("v1.3.3 code-outline: tokensFile outside scan dirs still counts tokens and respects the font floor", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-v133-tokens2-"));
  try {
    fs.mkdirSync(path.join(tmp, "styles"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "ui"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, ".agent-harness.json"),
      `${JSON.stringify({ uiTokensFile: "styles/tokens.css", uiScanDirs: ["ui"], minUiFontPx: 14 }, null, 2)}\n`,
      "utf8",
    );
    fs.writeFileSync(path.join(tmp, "styles", "tokens.css"), ":root {\n  --space-1: 4px;\n  --space-2: 8px;\n}\n", "utf8");
    fs.writeFileSync(path.join(tmp, "ui", "ok.css"), ".ok { color: #123456; font-size: 15px; }\n", "utf8");
    const res = checkUiTokenHygiene(tmp);
    assert.equal(res.tokenCount, 2);
    assert.equal(res.minPx, 14);
    assert.equal(res.rawHex.length, 1, "hex colors in scanned CSS still fail");
    assert.equal(res.smallFonts.length, 0, "font sizes at/above the configured floor pass");
  } finally {
    fs.rmSync(tmp, RM_OPTS);
  }
});

// ---------------------------------------------------------------------------
// 9. Existing helper contract remains intact
// ---------------------------------------------------------------------------

test("v1.3.3 privacy: placeholder helper and hard-kind membership stay untouched", () => {
  assert.equal(isPlaceholderPath(winPath("C:", "Users", "JaneDoe", "proj")), true);
  assert.equal(isPlaceholderPath(winPath("C:", "Users", "BobSmith")), false);
  for (const kind of [
    "github-token",
    "github-fine-grained-token",
    "google-api-key",
    "openai-style-key",
    "slack-token",
    "aws-access-key",
    "private-key-block",
    "jwt",
    "google-oauth-client",
    "assigned-secret",
    "real-cloud-folder-id",
    "t3-connect-url",
    "workstation-hostname",
    "private-model-flag",
    "real-cloud-folder-url",
    "operator-identity",
  ]) {
    assert.equal(HARD_ZERO_TOLERANCE_KINDS.has(kind), true, `${kind} must stay zero-tolerance`);
  }
  assert.equal(HARD_ZERO_TOLERANCE_KINDS.size, 16, "HARD_ZERO_TOLERANCE_KINDS membership must not change");
});
