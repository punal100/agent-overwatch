#!/usr/bin/env node
/**
 * Zero-dependency deterministic prompt compiler and repository hygiene auditor.
 * Requirements: Node.js >= 20, pure ASCII source, LF line endings.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const PROMPTS_DIR = path.join(REPO_ROOT, 'prompts');
const PROMPTS_WEB_DIR = path.join(PROMPTS_DIR, 'web');
const PROMPTS_T3_DIR = path.join(PROMPTS_DIR, 't3');

const GENERATED_PROMPT_FILES = new Set([
  'INDEX.md',
  'ALL-WEB-PROMPTS.md',
  'ALL-T3-GOALS.md',
]);

const RETIRED_MIXED_SHEET = 'ALL-PROMPTS.md';

const WEB_PROMPT_ORDER = [
  'takeover',
  'status-steer',
  'truth-ro',
  'discuss-ro',
  'approve-exec',
  'dispatch-goal',
  'unattended-launch',
  'experiment-launch',
  'workstream-split',
  'gsd-upgrade',
  'debrief',
  'fleet-rotate',
  'thread-cleanup',
  'test-cache-audit',
  'fresh-pc-readiness',
  'code-cleanup',
  'web-research',
  'drive-sync',
  'visual-audit',
];

const T3_PROMPT_ORDER = [
  'goal-auto',
  'goal-semi',
  'goal-ask-first',
  'goal-plan',
  'goal-research-exp',
  'goal-workstream-split',
  'drift-close',
];

const T3_GOAL_CHAR_CAP = 3600;
const SAVED_INFO_REL = 'web-skills/INSTRUCTIONS-FOR-GEMINI.md';
const SAVED_INFO_ENTRY_CHAR_CAP = 650;
const SAVED_INFO_TOTAL_CHAR_CAP = 1800;

const FILE_LINE_CAPS = {
  'web-skills/gsd-t3-cockpit/SKILL.md': 100,
  'web-skills/drive-research-sync/SKILL.md': 100,
  'web-skills/visual-ui-audit/SKILL.md': 90,
  'templates/AGENTS.md': 60,
};

const REQUIRED_TEMPLATE_FILES = [
  'templates/AGENTS.md',
];

const PARAMETERIZED_LINE2 = {
  'prompts/web/takeover.md#1': 'Project: [PROJECT_NAME]',
  'prompts/web/discuss-ro.md#1': 'Topic: [TOPIC]',
  'prompts/web/approve-exec.md#1': 'Note: [OPTIONAL_ADDITION_OR_NONE]',
  'prompts/web/dispatch-goal.md#1':
    'Goal: [goal-auto | goal-semi | goal-ask-first | goal-plan | goal-research-exp | goal-workstream-split | drift-close] | Focus: [SCOPE]',
  'prompts/web/unattended-launch.md#1':
    'Window: [DURATION] | Mode: [plan-first | direct] | Focus: [SCOPE]',
  'prompts/web/experiment-launch.md#1':
    'Repo: [REPO_ROOT] | Slug: [EXP_SLUG] | Hypothesis: [HYPOTHESIS_OR_GAP]',
  'prompts/web/workstream-split.md#1':
    'Repo: [REPO_ROOT] | Mode: [plan-only | execute-split]',
  'prompts/web/gsd-upgrade.md#1':
    'Repo: [REPO_ROOT] | Mode: [runtime-upgrade | project-upgrade]',
  'prompts/web/thread-cleanup.md#1':
    'Repo: [REPO_ROOT] | Mode: [ro-audit | settle-and-archive]',
  'prompts/web/test-cache-audit.md#1':
    'Repo: [REPO_ROOT] | Mode: [ro-audit | graduate]',
  'prompts/web/fresh-pc-readiness.md#1':
    'Repo: [REPO_ROOT] | Mode: [ro-audit | harden]',
  'prompts/web/code-cleanup.md#1':
    'Repo: [REPO_ROOT] | Mode: [ro-audit | cleanup]',
  'prompts/web/web-research.md#1': 'Topic: [TOPIC]',
  'prompts/web/drive-sync.md#1':
    'Scope: [all | planning | research | requirements | results]',
  'prompts/web/visual-audit.md#1': 'Surface: [PHASE_OR_SURFACE]',
  'prompts/t3/goal-ask-first.md#1':
    'Target: [PHASES_OR_MILESTONE] | Gate: [visual | assets | architecture]',
  'prompts/t3/goal-plan.md#1':
    'Target: [PHASES_OR_MILESTONE] | Workstream: [none | workstream-name]',
  'prompts/t3/goal-research-exp.md#1':
    'Workstream: [exp-topic] | Hypothesis: [HYPOTHESIS_OR_GAP] | Metric: [TARGET_METRIC]',
  'prompts/t3/goal-workstream-split.md#1':
    'Origin: [ORIG_STREAM] | Partition: [PARTITION_PLAN_OR_AUTO]',
};

const ANGLE_TAG_RE = /<\/?[A-Za-z][^>]*>/g;
const BRACKET_PLACEHOLDER_RE = /\[[^\]\n]+\]/g;
const WEB_MIDBODY_AT_RE =
  /@(?:LocalPC|T3|gsd-t3-cockpit|drive-research-sync|visual-ui-audit)\b/g;
const INLINE_EXAMPLE_RE =
  /(?:\be\.g\.|\bfor\s+example\b|\bsuch\s+as\b|\bvX\.Y-|\bUI-1\b|\bdocs\(NN\):|\bfeat\(NN-MM\):)/gi;

const WEB_MENTION_LINE_RE =
  /^(?:@(?:LocalPC|T3 Code|gsd-t3-cockpit|drive-research-sync|visual-ui-audit))(?:\s+@(?:LocalPC|T3 Code|gsd-t3-cockpit|drive-research-sync|visual-ui-audit))*$/;

const EM_DASH = '\u2014';

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function walkFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '.cache') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
  return acc;
}

function slugifyHeading(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-');
}

function extractFencedBlocks(text) {
  const blocks = [];
  let inFence = false;
  let current = [];
  for (const line of text.split('\n')) {
    if (/^```/.test(line.trim())) {
      if (!inFence) {
        inFence = true;
        current = [];
      } else {
        inFence = false;
        blocks.push(current.join('\n'));
        current = [];
      }
      continue;
    }
    if (inFence) {
      current.push(line);
    }
  }
  return blocks;
}

function loadPromptSurface(dir, subdir, expectedOrder) {
  if (!fs.existsSync(dir)) {
    throw new Error(`Missing prompt surface directory: prompts/${subdir}/`);
  }
  const diskFiles = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort();

  const expectedFiles = expectedOrder.map((id) => `${id}.md`).sort();
  const missingOnDisk = expectedFiles.filter((f) => !diskFiles.includes(f));
  const unlistedOnDisk = diskFiles.filter((f) => !expectedFiles.includes(f));

  if (missingOnDisk.length > 0 || unlistedOnDisk.length > 0) {
    throw new Error(
      `Prompt manifest mismatch in prompts/${subdir}/. Missing: [${missingOnDisk.join(', ')}]; Unlisted: [${unlistedOnDisk.join(', ')}]`
    );
  }

  const parsed = [];
  const headerRe = new RegExp(`^# ([a-z][a-z0-9-]*) ${EM_DASH} (.+)$`);

  for (const id of expectedOrder) {
    const filePath = path.join(dir, `${id}.md`);
    const rel = `prompts/${subdir}/${id}.md`;
    const raw = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
    const lines = raw.split('\n');
    const m = lines[0].match(headerRe);
    if (!m) {
      throw new Error(`${rel} line 1 must match "# <id> ${EM_DASH} <Title>"`);
    }
    if (m[1] !== id) {
      throw new Error(`${rel} heading ID "${m[1]}" differs from filename "${id}"`);
    }
    const title = m[2].trim();
    const whenLine = lines.find((l) => l.startsWith('**When to use:** '));
    if (!whenLine) {
      throw new Error(`${rel} is missing a "**When to use:** ..." line`);
    }
    const when = whenLine.slice('**When to use:** '.length).trim();
    const body = lines.slice(1).join('\n').trim();
    parsed.push({ id, subdir, relLink: `${subdir}/${id}.md`, title, when, body });
  }

  return parsed;
}

function compilePrompts() {
  const strayRootFiles = fs
    .readdirSync(PROMPTS_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md') && !GENERATED_PROMPT_FILES.has(e.name))
    .map((e) => e.name)
    .sort();

  if (strayRootFiles.length > 0) {
    throw new Error(
      `Unexpected root prompt markdown file(s) in prompts/: [${strayRootFiles.join(', ')}]. Keep only INDEX.md, ALL-WEB-PROMPTS.md, and ALL-T3-GOALS.md at root.`
    );
  }

  const webPrompts = loadPromptSurface(PROMPTS_WEB_DIR, 'web', WEB_PROMPT_ORDER);
  const t3Prompts = loadPromptSurface(PROMPTS_T3_DIR, 't3', T3_PROMPT_ORDER);

  const totalCount = webPrompts.length + t3Prompts.length;
  const indexLines = [
    '<!-- Generated deterministically by scripts/build-and-check.mjs -->',
    '# Prompt Index (`prompts/`)',
    '',
    `${totalCount} short-ID copy-paste prompts cleanly separated across two dedicated surfaces: ${webPrompts.length} Gemini Web supervisor prompts under [\`web/\`](ALL-WEB-PROMPTS.md) and ${t3Prompts.length} T3 Code \`/goal\` prompts under [\`t3/\`](ALL-T3-GOALS.md). Every fenced prompt is either pure 1-click copy-paste (zero placeholders) or Line-2-only editable (zero placeholders on Line 3+).`,
    '',
    '## 1. Paste into Gemini Web (`ALL-WEB-PROMPTS.md`)',
    '',
    `Paste these ${webPrompts.length} prompts into a Gemini Web supervisor chat. Single-page sheet: [\`ALL-WEB-PROMPTS.md\`](ALL-WEB-PROMPTS.md).`,
    '',
    '| Prompt ID & Title | When to Use |',
    '| :--- | :--- |',
    ...webPrompts.map(
      (p) => `| [\`${p.id}\` ${EM_DASH} ${p.title}](${p.relLink}) | ${p.when} |`
    ),
    '',
    '## 2. Paste into T3 Code (`ALL-T3-GOALS.md`)',
    '',
    `Paste these ${t3Prompts.length} column-0 \`/goal\` prompts directly into a T3 Code OpenCode or Antigravity thread, or let Gemini Web launch them via \`dispatch-goal\`. Single-page sheet: [\`ALL-T3-GOALS.md\`](ALL-T3-GOALS.md).`,
    '',
    '| Prompt ID & Title | When to Use |',
    '| :--- | :--- |',
    ...t3Prompts.map(
      (p) => `| [\`${p.id}\` ${EM_DASH} ${p.title}](${p.relLink}) | ${p.when} |`
    ),
    '',
    '## Related Links',
    '',
    `- [\`ALL-WEB-PROMPTS.md\`](ALL-WEB-PROMPTS.md) ${EM_DASH} Web-chat-only copy-paste sheet (${webPrompts.length} prompts).`,
    `- [\`ALL-T3-GOALS.md\`](ALL-T3-GOALS.md) ${EM_DASH} T3 Code \`/goal\`-only copy-paste sheet (${t3Prompts.length} prompts).`,
    `- [\`../web-skills/README.md\`](../web-skills/README.md) ${EM_DASH} The 3 lean Web skills.`,
    `- [\`../README.md\`](../README.md) ${EM_DASH} Repository overview.`,
    '',
  ];

  const allWebLines = [
    '<!-- Generated deterministically by scripts/build-and-check.mjs -->',
    '# All Gemini Web Supervisor Prompts',
    '',
    `Web-chat-only copy-paste sheet (${webPrompts.length} prompts) compiled from [\`INDEX.md\`](INDEX.md). Paste these into Gemini Web chat only (pure 1-click or edit Line 2 only); for T3 Code \`/goal\` threads, open [\`ALL-T3-GOALS.md\`](ALL-T3-GOALS.md).`,
    '',
    'Keep secrets, API keys, tokens, `.env` values, SSH private keys, and credential-bearing URLs redacted and excluded from output and commits.',
    '',
    '## Quick Jump',
    '',
    ...webPrompts.map((p) => {
      const headingText = `${p.id} ${EM_DASH} ${p.title}`;
      const anchor = slugifyHeading(headingText);
      return `- [\`${p.id}\` ${EM_DASH} ${p.title}](#${anchor})`;
    }),
    '',
  ];

  for (const p of webPrompts) {
    allWebLines.push('---', '', `## ${p.id} ${EM_DASH} ${p.title}`, '', p.body, '');
  }

  const allT3Lines = [
    '<!-- Generated deterministically by scripts/build-and-check.mjs -->',
    '# All T3 Code `/goal` Prompts',
    '',
    `T3 Code \`/goal\`-only copy-paste sheet (${t3Prompts.length} prompts) compiled from [\`INDEX.md\`](INDEX.md). Every prompt starts at column 0 with \`/goal \` for direct paste into an OpenCode or Antigravity thread (pure 1-click for \`goal-auto\`, \`goal-semi\`, and \`drift-close\`; edit Line 2 only for \`goal-ask-first\`, \`goal-plan\`, \`goal-research-exp\`, and \`goal-workstream-split\`). For Gemini Web chat prompts, open [\`ALL-WEB-PROMPTS.md\`](ALL-WEB-PROMPTS.md).`,
    '',
    'Keep secrets, API keys, tokens, `.env` values, SSH private keys, and credential-bearing URLs redacted and excluded from output and commits.',
    '',
    '## Quick Jump',
    '',
    ...t3Prompts.map((p) => {
      const headingText = `${p.id} ${EM_DASH} ${p.title}`;
      const anchor = slugifyHeading(headingText);
      return `- [\`${p.id}\` ${EM_DASH} ${p.title}](#${anchor})`;
    }),
    '',
  ];

  for (const p of t3Prompts) {
    allT3Lines.push('---', '', `## ${p.id} ${EM_DASH} ${p.title}`, '', p.body, '');
  }

  fs.writeFileSync(path.join(PROMPTS_DIR, 'INDEX.md'), indexLines.join('\n'), 'utf8');
  fs.writeFileSync(path.join(PROMPTS_DIR, 'ALL-WEB-PROMPTS.md'), allWebLines.join('\n'), 'utf8');
  fs.writeFileSync(path.join(PROMPTS_DIR, 'ALL-T3-GOALS.md'), allT3Lines.join('\n'), 'utf8');

  return { webCount: webPrompts.length, t3Count: t3Prompts.length };
}

function buildAuditMatchers() {
  // Assembled dynamically so the checker script itself holds zero literal banned/private strings.
  const tinyBrand = ['tiny', 'fish'].join('');
  const privateNames = [
    ['pu', 'nal'].join(''),
    ['ma', 'nalan'].join(''),
  ];
  const privateProjects = [
    ['Hardware', 'Defect', 'DetectionAI'].join(''),
    ['Vision', 'MonitorAI'].join(''),
    ['Design', 'BlenderAI'].join(''),
    ['trade', '-anu'].join(''),
    ['Bureaucratic', 'Agent', 'Orchestration'].join(''),
    ['Engine_', 'Test_Cell'].join(''),
    ['Pegasus', 'Simulator'].join(''),
    ['Cosys-', 'AirSim'].join(''),
    ['Auto', 'clave'].join(''),
  ];
  const privateModels = [
    ['9', 'router'].join(''),
    ['codex-', 'everywhere/'].join(''),
    ['oc', 'g/'].join(''),
  ];
  const wsEqualsFlag = ['--', 'ws', '='].join('');
  const badOpencodeInstall = ['gsd', 'install', '--opencode'].join('\\s+');

  return {
    tinyBrandRe: new RegExp(tinyBrand, 'gi'),
    wsEqualsRe: new RegExp(wsEqualsFlag, 'g'),
    badOpencodeInstallRe: new RegExp(badOpencodeInstall, 'gi'),
    versionTagRes: [
      /\bv\d+\.\d+(?:\.\d+)?\b/gi,
      /\bv1[0-9]\b/gi,
    ],
    magicIdRes: [
      /\b0[1-9][A-Za-z]?-/g,
      /\b1[0-9][A-Za-z]-/g,
      /\b11[A-Za-z]\b/g,
      /\bG[0-9]+\b/g,
      new RegExp(`^#+\\s+(?:0[1-9]|1[0-9][A-Za-z]?)\\s*(?:${EM_DASH}|--|-|:)`, 'gm'),
    ],
    negativeWorkflowRes: [
      /\bdon['\u2019]t\b/gi,
      /\bdo\s+not\b/gi,
      /\bavoid(?:s|ed|ing)?\b/gi,
      /\bforbid(?:s|den|ding)?\b/gi,
      /\bban(?:s|ned|ning)?\b/gi,
    ],
    neverRe: /\bnever\b/gi,
    leakRes: [
      ...privateNames.map((s) => ({ label: 'personal-name', re: new RegExp(`\\b${s}\\b`, 'gi') })),
      ...privateProjects.map((s) => ({ label: 'private-project', re: new RegExp(s, 'gi') })),
      ...privateModels.map((s) => ({ label: 'private-model-slug', re: new RegExp(s, 'gi') })),
      { label: 'windows-user-path', re: /[A-Za-z]:\\(?:Users|Projects|_AI)\\/gi },
      { label: 'posix-user-path', re: /\/(?:Users|home)\/[A-Za-z0-9._-]+\//g },
      { label: 'raw-gdrive-url', re: /https?:\/\/(?:drive|docs)\.google\.com\//gi },
      { label: 't3-hostname', re: /[A-Za-z0-9-]+\.t3\.codes\b/gi },
      { label: 'duckdns-host', re: /[A-Za-z0-9-]+\.duckdns\.org\b/gi },
      { label: 'ipv4-literal', re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
      { label: 'secret-token', re: /\b(?:nvapi-|ghp_|sk-[A-Za-z0-9]{12,}|AKIA[0-9A-Z]{16})\b/g },
      { label: 'private-key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
      { label: 'rtsp-creds', re: /rtsp:\/\/[^/\s:@]+:[^/\s@]+@/gi },
    ],
    mojibakeRes: [
      /\uFFFD/g,
      /\u00C3[\u0080-\u00BF]/g,
      /\u00E2\u20AC/g,
      /\u00C2[\u00A0-\u00BF]/g,
    ],
  };
}

function collectHeadings(text) {
  const anchors = new Set();
  const counts = new Map();
  let inFence = false;
  for (const line of text.split('\n')) {
    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^#{1,6}\s+(.+)$/);
    if (m) {
      const base = slugifyHeading(m[1]);
      const seen = counts.get(base) || 0;
      counts.set(base, seen + 1);
      anchors.add(seen === 0 ? base : `${base}-${seen}`);
    }
  }
  return anchors;
}

function stripFences(text) {
  const out = [];
  let inFence = false;
  for (const line of text.split('\n')) {
    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      out.push('');
      continue;
    }
    out.push(inFence ? '' : line);
  }
  return out.join('\n');
}

function auditRepository() {
  const matchers = buildAuditMatchers();
  const allFiles = walkFiles(REPO_ROOT).sort();
  const mdFiles = allFiles.filter((f) => f.endsWith('.md'));

  const counts = {
    mdFiles: mdFiles.length,
    tinyBrand: 0,
    magicIds: 0,
    negativePhrases: 0,
    excessNever: 0,
    leaks: 0,
    brokenLinks: 0,
    crlf: 0,
    bom: 0,
    missingTrailingNewline: 0,
    trailingWhitespace: 0,
    mojibake: 0,
    lineCapViolations: 0,
    scriptAsciiViolations: 0,
    promptSurfaceViolations: 0,
    webContext7Violations: 0,
    standaloneSkillViolations: 0,
    retiredMixedSheetHits: 0,
    angleTagErrors: 0,
    bodyPlaceholderErrors: 0,
    midBodyAtChipErrors: 0,
    inlineExampleErrors: 0,
    goalCharCapErrors: 0,
    wsEqualsHits: 0,
    badOpencodeInstallHits: 0,
    savedInfoAngleTagHits: 0,
    savedInfoOverCap: 0,
    versionTags: 0,
  };
  const issues = [];
  const seenParameterizedBlocks = new Set();

  // Enforce presence of required starter templates
  for (const relTemplate of REQUIRED_TEMPLATE_FILES) {
    if (!fs.existsSync(path.join(REPO_ROOT, relTemplate))) {
      counts.lineCapViolations += 1;
      issues.push(`${relTemplate}: required starter template is missing`);
    }
  }

  // Enforce retirement of mixed prompts/ALL-PROMPTS.md
  if (fs.existsSync(path.join(PROMPTS_DIR, RETIRED_MIXED_SHEET))) {
    counts.retiredMixedSheetHits += 1;
    issues.push(`prompts/${RETIRED_MIXED_SHEET}: retired mixed prompt sheet must stay removed`);
  }

  // Self-check pure ASCII + LF + no BOM on scripts/build-and-check.mjs
  const selfBuf = fs.readFileSync(__filename);
  if (selfBuf.length >= 3 && selfBuf[0] === 0xef && selfBuf[1] === 0xbb && selfBuf[2] === 0xbf) {
    counts.bom += 1;
    issues.push('scripts/build-and-check.mjs: contains UTF-8 BOM');
  }
  for (let i = 0; i < selfBuf.length; i += 1) {
    if (selfBuf[i] > 0x7f) {
      counts.scriptAsciiViolations += 1;
      issues.push(`scripts/build-and-check.mjs: non-ASCII byte 0x${selfBuf[i].toString(16)} at offset ${i}`);
      break;
    }
  }
  const selfText = selfBuf.toString('utf8');
  if (selfText.includes('\r')) {
    counts.crlf += 1;
    issues.push('scripts/build-and-check.mjs: contains CR/CRLF');
  }
  if (!selfText.endsWith('\n')) {
    counts.missingTrailingNewline += 1;
    issues.push('scripts/build-and-check.mjs: missing trailing newline');
  }

  // Check prompt filenames obey lowercase descriptive slug rule inside prompts/web/ and prompts/t3/
  for (const [subdir, dir] of [['web', PROMPTS_WEB_DIR], ['t3', PROMPTS_T3_DIR]]) {
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.md')) continue;
      if (!/^[a-z][a-z0-9-]*\.md$/.test(name)) {
        counts.magicIds += 1;
        issues.push(`prompts/${subdir}/${name}: non-descriptive prompt filename`);
      }
    }
  }

  for (const filePath of mdFiles) {
    const rel = toPosix(path.relative(REPO_ROOT, filePath));
    const buf = fs.readFileSync(filePath);

    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      counts.bom += 1;
      issues.push(`${rel}: UTF-8 BOM detected`);
    }

    const text = buf.toString('utf8');

    if (text.includes('\r')) {
      counts.crlf += 1;
      issues.push(`${rel}: CR/CRLF line ending detected`);
    }

    if (!text.endsWith('\n')) {
      counts.missingTrailingNewline += 1;
      issues.push(`${rel}: missing trailing newline`);
    }

    const lines = text.split('\n');
    const lineCount = text.endsWith('\n') ? lines.length - 1 : lines.length;

    if (Object.prototype.hasOwnProperty.call(FILE_LINE_CAPS, rel)) {
      const cap = FILE_LINE_CAPS[rel];
      if (lineCount > cap) {
        counts.lineCapViolations += 1;
        issues.push(`${rel}: ${lineCount} lines exceeds cap ${cap}`);
      }
    }

    // Standalone Gemini Web upload safety: zero ../ or ../../ relative links inside web-skills/*/SKILL.md
    if (rel.startsWith('web-skills/') && rel.endsWith('/SKILL.md')) {
      const parentRelRe = /\]\(\s*\.\.\//g;
      const parentRelMatches = text.match(parentRelRe);
      if (parentRelMatches) {
        counts.standaloneSkillViolations += parentRelMatches.length;
        issues.push(`${rel}: contains standalone-breaking relative parent link(s) (${parentRelMatches.length})`);
      }
      if (text.includes('../../')) {
        counts.standaloneSkillViolations += 1;
        issues.push(`${rel}: contains "../../" relative path inside standalone SKILL.md`);
      }
    }

    // Ensure zero lingering references to retired mixed sheet anywhere in markdown
    if (text.includes(RETIRED_MIXED_SHEET)) {
      counts.retiredMixedSheetHits += 1;
      issues.push(`${rel}: references retired mixed sheet "${RETIRED_MIXED_SHEET}"`);
    }

    lines.forEach((line, idx) => {
      if (/[ \t]+$/.test(line)) {
        counts.trailingWhitespace += 1;
        issues.push(`${rel}:${idx + 1}: trailing whitespace`);
      }
    });

    const tinyMatches = text.match(matchers.tinyBrandRe);
    if (tinyMatches) {
      counts.tinyBrand += tinyMatches.length;
      issues.push(`${rel}: banned vendor term (${tinyMatches.length} hit(s))`);
    }

    const wsEqualsMatches = text.match(matchers.wsEqualsRe);
    if (wsEqualsMatches) {
      counts.wsEqualsHits += wsEqualsMatches.length;
      issues.push(`${rel}: equals-form workstream flag (${wsEqualsMatches.length} hit(s)); use space-form "--ws <stream>"`);
    }

    const badOpencodeInstallMatches = text.match(matchers.badOpencodeInstallRe);
    if (badOpencodeInstallMatches) {
      counts.badOpencodeInstallHits += badOpencodeInstallMatches.length;
      issues.push(`${rel}: nonexistent runtime-install shorthand (${badOpencodeInstallMatches.length} hit(s))`);
    }

    for (const re of matchers.versionTagRes) {
      const m = text.match(re);
      if (m) {
        counts.versionTags += m.length;
        issues.push(`${rel}: version tag match(es): ${m.join(', ')}`);
      }
    }

    for (const re of matchers.magicIdRes) {
      const m = text.match(re);
      if (m) {
        counts.magicIds += m.length;
        issues.push(`${rel}: magic-number prompt ID match(es): ${m.join(', ')}`);
      }
    }

    for (const re of matchers.negativeWorkflowRes) {
      const m = text.match(re);
      if (m) {
        counts.negativePhrases += m.length;
        issues.push(`${rel}: workflow negative phrase(s): ${m.join(', ')}`);
      }
    }

    const neverMatches = text.match(matchers.neverRe);
    if (neverMatches && neverMatches.length > 1) {
      counts.excessNever += neverMatches.length - 1;
      issues.push(`${rel}: ${neverMatches.length} occurrences of "Never" (limit <= 1)`);
    }

    for (const { label, re } of matchers.leakRes) {
      const m = text.match(re);
      if (m) {
        counts.leaks += m.length;
        issues.push(`${rel}: leak pattern [${label}] (${m.length} hit(s))`);
      }
    }

    for (const re of matchers.mojibakeRes) {
      const m = text.match(re);
      if (m) {
        counts.mojibake += m.length;
        issues.push(`${rel}: mojibake / encoding corruption (${m.length} hit(s))`);
      }
    }

    if (rel === SAVED_INFO_REL) {
      const blocks = extractFencedBlocks(text);
      if (blocks.length === 0) {
        counts.savedInfoOverCap += 1;
        issues.push(`${rel}: missing fenced Saved Info entries`);
      }
      let totalChars = 0;
      blocks.forEach((block, idx) => {
        totalChars += block.length;
        const angleHits = block.match(ANGLE_TAG_RE);
        if (angleHits) {
          counts.savedInfoAngleTagHits += angleHits.length;
          issues.push(
            `${rel}: Saved Info entry #${idx + 1} contains angle-bracket tag(s): ${angleHits.join(', ')}`
          );
        }
        if (block.length > SAVED_INFO_ENTRY_CHAR_CAP) {
          counts.savedInfoOverCap += 1;
          issues.push(
            `${rel}: Saved Info entry #${idx + 1} is ${block.length} chars (exceeds cap ${SAVED_INFO_ENTRY_CHAR_CAP})`
          );
        }
      });
      if (totalChars > SAVED_INFO_TOTAL_CHAR_CAP) {
        counts.savedInfoOverCap += 1;
        issues.push(
          `${rel}: total Saved Info length is ${totalChars} chars (exceeds cap ${SAVED_INFO_TOTAL_CHAR_CAP})`
        );
      }
    }

    // Surface separation & prompt contract hygiene for prompts/t3/*.md and prompts/web/*.md
    const checkPromptBlockErgonomics = (block, idx) => {
      const blockNum = idx + 1;
      const blockKey = `${rel}#${blockNum}`;
      const blockLines = block.split('\n');
      const line1 = blockLines[0] || '';
      const line2 = blockLines[1] || '';

      for (let i = 0; i < blockLines.length; i += 1) {
        const angleHits = blockLines[i].match(ANGLE_TAG_RE);
        if (angleHits) {
          counts.angleTagErrors += angleHits.length;
          issues.push(
            `${rel}: code block #${blockNum} Line ${i + 1} contains angle-bracket tag(s): ${angleHits.join(', ')}`
          );
        }
      }

      const line1Placeholders = line1.match(BRACKET_PLACEHOLDER_RE);
      if (line1Placeholders) {
        counts.bodyPlaceholderErrors += line1Placeholders.length;
        issues.push(
          `${rel}: code block #${blockNum} Line 1 contains bracket placeholder(s): ${line1Placeholders.join(', ')}`
        );
      }

      if (Object.prototype.hasOwnProperty.call(PARAMETERIZED_LINE2, blockKey)) {
        seenParameterizedBlocks.add(blockKey);
        const expectedLine2 = PARAMETERIZED_LINE2[blockKey];
        if (line2 !== expectedLine2) {
          counts.bodyPlaceholderErrors += 1;
          issues.push(
            `${rel}: code block #${blockNum} Line 2 must equal "${expectedLine2}" (got: "${line2}")`
          );
        }
      } else {
        const line2Placeholders = line2.match(BRACKET_PLACEHOLDER_RE);
        if (line2Placeholders) {
          counts.bodyPlaceholderErrors += line2Placeholders.length;
          issues.push(
            `${rel}: code block #${blockNum} is pure 1-click and must contain zero placeholders on Line 2 (found: ${line2Placeholders.join(', ')})`
          );
        }
      }

      for (let i = 2; i < blockLines.length; i += 1) {
        const bodyHits = blockLines[i].match(BRACKET_PLACEHOLDER_RE);
        if (bodyHits) {
          counts.bodyPlaceholderErrors += bodyHits.length;
          issues.push(
            `${rel}: code block #${blockNum} Line ${i + 1} contains body placeholder(s): ${bodyHits.join(', ')}`
          );
        }
      }

      const inlineExampleHits = block.match(INLINE_EXAMPLE_RE);
      if (inlineExampleHits) {
        counts.inlineExampleErrors += inlineExampleHits.length;
        issues.push(
          `${rel}: code block #${blockNum} contains inline example(s): ${inlineExampleHits.join(', ')}`
        );
      }
    };

    if (rel.startsWith('prompts/t3/')) {
      const blocks = extractFencedBlocks(text);
      if (blocks.length === 0) {
        counts.promptSurfaceViolations += 1;
        issues.push(`${rel}: missing fenced prompt code block`);
      }
      blocks.forEach((block, idx) => {
        checkPromptBlockErgonomics(block, idx);
        if (!block.startsWith('/goal ')) {
          counts.promptSurfaceViolations += 1;
          issues.push(`${rel}: code block #${idx + 1} must start at column 0 with "/goal "`);
        }
        if (!block.includes('Done when:')) {
          counts.promptSurfaceViolations += 1;
          issues.push(`${rel}: code block #${idx + 1} missing "Done when:" exit criterion`);
        }
        if (block.length > T3_GOAL_CHAR_CAP) {
          counts.goalCharCapErrors += 1;
          issues.push(
            `${rel}: code block #${idx + 1} is ${block.length} chars (exceeds cap ${T3_GOAL_CHAR_CAP})`
          );
        }
      });
      const webLeakRe =
        /@(?:LocalPC|T3 Code|gsd-t3-cockpit|drive-research-sync|visual-ui-audit)\b|\b(?:gsd-t3-cockpit|drive-research-sync|visual-ui-audit|run_command|write_file|Gemini Web)\b|web-skills\//g;
      const webLeaks = text.match(webLeakRe);
      if (webLeaks) {
        counts.promptSurfaceViolations += webLeaks.length;
        issues.push(`${rel}: contains Gemini Web skill, @mention, or Remote MCP reference(s): ${webLeaks.join(', ')}`);
      }
    } else if (rel.startsWith('prompts/web/')) {
      const blocks = extractFencedBlocks(text);
      if (blocks.length === 0) {
        counts.promptSurfaceViolations += 1;
        issues.push(`${rel}: missing fenced prompt code block`);
      }
      if (rel === 'prompts/web/takeover.md' && blocks.length !== 2) {
        counts.promptSurfaceViolations += 1;
        issues.push(`${rel}: expected 2 separate fenced blocks (A and B), found ${blocks.length}`);
      }
      if (text.includes('web-skills/')) {
        counts.promptSurfaceViolations += 1;
        issues.push(`${rel}: contains repo path "web-skills/" instead of @skill mention`);
      }
      if (text.includes('prompts/t3/')) {
        counts.promptSurfaceViolations += 1;
        issues.push(`${rel}: contains repo path "prompts/t3/" instead of Drive _AI/Prompts/ALL-T3-GOALS.md`);
      }
      const loadSkillProseRe = /\bload\s+the\b[^.\n]*\bskill\b/gi;
      const loadSkillHits = text.match(loadSkillProseRe);
      if (loadSkillHits) {
        counts.promptSurfaceViolations += loadSkillHits.length;
        issues.push(`${rel}: contains prose skill loading phrase (${loadSkillHits.join(', ')}) instead of Line-1 @mentions`);
      }
      const webContext7Re = /\b(?:context7|resolve-library-id|query-docs)\b/gi;
      const webContext7Hits = text.match(webContext7Re);
      if (webContext7Hits) {
        counts.webContext7Violations += webContext7Hits.length;
        issues.push(`${rel}: invokes or references Context7 MCP in a Gemini Web prompt (${webContext7Hits.join(', ')})`);
      }
      blocks.forEach((block, idx) => {
        checkPromptBlockErgonomics(block, idx);
        const blockLines = block.split('\n');
        const firstLine = (blockLines[0] || '').trim();
        if (!WEB_MENTION_LINE_RE.test(firstLine)) {
          counts.promptSurfaceViolations += 1;
          issues.push(`${rel}: code block #${idx + 1} Line 1 must contain only valid @mentions (got: "${firstLine}")`);
        }
        for (let i = 1; i < blockLines.length; i += 1) {
          const midBodyAtHits = blockLines[i].match(WEB_MIDBODY_AT_RE);
          if (midBodyAtHits) {
            counts.midBodyAtChipErrors += midBodyAtHits.length;
            issues.push(
              `${rel}: code block #${idx + 1} Line ${i + 1} contains mid-body @ mention chip token(s): ${midBodyAtHits.join(', ')}`
            );
          }
        }
        if (block.trimStart().startsWith('/goal ')) {
          counts.promptSurfaceViolations += 1;
          issues.push(`${rel}: code block #${idx + 1} must stay a Gemini Web prompt and must start with @mentions`);
        }
        if (!block.includes('Verified against:')) {
          counts.promptSurfaceViolations += 1;
          issues.push(`${rel}: code block #${idx + 1} missing "Verified against:" instruction`);
        }
        if (!block.includes('Open your reply with `Verified against:')) {
          counts.promptSurfaceViolations += 1;
          issues.push(`${rel}: code block #${idx + 1} must open replies with "Verified against:"`);
        }
        if (/end with `Verified against:/i.test(block)) {
          counts.promptSurfaceViolations += 1;
          issues.push(`${rel}: code block #${idx + 1} uses trailing "End with Verified against:"`);
        }
        if (!block.includes('Done when:')) {
          counts.promptSurfaceViolations += 1;
          issues.push(`${rel}: code block #${idx + 1} missing "Done when:" exit criterion`);
        }
        if (block.length > T3_GOAL_CHAR_CAP) {
          counts.goalCharCapErrors += 1;
          issues.push(
            `${rel}: code block #${idx + 1} is ${block.length} chars (exceeds cap ${T3_GOAL_CHAR_CAP})`
          );
        }
      });
    }

    // Relative Markdown link check (outside fenced code blocks)
    const stripped = stripFences(text);
    const localAnchors = collectHeadings(text);
    const linkRe = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let lm;
    while ((lm = linkRe.exec(stripped)) !== null) {
      const rawTarget = lm[1];
      if (/^(?:https?:|mailto:|tel:|data:)/i.test(rawTarget)) continue;
      if (rawTarget.startsWith('#')) {
        const targetAnchor = rawTarget.slice(1);
        if (!localAnchors.has(targetAnchor)) {
          counts.brokenLinks += 1;
          issues.push(`${rel}: broken local anchor link #${targetAnchor}`);
        }
        continue;
      }
      const [filePart, anchorPart] = rawTarget.split('#');
      const resolved = path.resolve(path.dirname(filePath), decodeURIComponent(filePart));
      if (!fs.existsSync(resolved)) {
        counts.brokenLinks += 1;
        issues.push(`${rel}: broken relative link (${rawTarget})`);
        continue;
      }
      if (anchorPart && resolved.endsWith('.md')) {
        const targetAnchors = collectHeadings(fs.readFileSync(resolved, 'utf8'));
        if (!targetAnchors.has(anchorPart)) {
          counts.brokenLinks += 1;
          issues.push(`${rel}: broken target anchor (${rawTarget})`);
        }
      }
    }
  }

  for (const expectedKey of Object.keys(PARAMETERIZED_LINE2)) {
    if (!seenParameterizedBlocks.has(expectedKey)) {
      counts.bodyPlaceholderErrors += 1;
      issues.push(`${expectedKey}: expected parameterized prompt block was not found`);
    }
  }

  return { counts, issues };
}

function main() {
  const { webCount, t3Count } = compilePrompts();
  const { counts, issues } = auditRepository();
  const totalPrompts = webCount + t3Count;

  console.log(
    `Compiled ${totalPrompts} prompts (${webCount} web, ${t3Count} t3) -> prompts/INDEX.md, prompts/ALL-WEB-PROMPTS.md, prompts/ALL-T3-GOALS.md`
  );
  console.log(`Audited ${counts.mdFiles} markdown files + scripts/build-and-check.mjs:`);
  console.log(`  banned-vendor-hits:     ${counts.tinyBrand}`);
  console.log(`  magic-id-hits:          ${counts.magicIds}`);
  console.log(`  negative-phrase-hits:   ${counts.negativePhrases}`);
  console.log(`  excess-never-hits:      ${counts.excessNever}`);
  console.log(`  leak-hits:              ${counts.leaks}`);
  console.log(`  broken-links:           ${counts.brokenLinks}`);
  console.log(`  crlf-files:             ${counts.crlf}`);
  console.log(`  bom-files:              ${counts.bom}`);
  console.log(`  missing-eof-newline:    ${counts.missingTrailingNewline}`);
  console.log(`  trailing-whitespace:    ${counts.trailingWhitespace}`);
  console.log(`  mojibake-hits:          ${counts.mojibake}`);
  console.log(`  skill-line-cap-errors:  ${counts.lineCapViolations}`);
  console.log(`  script-ascii-errors:    ${counts.scriptAsciiViolations}`);
  console.log(`  prompt-plane-errors:    ${counts.promptSurfaceViolations}`);
  console.log(`  web-context7-errors:    ${counts.webContext7Violations}`);
  console.log(`  standalone-skill-errs:  ${counts.standaloneSkillViolations}`);
  console.log(`  retired-mixed-sheet:    ${counts.retiredMixedSheetHits}`);
  console.log(`  angle-tag-errors:       ${counts.angleTagErrors}`);
  console.log(`  body-placeholder-errors:${' '}${counts.bodyPlaceholderErrors}`);
  console.log(`  mid-body-at-chip-errors:${' '}${counts.midBodyAtChipErrors}`);
  console.log(`  inline-example-errors:  ${counts.inlineExampleErrors}`);
  console.log(`  goal-char-cap-errors:   ${counts.goalCharCapErrors}`);
  console.log(`  ws-equals-hits:         ${counts.wsEqualsHits}`);
  console.log(`  bad-opencode-install:   ${counts.badOpencodeInstallHits}`);
  console.log(`  saved-info-angle-tag-hits:${' '}${counts.savedInfoAngleTagHits}`);
  console.log(`  saved-info-over-cap:    ${counts.savedInfoOverCap}`);
  console.log(`  version-tag-hits:       ${counts.versionTags}`);

  if (issues.length > 0) {
    console.error('\nFAILED checks:');
    for (const issue of issues) {
      console.error(`  - ${issue}`);
    }
    process.exit(1);
  }

  console.log('\nPASS: 0 findings across all checks.');
}

main();
