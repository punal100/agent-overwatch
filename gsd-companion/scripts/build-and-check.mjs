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
  'e2e-probe-triage',
  'req-reconstruct',
  'codebase-fitment-audit',
];

const T3_PROMPT_ORDER = [
  'goal-auto',
  'goal-semi',
  'goal-ask-first',
  'goal-plan',
  'goal-research-exp',
  'goal-workstream-split',
  'drift-close',
  'goal-e2e-triage',
  'goal-fitment-audit',
];

const T3_GOAL_CHAR_CAP = 3600;
const LOCAL_SKILL_GOAL_CHAR_CAP = 3500;
const LOCAL_SKILL_GOAL_MIN_BLOCKS = 8;
const CHECKLIST_MAX_BYTES = 6144;
const SAVED_INFO_REL = 'skills/INSTRUCTIONS-FOR-GEMINI.md';
const SAVED_INFO_ENTRY_CHAR_CAP = 650;
const SAVED_INFO_TOTAL_CHAR_CAP = 1800;

const FILE_LINE_CAPS = {
  'skills/gsd-t3-cockpit/SKILL.md': 90,
  'skills/gsd-t3-cockpit/references/gsd-routing-and-gates.md': 120,
  'skills/drive-research-sync/SKILL.md': 90,
  'skills/drive-research-sync/references/rclone-sync-protocol.md': 120,
  'skills/visual-ui-audit/SKILL.md': 85,
  'skills/visual-ui-audit/references/e2e-and-media-protocol.md': 120,
  'templates/AGENTS.md': 60,
  'local-skill/gsd-local-orchestrator/SKILL.md': 90,
  'local-skill/gsd-e2e-human-verifier/SKILL.md': 90,
  'local-skill/gsd-e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md': 120,
};

const REQUIRED_TEMPLATE_FILES = [
  'templates/AGENTS.md',
  'templates/checklist.md',
  'templates/models.json',
  'templates/planning-config.json',
  'templates/profiles/web-ui-e2e.md',
  'templates/profiles/remote-compute-fleet.md',
  'templates/profiles/repo-gates-and-docs.md',
  'templates/testing-and-verification/README.md',
  'templates/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md',
  'templates/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md',
  'templates/testing-and-verification/operator-word-verification-methods.md',
  'local-skill/gsd-local-orchestrator/SKILL.md',
  'local-skill/gsd-local-orchestrator/references/goal-templates.md',
  'local-skill/gsd-e2e-human-verifier/SKILL.md',
  'local-skill/gsd-e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md',
];

const PARAMETERIZED_LINE2 = {
  'prompts/web/takeover.md#1': 'Project: [PROJECT_NAME]',
  'prompts/web/discuss-ro.md#1':
    'Topic / Scope: [TOPIC_OR_PHASE] | Mode: [single-turn or multi-turn]',
  'prompts/web/approve-exec.md#1':
    'Note (optional): [SCOPE_OR_LEAVE_BLANK]',
  'prompts/web/dispatch-goal.md#1':
    'Prompt: [goal-auto | goal-semi | goal-ask-first | goal-plan | goal-research-exp | goal-workstream-split | goal-e2e-triage | goal-fitment-audit | drift-close] | Workstream: [WS_OR_PHASE] | Scope: [ONE_LINE_GOAL]',
  'prompts/web/unattended-launch.md#1':
    'Window: [HOURS_OR_SCOPE] | Workstreams: [WS_LIST_OR_ALL]',
  'prompts/web/experiment-launch.md#1':
    'Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]',
  'prompts/web/workstream-split.md#1':
    'Phases / Scope: [PHASE_RANGE_OR_ALL]',
  'prompts/web/gsd-upgrade.md#1':
    'Mode: [runtime-upgrade | project-upgrade | both] | Scope: [ALL_OR_WORKSTREAM]',
  'prompts/web/thread-cleanup.md#1':
    'Scope: [ALL_SETTLED_OR_FILTER]',
  'prompts/web/test-cache-audit.md#1':
    'Scope: [CACHE_AND_TESTS_OR_SUBDIR]',
  'prompts/web/fresh-pc-readiness.md#1':
    'Target: [OS_OR_LAUNCHER]',
  'prompts/web/code-cleanup.md#1':
    'Scope: [SUBDIR_OR_FULL_REPO]',
  'prompts/web/web-research.md#1':
    'Question: [RESEARCH_QUESTION] | Mode: [single-turn or multi-turn]',
  'prompts/web/drive-sync.md#1':
    'Scope: [DOCS_RESEARCH_REQUIREMENTS_OR_ALL]',
  'prompts/web/visual-audit.md#1':
    'Target: [SCREENS_OR_URL_OR_RUN_ID]',
  'prompts/web/e2e-probe-triage.md#1':
    'Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | RunId: [RUN_ID_OR_AUTO]',
  'prompts/web/req-reconstruct.md#1':
    'Scope: [ALL_SHARDS_OR_WORKSTREAM]',
  'prompts/web/codebase-fitment-audit.md#1':
    'Scope: [FULL_REPO_OR_SUBSYSTEM]',
  'prompts/t3/goal-ask-first.md#1':
    'Goal: [FEATURE_OR_FIX_SCOPE] | Workstream: [WS_OR_MAIN]',
  'prompts/t3/goal-plan.md#1':
    'Phase / Scope: [PHASE_OR_SCOPE] | Workstream: [WS_OR_MAIN]',
  'prompts/t3/goal-research-exp.md#1':
    'Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]',
  'prompts/t3/goal-workstream-split.md#1':
    'Phases: [PHASE_RANGE_OR_ALL] | TargetWorkstreams: [WS_LIST_OR_AUTO]',
  'prompts/t3/goal-e2e-triage.md#1':
    'Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | MediaDir: [E2E_MEDIA_RUN_DIR]',
  'prompts/t3/goal-fitment-audit.md#1':
    'Scope: [FULL_REPO_OR_SUBSYSTEM] | Workstream: [WS_OR_MAIN]',
};

const REQUIRED_GSD_LIFECYCLE_TOKENS = [
  '/gsd-spec-phase',
  '/gsd-discuss-phase',
  '/gsd-plan-phase',
  '/gsd-execute-phase',
  '/gsd-verify-work',
  '/gsd-quick --discuss',
  '/gsd-fast',
  '/gsd-debug --diagnose',
  '/gsd-forensics',
  '/gsd-code-review',
  '/gsd-ui-review',
  '/gsd-audit-fix',
  '/gsd-ship',
  'deep_verify',
  'deep_verify_all_phases',
  'live_dom_uat',
  'ui_interaction_capture',
];

const REQUIRED_E2E_TAXONOMY_CODES = [
  'UNWIRED_PROD_PATH',
  'HIDDEN_FEATURE',
  'BROKEN_INTERACTION',
  'USABILITY_CLARITY_DEFECT',
  'LAYOUT_ROLE_LEAK',
  'E2E_BLIND_SPOT',
  'ENV_HARNESS_ISSUE',
  'EXTERNAL_HARDWARE_GATE',
];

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

function isCoreGenericSurface(rel) {
  if (rel.startsWith('templates/profiles/')) return false;
  if (rel.startsWith('skills/') && rel.endsWith('.md')) return true;
  if (rel.startsWith('prompts/') && rel.endsWith('.md')) return true;
  if (rel.startsWith('local-skill/') && rel.endsWith('.md')) return true;
  if (rel.startsWith('templates/testing-and-verification/') && rel.endsWith('.md')) return true;
  return (
    rel === 'templates/AGENTS.md' ||
    rel === 'templates/checklist.md' ||
    rel === 'templates/models.json' ||
    rel === 'templates/planning-config.json' ||
    rel === 'DO-AND-DONT.md' ||
    rel === 'README.md' ||
    rel === 'docs/gdrive-project-schema.md'
  );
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
    `- [\`../skills/README.md\`](../skills/README.md) ${EM_DASH} The 3 lean companion skills and 1-hop references.`,
    `- [\`../local-skill/gsd-local-orchestrator/SKILL.md\`](../local-skill/gsd-local-orchestrator/SKILL.md) ${EM_DASH} Local-session orchestrator skill and co-located \`/goal\` templates.`,
    `- [\`../local-skill/gsd-e2e-human-verifier/SKILL.md\`](../local-skill/gsd-e2e-human-verifier/SKILL.md) ${EM_DASH} Local-session iterative human-like E2E and micro-UX nitpick verifier skill.`,
    `- [\`../templates/testing-and-verification/README.md\`](../templates/testing-and-verification/README.md) ${EM_DASH} Drop-in project testing, E2E triage, micro-UX nitpick, and verification hub.`,
    `- [\`../README.md\`](../README.md) ${EM_DASH} Repository overview.`,
    '',
  ];

  const webBlockCount = webPrompts.reduce((sum, p) => sum + extractFencedBlocks(p.body).length, 0);
  const webParamCount = Object.keys(PARAMETERIZED_LINE2).filter((k) => k.startsWith('prompts/web/')).length;
  const allWebLines = [
    '<!-- Generated deterministically by scripts/build-and-check.mjs -->',
    '# All Gemini Web Supervisor Prompts',
    '',
    `Web-chat-only copy-paste sheet (${webPrompts.length} prompts, ${webBlockCount} fenced blocks) compiled from [\`INDEX.md\`](INDEX.md). Paste these into Gemini Web chat only (pure 1-click for \`status-steer\`, \`truth-ro\`, \`debrief\`, \`fleet-rotate\`, and \`takeover\` Prompt B; edit Line 2 only for the remaining ${webParamCount} blocks); for T3 Code \`/goal\` threads, open [\`ALL-T3-GOALS.md\`](ALL-T3-GOALS.md).`,
    '',
    'Keep secrets, API keys, tokens, `.env` values, private keys, and credential-bearing URLs redacted and excluded from output and commits.',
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
    `T3 Code \`/goal\`-only copy-paste sheet (${t3Prompts.length} prompts) compiled from [\`INDEX.md\`](INDEX.md). Every prompt starts at column 0 with \`/goal \` for direct paste into an OpenCode or Antigravity thread (pure 1-click for \`goal-auto\`, \`goal-semi\`, and \`drift-close\`; edit Line 2 only for \`goal-ask-first\`, \`goal-plan\`, \`goal-research-exp\`, \`goal-workstream-split\`, \`goal-e2e-triage\`, and \`goal-fitment-audit\`). For Gemini Web chat prompts, open [\`ALL-WEB-PROMPTS.md\`](ALL-WEB-PROMPTS.md).`,
    '',
    'Keep secrets, API keys, tokens, `.env` values, private keys, and credential-bearing URLs redacted and excluded from output and commits.',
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
  const skipDiscussKey = ['skip', '_', 'discuss'].join('');
  const legacyWebSkillsPath = ['web', '-', 'skills', '/'].join('');
  const legacyWebSkillsPathEsc = ['web', '-', 'skills', '\\/'].join('');

  const hardcodedEnvRes = [
    { label: 'accel-probe', re: new RegExp(['nvid', 'ia', '-', 'smi'].join(''), 'gi') },
    { label: 'accel-lock', re: new RegExp(['\\*', 'gp', 'u', '\\*', '\\.', 'lock'].join(''), 'gi') },
    { label: 'accel-sm', re: new RegExp(['<', '\\s*5%', '\\s*', 'S', 'M'].join(''), 'gi') },
    { label: 'accel-word', re: new RegExp(['\\b', 'G', 'P', 'U', '\\b'].join(''), 'gi') },
    { label: 'host-word', re: new RegExp(['\\b', 'V', 'M', 's?', '\\b'].join(''), 'gi') },
    { label: 'remote-shell', re: new RegExp(['\\b', 's', 's', 'h', '\\b'].join(''), 'gi') },
    { label: 'browser-fw', re: new RegExp(['\\b', 'Play', 'wright', '\\b'].join(''), 'gi') },
    { label: 'css-fw', re: new RegExp(['\\b', 'Tail', 'wind', '\\b'].join(''), 'gi') },
    { label: 'ui-lib', re: new RegExp(['\\b', 'shad', 'cn', '\\b'].join(''), 'gi') },
    { label: 'ui-skill-1', re: new RegExp(['ui', '-', 'ux', '-', 'pro', '-', 'max'].join(''), 'gi') },
    { label: 'ui-skill-2', re: new RegExp(['front', 'end', '-', 'design'].join(''), 'gi') },
    { label: 'ui-skill-3', re: new RegExp(['web', 'app', '-', 'testing'].join(''), 'gi') },
    { label: 'lang-py', re: new RegExp(['\\b', 'Py', 'thon', '\\b'].join(''), 'gi') },
    { label: 'test-py', re: new RegExp(['\\b', 'py', 'test', '\\b'].join(''), 'gi') },
  ];

  return {
    tinyBrandRe: new RegExp(tinyBrand, 'gi'),
    wsEqualsRe: new RegExp(wsEqualsFlag, 'g'),
    badOpencodeInstallRe: new RegExp(badOpencodeInstall, 'gi'),
    skipDiscussTrueRe: new RegExp(`["']?${skipDiscussKey}["']?\\s*:\\s*true`, 'gi'),
    legacyWebSkillsPath,
    legacyWebSkillsPathEsc,
    legacyWebSkillsPathRe: new RegExp(legacyWebSkillsPathEsc, 'gi'),
    hardcodedEnvRes,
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
  const jsonFiles = allFiles.filter((f) => f.endsWith('.json'));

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
    antiParrotSavedInfoErrors: 0,
    skipDiscussTrueHits: 0,
    hardcodedEnvHits: 0,
    legacyWebSkillsPathHits: 0,
    starterTemplateSchemaErrors: 0,
    localSkillGoalErrors: 0,
    gsdLifecycleCoverageErrors: 0,
    antiLivelockMediaErrors: 0,
    authenticE2eStandardErrors: 0,
    fitmentAuditCoverageErrors: 0,
    sessionCapGovernanceErrors: 0,
    dropinE2eNitpickKitErrors: 0,
  };
  const issues = [];
  const seenParameterizedBlocks = new Set();
  const lifecycleCorpusParts = [];

  // Enforce presence of required starter templates and local skill files
  for (const relTemplate of REQUIRED_TEMPLATE_FILES) {
    if (!fs.existsSync(path.join(REPO_ROOT, relTemplate))) {
      counts.lineCapViolations += 1;
      issues.push(`${relTemplate}: required starter template or skill file is missing`);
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

  // Audit JSON files for encoding, disallowed discussion bypass (#29), hardcoded env (#30), leaks, and lifecycle corpus (#34)
  for (const filePath of jsonFiles) {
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
    const skipHits = text.match(matchers.skipDiscussTrueRe);
    if (skipHits) {
      counts.skipDiscussTrueHits += skipHits.length;
      issues.push(`${rel}: disallowed discussion bypass enabled (${skipHits.length} hit(s))`);
    }
    if (isCoreGenericSurface(rel)) {
      for (const { label, re } of matchers.hardcodedEnvRes) {
        const m = text.match(re);
        if (m) {
          counts.hardcodedEnvHits += m.length;
          issues.push(`${rel}: hardcoded environment/stack token [${label}] (${m.length} hit(s))`);
        }
      }
    }
    for (const { label, re } of matchers.leakRes) {
      const m = text.match(re);
      if (m) {
        counts.leaks += m.length;
        issues.push(`${rel}: leak pattern [${label}] (${m.length} hit(s))`);
      }
    }
    if (
      rel.startsWith('skills/') ||
      rel.startsWith('templates/') ||
      rel.startsWith('prompts/') ||
      rel.startsWith('local-skill/')
    ) {
      lifecycleCorpusParts.push(text);
    }
  }

  // Check #32: Starter template schema and size validation
  const checklistPath = path.join(REPO_ROOT, 'templates', 'checklist.md');
  if (!fs.existsSync(checklistPath)) {
    counts.starterTemplateSchemaErrors += 1;
    issues.push('templates/checklist.md: missing starter checklist template');
  } else {
    const checklistBytes = fs.statSync(checklistPath).size;
    if (checklistBytes > CHECKLIST_MAX_BYTES) {
      counts.starterTemplateSchemaErrors += 1;
      issues.push(
        `templates/checklist.md: ${checklistBytes} bytes exceeds cap ${CHECKLIST_MAX_BYTES}`
      );
    }
  }

  const modelsJsonPath = path.join(REPO_ROOT, 'templates', 'models.json');
  if (!fs.existsSync(modelsJsonPath)) {
    counts.starterTemplateSchemaErrors += 1;
    issues.push('templates/models.json: missing starter models template');
  } else {
    const modelsRaw = fs.readFileSync(modelsJsonPath, 'utf8');
    let modelsParsed = null;
    try {
      modelsParsed = JSON.parse(modelsRaw);
    } catch (err) {
      counts.starterTemplateSchemaErrors += 1;
      issues.push(`templates/models.json: invalid JSON (${err.message})`);
    }
    if (modelsParsed) {
      if (modelsParsed.bulkVariantPolicy !== 'max') {
        counts.starterTemplateSchemaErrors += 1;
        issues.push('templates/models.json: bulkVariantPolicy must equal "max"');
      }
      const sessionCaps = modelsParsed.sessionCaps;
      if (!sessionCaps || typeof sessionCaps !== 'object') {
        counts.starterTemplateSchemaErrors += 1;
        issues.push('templates/models.json: missing "sessionCaps" object');
      } else {
        if (sessionCaps.maxActiveFrontierSessions !== 1) {
          counts.starterTemplateSchemaErrors += 1;
          issues.push(
            `templates/models.json: sessionCaps.maxActiveFrontierSessions must equal 1 (got ${JSON.stringify(sessionCaps.maxActiveFrontierSessions)})`
          );
        }
        if (
          !Array.isArray(sessionCaps.frontierReservedFor) ||
          sessionCaps.frontierReservedFor.length < 2
        ) {
          counts.starterTemplateSchemaErrors += 1;
          issues.push(
            'templates/models.json: sessionCaps.frontierReservedFor must be an array with >= 2 entries'
          );
        }
        if (sessionCaps.defaultImplementationTier !== 'bulk') {
          counts.starterTemplateSchemaErrors += 1;
          issues.push(
            `templates/models.json: sessionCaps.defaultImplementationTier must equal "bulk" (got ${JSON.stringify(sessionCaps.defaultImplementationTier)})`
          );
        }
        if (sessionCaps.bulkVariant !== 'max') {
          counts.starterTemplateSchemaErrors += 1;
          issues.push(
            `templates/models.json: sessionCaps.bulkVariant must equal "max" (got ${JSON.stringify(sessionCaps.bulkVariant)})`
          );
        }
      }
      for (const { label, re } of matchers.leakRes) {
        const m = modelsRaw.match(re);
        if (m) {
          counts.starterTemplateSchemaErrors += m.length;
          issues.push(`templates/models.json: private/personal leak [${label}] (${m.length} hit(s))`);
        }
      }
      if (!modelsParsed.models || typeof modelsParsed.models !== 'object') {
        counts.starterTemplateSchemaErrors += 1;
        issues.push('templates/models.json: missing "models" map');
      } else {
        for (const [role, spec] of Object.entries(modelsParsed.models)) {
          const sel = spec && typeof spec === 'object' ? spec.modelSelection : '';
          if (sel !== '<PROVIDER>/<MODEL>') {
            counts.starterTemplateSchemaErrors += 1;
            issues.push(
              `templates/models.json: models.${role}.modelSelection must remain generic placeholder "<PROVIDER>/<MODEL>"`
            );
          }
        }
      }
    }
  }

  const planningCfgPath = path.join(REPO_ROOT, 'templates', 'planning-config.json');
  if (!fs.existsSync(planningCfgPath)) {
    counts.starterTemplateSchemaErrors += 1;
    issues.push('templates/planning-config.json: missing starter planning config template');
  } else {
    const planningRaw = fs.readFileSync(planningCfgPath, 'utf8');
    let planningParsed = null;
    try {
      planningParsed = JSON.parse(planningRaw);
    } catch (err) {
      counts.starterTemplateSchemaErrors += 1;
      issues.push(`templates/planning-config.json: invalid JSON (${err.message})`);
    }
    if (planningParsed) {
      if (!planningParsed.claude_md_assembly || planningParsed.claude_md_assembly.mode !== 'link') {
        counts.starterTemplateSchemaErrors += 1;
        issues.push('templates/planning-config.json: claude_md_assembly.mode must equal "link"');
      }
      const wf = planningParsed.workflow;
      if (!wf || typeof wf !== 'object') {
        counts.starterTemplateSchemaErrors += 1;
        issues.push('templates/planning-config.json: missing "workflow" object');
      } else {
        const skipKey = ['skip', '_', 'discuss'].join('');
        const expectedWf = {
          [skipKey]: false,
          deep_verify: true,
          deep_verify_all_phases: true,
          live_dom_uat: true,
          ui_interaction_capture: true,
          research: true,
          plan_check: true,
          verifier: true,
          nyquist_validation: true,
        };
        for (const [key, expectedVal] of Object.entries(expectedWf)) {
          if (wf[key] !== expectedVal) {
            counts.starterTemplateSchemaErrors += 1;
            issues.push(
              `templates/planning-config.json: workflow.${key} must equal ${JSON.stringify(expectedVal)} (got ${JSON.stringify(wf[key])})`
            );
          }
        }
      }
    }
  }

  // Check #28 presence guard if Saved Info file is missing
  if (!fs.existsSync(path.join(REPO_ROOT, SAVED_INFO_REL))) {
    counts.antiParrotSavedInfoErrors += 1;
    issues.push(`${SAVED_INFO_REL}: missing Gemini Saved Info file`);
  }

  // Check #33: local-skill/gsd-local-orchestrator/references/goal-templates.md validation
  const localGoalTemplatesRel = 'local-skill/gsd-local-orchestrator/references/goal-templates.md';
  const localGoalTemplatesPath = path.join(REPO_ROOT, localGoalTemplatesRel);
  if (!fs.existsSync(localGoalTemplatesPath)) {
    counts.localSkillGoalErrors += 1;
    issues.push(`${localGoalTemplatesRel}: missing co-located /goal templates file`);
  } else {
    const gtText = fs.readFileSync(localGoalTemplatesPath, 'utf8').replace(/\r\n/g, '\n');
    const gtBlocks = extractFencedBlocks(gtText);
    if (gtBlocks.length < LOCAL_SKILL_GOAL_MIN_BLOCKS) {
      counts.localSkillGoalErrors += 1;
      issues.push(
        `${localGoalTemplatesRel}: expected >= ${LOCAL_SKILL_GOAL_MIN_BLOCKS} fenced /goal blocks, found ${gtBlocks.length}`
      );
    }
    gtBlocks.forEach((block, idx) => {
      const blockNum = idx + 1;
      if (!block.startsWith('/goal ')) {
        counts.localSkillGoalErrors += 1;
        issues.push(`${localGoalTemplatesRel}: block #${blockNum} must start at column 0 with "/goal "`);
      }
      if (!block.includes('Done when:')) {
        counts.localSkillGoalErrors += 1;
        issues.push(`${localGoalTemplatesRel}: block #${blockNum} missing "Done when:" exit criterion`);
      }
      if (block.length > LOCAL_SKILL_GOAL_CHAR_CAP) {
        counts.localSkillGoalErrors += 1;
        issues.push(
          `${localGoalTemplatesRel}: block #${blockNum} is ${block.length} chars (exceeds cap ${LOCAL_SKILL_GOAL_CHAR_CAP})`
        );
      }
      const angleHits = block.match(ANGLE_TAG_RE);
      if (angleHits) {
        counts.localSkillGoalErrors += angleHits.length;
        issues.push(
          `${localGoalTemplatesRel}: block #${blockNum} contains angle-bracket tag(s): ${angleHits.join(', ')}`
        );
      }
      const inlineHits = block.match(INLINE_EXAMPLE_RE);
      if (inlineHits) {
        counts.localSkillGoalErrors += inlineHits.length;
        issues.push(
          `${localGoalTemplatesRel}: block #${blockNum} contains inline example(s): ${inlineHits.join(', ')}`
        );
      }
      const bLines = block.split('\n');
      const l1Placeholders = (bLines[0] || '').match(BRACKET_PLACEHOLDER_RE);
      if (l1Placeholders) {
        counts.localSkillGoalErrors += l1Placeholders.length;
        issues.push(
          `${localGoalTemplatesRel}: block #${blockNum} Line 1 contains bracket placeholder(s): ${l1Placeholders.join(', ')}`
        );
      }
      for (let i = 2; i < bLines.length; i += 1) {
        const bodyPlaceholders = bLines[i].match(BRACKET_PLACEHOLDER_RE);
        if (bodyPlaceholders) {
          counts.localSkillGoalErrors += bodyPlaceholders.length;
          issues.push(
            `${localGoalTemplatesRel}: block #${blockNum} Line ${i + 1} contains body placeholder(s): ${bodyPlaceholders.join(', ')}`
          );
        }
      }
    });
  }

  for (const filePath of mdFiles) {
    const rel = toPosix(path.relative(REPO_ROOT, filePath));
    const buf = fs.readFileSync(filePath);

    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      counts.bom += 1;
      issues.push(`${rel}: UTF-8 BOM detected`);
    }

    const text = buf.toString('utf8');

    if (
      rel.startsWith('skills/') ||
      rel.startsWith('templates/') ||
      rel.startsWith('prompts/') ||
      rel.startsWith('local-skill/') ||
      rel === 'DO-AND-DONT.md'
    ) {
      lifecycleCorpusParts.push(text);
    }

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

    // Standalone skill upload safety: zero ../ or ../../ relative links inside skills/*/SKILL.md and local-skill/*/SKILL.md
    if ((rel.startsWith('skills/') || rel.startsWith('local-skill/')) && rel.endsWith('/SKILL.md')) {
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

    // Check #29: zero disallowed discussion bypass across all markdown files
    const skipDiscussMatches = text.match(matchers.skipDiscussTrueRe);
    if (skipDiscussMatches) {
      counts.skipDiscussTrueHits += skipDiscussMatches.length;
      issues.push(`${rel}: disallowed discussion bypass enabled (${skipDiscussMatches.length} hit(s))`);
    }

    // Check #30: zero hardcoded hardware/stack tokens on core generic surfaces
    if (isCoreGenericSurface(rel)) {
      for (const { label, re } of matchers.hardcodedEnvRes) {
        const m = text.match(re);
        if (m) {
          counts.hardcodedEnvHits += m.length;
          issues.push(`${rel}: hardcoded environment/stack token [${label}] (${m.length} hit(s))`);
        }
      }
    }

    // Check #31: zero legacy web skills directory path references
    const legacyWebSkillsMatches = text.match(matchers.legacyWebSkillsPathRe);
    if (legacyWebSkillsMatches) {
      counts.legacyWebSkillsPathHits += legacyWebSkillsMatches.length;
      issues.push(`${rel}: legacy skills directory path (${legacyWebSkillsMatches.length} hit(s)); use "skills/"`);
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
        counts.antiParrotSavedInfoErrors += 1;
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

      // Check #28: Anti-parroting, reality-check, countering, web search, gaps, Verified against:, and zero Web .planning/ authoring
      const savedCombined = blocks.join('\n');
      const savedChecks = [
        { label: 'anti-parroting (/parrot/i)', ok: /parrot/i.test(savedCombined) },
        { label: 'reality verification (/reality|live files/i)', ok: /reality|live files/i.test(savedCombined) },
        { label: 'countering (/counter/i)', ok: /counter/i.test(savedCombined) },
        { label: 'web search (/web search/i)', ok: /web search/i.test(savedCombined) },
        { label: 'gaps-first (/gaps/i)', ok: /gaps/i.test(savedCombined) },
        { label: 'Verified against: header', ok: savedCombined.includes('Verified against:') },
        {
          label: 'zero direct Web .planning/ authoring (/.planning\\//i + /dispatch|native gsd/i)',
          ok: /\.planning\//i.test(savedCombined) && /dispatch|native gsd/i.test(savedCombined),
        },
      ];
      for (const item of savedChecks) {
        if (!item.ok) {
          counts.antiParrotSavedInfoErrors += 1;
          issues.push(`${rel}: Saved Info missing required invariant: ${item.label}`);
        }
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
      const webLeakRe = new RegExp(
        `@(?:LocalPC|T3 Code|gsd-t3-cockpit|drive-research-sync|visual-ui-audit)\\b|\\b(?:gsd-t3-cockpit|drive-research-sync|visual-ui-audit|run_command|write_file|Gemini Web)\\b|${matchers.legacyWebSkillsPathEsc}|(?:^|[\\s(\`'"])skills\\/`,
        'g'
      );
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
      if (text.includes(matchers.legacyWebSkillsPath) || /(?:^|[\s(`'"])skills\//.test(text)) {
        counts.promptSurfaceViolations += 1;
        issues.push(`${rel}: contains repo skills path instead of @skill mention`);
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

  // Check #34: Full native @opengsd/gsd-core lifecycle & probing coverage
  const lifecycleCorpus = lifecycleCorpusParts.join('\n');
  for (const token of REQUIRED_GSD_LIFECYCLE_TOKENS) {
    if (!lifecycleCorpus.includes(token)) {
      counts.gsdLifecycleCoverageErrors += 1;
      issues.push(`gsd-lifecycle-coverage: missing required @opengsd/gsd-core token "${token}"`);
    }
  }

  // Check #35: Anti-livelock, E2E media, 8-code taxonomy & bounded Drive retry invariants
  const visualSkillRel = 'skills/visual-ui-audit/SKILL.md';
  const visualRefRel = 'skills/visual-ui-audit/references/e2e-and-media-protocol.md';
  const e2ePromptRel = 'prompts/web/e2e-probe-triage.md';
  const driveSkillRel = 'skills/drive-research-sync/SKILL.md';
  const readOptional = (rel) => {
    const full = path.join(REPO_ROOT, rel);
    return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
  };
  const visualSkillText = readOptional(visualSkillRel);
  const visualRefText = readOptional(visualRefRel);
  const e2ePromptText = readOptional(e2ePromptRel);
  const driveSkillText = readOptional(driveSkillRel);

  for (const [rel, content] of [
    [visualSkillRel, visualSkillText],
    [visualRefRel, visualRefText],
    [e2ePromptRel, e2ePromptText],
    [driveSkillRel, driveSkillText],
  ]) {
    if (content === null) {
      counts.antiLivelockMediaErrors += 1;
      issues.push(`${rel}: required anti-livelock/media/sync surface is missing`);
    }
  }

  if (visualSkillText !== null) {
    if (!/max[^\n]*2/i.test(visualSkillText)) {
      counts.antiLivelockMediaErrors += 1;
      issues.push(`${visualSkillRel}: missing max-2 visual-critic cap`);
    }
    for (const token of ['0 P0 / 0 P1', 'Primary', 'Zero-Hidden-Feature', '.cache/e2e-media/']) {
      if (!visualSkillText.includes(token)) {
        counts.antiLivelockMediaErrors += 1;
        issues.push(`${visualSkillRel}: missing required token "${token}"`);
      }
    }
  }

  if (visualRefText !== null) {
    if (!/max[^\n]*2/i.test(visualRefText)) {
      counts.antiLivelockMediaErrors += 1;
      issues.push(`${visualRefRel}: missing max-2 visual-critic cap`);
    }
    for (const token of ['0 P0 / 0 P1', '.cache/e2e-media/', ...REQUIRED_E2E_TAXONOMY_CODES]) {
      if (!visualRefText.includes(token)) {
        counts.antiLivelockMediaErrors += 1;
        issues.push(`${visualRefRel}: missing required token "${token}"`);
      }
    }
  }

  if (e2ePromptText !== null) {
    if (!/max[^\n]*2/i.test(e2ePromptText)) {
      counts.antiLivelockMediaErrors += 1;
      issues.push(`${e2ePromptRel}: missing max-2 visual-critic cap`);
    }
    for (const token of [
      '0 P0 / 0 P1',
      'Primary',
      'Zero-Hidden-Feature',
      '.cache/e2e-media/',
      ...REQUIRED_E2E_TAXONOMY_CODES,
    ]) {
      if (!e2ePromptText.includes(token)) {
        counts.antiLivelockMediaErrors += 1;
        issues.push(`${e2ePromptRel}: missing required token "${token}"`);
      }
    }
  }

  if (driveSkillText !== null) {
    if (!/\b3\b[^\n]*bounded[^\n]*retr/i.test(driveSkillText)) {
      counts.antiLivelockMediaErrors += 1;
      issues.push(`${driveSkillRel}: missing 3 bounded backoff retries invariant`);
    }
  }

  // Check #36: Authentic Human-Like E2E Standard across visual-ui-audit + E2E triage prompts
  const goalE2eRel = 'prompts/t3/goal-e2e-triage.md';
  const goalE2eText = readOptional(goalE2eRel);
  const e2eStandardTargets = [
    [visualSkillRel, visualSkillText, true],
    [visualRefRel, visualRefText, true],
    [e2ePromptRel, e2ePromptText, true],
    [goalE2eRel, goalE2eText, false],
  ];
  const e2eStandardRules = [
    { label: 'visible cursor overlay', re: /visible[^\n]*cursor/i },
    { label: 'click ripple', re: /click[- ]ripple/i },
    { label: 'zero backdoor seeding', re: /backdoor/i },
    { label: 'rendered pixel assertion (naturalWidth > 0)', re: /naturalWidth\s*>\s*0/i },
    { label: '>= 5s continuity assertion', re: />=\s*5s/i },
    { label: 'pairwise E2E coverage', re: /pairwise/i },
    { label: 'combinatorial E2E coverage', re: /combinatorial/i },
    { label: 'cross-surface DOM contradiction probes', re: /contradiction/i },
    { label: 'full user-event portal fidelity', re: /user-event/i },
  ];
  for (const [rel, content, requireBlockingGateExact] of e2eStandardTargets) {
    if (content === null) {
      counts.authenticE2eStandardErrors += 1;
      issues.push(`${rel}: missing required Authentic E2E Standard surface`);
      continue;
    }
    for (const rule of e2eStandardRules) {
      if (!rule.re.test(content)) {
        counts.authenticE2eStandardErrors += 1;
        issues.push(`${rel}: missing Authentic E2E Standard rule [${rule.label}]`);
      }
    }
    const startupGateRe = requireBlockingGateExact
      ? /blocking startup gate/i
      : /blocking startup (?:gate|modal)/i;
    if (!startupGateRe.test(content)) {
      counts.authenticE2eStandardErrors += 1;
      issues.push(`${rel}: missing blocking startup gate/modal governance rule`);
    }
  }

  // Check #37: 5-Archetype Fitment Audit, mandatory testing docs, anti-evasion scratch hygiene,
  // launcher source-mtime staleness & secondary-config CI parity
  const fitmentWebRel = 'prompts/web/codebase-fitment-audit.md';
  const fitmentT3Rel = 'prompts/t3/goal-fitment-audit.md';
  const templateAgentsRel = 'templates/AGENTS.md';
  const testCacheAuditRel = 'prompts/web/test-cache-audit.md';
  const freshPcRel = 'prompts/web/fresh-pc-readiness.md';
  const doAndDontRel = 'DO-AND-DONT.md';

  const fitmentWebText = readOptional(fitmentWebRel);
  const fitmentT3Text = readOptional(fitmentT3Rel);
  const templateAgentsText = readOptional(templateAgentsRel);
  const testCacheAuditText = readOptional(testCacheAuditRel);
  const freshPcText = readOptional(freshPcRel);
  const doAndDontText = readOptional(doAndDontRel);

  const fitmentFiles = [
    [fitmentWebRel, fitmentWebText],
    [fitmentT3Rel, fitmentT3Text],
    [templateAgentsRel, templateAgentsText],
    [testCacheAuditRel, testCacheAuditText],
    [freshPcRel, freshPcText],
    [doAndDontRel, doAndDontText],
  ];
  for (const [rel, content] of fitmentFiles) {
    if (content === null) {
      counts.fitmentAuditCoverageErrors += 1;
      issues.push(`${rel}: missing required fitment/hygiene/parity surface`);
    }
  }

  const fitmentArchetypeRules = [
    { label: 'Unit-Test-Only Islands', re: /Unit-Test-Only Islands/i },
    { label: 'Split-Brain Store', re: /Split-Brain Store/i },
    { label: 'Manual-CRUD Stubs', re: /Manual-CRUD Stubs/i },
    { label: 'Cross-Layer Contract', re: /Cross-Layer Contract/i },
    { label: 'Orphaned Legacy', re: /Orphaned(?:\s+Unauthenticated)?\s+Legacy/i },
  ];
  for (const [rel, content] of [
    [fitmentWebRel, fitmentWebText],
    [fitmentT3Rel, fitmentT3Text],
    [templateAgentsRel, templateAgentsText],
    [doAndDontRel, doAndDontText],
  ]) {
    if (content === null) continue;
    for (const rule of fitmentArchetypeRules) {
      if (!rule.re.test(content)) {
        counts.fitmentAuditCoverageErrors += 1;
        issues.push(`${rel}: missing fitment archetype [${rule.label}]`);
      }
    }
  }

  for (const [rel, content] of [
    [fitmentWebRel, fitmentWebText],
    [fitmentT3Rel, fitmentT3Text],
    [templateAgentsRel, templateAgentsText],
    [freshPcRel, freshPcText],
    [doAndDontRel, doAndDontText],
  ]) {
    if (content === null) continue;
    if (!content.includes('docs/how-to/testing-and-verification/')) {
      counts.fitmentAuditCoverageErrors += 1;
      issues.push(`${rel}: missing mandatory "docs/how-to/testing-and-verification/" standard`);
    }
    if (!/mtime|timestamp/i.test(content)) {
      counts.fitmentAuditCoverageErrors += 1;
      issues.push(`${rel}: missing launcher source-mtime staleness check`);
    }
    if (!/secondary[^\n]*config/i.test(content)) {
      counts.fitmentAuditCoverageErrors += 1;
      issues.push(`${rel}: missing secondary-config CI parity requirement`);
    }
  }

  const requiredScratchExts = ['.sh', '.ps1', '.py', '.mjs', '.js', '.cjs', '.cmd'];
  for (const [rel, content] of [
    [fitmentWebRel, fitmentWebText],
    [fitmentT3Rel, fitmentT3Text],
    [templateAgentsRel, templateAgentsText],
    [testCacheAuditRel, testCacheAuditText],
    [doAndDontRel, doAndDontText],
  ]) {
    if (content === null) continue;
    for (const ext of requiredScratchExts) {
      if (!content.includes(ext)) {
        counts.fitmentAuditCoverageErrors += 1;
        issues.push(`${rel}: missing extension-wide scratch-hygiene extension "${ext}"`);
      }
    }
  }

  // Check #38: Hard per-tier active session budget governance (max 1 frontier for live E2E/visual; bulk default)
  const cockpitSkillRel = 'skills/gsd-t3-cockpit/SKILL.md';
  const unattendedLaunchRel = 'prompts/web/unattended-launch.md';
  const cockpitSkillText = readOptional(cockpitSkillRel);
  const unattendedLaunchText = readOptional(unattendedLaunchRel);
  const modelsJsonText = readOptional('templates/models.json');

  if (modelsJsonText === null) {
    counts.sessionCapGovernanceErrors += 1;
    issues.push('templates/models.json: missing sessionCaps governance template');
  } else {
    try {
      const parsed = JSON.parse(modelsJsonText);
      const caps = parsed && parsed.sessionCaps;
      if (
        !caps ||
        caps.maxActiveFrontierSessions !== 1 ||
        !Array.isArray(caps.frontierReservedFor) ||
        caps.frontierReservedFor.length < 2 ||
        caps.defaultImplementationTier !== 'bulk' ||
        caps.bulkVariant !== 'max'
      ) {
        counts.sessionCapGovernanceErrors += 1;
        issues.push(
          'templates/models.json: sessionCaps must enforce maxActiveFrontierSessions=1, frontierReservedFor>=2, defaultImplementationTier="bulk", bulkVariant="max"'
        );
      }
    } catch {
      counts.sessionCapGovernanceErrors += 1;
      issues.push('templates/models.json: unreadable JSON for session-cap governance check');
    }
  }

  const sessionCapDocRules = [
    {
      label: 'frontier session cap (maxActiveFrontierSessions / max 1 frontier)',
      re: /maxActiveFrontierSessions|\bmax\s+`?1`?\s+(?:active\s+)?frontier/i,
    },
    {
      label: 'frontier reservation for live E2E/visual verification',
      re: /live\s+E2E[^\n]*visual|visual[^\n]*live\s+E2E/i,
    },
    {
      label: 'bulk-tier default for non-frontier workstreams',
      re: /bulk[- ]tier[^\n]*default|default[^\n]*bulk/i,
    },
  ];
  for (const [rel, content] of [
    [cockpitSkillRel, cockpitSkillText],
    [unattendedLaunchRel, unattendedLaunchText],
    [doAndDontRel, doAndDontText],
  ]) {
    if (content === null) {
      counts.sessionCapGovernanceErrors += 1;
      issues.push(`${rel}: missing required session-cap governance surface`);
      continue;
    }
    for (const rule of sessionCapDocRules) {
      if (!rule.re.test(content)) {
        counts.sessionCapGovernanceErrors += 1;
        issues.push(`${rel}: missing session-cap governance invariant [${rule.label}]`);
      }
    }
  }

  // Check #39: Drop-in testing-and-verification docs + local gsd-e2e-human-verifier skill micro-UX/nitpick/self-healing oracles
  const dropinTestingReadmeRel = 'templates/testing-and-verification/README.md';
  const dropinRunE2eRel = 'templates/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md';
  const dropinNitpickAuditRel = 'templates/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md';
  const dropinOperatorMethodsRel = 'templates/testing-and-verification/operator-word-verification-methods.md';
  const localE2eSkillRel = 'local-skill/gsd-e2e-human-verifier/SKILL.md';
  const localE2eOraclesRel = 'local-skill/gsd-e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md';

  const dropinKitEntries = [
    [dropinTestingReadmeRel, readOptional(dropinTestingReadmeRel)],
    [dropinRunE2eRel, readOptional(dropinRunE2eRel)],
    [dropinNitpickAuditRel, readOptional(dropinNitpickAuditRel)],
    [dropinOperatorMethodsRel, readOptional(dropinOperatorMethodsRel)],
    [localE2eSkillRel, readOptional(localE2eSkillRel)],
    [localE2eOraclesRel, readOptional(localE2eOraclesRel)],
  ];
  const dropinKitParts = [];
  for (const [rel, content] of dropinKitEntries) {
    if (content === null) {
      counts.dropinE2eNitpickKitErrors += 1;
      issues.push(`${rel}: missing required drop-in E2E/nitpick kit file`);
    } else {
      dropinKitParts.push(content);
    }
  }

  const dropinKitCombined = dropinKitParts.join('\n');
  const dropinKitRules = [
    { label: 'theme-switch stability (CLS === 0)', re: /CLS\s*===\s*0/i },
    { label: 'theme-switch shift bound (<= 1px)', re: /(?:<=|delta[^\n]*<=)\s*1\s*px/i },
    { label: 'control horizontal overflow (scrollWidth <= clientWidth)', re: /scrollWidth\s*<=\s*clientWidth/i },
    { label: 'control vertical overflow (scrollHeight <= clientHeight)', re: /scrollHeight\s*<=\s*clientHeight/i },
    { label: 'typography font-size bound (/font-size/i)', re: /font-size/i },
    { label: 'typography scale coverage (/typography/i)', re: /typography/i },
    { label: 'navigation click-depth (/click[- ]depth/i)', re: /click[- ]depth/i },
    { label: 'navigation Primary bound (<= 2 clicks)', re: /<=\s*2`?\s*clicks/i },
    { label: '3-way triangulation ASKED', re: /\bASKED\b/ },
    { label: '3-way triangulation EXISTS', re: /\bEXISTS\b/ },
    { label: '3-way triangulation CLAIMED', re: /\bCLAIMED\b/ },
    { label: '12-point requirements self-audit', re: /12[- ]point/i },
    { label: 'Binary Oracle contract', re: /Binary Oracle/i },
    { label: 'tightest-viewport pixel budget', re: /pixel budget/i },
    { label: 'self-healing harness discipline', re: /self[- ]healing/i },
    { label: 'product-code / product-bug boundary', re: /product[- ]code|product[- ]bug/i },
  ];
  for (const rule of dropinKitRules) {
    if (!rule.re.test(dropinKitCombined)) {
      counts.dropinE2eNitpickKitErrors += 1;
      issues.push(`dropin-e2e-nitpick-kit: missing required invariant [${rule.label}]`);
    }
  }

  const nitpickAuditText = dropinKitEntries[2][1];
  if (nitpickAuditText !== null) {
    const nitpickSectionMatch = nitpickAuditText.match(
      /##\s+3\.[^\n]*nitpick[\s\S]*?(?=\n##\s+4\.|$)/i
    );
    const nitpickScope = nitpickSectionMatch ? nitpickSectionMatch[0] : nitpickAuditText;
    for (let n = 1; n <= 10; n += 1) {
      const methodRe = new RegExp(`(?:^\\s*${n}\\.\\s+|\\|\\s*\`?${n}\`?\\s*\\|)`, 'm');
      if (!methodRe.test(nitpickScope)) {
        counts.dropinE2eNitpickKitErrors += 1;
        issues.push(
          `${dropinNitpickAuditRel}: missing numbered micro-UX nitpick method #${n}`
        );
      }
    }
  }

  const localE2eSkillText = dropinKitEntries[4][1];
  if (
    localE2eSkillText !== null &&
    !/\]\(\s*references\/human-e2e-and-nitpick-oracles\.md\s*\)/.test(localE2eSkillText)
  ) {
    counts.dropinE2eNitpickKitErrors += 1;
    issues.push(
      `${localE2eSkillRel}: must link "references/human-e2e-and-nitpick-oracles.md"`
    );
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
  console.log(`  banned-vendor-hits:            ${counts.tinyBrand}`);
  console.log(`  magic-id-hits:                 ${counts.magicIds}`);
  console.log(`  negative-phrase-hits:          ${counts.negativePhrases}`);
  console.log(`  excess-never-hits:             ${counts.excessNever}`);
  console.log(`  leak-hits:                     ${counts.leaks}`);
  console.log(`  broken-links:                  ${counts.brokenLinks}`);
  console.log(`  crlf-files:                    ${counts.crlf}`);
  console.log(`  bom-files:                     ${counts.bom}`);
  console.log(`  missing-eof-newline:           ${counts.missingTrailingNewline}`);
  console.log(`  trailing-whitespace:           ${counts.trailingWhitespace}`);
  console.log(`  mojibake-hits:                 ${counts.mojibake}`);
  console.log(`  skill-line-cap-errors:         ${counts.lineCapViolations}`);
  console.log(`  script-ascii-errors:           ${counts.scriptAsciiViolations}`);
  console.log(`  prompt-plane-errors:           ${counts.promptSurfaceViolations}`);
  console.log(`  web-context7-errors:           ${counts.webContext7Violations}`);
  console.log(`  standalone-skill-errs:         ${counts.standaloneSkillViolations}`);
  console.log(`  retired-mixed-sheet:           ${counts.retiredMixedSheetHits}`);
  console.log(`  angle-tag-errors:              ${counts.angleTagErrors}`);
  console.log(`  body-placeholder-errors:       ${counts.bodyPlaceholderErrors}`);
  console.log(`  mid-body-at-chip-errors:       ${counts.midBodyAtChipErrors}`);
  console.log(`  inline-example-errors:         ${counts.inlineExampleErrors}`);
  console.log(`  goal-char-cap-errors:          ${counts.goalCharCapErrors}`);
  console.log(`  ws-equals-hits:                ${counts.wsEqualsHits}`);
  console.log(`  bad-opencode-install:          ${counts.badOpencodeInstallHits}`);
  console.log(`  saved-info-angle-tag-hits:     ${counts.savedInfoAngleTagHits}`);
  console.log(`  saved-info-over-cap:           ${counts.savedInfoOverCap}`);
  console.log(`  version-tag-hits:              ${counts.versionTags}`);
  console.log(`  anti-parrot-saved-info-errors: ${counts.antiParrotSavedInfoErrors}`);
  console.log(`  skip-discuss-true-hits:        ${counts.skipDiscussTrueHits}`);
  console.log(`  hardcoded-env-hits:            ${counts.hardcodedEnvHits}`);
  console.log(`  legacy-web-skills-path-hits:   ${counts.legacyWebSkillsPathHits}`);
  console.log(`  starter-template-schema-errors:${' '}${counts.starterTemplateSchemaErrors}`);
  console.log(`  local-skill-goal-errors:       ${counts.localSkillGoalErrors}`);
  console.log(`  gsd-lifecycle-coverage-errors: ${counts.gsdLifecycleCoverageErrors}`);
  console.log(`  anti-livelock-media-errors:    ${counts.antiLivelockMediaErrors}`);
  console.log(`  authentic-e2e-standard-errors: ${counts.authenticE2eStandardErrors}`);
  console.log(`  fitment-audit-coverage-errors: ${counts.fitmentAuditCoverageErrors}`);
  console.log(`  session-cap-governance-errors: ${counts.sessionCapGovernanceErrors}`);
  console.log(`  dropin-e2e-nitpick-kit-errors: ${counts.dropinE2eNitpickKitErrors}`);

  const totalErrorCount = Object.entries(counts)
    .filter(([k]) => k !== 'mdFiles')
    .reduce((sum, [, v]) => sum + v, 0);

  if (issues.length > 0 || totalErrorCount > 0) {
    console.error('\nFAILED checks:');
    for (const issue of issues) {
      console.error(`  - ${issue}`);
    }
    process.exit(1);
  }

  console.log('\nPASS: 0 findings across all checks.');
}

main();
