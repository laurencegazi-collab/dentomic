param(
    [string]$Runtime,
    [string]$Edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    [switch]$Verify
)
$ErrorActionPreference = 'Stop'
try {
    $root = Split-Path -Parent $PSScriptRoot
    . (Join-Path $PSScriptRoot 'preview_runtime.ps1')
    $resolved = Resolve-DentomicPreviewNode -Runtime $Runtime -Browser
    $archive = Get-ChildItem -Path (Join-Path $root 'operations/working/application-integration-*/Dentomic-Frontend-*-integration-*.zip') -File |
        Where-Object Name -match '^Dentomic-Frontend-\d{4}-\d{2}-\d{2}-integration-\d+\.zip$' |
        Sort-Object Name -Descending | Select-Object -First 1
    if (!$archive) { throw 'No matching integrated frontend archive was found in operations/working.' }
    $guard = Join-Path $root 'inputs/application/t/tests/offline-network-guard.mjs'
    $harness = Join-Path $root 'tests/test_packaged_browser.mjs'
    foreach ($path in @($Edge,$guard,$harness)) {
        if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Required file is missing: $path" }
    }
    $target = Join-Path ([IO.Path]::GetTempPath()) ('dentomic-fictional-preview-' + [guid]::NewGuid())
    Expand-Archive -LiteralPath $archive.FullName -DestinationPath $target
    $manifest = Get-Content -LiteralPath (Join-Path $target 'CANDIDATE-MANIFEST.json') -Raw | ConvertFrom-Json
    if ($archive.Name -ne "Dentomic-Frontend-$($manifest.date)-$($manifest.revision).zip") { throw 'Archive identifier does not match its manifest.' }
    foreach ($item in $manifest.files.PSObject.Properties) {
        if ((Get-FileHash -LiteralPath (Join-Path $target $item.Name)).Hash -ne $item.Value) { throw "Candidate integrity check failed: $($item.Name)" }
    }
    $env:DENTOMIC_PLAYWRIGHT = $resolved.Playwright
    $env:DENTOMIC_EDGE = $Edge
    $env:AWS_EC2_METADATA_DISABLED = 'true'
    Write-Host "Fictional clinical candidate: $($archive.Name)"
    $options = @()
    if (!$Verify) { $options += '--preview' }
    $guardUri = ([uri]::new($guard)).AbsoluteUri
    & $resolved.Node --import $guardUri $harness $target @options
    if ($LASTEXITCODE -ne 0) { throw "The clinical preview exited with code $LASTEXITCODE. See the browser error above." }
} catch {
    Write-Error -Message ("Dentomic clinical preview failed: " + $_.Exception.Message) -ErrorAction Continue
    exit 1
}
