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
const CHECKLIST_MAX_BYTES = 16384;
const TEMPLATES_AGENTS_MAX_BYTES = 4096;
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
  'templates/AGENTS.md': 80,
  'local-skill/local-orchestrator/SKILL.md': 90,
  'local-skill/e2e-human-verifier/SKILL.md': 90,
  'local-skill/e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md': 120,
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
  'local-skill/local-orchestrator/SKILL.md',
  'local-skill/local-orchestrator/references/goal-templates.md',
  'local-skill/e2e-human-verifier/SKILL.md',
  'local-skill/e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md',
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
  '/gsd-quick --discuss --validate',
  '/gsd-fast',
  '/gsd-debug --diagnose',
  '/gsd-forensics',
  '/gsd-code-review',
  '/gsd-ui-review',
  '/gsd-audit-fix',
  '/gsd-ship',
  '/gsd-autonomous',
  '/gsd-progress --next',
  '--gaps-only',
  'gsd://workflows/',
  'deep_verify',
  'deep_verify_all_phases',
  'live_dom_uat',
  'ui_interaction_capture',
];

const CORE_ORCHESTRATION_SURFACES = [
  'templates/AGENTS.md',
  'skills/gsd-t3-cockpit/SKILL.md',
  'skills/gsd-t3-cockpit/references/gsd-routing-and-gates.md',
  'local-skill/local-orchestrator/SKILL.md',
  'local-skill/local-orchestrator/references/goal-templates.md',
];

const NATIVE_WORKFLOW_MANDATE_SURFACES = [
  'templates/AGENTS.md',
  'skills/gsd-t3-cockpit/SKILL.md',
  'skills/gsd-t3-cockpit/references/gsd-routing-and-gates.md',
  'local-skill/local-orchestrator/SKILL.md',
];

const CHECKLIST_GOVERNANCE_SURFACES = [
  'templates/checklist.md',
  'templates/AGENTS.md',
  'skills/INSTRUCTIONS-FOR-GEMINI.md',
  'skills/gsd-t3-cockpit/SKILL.md',
  'skills/gsd-t3-cockpit/references/gsd-routing-and-gates.md',
];

const CHECKLIST_WORKTREE_VISIBILITY_SURFACES = [
  'templates/checklist.md',
  'templates/AGENTS.md',
];

const E2E_BREADTH_GUARD_SURFACES = [
  'skills/visual-ui-audit/SKILL.md',
  'skills/visual-ui-audit/references/e2e-and-media-protocol.md',
  'local-skill/e2e-human-verifier/SKILL.md',
  'local-skill/e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md',
  'templates/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md',
  'templates/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md',
  'templates/profiles/web-ui-e2e.md',
];

const COMMIT_HYGIENE_CORE_SURFACES = [
  'templates/AGENTS.md',
  'skills/gsd-t3-cockpit/SKILL.md',
  'skills/gsd-t3-cockpit/references/gsd-routing-and-gates.md',
  'local-skill/local-orchestrator/SKILL.md',
  'DO-AND-DONT.md',
];

const COMMIT_HYGIENE_PROMPT_SURFACES = [
  'local-skill/local-orchestrator/references/goal-templates.md',
  'prompts/t3/drift-close.md',
  'prompts/t3/goal-auto.md',
  'prompts/t3/goal-semi.md',
  'prompts/t3/goal-ask-first.md',
  'prompts/t3/goal-plan.md',
  'prompts/t3/goal-research-exp.md',
  'prompts/t3/goal-workstream-split.md',
  'prompts/web/takeover.md',
  'prompts/web/status-steer.md',
  'prompts/web/debrief.md',
  'prompts/web/unattended-launch.md',
  'prompts/web/web-research.md',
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
    `- [\`../local-skill/local-orchestrator/SKILL.md\`](../local-skill/local-orchestrator/SKILL.md) ${EM_DASH} Local-session orchestrator skill and co-located \`/goal\` templates.`,
    `- [\`../local-skill/e2e-human-verifier/SKILL.md\`](../local-skill/e2e-human-verifier/SKILL.md) ${EM_DASH} Local-session iterative human-like E2E and micro-UX nitpick verifier skill.`,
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
  const quickDiscussPrefix = ['/', 'gsd', '-', 'quick', '\\s+', '--', 'discuss'].join('');
  const staleChecklistCapPattern = [
    '\\b', '6', '\\s*', 'K', 'B', '\\b', '|', '\\b', '6', ',?', '1', '4', '4', '\\b',
  ].join('');

  // Check #43 dynamic patterns (jargon, supervisor clutter, broken @-links)
  const agentsJargonRes = [
    { label: 'jargon-w019', re: new RegExp(['\\b', 'W', '019', '\\b'].join(''), 'g') },
    { label: 'jargon-archetype-audit', re: new RegExp(['5', '-', 'arche', 'type'].join(''), 'gi') },
    { label: 'jargon-hysteresis-label', re: new RegExp(['Pro', 'vider', '-', 'Blip'].join(''), 'gi') },
    { label: 'jargon-livelock-label', re: new RegExp(['Anti', '-', 'Live', 'lock'].join(''), 'gi') },
    { label: 'jargon-evasion-label', re: new RegExp(['Anti', '-', 'Eva', 'sion'].join(''), 'gi') },
    { label: 'jargon-allowlist-label', re: new RegExp(['shrink', 'ing', '-', 'allow', 'list'].join(''), 'gi') },
  ];
  const agentsSupervisorClutterRes = [
    { label: 'clutter-t3-queue', re: new RegExp(['t3', '_', 'queue'].join(''), 'g') },
    { label: 'clutter-honest-eta', re: new RegExp(['Honest', '\\s+', 'ETA'].join(''), 'gi') },
    { label: 'clutter-data-delim', re: new RegExp(['DATA', '_'].join(''), 'g') },
    { label: 'clutter-session-caps', re: new RegExp(['session', 'Caps'].join(''), 'g') },
    { label: 'clutter-item-rotation', re: new RegExp(['\\b', '750', '\\b'].join(''), 'g') },
    { label: 'clutter-drive-sync-cli', re: new RegExp(['\\b', 'rc', 'lone', '\\b'].join(''), 'gi') },
  ];
  const brokenPlanningLinkRe = new RegExp(
    ['@\\.plan', 'ning/(?:CONVEN', 'TIONS|ARCHI', 'TECTURE)\\.md'].join(''),
    'g'
  );

  // Check #44 dynamic patterns (@opengsd/gsd-core usage-doc accuracy)
  const legacyLocalSkillNameRe = new RegExp(
    ['\\b', 'gsd', '-(?:local-orches', 'trator|e2e-human-veri', 'fier)\\b'].join(''),
    'g'
  );
  const nonCanonicalStandingChecklistRe = new RegExp(
    ['\\.plan', 'ning/STANDING', '-CHECKLIST\\.md'].join(''),
    'g'
  );
  const wrongAntigravityMcpRe = new RegExp(
    ['~\\/\\.gem', 'ini\\/con', 'fig\\/[^\\s,\\n]*mcp_con', 'fig\\.json'].join(''),
    'gi'
  );
  const wrongAntigravityWorkflowRe = new RegExp(
    [
      'skills\\/gsd-[^\\s`]+\\/work', 'flows\\/',
      '|',
      '~\\/\\.gem', 'ini\\/con', 'fig\\/skills\\/gsd-[^\\s`]+\\/SKILL\\.md`?\\s*\\+\\s*`?work', 'flows\\/',
    ].join(''),
    'gi'
  );
  const trackedPlanningUiReviewsRe = new RegExp(
    [
      '(?:Write|Tag\\s+every\\s+finding\\s+in|Store\\s+(?:tracked\\s+reports|audits)\\s+in|tracked\\s+report\\s+output\\s+directory\\s*\\|)\\s*`?\\.plan', 'ning\\/ui-re', 'views\\/',
      '|',
      '\\.plan', 'ning\\/ui-re', 'views\\/(?:YYYY-MM-DD[^\\s`]*\\/)?(?:FINDINGS|FIX-PROPOSALS|REQUIREMENTS-AUDIT|BACKLOG)',
    ].join(''),
    'gi'
  );
  const bareVerifyFailureDirectionsRe = new RegExp(
    ['check\\s+verify-failure-', 'directions(?!\\s+(?:<N>|N\\b|\\d+\\b))'].join(''),
    'gi'
  );
  const slashCompleteMilestoneCliFlagsRe = new RegExp(
    ['\\/gsd-complete-', 'milestone[^\\n]*--(?:dry-run|con', 'firm)'].join(''),
    'gi'
  );
  const falseAutonomousSpecClaimRe = new RegExp(
    ['(?:\\/gsd-auto', 'nomous|\\/gsd-prog', 'ress\\s+--next)[^\\n]*(?:execu', 'ting|driv', 'ing)\\s+`?\\/gsd-spec-', 'phase'].join(''),
    'gi'
  );

  // Check #45 dynamic patterns (Clean Commit-Message Hygiene Rule)
  const commitHygieneRules = [
    {
      label: 'technical Conventional Commits requirement',
      re: new RegExp(['Conven', 'tional\\s+Com', 'mit'].join(''), 'i'),
    },
    {
      label: 'omit model/provider names',
      re: new RegExp(['(?:mo', 'del|LLM)(?:\\/pro', 'vider)?\\s+na', 'mes'].join(''), 'i'),
    },
    {
      label: 'omit session/harness IDs',
      re: new RegExp(['(?:ses', 'sion\\/har', 'ness|har', 'ness\\/ses', 'sion)\\s+IDs'].join(''), 'i'),
    },
    {
      label: 'omit private metadata',
      re: new RegExp(['pri', 'vate\\s+meta', 'data'].join(''), 'i'),
    },
    {
      label: 'omit AI authorship trailer',
      re: new RegExp(['Co', '-', 'Auth', 'ored', '-', 'By', ':'].join(''), 'i'),
    },
  ];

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
    bareQuickDiscussRe: new RegExp(
      `${quickDiscussPrefix}(?!\\s+--(?:validate|full)\\b)`,
      'gi'
    ),
    staleChecklistCapRe: new RegExp(staleChecklistCapPattern, 'gi'),
    agentsJargonRes,
    agentsSupervisorClutterRes,
    brokenPlanningLinkRe,
    legacyLocalSkillNameRe,
    nonCanonicalStandingChecklistRe,
    wrongAntigravityMcpRe,
    wrongAntigravityWorkflowRe,
    trackedPlanningUiReviewsRe,
    bareVerifyFailureDirectionsRe,
    slashCompleteMilestoneCliFlagsRe,
    falseAutonomousSpecClaimRe,
    commitHygieneRules,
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
    nativeWorkflowLoadErrors: 0,
    checklistSplitAndCapErrors: 0,
    e2eBreadthAndGuardErrors: 0,
    nativeAgentsMdHygieneErrors: 0,
    gsdCoreUsageAccuracyErrors: 0,
    commitMessageHygieneErrors: 0,
  };
  const issues = [];
  const seenParameterizedBlocks = new Set();
  const lifecycleCorpusParts = [];

  const hasNativeWorkflowLoad = (text) =>
    text.includes('gsd://workflows/') ||
    (/\bread_file\b/.test(text) && /SKILL\.md/.test(text)) ||
    (/\bskill\b/.test(text) && /workflow[^\n]*\.md/i.test(text));

  const hasGsdVerificationClosure = (text, allowFastRunner = false) =>
    /(?:verification\.status|state\.validate\s+--strict|--gaps-only|\/gsd-audit-fix)/.test(text) ||
    (allowFastRunner &&
      /primary\s+test\s+runner/i.test(text) &&
      /regression\s+test/i.test(text));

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
    const staleCapJsonHits = text.match(matchers.staleChecklistCapRe);
    if (staleCapJsonHits) {
      counts.checklistSplitAndCapErrors += staleCapJsonHits.length;
      issues.push(
        `${rel}: stale checklist size cap reference (${staleCapJsonHits.length} hit(s)); use 16 KB (16,384 B)`
      );
    }
    const legacySkillJsonHits = text.match(matchers.legacyLocalSkillNameRe);
    if (legacySkillJsonHits) {
      counts.gsdCoreUsageAccuracyErrors += legacySkillJsonHits.length;
      issues.push(`${rel}: reserved gsd-* local skill name (${legacySkillJsonHits.length} hit(s))`);
    }
    const standingJsonHits = text.match(matchers.nonCanonicalStandingChecklistRe);
    if (standingJsonHits) {
      counts.gsdCoreUsageAccuracyErrors += standingJsonHits.length;
      issues.push(`${rel}: non-canonical standing checklist path under .planning/ root (${standingJsonHits.length} hit(s))`);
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
    if (checklistBytes === 0) {
      counts.starterTemplateSchemaErrors += 1;
      issues.push('templates/checklist.md: starter checklist template must be non-empty');
    } else if (checklistBytes > CHECKLIST_MAX_BYTES) {
      counts.starterTemplateSchemaErrors += 1;
      issues.push(
        `templates/checklist.md: ${checklistBytes} bytes exceeds cap ${CHECKLIST_MAX_BYTES}`
      );
    }
    const checklistText = fs.readFileSync(checklistPath, 'utf8');
    if (!/permanent[^\n]*nitpicks/i.test(checklistText)) {
      counts.starterTemplateSchemaErrors += 1;
      issues.push(
        'templates/checklist.md: must state permanent operator nitpicks role'
      );
    }
    if (!/\b16\s*KB\b|\b16,384\b/i.test(checklistText)) {
      counts.starterTemplateSchemaErrors += 1;
      issues.push(
        'templates/checklist.md: must declare 16 KB (16,384 B) per-shard cap'
      );
    }
    if (
      !checklistText.includes('.planning/STATE.md') ||
      !/live\s+(?:sprint|authority)/i.test(checklistText)
    ) {
      counts.starterTemplateSchemaErrors += 1;
      issues.push(
        'templates/checklist.md: must delegate live sprint state to .planning/STATE.md'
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
      if (planningParsed.text_mode !== undefined) {
        counts.starterTemplateSchemaErrors += 1;
        issues.push(
          'templates/planning-config.json: top-level "text_mode" is disallowed; nest under "workflow.text_mode": true'
        );
      }
      const hooks = planningParsed.hooks;
      if (!hooks || typeof hooks !== 'object') {
        counts.starterTemplateSchemaErrors += 1;
        issues.push('templates/planning-config.json: missing "hooks" object');
      } else {
        if (hooks.workflow_guard !== true) {
          counts.starterTemplateSchemaErrors += 1;
          issues.push(
            `templates/planning-config.json: hooks.workflow_guard must equal true (got ${JSON.stringify(hooks.workflow_guard)})`
          );
        }
        if (hooks.community !== true) {
          counts.starterTemplateSchemaErrors += 1;
          issues.push(
            `templates/planning-config.json: hooks.community must equal true (got ${JSON.stringify(hooks.community)})`
          );
        }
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
          text_mode: true,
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

  // Check #33: local-skill/local-orchestrator/references/goal-templates.md validation
  const localGoalTemplatesRel = 'local-skill/local-orchestrator/references/goal-templates.md';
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
      if (!hasNativeWorkflowLoad(block)) {
        counts.nativeWorkflowLoadErrors += 1;
        issues.push(
          `${localGoalTemplatesRel}: block #${blockNum} missing Step-1 native GSD workflow-loading instruction`
        );
      }
      const isFastFixBlock = /^\/goal\s+#\s*fast-fix\b/i.test(block);
      if (!hasGsdVerificationClosure(block, isFastFixBlock)) {
        counts.nativeWorkflowLoadErrors += 1;
        issues.push(
          `${localGoalTemplatesRel}: block #${blockNum} missing verification/closure discipline`
        );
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

    // Check #34: zero bare quick-discuss invocations without --validate or --full
    const bareQuickDiscussMatches = text.match(matchers.bareQuickDiscussRe);
    if (bareQuickDiscussMatches) {
      counts.gsdLifecycleCoverageErrors += bareQuickDiscussMatches.length;
      issues.push(
        `${rel}: bare quick-discuss invocation without --validate or --full (${bareQuickDiscussMatches.length} hit(s))`
      );
    }

    // Check #41: zero stale checklist size cap references across all markdown files
    const staleCapMdHits = text.match(matchers.staleChecklistCapRe);
    if (staleCapMdHits) {
      counts.checklistSplitAndCapErrors += staleCapMdHits.length;
      issues.push(
        `${rel}: stale checklist size cap reference (${staleCapMdHits.length} hit(s)); use 16 KB (16,384 B)`
      );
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

    // Check #44 markdown-wide @opengsd/gsd-core usage accuracy scans
    const legacySkillMdHits = text.match(matchers.legacyLocalSkillNameRe);
    if (legacySkillMdHits) {
      counts.gsdCoreUsageAccuracyErrors += legacySkillMdHits.length;
      issues.push(`${rel}: reserved gsd-* local skill name (${legacySkillMdHits.length} hit(s)); use local-orchestrator / e2e-human-verifier`);
    }
    const standingMdHits = text.match(matchers.nonCanonicalStandingChecklistRe);
    if (standingMdHits) {
      counts.gsdCoreUsageAccuracyErrors += standingMdHits.length;
      issues.push(`${rel}: non-canonical standing checklist at .planning/ root (${standingMdHits.length} hit(s)); use docs/reference/standing-checklist.md or .agents/local/checklist.md`);
    }
    const wrongAgMcpHits = text.match(matchers.wrongAntigravityMcpRe);
    if (wrongAgMcpHits) {
      counts.gsdCoreUsageAccuracyErrors += wrongAgMcpHits.length;
      issues.push(`${rel}: wrong Antigravity MCP config path (${wrongAgMcpHits.length} hit(s)); use ~/.gemini/antigravity/mcp_config.json`);
    }
    const wrongAgWfHits = text.match(matchers.wrongAntigravityWorkflowRe);
    if (wrongAgWfHits) {
      counts.gsdCoreUsageAccuracyErrors += wrongAgWfHits.length;
      issues.push(`${rel}: wrong Antigravity workflow path (${wrongAgWfHits.length} hit(s)); use ~/.gemini/antigravity/gsd-core/workflows/<name>.md`);
    }
    const trackedUiReviewHits = text.match(matchers.trackedPlanningUiReviewsRe);
    if (trackedUiReviewHits) {
      counts.gsdCoreUsageAccuracyErrors += trackedUiReviewHits.length;
      issues.push(`${rel}: tracked UI audit report directed to gitignored .planning/ui-reviews/ (${trackedUiReviewHits.length} hit(s)); use docs/audits/ui-reviews/`);
    }
    const bareVerifyDirsHits = text.match(matchers.bareVerifyFailureDirectionsRe);
    if (bareVerifyDirsHits) {
      counts.gsdCoreUsageAccuracyErrors += bareVerifyDirsHits.length;
      issues.push(`${rel}: verify-failure-directions CLI call missing required <N> phase argument (${bareVerifyDirsHits.length} hit(s))`);
    }
    const slashMilestoneFlagHits = text.match(matchers.slashCompleteMilestoneCliFlagsRe);
    if (slashMilestoneFlagHits) {
      counts.gsdCoreUsageAccuracyErrors += slashMilestoneFlagHits.length;
      issues.push(`${rel}: milestone slash command paired with low-level CLI preview/confirm flags (${slashMilestoneFlagHits.length} hit(s)); use gsd-tools milestone complete`);
    }
    const falseAutoSpecHits = text.match(matchers.falseAutonomousSpecClaimRe);
    if (falseAutoSpecHits) {
      counts.gsdCoreUsageAccuracyErrors += falseAutoSpecHits.length;
      issues.push(`${rel}: autonomous command inaccurately claiming spec-phase execution (${falseAutoSpecHits.length} hit(s))`);
    }

    // For templates/AGENTS.md, strip ONLY exact verbatim upstream workflow/profile marker blocks
    // before running the positive-prompting negative-phrase scanner; Check #43 independently verifies
    // those two blocks match the verbatim upstream @opengsd/gsd-core output byte-for-byte.
    let positiveScanText = text;
    if (rel === 'templates/AGENTS.md') {
      positiveScanText = positiveScanText
        .replace(/<!-- GSD:workflow-start source:GSD defaults -->[\s\S]*?<!-- GSD:workflow-end -->/g, '')
        .replace(/<!-- GSD:profile-start -->[\s\S]*?<!-- GSD:profile-end -->/g, '');
    }

    for (const re of matchers.negativeWorkflowRes) {
      const m = positiveScanText.match(re);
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
        if (!hasNativeWorkflowLoad(block)) {
          counts.nativeWorkflowLoadErrors += 1;
          issues.push(
            `${rel}: code block #${idx + 1} missing Step-1 native GSD workflow-loading instruction`
          );
        }
        if (!hasGsdVerificationClosure(block, false)) {
          counts.nativeWorkflowLoadErrors += 1;
          issues.push(
            `${rel}: code block #${idx + 1} missing verification/closure discipline`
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

  const readOptional = (rel) => {
    const full = path.join(REPO_ROOT, rel);
    return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
  };

  // Check #34: Full native @opengsd/gsd-core lifecycle & probing coverage
  const lifecycleCorpus = lifecycleCorpusParts.join('\n');
  for (const token of REQUIRED_GSD_LIFECYCLE_TOKENS) {
    if (!lifecycleCorpus.includes(token)) {
      counts.gsdLifecycleCoverageErrors += 1;
      issues.push(`gsd-lifecycle-coverage: missing required @opengsd/gsd-core token "${token}"`);
    }
  }
  const coreOrchestrationRules = [
    { label: '/gsd-quick --discuss --validate', test: (c) => c.includes('/gsd-quick --discuss --validate') },
    {
      label: '/gsd-quick --full option',
      test: (c) => /\/gsd-quick\s+--full|\/gsd-quick\s+--discuss\s+--validate[^\n]*--full/i.test(c),
    },
    { label: '/gsd-autonomous', test: (c) => c.includes('/gsd-autonomous') },
    { label: '/gsd-progress --next', test: (c) => c.includes('/gsd-progress --next') },
    { label: '--gaps-only', test: (c) => c.includes('--gaps-only') },
    { label: 'gsd://workflows/', test: (c) => c.includes('gsd://workflows/') },
  ];
  for (const rel of CORE_ORCHESTRATION_SURFACES) {
    const content = readOptional(rel);
    if (content === null) {
      counts.gsdLifecycleCoverageErrors += 1;
      issues.push(`${rel}: missing required core orchestration surface`);
      continue;
    }
    for (const rule of coreOrchestrationRules) {
      if (!rule.test(content)) {
        counts.gsdLifecycleCoverageErrors += 1;
        issues.push(`${rel}: missing required GSD orchestration token [${rule.label}]`);
      }
    }
  }

  // Check #35: Anti-livelock, E2E media, 8-code taxonomy & bounded Drive retry invariants
  const visualSkillRel = 'skills/visual-ui-audit/SKILL.md';
  const visualRefRel = 'skills/visual-ui-audit/references/e2e-and-media-protocol.md';
  const e2ePromptRel = 'prompts/web/e2e-probe-triage.md';
  const driveSkillRel = 'skills/drive-research-sync/SKILL.md';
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
  const repoGatesProfileRel = 'templates/profiles/repo-gates-and-docs.md';
  const testCacheAuditRel = 'prompts/web/test-cache-audit.md';
  const freshPcRel = 'prompts/web/fresh-pc-readiness.md';
  const doAndDontRel = 'DO-AND-DONT.md';

  const fitmentWebText = readOptional(fitmentWebRel);
  const fitmentT3Text = readOptional(fitmentT3Rel);
  const repoGatesProfileText = readOptional(repoGatesProfileRel);
  const testCacheAuditText = readOptional(testCacheAuditRel);
  const freshPcText = readOptional(freshPcRel);
  const doAndDontText = readOptional(doAndDontRel);

  const fitmentFiles = [
    [fitmentWebRel, fitmentWebText],
    [fitmentT3Rel, fitmentT3Text],
    [repoGatesProfileRel, repoGatesProfileText],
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
    [repoGatesProfileRel, repoGatesProfileText],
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
    [repoGatesProfileRel, repoGatesProfileText],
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
    [repoGatesProfileRel, repoGatesProfileText],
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

  // Check #39: Drop-in testing-and-verification docs + local e2e-human-verifier skill micro-UX/nitpick/self-healing oracles
  const dropinTestingReadmeRel = 'templates/testing-and-verification/README.md';
  const dropinRunE2eRel = 'templates/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md';
  const dropinNitpickAuditRel = 'templates/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md';
  const dropinOperatorMethodsRel = 'templates/testing-and-verification/operator-word-verification-methods.md';
  const localE2eSkillRel = 'local-skill/e2e-human-verifier/SKILL.md';
  const localE2eOraclesRel = 'local-skill/e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md';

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

  // Check #40: Step-1 native GSD workflow-loading mandate on core orchestration surfaces
  for (const rel of NATIVE_WORKFLOW_MANDATE_SURFACES) {
    const content = readOptional(rel);
    if (content === null) {
      counts.nativeWorkflowLoadErrors += 1;
      issues.push(`${rel}: missing required native workflow-loading surface`);
      continue;
    }
    if (
      !content.includes('gsd://workflows/') ||
      !/\bread_file\b/.test(content) ||
      !/\bskill\b/.test(content)
    ) {
      counts.nativeWorkflowLoadErrors += 1;
      issues.push(
        `${rel}: must mandate native GSD workflow loading (gsd://workflows/, read_file, and skill tool)`
      );
    }
  }

  // Check #41: Permanent 16 KB standing checklist role split & worktree visibility
  const stateMdSplitRe = /(?:\.planning\/STATE\.md|\.planning\/\{[^}]*STATE\.md[^}]*\})/;
  for (const rel of CHECKLIST_GOVERNANCE_SURFACES) {
    const content = readOptional(rel);
    if (content === null) {
      counts.checklistSplitAndCapErrors += 1;
      issues.push(`${rel}: missing required checklist governance surface`);
      continue;
    }
    if (!/\b16\s*KB\b|\b16,384\b/i.test(content)) {
      counts.checklistSplitAndCapErrors += 1;
      issues.push(`${rel}: missing 16 KB (16,384 B) standing checklist cap`);
    }
    if (!/permanent[^\n]*nitpicks/i.test(content)) {
      counts.checklistSplitAndCapErrors += 1;
      issues.push(`${rel}: missing permanent standing nitpicks role declaration`);
    }
    if (!stateMdSplitRe.test(content) || !/live\s+(?:authority|sprint|state)/i.test(content)) {
      counts.checklistSplitAndCapErrors += 1;
      issues.push(`${rel}: missing .planning/STATE.md live-state separation rule`);
    }
  }
  for (const rel of CHECKLIST_WORKTREE_VISIBILITY_SURFACES) {
    const content = readOptional(rel);
    if (content === null) continue;
    if (!content.includes('docs/reference/standing-checklist.md') && !/repo-root\s+path/i.test(content)) {
      counts.checklistSplitAndCapErrors += 1;
      issues.push(
        `${rel}: must document worktree visibility (docs/reference/standing-checklist.md or explicit repo-root path)`
      );
    }
  }

  // Check #42: Full-Suite Coverage Breadth Gate, horizontal clipping, zero silent skips & fixture/MCP integrity
  const e2eBreadthGuardRules = [
    {
      label: 'Full-Suite Coverage Breadth Gate (executed_specs/total_specs or tested_scenarios)',
      test: (c) => /(?:executed_specs[^\n]*total_specs|tested_scenarios)/i.test(c),
    },
    {
      label: 'horizontal scroll-container clipping check (overflow-x-auto + scrollWidth)',
      test: (c) => c.includes('overflow-x-auto') && /scrollWidth/.test(c),
    },
    {
      label: 'zero silent test-skipping guard (t.skip / .skip)',
      test: (c) => /t\.skip|\.skip/.test(c),
    },
    {
      label: 'same-scenario authentic fixture rule',
      test: (c) => /same-scenario/i.test(c),
    },
    {
      label: 'could_not_look = NOT RUN browser-MCP honesty',
      test: (c) => c.includes('could_not_look') && c.includes('NOT RUN'),
    },
  ];
  for (const rel of E2E_BREADTH_GUARD_SURFACES) {
    const content = readOptional(rel);
    if (content === null) {
      counts.e2eBreadthAndGuardErrors += 1;
      issues.push(`${rel}: missing required E2E breadth/guard surface`);
      continue;
    }
    for (const rule of e2eBreadthGuardRules) {
      if (!rule.test(content)) {
        counts.e2eBreadthAndGuardErrors += 1;
        issues.push(`${rel}: missing E2E breadth/guard invariant [${rule.label}]`);
      }
    }
  }

  // Check #43: Native AGENTS.md Hygiene & Verbatim GSD Marker Integrity (<= 4,096 B)
  const agentsRel = 'templates/AGENTS.md';
  const agentsFull = path.join(REPO_ROOT, agentsRel);
  if (!fs.existsSync(agentsFull)) {
    counts.nativeAgentsMdHygieneErrors += 1;
    issues.push(`${agentsRel}: missing starter AGENTS.md`);
  } else {
    const agentsText = fs.readFileSync(agentsFull, 'utf8');
    const agentsBytes = Buffer.byteLength(agentsText, 'utf8');
    if (agentsBytes > TEMPLATES_AGENTS_MAX_BYTES) {
      counts.nativeAgentsMdHygieneErrors += 1;
      issues.push(
        `${agentsRel}: ${agentsBytes} bytes exceeds strict native cap ${TEMPLATES_AGENTS_MAX_BYTES}`
      );
    }
    const expectedVerbatimBlocks = [
      {
        name: 'project',
        start: '<!-- GSD:project-start source:PROJECT.md -->',
        end: '<!-- GSD:project-end -->',
        body: '## Project\n\n@.planning/PROJECT.md',
      },
      {
        name: 'stack',
        start: '<!-- GSD:stack-start source:codebase/STACK.md -->',
        end: '<!-- GSD:stack-end -->',
        body: '## Technology Stack\n\n@.planning/codebase/STACK.md',
      },
      {
        name: 'conventions',
        start: '<!-- GSD:conventions-start source:CONVENTIONS.md -->',
        end: '<!-- GSD:conventions-end -->',
        body: '## Conventions\n\n@.planning/codebase/CONVENTIONS.md',
      },
      {
        name: 'architecture',
        start: '<!-- GSD:architecture-start source:ARCHITECTURE.md -->',
        end: '<!-- GSD:architecture-end -->',
        body: '## Architecture\n\n@.planning/codebase/ARCHITECTURE.md',
      },
      {
        name: 'skills',
        start: '<!-- GSD:skills-start source:skills/ -->',
        end: '<!-- GSD:skills-end -->',
        body: [
          '## Project Skills',
          '',
          'No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.',
        ].join('\n'),
      },
      {
        name: 'workflow',
        start: '<!-- GSD:workflow-start source:GSD defaults -->',
        end: '<!-- GSD:workflow-end -->',
        body: [
          '## GSD Workflow Enforcement',
          '',
          'Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.',
          '',
          'Use these entry points:',
          '- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md',
          '- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks',
          '- `/gsd-debug` for investigation and bug fixing',
          '- `/gsd-execute-phase` for planned phase work',
          '',
          ['Do', ' not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.'].join(''),
          '',
          'The text between the `GSD:` start and end marker comments in this file is generated and gets replaced, so project text goes outside them.',
        ].join('\n'),
      },
      {
        name: 'profile',
        start: '<!-- GSD:profile-start -->',
        end: '<!-- GSD:profile-end -->',
        body: [
          '## Developer Profile',
          '',
          '> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.',
          ['> This section is managed by `generate-claude-profile` -- ', 'do', ' not edit manually.'].join(''),
        ].join('\n'),
      },
    ];
    for (const blk of expectedVerbatimBlocks) {
      const exactBlock = `${blk.start}\n${blk.body}\n${blk.end}`;
      if (!agentsText.includes(exactBlock)) {
        counts.nativeAgentsMdHygieneErrors += 1;
        issues.push(
          `${agentsRel}: managed GSD block "${blk.name}" missing or diverged from verbatim generate-claude-md --auto output`
        );
      }
    }
    const brokenLinks = agentsText.match(matchers.brokenPlanningLinkRe);
    if (brokenLinks) {
      counts.nativeAgentsMdHygieneErrors += brokenLinks.length;
      issues.push(`${agentsRel}: broken @-link missing codebase/ segment (${brokenLinks.join(', ')})`);
    }
    for (const { label, re } of matchers.agentsJargonRes) {
      const m = agentsText.match(re);
      if (m) {
        counts.nativeAgentsMdHygieneErrors += m.length;
        issues.push(`${agentsRel}: internal jargon/magic code [${label}] (${m.length} hit(s))`);
      }
    }
    for (const { label, re } of matchers.agentsSupervisorClutterRes) {
      const m = agentsText.match(re);
      if (m) {
        counts.nativeAgentsMdHygieneErrors += m.length;
        issues.push(`${agentsRel}: T3/Web supervisor clutter [${label}] (${m.length} hit(s))`);
      }
    }
    const projectRulesMatch = agentsText.match(/##\s+Project\s+Rules\n([\s\S]*?)(?:\n##\s+|$)/);
    if (!projectRulesMatch) {
      counts.nativeAgentsMdHygieneErrors += 1;
      issues.push(`${agentsRel}: missing "## Project Rules" section outside GSD markers`);
    } else {
      const ruleBullets = projectRulesMatch[1]
        .split('\n')
        .filter((l) => /^-\s+/.test(l));
      if (ruleBullets.length === 0 || ruleBullets.length > 10) {
        counts.nativeAgentsMdHygieneErrors += 1;
        issues.push(
          `${agentsRel}: "## Project Rules" must have 1-10 crisp bullets outside markers (found ${ruleBullets.length})`
        );
      }
    }
  }

  // Check #44: @opengsd/gsd-core Usage Accuracy (local-skill prefix, planning-config schema, tracked UI audit paths)
  const localSkillDir = path.join(REPO_ROOT, 'local-skill');
  if (!fs.existsSync(localSkillDir)) {
    counts.gsdCoreUsageAccuracyErrors += 1;
    issues.push('local-skill/: missing local-skill directory');
  } else {
    const lsDirs = fs
      .readdirSync(localSkillDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    for (const reqDir of ['local-orchestrator', 'e2e-human-verifier']) {
      if (!lsDirs.includes(reqDir)) {
        counts.gsdCoreUsageAccuracyErrors += 1;
        issues.push(`local-skill/: missing required non-gsd- skill directory "${reqDir}/"`);
      }
    }
    for (const d of lsDirs) {
      if (d.startsWith('gsd-')) {
        counts.gsdCoreUsageAccuracyErrors += 1;
        issues.push(`local-skill/${d}/: reserved gsd-* prefix collides with @opengsd/gsd-core skill discovery and uninstall`);
      }
    }
  }

  if (fs.existsSync(planningCfgPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(planningCfgPath, 'utf8'));
      if (cfg.claude_md_path !== undefined) {
        counts.gsdCoreUsageAccuracyErrors += 1;
        issues.push('templates/planning-config.json: runtime-specific instruction-file override key must stay omitted so each runtime uses its native instruction file');
      }
      if (cfg.model_profile !== 'adaptive') {
        counts.gsdCoreUsageAccuracyErrors += 1;
        issues.push(`templates/planning-config.json: model_profile must equal "adaptive" (got ${JSON.stringify(cfg.model_profile)})`);
      }
      if (!cfg.hooks || cfg.hooks.workflow_guard !== true || cfg.hooks.community !== true) {
        counts.gsdCoreUsageAccuracyErrors += 1;
        issues.push('templates/planning-config.json: hooks.workflow_guard and hooks.community must equal true');
      }
      const wf = cfg.workflow || {};
      if (wf.use_worktrees === false) {
        counts.gsdCoreUsageAccuracyErrors += 1;
        issues.push('templates/planning-config.json: forced worktree-disable flag must stay omitted to preserve parallel worktree isolation and /gsd-quick-batch concurrency');
      }
      for (const reqKey of ['ai_integration_phase', 'windows_enforce', 'compact_content', 'code_review', 'ui_phase']) {
        if (wf[reqKey] !== true) {
          counts.gsdCoreUsageAccuracyErrors += 1;
          issues.push(`templates/planning-config.json: workflow.${reqKey} must equal true (got ${JSON.stringify(wf[reqKey])})`);
        }
      }
    } catch {
      counts.gsdCoreUsageAccuracyErrors += 1;
      issues.push('templates/planning-config.json: unreadable JSON during Check #44');
    }
  }

  for (const rel of [
    'skills/visual-ui-audit/SKILL.md',
    'local-skill/e2e-human-verifier/SKILL.md',
    'skills/gsd-t3-cockpit/references/gsd-routing-and-gates.md',
  ]) {
    const content = readOptional(rel);
    if (content === null || !content.includes('docs/audits/ui-reviews/')) {
      counts.gsdCoreUsageAccuracyErrors += 1;
      issues.push(`${rel}: must direct tracked UI audit reports to docs/audits/ui-reviews/`);
    }
  }

  // Check #45: Clean Commit-Message Hygiene Rule across core surfaces and prompt templates
  for (const rel of [...COMMIT_HYGIENE_CORE_SURFACES, ...COMMIT_HYGIENE_PROMPT_SURFACES]) {
    const content = readOptional(rel);
    if (content === null) {
      counts.commitMessageHygieneErrors += 1;
      issues.push(`${rel}: missing required commit-message hygiene surface`);
      continue;
    }
    for (const rule of matchers.commitHygieneRules) {
      if (!rule.re.test(content)) {
        counts.commitMessageHygieneErrors += 1;
        issues.push(`${rel}: missing commit-message hygiene rule [${rule.label}]`);
      }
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
  console.log(`  native-workflow-load-errors:   ${counts.nativeWorkflowLoadErrors}`);
  console.log(`  checklist-split-and-cap-errors:${' '}${counts.checklistSplitAndCapErrors}`);
  console.log(`  e2e-breadth-and-guard-errors:  ${counts.e2eBreadthAndGuardErrors}`);
  console.log(`  native-agents-md-hygiene-errors:${' '}${counts.nativeAgentsMdHygieneErrors}`);
  console.log(`  gsd-core-usage-accuracy-errors:${' '}${counts.gsdCoreUsageAccuracyErrors}`);
  console.log(`  commit-message-hygiene-errors: ${counts.commitMessageHygieneErrors}`);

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
