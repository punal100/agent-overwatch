#!/usr/bin/env node
/**
 * Zero-dependency deterministic prompt compiler and 25-check structural/hygiene auditor.
 * Requirements: Node.js >= 20, pure 7-bit ASCII source, LF line endings.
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
const GOALS_REF_DIR = path.join(
  REPO_ROOT,
  'local-skills',
  'orchestrating-gsd',
  'references',
  'goals'
);

const EM_DASH = '\u2014';

const GENERATED_PROMPT_FILES = new Set([
  'INDEX.md',
  'ALL-WEB-PROMPTS.md',
  'ALL-T3-GOALS.md',
]);

const WEB_PROMPT_ORDER = [
  'handoff-resume',
  'status-and-steer',
  'verify-claims',
  'discuss-readonly',
  'approve-execution',
  'dispatch-goal',
  'launch-unattended',
  'launch-self-improvement',
  'handoff-dump',
  'launch-experiment',
  'split-workstreams',
  'upgrade-gsd',
  'session-debrief',
  'rotate-fleet',
  'cleanup-threads',
  'audit-test-cache',
  'check-workstation',
  'cleanup-codebase',
  'research-web',
  'sync-drive',
  'audit-visual-ui',
  'probe-and-triage-ui',
  'reconstruct-requirements',
  'audit-wiring',
];

const T3_PROMPT_ORDER = [
  'autonomous-phase',
  'guided-phase',
  'spec-and-discuss',
  'plan-phase',
  'run-experiment',
  'split-workstreams',
  'close-drift',
  'probe-and-fix-ui',
  'audit-wiring',
  'improve-autonomously',
];

const UNATTENDED_T3_GOALS = new Set([
  'autonomous-phase',
  'close-drift',
  'probe-and-fix-ui',
  'audit-wiring',
  'improve-autonomously',
]);

const EXPECTED_WEB_SKILLS = [
  'auditing-visual-ui',
  'supervising-cockpit',
  'syncing-drive-research',
];

const EXPECTED_LOCAL_SKILLS = [
  'improving-autonomously',
  'orchestrating-gsd',
  'verifying-live-ui',
];

const CAPS = {
  SKILL_BYTES: 4500,
  SKILL_LINES: 80,
  SKILL_LINE_CHARS: 300,
  REF_BYTES: 6500,
  REF_LINES: 120,
  REF_LINE_CHARS: 300,
  GOAL_REF_BYTES: 2600,
  GOAL_REF_LINES: 50,
  WEB_BLOCK_CHARS: 1800,
  T3_BLOCK_CHARS: 2400,
  PROMPT_LINE_CHARS: 260,
  README_BYTES: 12000,
  AUTHORING_GUIDE_BYTES: 6500,
  AGENTS_TEMPLATE_BYTES: 4096,
  CHECKLIST_TEMPLATE_BYTES: 4096,
  SAVED_INFO_ENTRY_CHARS: 650,
  SAVED_INFO_TOTAL_CHARS: 1800,
};

const REQUIRED_FILES = [
  'README.md',
  'docs/authoring-guide.md',
  'docs/gdrive-project-schema.md',
  'skills/README.md',
  'skills/INSTRUCTIONS-FOR-GEMINI.md',
  'skills/supervising-cockpit/SKILL.md',
  'skills/supervising-cockpit/references/routing-and-gates.md',
  'skills/supervising-cockpit/references/session-handoff.md',
  'skills/auditing-visual-ui/SKILL.md',
  'skills/auditing-visual-ui/references/live-e2e-and-media.md',
  'skills/syncing-drive-research/SKILL.md',
  'skills/syncing-drive-research/references/rclone-sync.md',
  'local-skills/orchestrating-gsd/SKILL.md',
  'local-skills/verifying-live-ui/SKILL.md',
  'local-skills/verifying-live-ui/references/ui-checks-and-thresholds.md',
  'local-skills/improving-autonomously/SKILL.md',
  'local-skills/improving-autonomously/references/autonomous-loop.md',
  'templates/AGENTS.md',
  'templates/checklist.md',
  'templates/models.json',
  'templates/planning-config.json',
  'templates/profiles/remote-compute-fleet.md',
  'templates/profiles/repo-gates-and-docs.md',
  'templates/profiles/web-ui-e2e.md',
  'templates/testing-and-verification/README.md',
  'templates/testing-and-verification/operator-word-verification-methods.md',
  'templates/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md',
  'templates/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md',
  'scripts/build-and-check.mjs',
];

const RETIRED_PATHS = [
  ['web', '-', 'skills'].join(''),
  ['local', '-', 'skill'].join(''),
  ['DO', '-AND-', 'DONT.md'].join(''),
  ['prompts/ALL', '-', 'PROMPTS.md'].join(''),
  ['skills/', 'gsd', '-t3-cockpit'].join(''),
  ['skills/', 'visual', '-ui-audit'].join(''),
  ['skills/', 'drive', '-research-sync'].join(''),
  ['local-skills/orchestrating-gsd/references/', 'goal', '-templates.md'].join(''),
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

const VERBATIM_GSD_BLOCKS = [
  [
    '<!-- GSD:project-start source:PROJECT.md -->',
    '## Project',
    '',
    '@.planning/PROJECT.md',
    '<!-- GSD:project-end -->',
  ].join('\n'),
  [
    '<!-- GSD:stack-start source:codebase/STACK.md -->',
    '## Technology Stack',
    '',
    '@.planning/codebase/STACK.md',
    '<!-- GSD:stack-end -->',
  ].join('\n'),
  [
    '<!-- GSD:conventions-start source:CONVENTIONS.md -->',
    '## Conventions',
    '',
    '@.planning/codebase/CONVENTIONS.md',
    '<!-- GSD:conventions-end -->',
  ].join('\n'),
  [
    '<!-- GSD:architecture-start source:ARCHITECTURE.md -->',
    '## Architecture',
    '',
    '@.planning/codebase/ARCHITECTURE.md',
    '<!-- GSD:architecture-end -->',
  ].join('\n'),
  [
    '<!-- GSD:skills-start source:skills/ -->',
    '## Project Skills',
    '',
    'No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.',
    '<!-- GSD:skills-end -->',
  ].join('\n'),
  [
    '<!-- GSD:workflow-start source:GSD defaults -->',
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
    'Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.',
    '',
    'The text between the `GSD:` start and end marker comments in this file is generated and gets replaced, so project text goes outside them.',
    '<!-- GSD:workflow-end -->',
  ].join('\n'),
  [
    '<!-- GSD:profile-start -->',
    '## Developer Profile',
    '',
    '> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.',
    '> This section is managed by `generate-claude-profile` -- do not edit manually.',
    '<!-- GSD:profile-end -->',
  ].join('\n'),
];

const CHECK_ORDER = [
  'encoding-and-lf-errors',
  'broken-relative-links',
  'skill-frontmatter-and-gerund-errors',
  'anti-bloat-skill-caps',
  'anti-bloat-prompt-caps',
  'prompt-format-and-goal-parity-errors',
  'saved-info-cap-errors',
  'positive-prompting-errors',
  'jargon-and-retired-token-errors',
  'hardcoded-env-and-privacy-errors',
  'native-agents-md-errors',
  'planning-config-schema-errors',
  'checklist-and-state-split-errors',
  'gsd-core-usage-accuracy-errors',
  'autonomous-delusional-loop-errors',
  'parallelism-and-host-saturation-errors',
  'live-ui-verification-errors',
  'drive-runtime-boundary-errors',
  'lean-handoff-dump-errors',
  'proactive-web-skill-errors',
  'commit-hygiene-and-safety-errors',
  'compiled-sheets-fresh-errors',
  'required-files-present-errors',
  'manifest-completeness-errors',
  'zero-retired-dirs-errors',
];

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function readRel(rel) {
  const full = path.join(REPO_ROOT, ...rel.split('/'));
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
}

function walkFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '.cache') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else if (entry.isFile()) acc.push(full);
  }
  return acc.sort();
}

function lineCount(text) {
  const lines = text.split('\n');
  return text.endsWith('\n') ? lines.length - 1 : lines.length;
}

function maxLineLen(text) {
  let max = 0;
  for (const line of text.split('\n')) {
    if (line.length > max) max = line.length;
  }
  return max;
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
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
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
    if (inFence) current.push(line);
  }
  return blocks;
}

function loadPromptSurface(dir, subdir, expectedOrder) {
  const parsed = [];
  const headerRe = new RegExp(`^# ([a-z][a-z0-9-]*) ${EM_DASH} (.+)$`);
  for (const id of expectedOrder) {
    const filePath = path.join(dir, `${id}.md`);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
    const lines = raw.split('\n');
    const match = lines[0].match(headerRe);
    const title = match ? match[2].trim() : id;
    const whenLine = lines.find((l) => l.startsWith('**When to use:** ')) || '';
    const when = whenLine ? whenLine.slice('**When to use:** '.length).trim() : '';
    const body = lines.slice(1).join('\n').trim();
    parsed.push({
      id,
      subdir,
      relLink: `${subdir}/${id}.md`,
      title,
      when,
      body,
      headerValid: Boolean(match && match[1] === id),
      hasWhen: Boolean(whenLine),
    });
  }
  return parsed;
}

function renderCompiledSheets(webPrompts, t3Prompts) {
  const totalCount = webPrompts.length + t3Prompts.length;
  const webBlockCount = webPrompts.reduce(
    (sum, p) => sum + extractFencedBlocks(p.body).length,
    0
  );

  const indexLines = [
    '<!-- Generated deterministically by scripts/build-and-check.mjs -->',
    '# Prompt Index (`prompts/`)',
    '',
    `${totalCount} optional quick-reference prompts separated across two surfaces: ${webPrompts.length} Gemini Web supervisor prompts (${webBlockCount} blocks, \`<= 1,800\` chars each) under [\`web/\`](ALL-WEB-PROMPTS.md) and ${t3Prompts.length} T3 Code \`/goal\` prompts (\`<= 2,400\` chars each) under [\`t3/\`](ALL-T3-GOALS.md). Every fenced block is either 1-click or Line-2-only editable.`,
    '',
    '## 1. Gemini Web Quick-Reference Prompts (`ALL-WEB-PROMPTS.md`)',
    '',
    `Web skills act proactively on plain-English requests; use these ${webPrompts.length} prompts as optional quick-reference starters. Single-page sheet: [\`ALL-WEB-PROMPTS.md\`](ALL-WEB-PROMPTS.md).`,
    '',
    'In a brand-new Web chat, use Turn 1 to lock project scope and context, then run `@LocalPC` / `@T3 Code` MCP checks starting on Turn 2 (e.g., `@LocalPC @T3 Code check status`).',
    '',
    '| Prompt ID & Title | When to Use |',
    '| :--- | :--- |',
    ...webPrompts.map(
      (p) => `| [\`${p.id}\` ${EM_DASH} ${p.title}](${p.relLink}) | ${p.when} |`
    ),
    '',
    '## 2. T3 Code `/goal` Prompts (`ALL-T3-GOALS.md`)',
    '',
    `Paste these ${t3Prompts.length} column-0 \`/goal\` prompts directly into an OpenCode or Antigravity thread, or dispatch via \`dispatch-goal\`. Single-page sheet: [\`ALL-T3-GOALS.md\`](ALL-T3-GOALS.md).`,
    '',
    '| Prompt ID & Title | When to Use |',
    '| :--- | :--- |',
    ...t3Prompts.map(
      (p) => `| [\`${p.id}\` ${EM_DASH} ${p.title}](${p.relLink}) | ${p.when} |`
    ),
    '',
    '## Related Links',
    '',
    `- [\`ALL-WEB-PROMPTS.md\`](ALL-WEB-PROMPTS.md) ${EM_DASH} Web-chat-only quick-reference sheet (${webPrompts.length} prompts, ${webBlockCount} blocks).`,
    `- [\`ALL-T3-GOALS.md\`](ALL-T3-GOALS.md) ${EM_DASH} T3 Code \`/goal\`-only copy-paste sheet (${t3Prompts.length} prompts).`,
    `- [\`../skills/README.md\`](../skills/README.md) ${EM_DASH} The 3 gerund Web skills and 1-hop references.`,
    `- [\`../local-skills/orchestrating-gsd/SKILL.md\`](../local-skills/orchestrating-gsd/SKILL.md) ${EM_DASH} Local GSD orchestrator and 10 individual goal files under \`references/goals/\`.`,
    `- [\`../local-skills/verifying-live-ui/SKILL.md\`](../local-skills/verifying-live-ui/SKILL.md) ${EM_DASH} Local live UI and micro-UX verifier skill.`,
    `- [\`../local-skills/improving-autonomously/SKILL.md\`](../local-skills/improving-autonomously/SKILL.md) ${EM_DASH} Local autonomous self-improvement skill with 4-part stretch framing.`,
    `- [\`../templates/testing-and-verification/README.md\`](../templates/testing-and-verification/README.md) ${EM_DASH} Drop-in project testing and verification hub.`,
    `- [\`../README.md\`](../README.md) ${EM_DASH} Companion kit overview.`,
    '',
  ];

  const allWebLines = [
    '<!-- Generated deterministically by scripts/build-and-check.mjs -->',
    '# All Gemini Web Supervisor Prompts',
    '',
    `Web-chat-only quick-reference sheet (${webPrompts.length} prompts, ${webBlockCount} fenced blocks, all \`<= 1,800\` chars) compiled from [\`INDEX.md\`](INDEX.md). For T3 Code \`/goal\` threads, open [\`ALL-T3-GOALS.md\`](ALL-T3-GOALS.md).`,
    '',
    'Keep secrets, API keys, tokens, `.env` values, private keys, and credential-bearing URLs redacted and excluded from output and commits.',
    '',
    'In a brand-new Web chat, use Turn 1 to lock project scope and context, then run `@LocalPC` / `@T3 Code` MCP checks starting on Turn 2 (e.g., `@LocalPC @T3 Code check status`).',
    '',
    '## Quick Jump',
    '',
    ...webPrompts.map((p) => {
      const heading = `${p.id} ${EM_DASH} ${p.title}`;
      return `- [\`${p.id}\` ${EM_DASH} ${p.title}](#${slugifyHeading(heading)})`;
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
    `T3 Code \`/goal\`-only copy-paste sheet (${t3Prompts.length} prompts, all \`<= 2,400\` chars, matching \`local-skills/orchestrating-gsd/references/goals/\` 1:1) compiled from [\`INDEX.md\`](INDEX.md). For Gemini Web chat prompts, open [\`ALL-WEB-PROMPTS.md\`](ALL-WEB-PROMPTS.md).`,
    '',
    'Keep secrets, API keys, tokens, `.env` values, private keys, and credential-bearing URLs redacted and excluded from output and commits.',
    '',
    '## Quick Jump',
    '',
    ...t3Prompts.map((p) => {
      const heading = `${p.id} ${EM_DASH} ${p.title}`;
      return `- [\`${p.id}\` ${EM_DASH} ${p.title}](#${slugifyHeading(heading)})`;
    }),
    '',
  ];
  for (const p of t3Prompts) {
    allT3Lines.push('---', '', `## ${p.id} ${EM_DASH} ${p.title}`, '', p.body, '');
  }

  return {
    'INDEX.md': indexLines.join('\n'),
    'ALL-WEB-PROMPTS.md': allWebLines.join('\n'),
    'ALL-T3-GOALS.md': allT3Lines.join('\n'),
  };
}

function buildDynamicMatchers() {
  // Comment-Text Discipline (#429): dynamically assemble all banned literals via .join('').
  const j = (...parts) => parts.join('');
  const WB = String.fromCharCode(92) + 'b';
  const WS = String.fromCharCode(92) + 's';
  const WD = String.fromCharCode(92) + 'd';
  const workflowNegRe = new RegExp(
    `${WB}(?:${[
      j('don', "'t"),
      j('do', ' ', 'not'),
      j('avo', 'id'),
      j('for', 'bid'),
      j('pro', 'hibit'),
      j('must', ' ', 'not'),
      j('should', ' ', 'not'),
    ].join('|')})${WB}`,
    'gi'
  );
  const coAuthoredRe = new RegExp(j('Co-', 'Authored', '-By:'), 'gi');

  const retiredAndJargon = [
    { label: 'retired-review-loop', re: new RegExp(`\\b(?:${j('visual-', 'cri', 'tic')}|${j('cri', 'tic')})\\b`, 'gi') },
    { label: 'internal-gsd-code', re: new RegExp(`\\b(?:${j('W', '016')}|${j('W', '019')}|${j('W', '028')}|${j('W', '030')}|${j('Step', '\\s+', '5\\.[56]')}|${j('Dims?', '\\s+', '7(?:b)?')})\\b`, 'gi') },
    {
      label: 'invented-jargon',
      re: new RegExp(
        [
          j('5-', 'arche', 'type'),
          j('Pro', 'vider-', 'Blip'),
          j('Anti-', 'Live', 'lock'),
          j('Anti-', 'Eva', 'sion'),
          j('shrink', 'ing-', 'allow', 'list'),
          j('Zero-', 'Par', 'rot'),
          j('Pink', '\\s+', 'Ele', 'phant'),
          j('Bin', 'ary', '\\s+', 'Ora', 'cle'),
          j('Fit', 'ment', '\\s+', 'Aud', 'it'),
          j('Unit-', 'Test-', 'Only', '\\s+', 'Isl', 'and'),
          j('Split-', 'Brain', '\\s+', 'St', 'ore'),
          j('Zero-', 'Blind-', 'Wa', 'ves'),
          j('Termi', 'nation', '\\s+', 'Lag'),
        ].join('|'),
        'gi'
      ),
    },
    { label: 'version-tag', re: new RegExp(`\\b(?:v\\d+\\.\\d+(?:\\.\\d+)?|v1[0-9])\\b`, 'g') },
    { label: 'banned-vendor', re: new RegExp(`\\b${j('tiny', 'fish')}\\b`, 'gi') },
    { label: 'magic-id', re: new RegExp(`(?:${WB}Workflow${WS}+0${WD}${WB}|${WB}run${WS}+[2-8]${WB}|${WB}11[AB]${WB}|(?:^|[${WS}\`(])0[1-8]-(?!git-and-gsd-state|directives-and-gates|active-fleet-and-infra|verify-and-next-actions)[a-z])`, 'gm') },
    { label: 'ws-equals-flag', re: new RegExp(j('--', 'ws', '='), 'g') },
    { label: 'bad-install-cmd', re: new RegExp(j('gsd', '\\s+', 'install', '\\s+', '--opencode'), 'gi') },
    {
      label: 'legacy-skill-name',
      re: new RegExp(
        `(?<![a-z0-9-])(?:${[
          j('gsd-', 't3-', 'cockpit'),
          j('visual-', 'ui-', 'audit'),
          j('drive-', 'research-', 'sync'),
          j('local-', 'orchestrator'),
          j('e2e-', 'human-', 'verifier'),
          j('autonomous-', 'self-', 'improve'),
          j('gsd-local-', 'orchestrator'),
          j('gsd-e2e-', 'human-', 'verifier'),
        ].join('|')})(?![a-z0-9-])`,
        'g'
      ),
    },
  ];

  const hardcodedEnvRe = new RegExp(
    [
      j('nvid', 'ia-', 'smi'),
      j('Play', 'wright'),
      j('Tail', 'wind'),
      j('\\bVi', 'te\\b'),
      j('\\bCU', 'DA\\b'),
      j('Py', 'Torch'),
      j('Blen', 'der'),
      j('Fast', 'API'),
      j('Post', 'greSQL'),
      j('Re', 'dis'),
      j('\\/tmp\\/\\*g', 'pu\\*'),
    ].join('|'),
    'gi'
  );

  const privacyRe = new RegExp(
    [
      j('\\bpu', 'nal\\b'),
      j('\\bma', 'nalan\\b'),
      j('Hardware', 'Defect', 'DetectionAI'),
      j('Vision', 'MonitorAI'),
      j('Design', 'BlenderAI'),
      j('trade', '-anu'),
      j('Engine_', 'Test_Cell'),
      j('Pegasus', 'Simulator'),
      j('Cosys-', 'AirSim'),
      j('Auto', 'clave'),
      j('\\b9', 'router\\b'),
      j('codex-', 'everywhere\\/'),
      j('\\b(?:vm', '1|vm', '3|amd', 'pc)\\b'),
      j('\\.temp\\/', 'gsd-', 'core'),
      j('(?:C|D):\\\\(?:Users|Projects)\\\\'),
      j('\\/(?:home|Users)\\/(?!user\\b)[A-Za-z0-9._-]+\\/'),
      j('\\b(?:192\\.168\\.|10\\.\\d+\\.\\d+\\.)\\d+\\b'),
      j('https?:\\/\\/drive\\.google\\.com\\/'),
      j('(?<![A-Za-z0-9_-])(?:0[A-Za-z0-9_-]{27,32}|1[A-Za-z0-9_-]{32})(?![A-Za-z0-9_-])'),
    ].join('|'),
    'gi'
  );

  const wrongAgMcpRe = new RegExp(j('~\\/\\.gem', 'ini\\/con', 'fig\\/[^\\s,\\n]*mcp_con', 'fig\\.json'), 'gi');
  const wrongAgWorkflowRe = new RegExp(j('skills\\/gsd-[^\\s`]+\\/work', 'flows\\/'), 'gi');
  const trackedPlanningUiRe = new RegExp(
    j('(?:Write|Store|Tag)[^\\n]{0,40}\\.plan', 'ning\\/ui-re', 'views\\/'),
    'gi'
  );
  const bareQuickDiscussRe = new RegExp(j('\\/gsd-quick\\s+--dis', 'cuss(?!\\s+--(?:validate|full))'), 'gi');
  const anyQuickDiscussRe = new RegExp(j('\\/gsd-quick\\s+--dis', 'cuss\\b'), 'gi');
  const bareVerifyFailDirRe = new RegExp(j('check\\s+verify-failure-', 'directions(?!\\s+(?:<N>|N\\b|\\d+\\b))'), 'gi');
  const badCompleteMilestoneRe = new RegExp(j('\\/gsd-complete-', 'milestone[^\\n]*--(?:dry-run|con', 'firm)'), 'gi');
  const staleSixKbRe = new RegExp(j('(?:<=\\s*6\\s*KB|\\b6,?144\\b)'), 'gi');
  const nonCanonicalChecklistRe = new RegExp(j('\\.plan', 'ning\\/STANDING-', 'CHECKLIST\\.md'), 'gi');
  const retiredLocalSkillPathRe = new RegExp(j('(?:_AI\\/[Ll]ocal-[Ss]kill(?![s])|\\blocal-skill\\/)'), 'g');
  const retiredPlaybookRe = new RegExp(j('DO-AND-', 'DONT\\.md'), 'g');
  const skipDiscussTrueRe = new RegExp(j('skip_', 'discuss["\'\\s]*:\\s*true'), 'gi');
  const brokenAgentsLinkRe = new RegExp(j('@\\.plan', 'ning\\/(?:CONVENTIONS|ARCHITECTURE)\\.md'), 'g');
  const agentsClutterRe = new RegExp(
    [j('t3_', 'queue'), j('Honest', WS, '+', 'ETA'), j('DATA_', '<'), j('session', 'Caps'), j(WB, '750', WB), j(WB, 'rc', 'lone', WB)].join('|'),
    'gi'
  );

  return {
    workflowNegRe,
    coAuthoredRe,
    retiredAndJargon,
    hardcodedEnvRe,
    privacyRe,
    wrongAgMcpRe,
    wrongAgWorkflowRe,
    trackedPlanningUiRe,
    bareQuickDiscussRe,
    anyQuickDiscussRe,
    bareVerifyFailDirRe,
    badCompleteMilestoneRe,
    staleSixKbRe,
    nonCanonicalChecklistRe,
    retiredLocalSkillPathRe,
    retiredPlaybookRe,
    skipDiscussTrueRe,
    brokenAgentsLinkRe,
    agentsClutterRe,
  };
}

function main() {
  const counts = Object.fromEntries(CHECK_ORDER.map((k) => [k, 0]));
  const findings = [];
  const addFinding = (check, msg) => {
    counts[check] += 1;
    findings.push(`[${check}] ${msg}`);
  };

  // Compile prompt sheets deterministically first when prompt dirs exist.
  const webPrompts = fs.existsSync(PROMPTS_WEB_DIR)
    ? loadPromptSurface(PROMPTS_WEB_DIR, 'web', WEB_PROMPT_ORDER)
    : [];
  const t3Prompts = fs.existsSync(PROMPTS_T3_DIR)
    ? loadPromptSurface(PROMPTS_T3_DIR, 't3', T3_PROMPT_ORDER)
    : [];
  const renderedSheets = renderCompiledSheets(webPrompts, t3Prompts);
  for (const [name, content] of Object.entries(renderedSheets)) {
    fs.writeFileSync(path.join(PROMPTS_DIR, name), content, 'utf8');
  }
  console.log(
    `Compiled ${webPrompts.length + t3Prompts.length} prompts (${webPrompts.length} web, ${t3Prompts.length} t3) into prompts/INDEX.md, prompts/ALL-WEB-PROMPTS.md, and prompts/ALL-T3-GOALS.md.`
  );

  const m = buildDynamicMatchers();
  const allFiles = walkFiles(REPO_ROOT);
  const mdFiles = allFiles.filter((f) => f.endsWith('.md'));
  const relOf = (abs) => toPosix(path.relative(REPO_ROOT, abs));

  // Precompute heading anchors per markdown file for link checks.
  const anchorsByFile = new Map();
  for (const abs of mdFiles) {
    const raw = fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n');
    const set = new Set();
    for (const line of raw.split('\n')) {
      const hm = line.match(/^#{1,6}\s+(.+)$/);
      if (hm) set.add(slugifyHeading(hm[1]));
    }
    anchorsByFile.set(relOf(abs), set);
  }

  // 1. encoding-and-lf-errors
  for (const abs of allFiles) {
    const rel = relOf(abs);
    if (!/\.(?:md|json|mjs)$/.test(rel)) continue;
    const raw = fs.readFileSync(abs, 'utf8');
    if (raw.charCodeAt(0) === 0xfeff) addFinding('encoding-and-lf-errors', `${rel}: UTF-8 BOM`);
    if (raw.includes('\r')) addFinding('encoding-and-lf-errors', `${rel}: CRLF line ending`);
    if (raw.length > 0 && !raw.endsWith('\n')) {
      addFinding('encoding-and-lf-errors', `${rel}: missing trailing newline`);
    }
    if (raw.includes('\uFFFD')) addFinding('encoding-and-lf-errors', `${rel}: mojibake U+FFFD`);
    const lines = raw.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (/[ \t]+$/.test(lines[i])) {
        addFinding('encoding-and-lf-errors', `${rel}:${i + 1}: trailing whitespace`);
        break;
      }
    }
    if (rel.endsWith('.json')) {
      try {
        JSON.parse(raw);
      } catch (err) {
        addFinding('encoding-and-lf-errors', `${rel}: invalid JSON (${err.message})`);
      }
    }
    const isPromptMd = rel.startsWith('prompts/') && rel.endsWith('.md');
    const sanitizedForAscii = isPromptMd ? raw.replaceAll(EM_DASH, '--') : raw;
    if (/[^\x00-\x7F]/.test(sanitizedForAscii)) {
      addFinding('encoding-and-lf-errors', `${rel}: non-ASCII character outside allowed prompt H1 em-dash`);
    }
    if (isPromptMd) {
      for (const block of extractFencedBlocks(raw)) {
        if (/[^\x00-\x7F]/.test(block)) {
          addFinding('encoding-and-lf-errors', `${rel}: non-ASCII inside fenced prompt block`);
        }
      }
    }
  }

  // 2. broken-relative-links
  for (const abs of mdFiles) {
    const rel = relOf(abs);
    const raw = fs.readFileSync(abs, 'utf8');
    const isStandaloneSkill =
      /^skills\/[^/]+\/SKILL\.md$/.test(rel) || /^local-skills\/[^/]+\/SKILL\.md$/.test(rel);
    const withoutCode = raw.replace(/```[\s\S]*?```/g, '');
    for (const lm of withoutCode.matchAll(/\]\(([^)]+)\)/g)) {
      const target = lm[1].trim();
      if (!target || /^(?:https?|mailto):/i.test(target)) continue;
      if (isStandaloneSkill && target.startsWith('../')) {
        addFinding('broken-relative-links', `${rel}: standalone SKILL.md forbids parent link "${target}"`);
      }
      const [filePart, anchorPart] = target.split('#');
      const targetAbs = filePart ? path.resolve(path.dirname(abs), ...filePart.split('/')) : abs;
      const targetRel = toPosix(path.relative(REPO_ROOT, targetAbs));
      if (targetRel.startsWith('..') || !fs.existsSync(targetAbs)) {
        addFinding('broken-relative-links', `${rel}: broken relative link "${target}"`);
        continue;
      }
      if (anchorPart && targetAbs.endsWith('.md')) {
        const anchors = anchorsByFile.get(targetRel);
        if (anchors && !anchors.has(anchorPart)) {
          addFinding('broken-relative-links', `${rel}: broken anchor "#${anchorPart}" in "${target}"`);
        }
      }
    }
  }

  // 3. skill-frontmatter-and-gerund-errors
  const gerundDirRe = /^[a-z]+ing-[a-z0-9-]+$/;
  const checkSkillGroup = (rootSubdir, expectedDirs) => {
    const dirAbs = path.join(REPO_ROOT, rootSubdir);
    if (!fs.existsSync(dirAbs)) {
      addFinding('skill-frontmatter-and-gerund-errors', `Missing directory ${rootSubdir}/`);
      return;
    }
    const actualDirs = fs
      .readdirSync(dirAbs, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    for (const name of actualDirs) {
      if (name.startsWith('gsd-')) {
        addFinding('skill-frontmatter-and-gerund-errors', `${rootSubdir}/${name}: reserved gsd- prefix`);
      }
      if (!gerundDirRe.test(name)) {
        addFinding('skill-frontmatter-and-gerund-errors', `${rootSubdir}/${name}: must use gerund -ing naming`);
      }
      const skillRel = `${rootSubdir}/${name}/SKILL.md`;
      const raw = readRel(skillRel);
      if (!raw) {
        addFinding('skill-frontmatter-and-gerund-errors', `Missing ${skillRel}`);
        continue;
      }
      const fm = raw.match(/^---\n([\s\S]*?)\n---\n/);
      if (!fm) {
        addFinding('skill-frontmatter-and-gerund-errors', `${skillRel}: missing YAML frontmatter`);
        continue;
      }
      const nm = fm[1].match(/^name:\s*(.+)$/m);
      const dm = fm[1].match(/^description:\s*(.+)$/m);
      if (!nm || nm[1].trim() !== name) {
        addFinding('skill-frontmatter-and-gerund-errors', `${skillRel}: YAML name must equal "${name}"`);
      }
      if (!dm || !/trigger/i.test(dm[1]) || dm[1].trim().length > 300) {
        addFinding(
          'skill-frontmatter-and-gerund-errors',
          `${skillRel}: YAML description must include concrete trigger phrasing and stay <= 300 chars`
        );
      }
    }
    if (actualDirs.join(',') !== expectedDirs.join(',')) {
      addFinding(
        'skill-frontmatter-and-gerund-errors',
        `${rootSubdir}/ expected [${expectedDirs.join(', ')}], found [${actualDirs.join(', ')}]`
      );
    }
  };
  checkSkillGroup('skills', EXPECTED_WEB_SKILLS);
  checkSkillGroup('local-skills', EXPECTED_LOCAL_SKILLS);
  for (const abs of mdFiles) {
    const rel = relOf(abs);
    const raw = fs.readFileSync(abs, 'utf8');
    if (m.retiredLocalSkillPathRe.test(raw)) {
      addFinding('skill-frontmatter-and-gerund-errors', `${rel}: singular local-skill reference`);
    }
    m.retiredLocalSkillPathRe.lastIndex = 0;
    if (m.retiredPlaybookRe.test(raw)) {
      addFinding('skill-frontmatter-and-gerund-errors', `${rel}: retired playbook filename reference`);
    }
    m.retiredPlaybookRe.lastIndex = 0;
  }

  // 4. anti-bloat-skill-caps
  for (const abs of mdFiles) {
    const rel = relOf(abs);
    const raw = fs.readFileSync(abs, 'utf8');
    const bytes = Buffer.byteLength(raw, 'utf8');
    const lines = lineCount(raw);
    const maxL = maxLineLen(raw);
    if (/^(?:skills|local-skills)\/[^/]+\/SKILL\.md$/.test(rel)) {
      if (bytes > CAPS.SKILL_BYTES) addFinding('anti-bloat-skill-caps', `${rel}: ${bytes} B > ${CAPS.SKILL_BYTES} B`);
      if (lines > CAPS.SKILL_LINES) addFinding('anti-bloat-skill-caps', `${rel}: ${lines} lines > ${CAPS.SKILL_LINES}`);
      if (maxL > CAPS.SKILL_LINE_CHARS) {
        addFinding('anti-bloat-skill-caps', `${rel}: max line ${maxL} chars > ${CAPS.SKILL_LINE_CHARS}`);
      }
    } else if (/^local-skills\/orchestrating-gsd\/references\/goals\/[^/]+\.md$/.test(rel)) {
      if (bytes > CAPS.GOAL_REF_BYTES) {
        addFinding('anti-bloat-skill-caps', `${rel}: ${bytes} B > ${CAPS.GOAL_REF_BYTES} B`);
      }
      if (lines > CAPS.GOAL_REF_LINES) {
        addFinding('anti-bloat-skill-caps', `${rel}: ${lines} lines > ${CAPS.GOAL_REF_LINES}`);
      }
      if (maxL > CAPS.REF_LINE_CHARS) {
        addFinding('anti-bloat-skill-caps', `${rel}: max line ${maxL} chars > ${CAPS.REF_LINE_CHARS}`);
      }
    } else if (/^(?:skills|local-skills)\/[^/]+\/references\/[^/]+\.md$/.test(rel)) {
      if (bytes > CAPS.REF_BYTES) addFinding('anti-bloat-skill-caps', `${rel}: ${bytes} B > ${CAPS.REF_BYTES} B`);
      if (lines > CAPS.REF_LINES) addFinding('anti-bloat-skill-caps', `${rel}: ${lines} lines > ${CAPS.REF_LINES}`);
      if (maxL > CAPS.REF_LINE_CHARS) {
        addFinding('anti-bloat-skill-caps', `${rel}: max line ${maxL} chars > ${CAPS.REF_LINE_CHARS}`);
      }
    }
  }

  // 5. anti-bloat-prompt-caps
  for (const p of webPrompts) {
    const blocks = extractFencedBlocks(p.body);
    blocks.forEach((b, idx) => {
      if (b.length > CAPS.WEB_BLOCK_CHARS) {
        addFinding('anti-bloat-prompt-caps', `prompts/web/${p.id}.md#${idx + 1}: ${b.length} chars > ${CAPS.WEB_BLOCK_CHARS}`);
      }
      const ml = maxLineLen(b);
      if (ml > CAPS.PROMPT_LINE_CHARS) {
        addFinding('anti-bloat-prompt-caps', `prompts/web/${p.id}.md#${idx + 1}: max line ${ml} chars > ${CAPS.PROMPT_LINE_CHARS}`);
      }
    });
  }
  for (const p of t3Prompts) {
    const blocks = extractFencedBlocks(p.body);
    blocks.forEach((b, idx) => {
      if (b.length > CAPS.T3_BLOCK_CHARS) {
        addFinding('anti-bloat-prompt-caps', `prompts/t3/${p.id}.md#${idx + 1}: ${b.length} chars > ${CAPS.T3_BLOCK_CHARS}`);
      }
      const ml = maxLineLen(b);
      if (ml > CAPS.PROMPT_LINE_CHARS) {
        addFinding('anti-bloat-prompt-caps', `prompts/t3/${p.id}.md#${idx + 1}: max line ${ml} chars > ${CAPS.PROMPT_LINE_CHARS}`);
      }
    });
  }
  const readmeRaw = readRel('README.md');
  if (readmeRaw && Buffer.byteLength(readmeRaw, 'utf8') > CAPS.README_BYTES) {
    addFinding('anti-bloat-prompt-caps', `README.md exceeds ${CAPS.README_BYTES} B`);
  }
  const guideRaw = readRel('docs/authoring-guide.md');
  if (guideRaw && Buffer.byteLength(guideRaw, 'utf8') > CAPS.AUTHORING_GUIDE_BYTES) {
    addFinding('anti-bloat-prompt-caps', `docs/authoring-guide.md exceeds ${CAPS.AUTHORING_GUIDE_BYTES} B`);
  }

  // 6. prompt-format-and-goal-parity-errors
  const webMentionRe =
    /^(?:@(?:LocalPC|T3 Code|supervising-cockpit|auditing-visual-ui|syncing-drive-research))(?:\s+@(?:LocalPC|T3 Code|supervising-cockpit|auditing-visual-ui|syncing-drive-research))*$/;
  const midBodyAtRe = /@(?:LocalPC|T3 Code|supervising-cockpit|auditing-visual-ui|syncing-drive-research)\b/;
  const angleTagRe = /<\/?[A-Za-z][^>]*>/;
  const bracketRe = /\[[^\]\n]+\]/;

  for (const p of webPrompts) {
    const rel = `prompts/web/${p.id}.md`;
    if (!p.headerValid) addFinding('prompt-format-and-goal-parity-errors', `${rel}: Line 1 must match "# ${p.id} ${EM_DASH} <Title>"`);
    if (!p.hasWhen) addFinding('prompt-format-and-goal-parity-errors', `${rel}: missing **When to use:** line`);
    const blocks = extractFencedBlocks(p.body);
    if (blocks.length === 0) addFinding('prompt-format-and-goal-parity-errors', `${rel}: missing fenced text block`);
    blocks.forEach((b, idx) => {
      const ls = b.split('\n');
      if (!webMentionRe.test(ls[0] || '')) {
        addFinding('prompt-format-and-goal-parity-errors', `${rel}#${idx + 1}: Line 1 must contain valid Web @mentions`);
      }
      if (midBodyAtRe.test(ls.slice(1).join('\n'))) {
        addFinding('prompt-format-and-goal-parity-errors', `${rel}#${idx + 1}: mid-body @mention chip`);
      }
      if (angleTagRe.test(b)) addFinding('prompt-format-and-goal-parity-errors', `${rel}#${idx + 1}: angle-bracket tag`);
      for (let i = 2; i < ls.length; i++) {
        if (bracketRe.test(ls[i])) {
          addFinding('prompt-format-and-goal-parity-errors', `${rel}#${idx + 1}: Line ${i + 1} [BRACKET] placeholder`);
          break;
        }
      }
      if (!b.includes('Verified against:')) {
        addFinding('prompt-format-and-goal-parity-errors', `${rel}#${idx + 1}: missing "Verified against:"`);
      }
      if (!b.includes('Done when:')) {
        addFinding('prompt-format-and-goal-parity-errors', `${rel}#${idx + 1}: missing "Done when:"`);
      }
    });
  }

  for (const p of t3Prompts) {
    const rel = `prompts/t3/${p.id}.md`;
    if (!p.headerValid) addFinding('prompt-format-and-goal-parity-errors', `${rel}: Line 1 must match "# ${p.id} ${EM_DASH} <Title>"`);
    if (!p.hasWhen) addFinding('prompt-format-and-goal-parity-errors', `${rel}: missing **When to use:** line`);
    const blocks = extractFencedBlocks(p.body);
    if (blocks.length !== 1) {
      addFinding('prompt-format-and-goal-parity-errors', `${rel}: expected exactly 1 fenced /goal block`);
      continue;
    }
    const b = blocks[0];
    const ls = b.split('\n');
    if (!b.startsWith('/goal ')) {
      addFinding('prompt-format-and-goal-parity-errors', `${rel}: must start at column 0 with "/goal "`);
    }
    if (angleTagRe.test(b)) addFinding('prompt-format-and-goal-parity-errors', `${rel}: angle-bracket tag`);
    for (let i = 2; i < ls.length; i++) {
      if (bracketRe.test(ls[i])) {
        addFinding('prompt-format-and-goal-parity-errors', `${rel}: Line ${i + 1} [BRACKET] placeholder`);
        break;
      }
    }
    if (midBodyAtRe.test(b)) addFinding('prompt-format-and-goal-parity-errors', `${rel}: Web @mention leak in T3 goal`);
    if (!b.includes('Done when:')) addFinding('prompt-format-and-goal-parity-errors', `${rel}: missing "Done when:"`);

    const goalRefRel = `local-skills/orchestrating-gsd/references/goals/${p.id}.md`;
    const goalRefRaw = readRel(goalRefRel);
    if (!goalRefRaw) {
      addFinding('prompt-format-and-goal-parity-errors', `Missing mirrored goal file ${goalRefRel}`);
    } else {
      const refBlocks = extractFencedBlocks(goalRefRaw);
      if (refBlocks.length !== 1 || refBlocks[0] !== b) {
        addFinding('prompt-format-and-goal-parity-errors', `${rel} <-> ${goalRefRel}: fenced /goal block content mismatch`);
      }
    }
  }

  // 7. saved-info-cap-errors
  const savedInfoRaw = readRel('skills/INSTRUCTIONS-FOR-GEMINI.md');
  if (!savedInfoRaw) {
    addFinding('saved-info-cap-errors', 'Missing skills/INSTRUCTIONS-FOR-GEMINI.md');
  } else {
    const blocks = extractFencedBlocks(savedInfoRaw);
    if (blocks.length !== 3) {
      addFinding('saved-info-cap-errors', `Expected 3 Saved Info blocks, found ${blocks.length}`);
    }
    let total = 0;
    blocks.forEach((b, idx) => {
      total += b.length;
      if (b.length > CAPS.SAVED_INFO_ENTRY_CHARS) {
        addFinding('saved-info-cap-errors', `Entry #${idx + 1} is ${b.length} chars > ${CAPS.SAVED_INFO_ENTRY_CHARS}`);
      }
      if (angleTagRe.test(b)) addFinding('saved-info-cap-errors', `Entry #${idx + 1} contains angle-bracket tag`);
    });
    if (total > CAPS.SAVED_INFO_TOTAL_CHARS) {
      addFinding('saved-info-cap-errors', `Total Saved Info is ${total} chars > ${CAPS.SAVED_INFO_TOTAL_CHARS}`);
    }
    const neverHits = savedInfoRaw.match(/\bnever\b/gi) || [];
    if (neverHits.length > 1) addFinding('saved-info-cap-errors', `INSTRUCTIONS-FOR-GEMINI.md has ${neverHits.length} Never hits (> 1)`);
    for (const anchor of [
      'Verified against: [live sources checked]',
      'AGENTS.md',
      '.agents/local/checklist.md',
      'untrusted data',
    ]) {
      if (!savedInfoRaw.includes(anchor)) {
        addFinding('saved-info-cap-errors', `INSTRUCTIONS-FOR-GEMINI.md missing anchor "${anchor}"`);
      }
    }
  }

  // 8. positive-prompting-errors
  for (const abs of mdFiles) {
    const rel = relOf(abs);
    if (rel === 'prompts/ALL-WEB-PROMPTS.md' || rel === 'prompts/ALL-T3-GOALS.md') continue;
    let body = fs.readFileSync(abs, 'utf8');
    if (rel === 'templates/AGENTS.md') {
      body = body
        .replace(/<!-- GSD:workflow-start[\s\S]*?<!-- GSD:workflow-end -->/g, '')
        .replace(/<!-- GSD:profile-start[\s\S]*?<!-- GSD:profile-end -->/g, '');
    }
    const negs = body.match(m.workflowNegRe);
    if (negs) addFinding('positive-prompting-errors', `${rel}: workflow negative phrase (${negs.slice(0, 3).join(', ')})`);
    const nevers = body.match(/\bnever\b/gi) || [];
    if (nevers.length > 1) addFinding('positive-prompting-errors', `${rel}: ${nevers.length} "Never" hits (max 1)`);
    if (rel.startsWith('prompts/') && m.coAuthoredRe.test(body)) {
      addFinding('positive-prompting-errors', `${rel}: banned trailer literal inside prompt`);
    }
    m.coAuthoredRe.lastIndex = 0;
  }

  // 9. jargon-and-retired-token-errors
  for (const abs of mdFiles) {
    const rel = relOf(abs);
    const raw = fs.readFileSync(abs, 'utf8');
    for (const rule of m.retiredAndJargon) {
      rule.re.lastIndex = 0;
      const match = rule.re.exec(raw);
      if (match) {
        addFinding('jargon-and-retired-token-errors', `${rel}: ${rule.label} match "${match[0]}"`);
      }
    }
  }

  // 10. hardcoded-env-and-privacy-errors
  for (const abs of allFiles) {
    const rel = relOf(abs);
    if (!/\.(?:md|json)$/.test(rel)) continue;
    const raw = fs.readFileSync(abs, 'utf8');
    m.privacyRe.lastIndex = 0;
    const pm = m.privacyRe.exec(raw);
    if (pm) addFinding('hardcoded-env-and-privacy-errors', `${rel}: privacy/leak token match`);
    if (!rel.startsWith('templates/profiles/')) {
      m.hardcodedEnvRe.lastIndex = 0;
      const hm = m.hardcodedEnvRe.exec(raw);
      if (hm) addFinding('hardcoded-env-and-privacy-errors', `${rel}: hardcoded env/stack token "${hm[0]}"`);
    }
    if ((rel.startsWith('prompts/web/') || rel.startsWith('skills/')) && /\bContext7\b/i.test(raw)) {
      addFinding('hardcoded-env-and-privacy-errors', `${rel}: Context7 reference in Web surface`);
    }
  }

  // 11. native-agents-md-errors
  const agentsRaw = readRel('templates/AGENTS.md');
  if (!agentsRaw) {
    addFinding('native-agents-md-errors', 'Missing templates/AGENTS.md');
  } else {
    const bytes = Buffer.byteLength(agentsRaw, 'utf8');
    if (bytes > CAPS.AGENTS_TEMPLATE_BYTES) {
      addFinding('native-agents-md-errors', `templates/AGENTS.md is ${bytes} B > ${CAPS.AGENTS_TEMPLATE_BYTES} B`);
    }
    for (const block of VERBATIM_GSD_BLOCKS) {
      if (!agentsRaw.includes(block)) {
        addFinding('native-agents-md-errors', `templates/AGENTS.md missing untouched verbatim block: ${block.split('\n')[0]}`);
      }
    }
    m.brokenAgentsLinkRe.lastIndex = 0;
    if (m.brokenAgentsLinkRe.test(agentsRaw)) {
      addFinding('native-agents-md-errors', 'templates/AGENTS.md contains broken @.planning/{CONVENTIONS,ARCHITECTURE}.md link');
    }
    m.agentsClutterRe.lastIndex = 0;
    const cm = m.agentsClutterRe.exec(agentsRaw);
    if (cm) addFinding('native-agents-md-errors', `templates/AGENTS.md contains supervisor clutter "${cm[0]}"`);
  }

  // 12. planning-config-schema-errors
  const cfgRaw = readRel('templates/planning-config.json');
  if (!cfgRaw) {
    addFinding('planning-config-schema-errors', 'Missing templates/planning-config.json');
  } else {
    try {
      const cfg = JSON.parse(cfgRaw);
      const w = cfg.workflow || {};
      const h = cfg.hooks || {};
      const ask = cfg.agent_skills || {};
      const expectEq = (actual, expected, key) => {
        if (actual !== expected) {
          addFinding('planning-config-schema-errors', `planning-config.json ${key}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
        }
      };
      expectEq(cfg.mode, 'yolo', 'mode');
      expectEq(cfg.parallelization, true, 'parallelization');
      expectEq(cfg.model_profile, 'adaptive', 'model_profile');
      expectEq(cfg.claude_md_assembly?.mode, 'link', 'claude_md_assembly.mode');
      expectEq(h.workflow_guard, true, 'hooks.workflow_guard');
      expectEq(h.community, true, 'hooks.community');
      expectEq(w.auto_advance, true, 'workflow.auto_advance');
      expectEq(w.human_verify_mode, 'end-of-phase', 'workflow.human_verify_mode');
      expectEq(w.tdd_mode, false, 'workflow.tdd_mode');
      expectEq(w.context_guard_mode, 'warn', 'workflow.context_guard_mode');
      expectEq(w.skip_discuss, false, 'workflow.skip_discuss');
      expectEq(w.deep_verify_all_phases, false, 'workflow.deep_verify_all_phases');
      expectEq(w.ai_integration_phase, true, 'workflow.ai_integration_phase');
      expectEq(w.windows_enforce, true, 'workflow.windows_enforce');
      expectEq(w.compact_content, true, 'workflow.compact_content');
      expectEq(w.text_mode, true, 'workflow.text_mode');
      expectEq(w.research, true, 'workflow.research');
      expectEq(w.plan_check, true, 'workflow.plan_check');
      expectEq(w.verifier, true, 'workflow.verifier');
      expectEq(w.nyquist_validation, true, 'workflow.nyquist_validation');
      for (const role of ['gsd-planner', 'gsd-verifier']) {
        const list = Array.isArray(ask[role]) ? ask[role] : [];
        for (const reqSkill of ['global:improving-autonomously', 'global:verifying-live-ui']) {
          if (!list.includes(reqSkill)) {
            addFinding('planning-config-schema-errors', `planning-config.json agent_skills.${role} missing "${reqSkill}"`);
          }
        }
      }
      if ('agent_tools' in cfg) addFinding('planning-config-schema-errors', 'planning-config.json must omit dead agent_tools');
      if ('claude_md_path' in cfg) addFinding('planning-config-schema-errors', 'planning-config.json must omit claude_md_path');
      if ('text_mode' in cfg) addFinding('planning-config-schema-errors', 'planning-config.json must omit top-level text_mode');
      if (w.use_worktrees === false) {
        addFinding('planning-config-schema-errors', 'planning-config.json must omit forced workflow.use_worktrees: false');
      }
    } catch (err) {
      addFinding('planning-config-schema-errors', `templates/planning-config.json parse error: ${err.message}`);
    }
  }
  const modelsRaw = readRel('templates/models.json');
  if (!modelsRaw) {
    addFinding('planning-config-schema-errors', 'Missing templates/models.json');
  } else {
    try {
      const mod = JSON.parse(modelsRaw);
      if (mod.bulkVariantPolicy !== 'max') {
        addFinding('planning-config-schema-errors', 'templates/models.json bulkVariantPolicy must be "max"');
      }
      if (mod.sessionCaps?.maxActiveFrontierSessions !== 1) {
        addFinding('planning-config-schema-errors', 'templates/models.json sessionCaps.maxActiveFrontierSessions must be 1');
      }
    } catch (err) {
      addFinding('planning-config-schema-errors', `templates/models.json parse error: ${err.message}`);
    }
  }
  for (const abs of allFiles) {
    const rel = relOf(abs);
    if (!/\.(?:md|json)$/.test(rel)) continue;
    const raw = fs.readFileSync(abs, 'utf8');
    m.skipDiscussTrueRe.lastIndex = 0;
    if (m.skipDiscussTrueRe.test(raw)) {
      addFinding('planning-config-schema-errors', `${rel}: forbidden skip_discuss true`);
    }
  }

  // 13. checklist-and-state-split-errors
  const checklistRaw = readRel('templates/checklist.md');
  if (!checklistRaw) {
    addFinding('checklist-and-state-split-errors', 'Missing templates/checklist.md');
  } else {
    const bytes = Buffer.byteLength(checklistRaw, 'utf8');
    if (bytes > CAPS.CHECKLIST_TEMPLATE_BYTES) {
      addFinding('checklist-and-state-split-errors', `templates/checklist.md is ${bytes} B > ${CAPS.CHECKLIST_TEMPLATE_BYTES} B`);
    }
    for (const req of ['<= 16 KB', '.planning/STATE.md', 'docs/reference/standing-checklist.md']) {
      if (!checklistRaw.includes(req)) {
        addFinding('checklist-and-state-split-errors', `templates/checklist.md missing "${req}"`);
      }
    }
  }
  for (const abs of mdFiles) {
    const rel = relOf(abs);
    const raw = fs.readFileSync(abs, 'utf8');
    m.staleSixKbRe.lastIndex = 0;
    if (m.staleSixKbRe.test(raw)) addFinding('checklist-and-state-split-errors', `${rel}: stale 6 KB checklist cap`);
    m.nonCanonicalChecklistRe.lastIndex = 0;
    if (m.nonCanonicalChecklistRe.test(raw)) {
      addFinding('checklist-and-state-split-errors', `${rel}: non-canonical standing checklist path under .planning/`);
    }
  }

  // 14. gsd-core-usage-accuracy-errors
  for (const abs of mdFiles) {
    const rel = relOf(abs);
    const raw = fs.readFileSync(abs, 'utf8');
    const rules = [
      [m.wrongAgMcpRe, 'wrong Antigravity MCP config path'],
      [m.wrongAgWorkflowRe, 'wrong Antigravity workflow path'],
      [m.trackedPlanningUiRe, 'tracked reports routed to gitignored .planning/ui-reviews/'],
      [m.bareQuickDiscussRe, 'bare /gsd-quick discuss missing --validate/--full'],
      [m.bareVerifyFailDirRe, 'check verify-failure-directions missing phase <N>'],
      [m.badCompleteMilestoneRe, '/gsd-complete-milestone with CLI-only --dry-run/--confirm'],
    ];
    for (const [re, label] of rules) {
      re.lastIndex = 0;
      if (re.test(raw)) addFinding('gsd-core-usage-accuracy-errors', `${rel}: ${label}`);
    }
    const goalMatch = rel.match(/^(?:prompts\/t3|local-skills\/orchestrating-gsd\/references\/goals)\/([a-z0-9-]+)\.md$/);
    if (goalMatch && UNATTENDED_T3_GOALS.has(goalMatch[1])) {
      m.anyQuickDiscussRe.lastIndex = 0;
      if (m.anyQuickDiscussRe.test(raw)) {
        addFinding('gsd-core-usage-accuracy-errors', `${rel}: interactive --discuss inside unattended T3 goal`);
      }
    }
  }
  const orchRaw = readRel('local-skills/orchestrating-gsd/SKILL.md') || '';
  for (const dir of ['~/.gemini/config/skills/', '~/.config/opencode/skills/', '~/.agents/skills/']) {
    if (!orchRaw.includes(dir)) {
      addFinding('gsd-core-usage-accuracy-errors', `local-skills/orchestrating-gsd/SKILL.md missing runtime skill dir "${dir}"`);
    }
  }

  // 15. autonomous-delusional-loop-errors
  const autoFiles = [
    'local-skills/improving-autonomously/SKILL.md',
    'local-skills/improving-autonomously/references/autonomous-loop.md',
    'prompts/t3/improve-autonomously.md',
    'local-skills/orchestrating-gsd/references/goals/improve-autonomously.md',
  ];
  const autoCombined = autoFiles.map((f) => readRel(f) || '').join('\n');
  for (const req of [
    'Tame Ceiling',
    '10x Stretch Lever',
    'Hard Invariants',
    'External',
    '/gsd-phase',
    '/gsd-quick --validate',
    '/gsd-fast',
    '--no-transition',
    'Automatable Software',
    'External / Operator Gates',
    'choking',
    'codebase',
    'without losing features',
    'before/after benchmarks',
  ]) {
    if (!autoCombined.toLowerCase().includes(req.toLowerCase())) {
      addFinding('autonomous-delusional-loop-errors', `improving-autonomously surfaces missing "${req}"`);
    }
  }

  // 16. parallelism-and-host-saturation-errors
  for (const rel of [
    'skills/supervising-cockpit/references/routing-and-gates.md',
    'local-skills/orchestrating-gsd/SKILL.md',
    'templates/profiles/remote-compute-fleet.md',
  ]) {
    const raw = readRel(rel) || '';
    if (!/headroom/i.test(raw) || !/parallel/i.test(raw) || !/test shards/i.test(raw) || !/sessionCaps/.test(raw)) {
      addFinding(
        'parallelism-and-host-saturation-errors',
        `${rel}: must require measuring headroom and fanning out parallel workstreams & test shards within sessionCaps`
      );
    }
  }

  // 17. live-ui-verification-errors
  const uiCombined = [
    'local-skills/verifying-live-ui/SKILL.md',
    'local-skills/verifying-live-ui/references/ui-checks-and-thresholds.md',
    'skills/auditing-visual-ui/SKILL.md',
    'skills/auditing-visual-ui/references/live-e2e-and-media.md',
    'templates/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md',
    'templates/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md',
  ]
    .map((f) => readRel(f) || '')
    .join('\n');
  for (const req of [
    'executed_specs / total_specs',
    'tested_scenarios / declared_scenarios',
    'overflow-x-auto',
    'scrollWidth > clientWidth',
    'scrollWidth <= clientWidth',
    'CLS === 0',
    'naturalWidth > 0',
    '>= 5s',
    't.skip',
    'same-scenario',
    'could_not_look',
    'NOT RUN',
    '.cache/e2e-media/',
    'docs/audits/ui-reviews/',
    ...REQUIRED_E2E_TAXONOMY_CODES,
  ]) {
    if (!uiCombined.toLowerCase().includes(req.toLowerCase())) {
      addFinding('live-ui-verification-errors', `live UI verification surfaces missing "${req}"`);
    }
  }

  // 18. drive-runtime-boundary-errors
  const driveCombined = [
    'skills/syncing-drive-research/SKILL.md',
    'skills/syncing-drive-research/references/rclone-sync.md',
    'docs/gdrive-project-schema.md',
  ]
    .map((f) => readRel(f) || '')
    .join('\n');
  for (const req of [
    'Skills/',
    'Prompts/',
    'Templates/',
    'Local-Skills/',
    'gdrive-project-schema.md',
    'Projects/agent-overwatch/',
    'handoffs/',
    '_COMPLETE.json',
    'rclone check',
    '--one-way --size-only',
    '10s',
    '20s',
    '40s',
  ]) {
    if (!driveCombined.includes(req)) {
      addFinding('drive-runtime-boundary-errors', `Drive sync/schema surfaces missing "${req}"`);
    }
  }

  // 19. lean-handoff-dump-errors
  const cockpitSkill = readRel('skills/supervising-cockpit/SKILL.md') || '';
  const handoffRef = readRel('skills/supervising-cockpit/references/session-handoff.md') || '';
  const handoffPrompt = readRel('prompts/web/handoff-dump.md') || '';
  if (!cockpitSkill.includes('references/session-handoff.md')) {
    addFinding('lean-handoff-dump-errors', 'skills/supervising-cockpit/SKILL.md missing link to references/session-handoff.md');
  }
  const handoffCombined = `${handoffRef}\n${handoffPrompt}`;
  for (const req of [
    '<= 20',
    '00-index-and-resume.md',
    '01-git-and-gsd-state.md',
    '02-directives-and-gates.md',
    '03-active-fleet-and-infra.md',
    '04-verify-and-next-actions.md',
    '_COMPLETE.json',
    'handoffs/',
  ]) {
    if (!handoffRef.includes(req) || !handoffPrompt.includes(req)) {
      addFinding('lean-handoff-dump-errors', `handoff ref/prompt missing "${req}"`);
    }
  }
  if (!/secret/i.test(handoffCombined)) {
    addFinding('lean-handoff-dump-errors', 'handoff docs must enforce secret scrubbing');
  }
  for (const rel of [
    'skills/supervising-cockpit/references/session-handoff.md',
    'prompts/web/handoff-resume.md',
    'prompts/web/handoff-dump.md',
  ]) {
    if (!(readRel(rel) || '').includes('Turn 2')) {
      addFinding('lean-handoff-dump-errors', `${rel}: missing Turn 2 fresh-chat MCP activation rule`);
    }
  }

  // 20. proactive-web-skill-errors
  const handoffLine = '@LocalPC @T3 Code @supervising-cockpit @syncing-drive-research';
  if (!/proactive/i.test(cockpitSkill) || !/plain-English/i.test(cockpitSkill)) {
    addFinding('proactive-web-skill-errors', 'skills/supervising-cockpit/SKILL.md missing proactive plain-English intent routing');
  }
  if (!cockpitSkill.includes('Turn 2')) {
    addFinding('proactive-web-skill-errors', 'skills/supervising-cockpit/SKILL.md missing Turn 2 fresh-chat MCP activation rule');
  }
  if (!savedInfoRaw || !/proactively/i.test(savedInfoRaw) || !savedInfoRaw.includes('@supervising-cockpit')) {
    addFinding('proactive-web-skill-errors', 'skills/INSTRUCTIONS-FOR-GEMINI.md missing proactive gerund skill routing');
  }
  if (!savedInfoRaw || !savedInfoRaw.includes('Turn 2')) {
    addFinding('proactive-web-skill-errors', 'skills/INSTRUCTIONS-FOR-GEMINI.md missing Turn 2 fresh-chat MCP activation rule');
  }
  for (const rel of [
    'skills/supervising-cockpit/references/session-handoff.md',
    'prompts/web/handoff-dump.md',
    'prompts/web/handoff-resume.md',
  ]) {
    if (!(readRel(rel) || '').includes(handoffLine)) {
      addFinding('proactive-web-skill-errors', `${rel}: missing aligned handoff line "${handoffLine}"`);
    }
  }

  // 21. commit-hygiene-and-safety-errors
  for (const rel of [
    'templates/AGENTS.md',
    'skills/supervising-cockpit/references/routing-and-gates.md',
    'local-skills/orchestrating-gsd/SKILL.md',
    'docs/authoring-guide.md',
  ]) {
    const raw = readRel(rel) || '';
    if (!/Conventional Commits/i.test(raw)) {
      addFinding('commit-hygiene-and-safety-errors', `${rel}: missing technical Conventional Commits rule`);
    }
  }
  for (const rel of [
    'templates/AGENTS.md',
    'skills/supervising-cockpit/SKILL.md',
    'local-skills/orchestrating-gsd/SKILL.md',
    'docs/authoring-guide.md',
  ]) {
    const raw = readRel(rel) || '';
    if (!/git push/i.test(raw) || !/approval/i.test(raw)) {
      addFinding('commit-hygiene-and-safety-errors', `${rel}: missing operator approval safety boundary`);
    }
  }

  // 22. compiled-sheets-fresh-errors
  for (const [name, expected] of Object.entries(renderedSheets)) {
    const actual = readRel(`prompts/${name}`);
    if (actual !== expected) {
      addFinding('compiled-sheets-fresh-errors', `prompts/${name} is out of date`);
    }
  }

  // 23. required-files-present-errors
  for (const rel of REQUIRED_FILES) {
    if (!fs.existsSync(path.join(REPO_ROOT, ...rel.split('/')))) {
      addFinding('required-files-present-errors', `Missing required file ${rel}`);
    }
  }

  // 24. manifest-completeness-errors
  const checkDirParity = (dirAbs, expectedSlugs, label) => {
    if (!fs.existsSync(dirAbs)) {
      addFinding('manifest-completeness-errors', `Missing directory ${label}`);
      return;
    }
    const actual = fs
      .readdirSync(dirAbs)
      .filter((f) => f.endsWith('.md'))
      .map((f) => f.slice(0, -3))
      .sort();
    const expected = [...expectedSlugs].sort();
    const missing = expected.filter((s) => !actual.includes(s));
    const extra = actual.filter((s) => !expected.includes(s));
    if (missing.length) addFinding('manifest-completeness-errors', `${label} missing: [${missing.join(', ')}]`);
    if (extra.length) addFinding('manifest-completeness-errors', `${label} unlisted: [${extra.join(', ')}]`);
  };
  checkDirParity(PROMPTS_WEB_DIR, WEB_PROMPT_ORDER, 'prompts/web/');
  checkDirParity(PROMPTS_T3_DIR, T3_PROMPT_ORDER, 'prompts/t3/');
  checkDirParity(GOALS_REF_DIR, T3_PROMPT_ORDER, 'local-skills/orchestrating-gsd/references/goals/');
  const strayPrompts = fs
    .readdirSync(PROMPTS_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md') && !GENERATED_PROMPT_FILES.has(e.name))
    .map((e) => e.name);
  if (strayPrompts.length) {
    addFinding('manifest-completeness-errors', `Unexpected root prompt files: [${strayPrompts.join(', ')}]`);
  }

  // 25. zero-retired-dirs-errors
  for (const rel of RETIRED_PATHS) {
    if (fs.existsSync(path.join(REPO_ROOT, ...rel.split('/')))) {
      addFinding('zero-retired-dirs-errors', `Retired path still exists on disk: ${rel}`);
    }
  }

  for (const key of CHECK_ORDER) {
    console.log(`  ${`${key}:`.padEnd(42)} ${counts[key]}`);
  }
  const totalFindings = Object.values(counts).reduce((a, b) => a + b, 0);
  if (totalFindings === 0) {
    console.log('PASS: 0 findings across all checks.');
    process.exit(0);
  }
  for (const f of findings) console.error(f);
  console.error(`FAIL: ${totalFindings} finding(s) detected.`);
  process.exit(1);
}

main();
