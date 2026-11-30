# Windows entry point for the local QoreLease Phase 1E demonstration.
# Requires Rust, Foundry and Node >= 22.6 accessible to WSL.
param(
  [switch]$SaveEvidence,
  [string]$Distribution = "Ubuntu"
)

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$log = Join-Path $root "docs/evidence/local-e2e.log"

wsl.exe -d $Distribution --cd $root --exec bash scripts/local-e2e.sh 2>&1 | Tee-Object -Variable output
$code = $LASTEXITCODE
if ($SaveEvidence) {
  $output | Out-File -FilePath $log -Encoding utf8
}
if ($code -ne 0) { exit $code }
