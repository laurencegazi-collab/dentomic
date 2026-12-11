function Resolve-DentomicPreviewNode {
    param([string]$Runtime, [switch]$Browser)
    $candidates = @()
    if ($Runtime) {
        $candidates += Join-Path $Runtime 'node/bin/node.exe'
    } else {
        $candidates += @(Get-Command node.exe -All -ErrorAction SilentlyContinue | ForEach-Object Source)
        try {
            $candidates += @(Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction Stop 2>$null |
                Where-Object InstallLocation | Sort-Object Version -Descending |
                ForEach-Object { Join-Path $_.InstallLocation 'dependencies/node/bin/node.exe' })
        } catch { }
        $candidates += 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1204-861-0_26.1204.861.0_x64__3k8sg7r9htsxt/dependencies/node/bin/node.exe'
    }
    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        if (!(Test-Path -LiteralPath $candidate -PathType Leaf)) { continue }
        $playwright = Join-Path (Split-Path -Parent (Split-Path -Parent $candidate)) 'node_modules/playwright'
        if ($Browser -and !(Test-Path -LiteralPath (Join-Path $playwright 'package.json'))) { continue }
        try {
            $probe = if ($Browser) { 'process.stdout.write(process.versions.node)' } else { 'require("node:sqlite"); process.stdout.write(process.versions.node)' }
            $version = & $candidate --disable-warning=ExperimentalWarning -e $probe 2>$null
            if ($LASTEXITCODE -eq 0 -and $version) {
                return @{ Node = $candidate; Playwright = $playwright; Version = $version }
            }
        } catch { continue }
    }
    $requirement = if ($Browser) { 'Node with bundled Playwright' } else { 'Node with the built-in node:sqlite module' }
    throw "Could not start $requirement. Checked the configured runtime and available Node executables."
}
