#!/usr/bin/env bash
# Strict ToS-compliant in-session self-rotation helper for Antigravity Desktop (POSIX bash).
set -euo pipefail

TITLE="${1:?Usage: antigravity-self-rotate.sh <title> <model> <prompt_file>}"
MODEL="${2:?Missing model argument}"
PROMPT_FILE="${3:?Missing prompt_file argument}"

if [[ -z "${ANTIGRAVITY_LS_ADDRESS:-}" || -z "${ANTIGRAVITY_CSRF_TOKEN:-}" || -z "${ANTIGRAVITY_PROJECT_ID:-}" ]]; then
  echo "Error: Missing Antigravity in-session environment variables." >&2
  exit 1
fi

PAYLOAD="$(node -e '
  const fs = require("node:fs");
  const raw = fs.readFileSync(process.argv[3], "utf8");
  const normalizedPrompt = raw.replace(/^(\s*)\/goal(?=\s|$)/, "$1[/goal](slashCommand;goal)");
  console.log(JSON.stringify({
    projectId: process.env.ANTIGRAVITY_PROJECT_ID,
    title: process.argv[1],
    model: process.argv[2],
    tags: ["handoff-rotation"],
    prompt: [{ text: normalizedPrompt }]
  }));
' "$TITLE" "$MODEL" "$PROMPT_FILE")"

curl -sS -X POST "http://${ANTIGRAVITY_LS_ADDRESS}/product.v1.ConversationService/CreateConversation" \
  -H "Content-Type: application/json" \
  -H "Connect-Protocol-Version: 1" \
  -H "x-antigravity-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d "$PAYLOAD"
