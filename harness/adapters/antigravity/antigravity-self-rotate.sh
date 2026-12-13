#!/usr/bin/env bash
# Strict ToS-compliant in-session self-rotation helper for Antigravity Desktop (POSIX bash).
# Must run inside an active Antigravity session so the LS address, CSRF token, and project
# id are injected by the app. This script never stores or prints those credentials.
set -euo pipefail

NO_GOAL="0"
ARCHIVE_CURRENT="0"
PROJECT_ID="${ANTIGRAVITY_PROJECT_ID:-}"
PROMPT_TEXT=""
POSITIONAL=()

usage() {
  echo "Usage: antigravity-self-rotate.sh [--no-goal] [--archive-current] [--project-id <id>] [--prompt-text <text>] <title> <model> [prompt_file]" >&2
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-goal)
      NO_GOAL="1"
      shift
      ;;
    --archive-current)
      ARCHIVE_CURRENT="1"
      shift
      ;;
    --project-id)
      PROJECT_ID="${2:?Missing value for --project-id}"
      shift 2
      ;;
    --prompt-text)
      PROMPT_TEXT="${2:?Missing value for --prompt-text}"
      shift 2
      ;;
    --)
      shift
      while [[ $# -gt 0 ]]; do POSITIONAL+=("$1"); shift; done
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    -*)
      echo "Error: Unknown option '$1'." >&2
      usage
      exit 1
      ;;
    *)
      POSITIONAL+=("$1")
      shift
      ;;
  esac
done

TITLE="${POSITIONAL[0]:-}"
MODEL="${POSITIONAL[1]:-}"
PROMPT_FILE="${POSITIONAL[2]:-}"
if [[ -z "$TITLE" || -z "$MODEL" ]]; then
  usage
  exit 1
fi
if [[ -z "$PROMPT_TEXT" && -z "$PROMPT_FILE" ]]; then
  echo "Error: Provide --prompt-text or a prompt_file." >&2
  exit 1
fi

MISSING=()
[[ -z "${ANTIGRAVITY_LS_ADDRESS:-}" ]] && MISSING+=("ANTIGRAVITY_LS_ADDRESS")
[[ -z "${ANTIGRAVITY_CSRF_TOKEN:-}" ]] && MISSING+=("ANTIGRAVITY_CSRF_TOKEN")
[[ -z "${PROJECT_ID:-}" ]] && MISSING+=("ANTIGRAVITY_PROJECT_ID / --project-id")
if [[ ${#MISSING[@]} -gt 0 ]]; then
  echo "Error: Missing Antigravity in-session environment: ${MISSING[*]}. Run this only inside an active session." >&2
  exit 1
fi

PAYLOAD="$(node -e '
  const fs = require("node:fs");
  const [, , title, model, promptFile, inlineText, noGoalArg, projectId] = process.argv;
  const raw = inlineText && inlineText.length > 0 ? inlineText : fs.readFileSync(promptFile, "utf8");
  if (!raw.trim()) {
    console.error("Error: Prompt input is empty.");
    process.exit(1);
  }
  const noGoal = noGoalArg === "1";
  let normalizedPrompt = raw;
  if (!noGoal) {
    if (/^\s*\[\/goal\]\(slashCommand;goal\)(?=\s|$)/.test(raw)) {
      normalizedPrompt = raw;
    } else if (/^(\s*)\/goal(?=\s|$)/.test(raw)) {
      normalizedPrompt = raw.replace(/^(\s*)\/goal(?=\s|$)/, "$1[/goal](slashCommand;goal)");
    } else {
      normalizedPrompt = "[/goal](slashCommand;goal) " + raw.trimStart();
    }
  }
  console.log(JSON.stringify({
    projectId,
    title,
    model,
    tags: ["handoff-rotation"],
    prompt: [{ text: normalizedPrompt }]
  }));
' "$TITLE" "$MODEL" "$PROMPT_FILE" "$PROMPT_TEXT" "$NO_GOAL" "$PROJECT_ID")"

RESPONSE="$(curl -sS -X POST "http://${ANTIGRAVITY_LS_ADDRESS}/product.v1.ConversationService/CreateConversation" \
  -H "Content-Type: application/json" \
  -H "Connect-Protocol-Version: 1" \
  -H "x-antigravity-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d "$PAYLOAD")"

CONVERSATION_ID="$(printf '%s' "$RESPONSE" | node -e '
  let input = "";
  process.stdin.on("data", (chunk) => { input += chunk; });
  process.stdin.on("end", () => {
    try {
      const data = JSON.parse(input);
      const id = data.conversationId || (data.conversation && data.conversation.id) || data.id || "";
      if (id) process.stdout.write(String(id));
    } catch {}
  });
')"

if [[ -n "$CONVERSATION_ID" ]]; then
  echo "ROTATED_TO_CONVERSATION=$CONVERSATION_ID"
else
  echo "Error: CreateConversation returned no conversation id." >&2
  printf '%s\n' "$RESPONSE" >&2
  exit 1
fi

if [[ "$ARCHIVE_CURRENT" == "1" && -n "${ANTIGRAVITY_CONVERSATION_ID:-}" ]]; then
  curl -sS -X POST "http://${ANTIGRAVITY_LS_ADDRESS}/product.v1.ConversationService/UpdateConversation" \
    -H "Content-Type: application/json" \
    -H "Connect-Protocol-Version: 1" \
    -H "x-antigravity-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
    -d "{\"projectId\":\"${PROJECT_ID}\",\"conversationId\":\"${ANTIGRAVITY_CONVERSATION_ID}\",\"archived\":true}" >/dev/null
fi
