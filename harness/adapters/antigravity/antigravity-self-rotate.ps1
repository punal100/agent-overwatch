# Strict ToS-compliant in-session self-rotation helper for Antigravity Desktop (Windows PowerShell).
# MUST ONLY be executed from INSIDE an active Antigravity session's own shell where Antigravity natively
# injects ANTIGRAVITY_LS_ADDRESS, ANTIGRAVITY_CSRF_TOKEN, and ANTIGRAVITY_PROJECT_ID (see builtin/skills/conversations/SKILL.md).
param(
  [Parameter(Mandatory = $true)][string]$Title,
  [Parameter(Mandatory = $true)][string]$Model,
  [Parameter(Mandatory = $true)][string]$PromptText,
  [switch]$ArchiveCurrent
)

$ErrorActionPreference = "Stop"
if (-not $env:ANTIGRAVITY_LS_ADDRESS -or -not $env:ANTIGRAVITY_CSRF_TOKEN -or -not $env:ANTIGRAVITY_PROJECT_ID) {
  throw "Missing Antigravity in-session environment variables (ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN / ANTIGRAVITY_PROJECT_ID). Run strictly from inside an active Antigravity session."
}

$headers = @{
  "Content-Type"             = "application/json"
  "Connect-Protocol-Version" = "1"
  "x-antigravity-csrf-token" = $env:ANTIGRAVITY_CSRF_TOKEN
}

$normalizedPrompt = $PromptText -creplace '^(\s*)/goal(?=\s|$)', '$1[/goal](slashCommand;goal)'

$createBody = @{
  projectId = $env:ANTIGRAVITY_PROJECT_ID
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
