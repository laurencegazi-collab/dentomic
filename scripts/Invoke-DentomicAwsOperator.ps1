[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('budget','production','staging')][string]$Scope,
    [Parameter(Mandatory)][ValidateSet('preflight','review','apply','verify','rollback')][string]$Mode,
    [Parameter(Mandatory)][string]$Profile,
    [string]$Approval,
    [string]$Evidence,
    [string]$Manifest,
    [string]$SupplierConfirmation,
    [switch]$CostSnapshot,
    [switch]$Commitments
)
$ErrorActionPreference = 'Stop'
if ([Security.Principal.WindowsIdentity]::GetCurrent().User.Value -eq 'S-1-5-21-1457256964-3864866578-2821063868-1001') {
    throw 'Run under a separate founder-controlled Windows sign-in. Do not sign in to privileged SSO as the Codex workspace user.'
}
$pythonCommand = Get-Command py.exe -ErrorAction SilentlyContinue
$pythonFlags = @()
if ($pythonCommand) {
    $pythonFlags = @('-3')
} else {
    $pythonCommand = Get-Command python.exe -ErrorAction SilentlyContinue
}
if (!$pythonCommand) { throw 'Python 3 is required in this operator Windows sign-in.' }
if ($Scope -eq 'budget' -and $Mode -eq 'apply' -and !$SupplierConfirmation) {
    $confirmed = Read-Host 'After checking AWS pending costs, commitments and Speechmatics pending charges and top-ups, and recording known exposure in the ledger, type RECONCILED'
    if ($confirmed -cne 'RECONCILED') { throw 'Budget apply held for supplier reconciliation.' }
    $ledger = Join-Path (Split-Path $PSScriptRoot) 'operations/working/testing-expenditure.csv'
    $SupplierConfirmation = Join-Path ([IO.Path]::GetTempPath()) ('dentomic-reconciliation-' + [guid]::NewGuid() + '.json')
    @{
        reference = 'FIN-STG-20261204-01'
        date = [DateTime]::UtcNow.ToString('yyyy-MM-dd')
        ledger_sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $ledger).Hash.ToLowerInvariant()
        aws_pending_costs_reconciled = $true
        supplier_commitments_checked = $true
        speechmatics_pending_and_topups_checked = $true
        known_exposure_recorded = $true
    } | ConvertTo-Json | Set-Content -Encoding ascii -LiteralPath $SupplierConfirmation
}
$argsForOperator = @('--scope', $Scope, '--mode', $Mode, '--profile', $Profile)
if ($Approval) { $argsForOperator += @('--approval', $Approval) }
if ($Evidence) { $argsForOperator += @('--evidence', $Evidence) }
if ($Manifest) { $argsForOperator += @('--manifest', $Manifest) }
if ($SupplierConfirmation) { $argsForOperator += @('--supplier-confirmation', $SupplierConfirmation) }
if ($CostSnapshot) { $argsForOperator += '--cost-snapshot' }
if ($Commitments) { $argsForOperator += '--commitments' }
if ($Mode -in 'apply','rollback') {
    $confirmation = Read-Host "Type $($Mode.ToUpperInvariant()) to proceed with the reviewed $Scope operation"
    if ($confirmation -cne $Mode.ToUpperInvariant()) { throw 'Operation cancelled.' }
}
& $pythonCommand.Source @pythonFlags -B (Join-Path $PSScriptRoot 'dentomic_aws_operator.py') @argsForOperator
if ($LASTEXITCODE -ne 0) { throw "Operator exited with code $LASTEXITCODE. Review the screened evidence." }
