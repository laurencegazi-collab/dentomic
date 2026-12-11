param([string]$Runtime, [switch]$NoOpen, [switch]$WorkspaceRegisters)
$ErrorActionPreference = 'Stop'
try {
    $workspace = Split-Path -Parent $PSScriptRoot
    $entry = Join-Path $workspace 'inputs/application/admin-portal/preview.mjs'
    if (!(Test-Path -LiteralPath $entry -PathType Leaf)) { throw "Preview source is missing: $entry" }
    . (Join-Path $PSScriptRoot 'preview_runtime.ps1')
    $resolved = Resolve-DentomicPreviewNode -Runtime $Runtime
    $url = 'http://127.0.0.1:4188/'
    $expectedRegisters = if ($WorkspaceRegisters) { 'workspace metadata' } else { 'fictional' }
    $launchArguments = '"{0}" --fictional-local' -f $entry
    if ($WorkspaceRegisters) {
        $snapshot = Join-Path $workspace 'compliance/evidence/admin-workspace-registers.json'
        if (!(Test-Path -LiteralPath $snapshot -PathType Leaf)) { throw 'The screened workspace register snapshot has not been exported.' }
        $launchArguments += ' --workspace-registers "{0}"' -f $snapshot
    }
    function Test-AdminPreview {
        try {
            $health = Invoke-RestMethod -Uri ($url + 'preview/health') -TimeoutSec 2
            return ($health.service -eq 'dentomic-admin-preview' -and $health.mode -eq 'fictional' -and $health.revision -eq 5 -and $health.registers -eq $expectedRegisters)
        } catch { return $false }
    }
    if (!(Test-AdminPreview)) {
        $logs = Join-Path ([IO.Path]::GetTempPath()) ('dentomic-admin-launch-' + [guid]::NewGuid())
        New-Item -ItemType Directory -Path $logs | Out-Null
        $stdout = Join-Path $logs 'stdout.log'
        $stderr = Join-Path $logs 'stderr.log'
        Write-Host "Starting fictional Dentomic Administration using Node $($resolved.Version)"
        $process = Start-Process -FilePath $resolved.Node -WorkingDirectory $workspace -ArgumentList $launchArguments -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
        $deadline = [DateTime]::UtcNow.AddSeconds(12)
        do {
            if (Test-AdminPreview) { break }
            $process.Refresh()
            if ($process.HasExited) {
                if (Test-AdminPreview) { break }
                $detail = if (Test-Path -LiteralPath $stderr) { (Get-Content -LiteralPath $stderr -Tail 8) -join [Environment]::NewLine }
                throw "Server exited with code $($process.ExitCode). $detail Log directory: $logs"
            }
            Start-Sleep -Milliseconds 150
        } while ([DateTime]::UtcNow -lt $deadline)
        if (!(Test-AdminPreview)) { throw "No verified response on port 4188. Log directory: $logs" }
    }
    $page = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 4
    if ($page.StatusCode -ne 200 -or $page.Content -notmatch '<title>Dentomic Administration</title>') { throw "The admin page did not return the expected HTTP 200 response." }
    Write-Host "Fictional preview ready (HTTP $($page.StatusCode)): $url"
    Write-Host 'Select Start preview session. No username or password is required.'
    if (!$NoOpen) {
        try { Start-Process $url } catch { Write-Warning "Could not open the default browser. Open $url directly." }
    }
} catch {
    Write-Error -Message ("Dentomic administration preview failed: " + $_.Exception.Message) -ErrorAction Continue
    exit 1
}
