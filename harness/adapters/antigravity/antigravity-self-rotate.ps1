# Strict ToS-compliant in-session self-rotation helper for Antigravity Desktop (Windows PowerShell).
# MUST ONLY be executed from INSIDE an active Antigravity session's own shell where Antigravity natively
# injects ANTIGRAVITY_LS_ADDRESS, ANTIGRAVITY_CSRF_TOKEN, and ANTIGRAVITY_PROJECT_ID (see builtin/skills/conversations/SKILL.md).
param(
  [Parameter(Mandatory = $true)][string]$Title,
  [Parameter(Mandatory = $true)][string]$Model,
  [string]$PromptText = "",
  [string]$PromptFile = "",
  [string]$ProjectId = "",
  [switch]$NoGoal,
  [switch]$ArchiveCurrent
)

$ErrorActionPreference = "Stop"
$resolvedProjectId = if ($ProjectId) { $ProjectId } else { $env:ANTIGRAVITY_PROJECT_ID }
if (-not $env:ANTIGRAVITY_LS_ADDRESS -or -not $env:ANTIGRAVITY_CSRF_TOKEN -or -not $resolvedProjectId) {
  throw "Missing Antigravity in-session environment variables (ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN / ANTIGRAVITY_PROJECT_ID). Run strictly from inside an active Antigravity session."
}

if (-not $PromptText -and $PromptFile) {
  $PromptText = Get-Content -LiteralPath $PromptFile -Raw -Encoding UTF8
}
if (-not $PromptText -or -not $PromptText.Trim()) {
  throw "Missing prompt content. Supply -PromptText or -PromptFile."
}

$headers = @{
  "Content-Type"             = "application/json"
  "Connect-Protocol-Version" = "1"
  "x-antigravity-csrf-token" = $env:ANTIGRAVITY_CSRF_TOKEN
}

$normalizedPrompt = $PromptText
if (-not $NoGoal) {
  if ($PromptText -cmatch '^\s*\[/goal\]\(slashCommand;goal\)(?=\s|$)') {
    $normalizedPrompt = $PromptText
  } elseif ($PromptText -cmatch '^(\s*)/goal(?=\s|$)') {
    $normalizedPrompt = $PromptText -creplace '^(\s*)/goal(?=\s|$)', '$1[/goal](slashCommand;goal)'
  } else {
    $normalizedPrompt = '[/goal](slashCommand;goal) ' + $PromptText.TrimStart()
  }
}

$createBody = @{
  projectId = $resolvedProjectId
  title     = $Title
  model     = $Model
  tags      = @("handoff-rotation")
  prompt    = @(@{ text = $normalizedPrompt })
} | ConvertTo-Json -Depth 6

$created = Invoke-RestMethod -Method Post -Uri "http://$($env:ANTIGRAVITY_LS_ADDRESS)/product.v1.ConversationService/CreateConversation" -Headers $headers -Body $createBody

if ($ArchiveCurrent -and $env:ANTIGRAVITY_CONVERSATION_ID) {
  $archBody = @{
    conversationId = $env:ANTIGRAVITY_CONVERSATION_ID
    annotations    = @{ archived = $true }
  } | ConvertTo-Json -Depth 5
  Invoke-RestMethod -Method Post -Uri "http://$($env:ANTIGRAVITY_LS_ADDRESS)/product.v1.ConversationService/UpdateConversation" -Headers $headers -Body $archBody | Out-Null
}

Write-Output ("ROTATED_TO_CONVERSATION=" + $created.conversation.id)
