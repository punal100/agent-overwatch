#!/usr/bin/env bash
# Strict ToS-compliant in-session self-rotation helper for Antigravity Desktop (POSIX bash).
set -euo pipefail

NO_GOAL="0"
PROJECT_ID="${ANTIGRAVITY_PROJECT_ID:-}"
POSITIONAL=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-goal)
      NO_GOAL="1"
      shift
      ;;
    --project-id)
      PROJECT_ID="${2:?Missing value for --project-id}"
      shift 2
      ;;
    --)
      shift
      while [[ $# -gt 0 ]]; do POSITIONAL+=("$1"); shift; done
      ;;
    -*)
      echo "Error: Unknown option '$1'. Usage: antigravity-self-rotate.sh [--no-goal] [--project-id <id>] <title> <model> <prompt_file>" >&2
      exit 1
      ;;
    *)
      POSITIONAL+=("$1")
      shift
      ;;
  esac
done

TITLE="${POSITIONAL[0]:?Usage: antigravity-self-rotate.sh [--no-goal] [--project-id <id>] <title> <model> <prompt_file>}"
MODEL="${POSITIONAL[1]:?Missing model argument}"
PROMPT_FILE="${POSITIONAL[2]:?Missing prompt_file argument}"

if [[ -z "${ANTIGRAVITY_LS_ADDRESS:-}" || -z "${ANTIGRAVITY_CSRF_TOKEN:-}" || -z "${PROJECT_ID:-}" ]]; then
  echo "Error: Missing Antigravity in-session environment variables." >&2
  exit 1
fi

PAYLOAD="$(node -e '
  const fs = require("node:fs");
  const raw = fs.readFileSync(process.argv[3], "utf8");
  if (!raw.trim()) {
    console.error("Error: Prompt file is empty.");
    process.exit(1);
  }
  const noGoal = process.argv[4] === "1";
  const projectId = process.argv[5];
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
    title: process.argv[1],
    model: process.argv[2],
    tags: ["handoff-rotation"],
    prompt: [{ text: normalizedPrompt }]
  }));
' "$TITLE" "$MODEL" "$PROMPT_FILE" "$NO_GOAL" "$PROJECT_ID")"

curl -sS -X POST "http://${ANTIGRAVITY_LS_ADDRESS}/product.v1.ConversationService/CreateConversation" \
  -H "Content-Type: application/json" \
  -H "Connect-Protocol-Version: 1" \
  -H "x-antigravity-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d "$PAYLOAD"
