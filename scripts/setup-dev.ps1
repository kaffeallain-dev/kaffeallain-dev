[CmdletBinding()]
param(
    [switch]$SkipTools,
    [switch]$IncludeCloudTools,
    [switch]$ForceNpmInstall,
    [switch]$SkipChecks,
    [switch]$RunTests
)

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $RepoRoot

function Write-Info([string]$Msg) { Write-Host "[INFO] $Msg" -ForegroundColor Cyan }
function Write-Ok([string]$Msg)   { Write-Host "[OK]   $Msg" -ForegroundColor Green }
function Write-Warn([string]$Msg) { Write-Host "[WARN] $Msg" -ForegroundColor Yellow }
function Write-Err([string]$Msg)  { Write-Host "[ERR]  $Msg" -ForegroundColor Red }

function Find-Exe([string]$Name, [string[]]$FallbackPaths) {
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    foreach ($p in $FallbackPaths) {
        if ($p -and (Test-Path $p)) { return $p }
    }
    return $null
}

function Install-WingetPackage([string]$Id, [string]$Label) {
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if (-not $winget) {
        Write-Warn "winget is not available. Install $Label manually."
        return $false
    }
    Write-Info "Installing $Label ($Id) via winget (user scope)..."
    & $winget.Source install --id $Id -e --source winget --scope user --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -eq 0) { return $true }

    Write-Warn "User-scope install for $Label returned exit code $LASTEXITCODE; retrying default scope..."
    & $winget.Source install --id $Id -e --source winget --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -eq 0) { return $true }

    Write-Warn "Could not install $Label automatically (exit code $LASTEXITCODE). Try running PowerShell as Administrator."
    return $false
}

Write-Host ""
Write-Host "=== MboaFit Windows Setup ===" -ForegroundColor Green
Write-Info "Workspace: $RepoRoot"

# 1. Node.js 22+
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Err "Node.js is not installed. Install Node.js 22+ (winget install --id OpenJS.NodeJS.LTS -e) and re-run."
    exit 1
}
$nodeVerRaw = (& $nodeCmd.Source -v).Trim()
$nodeMajor = 0
if ($nodeVerRaw -match '^v(\d+)\.') { $nodeMajor = [int]$Matches[1] }
if ($nodeMajor -lt 22) {
    Write-Err "Node.js $nodeVerRaw detected; Node.js 22+ is required."
    exit 1
}
Write-Ok "Node.js $nodeVerRaw"

$npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npmCmd) {
    Write-Err "npm.cmd not found on PATH."
    exit 1
}
$npmVer = (& $npmCmd.Source -v).Trim()
Write-Ok "npm $npmVer"

# 2. Git & GitHub CLI
$gitPaths = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd\git.exe'),
    'C:\Program Files\Git\cmd\git.exe'
)
$ghPaths = @(
    (Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links\gh.exe'),
    (Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages\GitHub.cli_Microsoft.Winget.Source_8wekyb3d8bbwe\bin\gh.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\GitHub CLI\gh.exe'),
    'C:\Program Files\GitHub CLI\gh.exe'
)

$gitExe = Find-Exe 'git' $gitPaths
if (-not $gitExe -and -not $SkipTools) {
    [void](Install-WingetPackage 'Git.Git' 'Git for Windows')
    $gitExe = Find-Exe 'git' $gitPaths
}
if ($gitExe) { Write-Ok "Git: $(& $gitExe --version)" } else { Write-Warn "Git not found." }

$ghExe = Find-Exe 'gh' $ghPaths
if (-not $ghExe -and -not $SkipTools) {
    [void](Install-WingetPackage 'GitHub.cli' 'GitHub CLI')
    $ghExe = Find-Exe 'gh' $ghPaths
}
if ($ghExe) {
    $ghFirst = (& $ghExe --version | Select-Object -First 1)
    Write-Ok "GitHub CLI: $ghFirst"
} else {
    Write-Warn "GitHub CLI (gh) not found."
}

# 3. Optional cloud deployment tools
if ($IncludeCloudTools) {
    $gcloudPaths = @(
        (Join-Path $env:LOCALAPPDATA 'Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd'),
        'C:\Program Files (x86)\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd'
    )
    $gcloudExe = Find-Exe 'gcloud' $gcloudPaths
    if (-not $gcloudExe) {
        [void](Install-WingetPackage 'Google.CloudSDK' 'Google Cloud CLI')
        $gcloudExe = Find-Exe 'gcloud' $gcloudPaths
    }
    if ($gcloudExe) { Write-Ok "gcloud installed ($gcloudExe)" } else { Write-Warn "gcloud not found." }

    $firebaseExe = Find-Exe 'firebase.cmd' @((Join-Path $env:APPDATA 'npm\firebase.cmd'))
    if (-not $firebaseExe) {
        Write-Info "Installing firebase-tools globally via npm..."
        & $npmCmd.Source install -g firebase-tools
        if ($LASTEXITCODE -ne 0) {
            Write-Warn "Global firebase-tools install failed (exit $LASTEXITCODE). You can still use: npx -y firebase-tools@latest"
        }
        $firebaseExe = Find-Exe 'firebase.cmd' @((Join-Path $env:APPDATA 'npm\firebase.cmd'))
    }
    if ($firebaseExe) { Write-Ok "Firebase CLI installed ($firebaseExe)" }
}

# 4. Environment file (never overwrite or print secrets)
$envFile = Join-Path $RepoRoot '.env'
$envExample = Join-Path $RepoRoot '.env.example'
if (-not (Test-Path $envFile)) {
    if (Test-Path $envExample) {
        Copy-Item $envExample $envFile
        Write-Warn "Created .env from .env.example. Set GEMINI_API_KEY inside .env before testing AI food scanning."
    } else {
        Write-Warn ".env and .env.example are both missing."
    }
} else {
    Write-Ok ".env already exists (left untouched; no values printed)."
}

# 5. Check npm dependencies while protecting @rollup/wasm-node on Windows
$depCheckScript = @'
const fs = require('fs');
const path = require('path');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const all = Object.assign({}, pkg.dependencies || {}, pkg.devDependencies || {});
const missing = [];
for (const name of Object.keys(all)) {
  if (!fs.existsSync(path.join('node_modules', name, 'package.json'))) missing.push(name);
}
let rollupInfo = 'missing';
const rollupPkgPath = path.join('node_modules', 'rollup', 'package.json');
if (fs.existsSync(rollupPkgPath)) {
  const rp = JSON.parse(fs.readFileSync(rollupPkgPath, 'utf8'));
  rollupInfo = rp.name + '@' + rp.version;
}
console.log(JSON.stringify({ total: Object.keys(all).length, missing, rollupInfo }));
'@
$depStatus = (& $nodeCmd.Source -e $depCheckScript) | ConvertFrom-Json
$missingDeps = @($depStatus.missing | Where-Object { $_ })

if ($missingDeps.Count -eq 0 -and -not $ForceNpmInstall) {
    Write-Ok "All $($depStatus.total) npm packages present (rollup: $($depStatus.rollupInfo))."
    if ($depStatus.rollupInfo -like '@rollup/wasm-node@*') {
        Write-Info "Skipped npm install to preserve @rollup/wasm-node (Windows Application Control safe). Pass -ForceNpmInstall to override."
    }
} else {
    if ($missingDeps.Count -gt 0) {
        Write-Info "Missing packages: $($missingDeps -join ', ')"
    }
    if (Test-Path (Join-Path $RepoRoot 'package-lock.json')) {
        Write-Info "Running npm ci..."
        & $npmCmd.Source ci
    } else {
        Write-Info "Running npm install..."
        & $npmCmd.Source install
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Err "Dependency installation failed (exit code $LASTEXITCODE)."
        Write-Warn "If Windows Application Control blocks @rollup/rollup-win32-x64-msvc, keep @rollup/wasm-node in node_modules/rollup (see README.md)."
        exit $LASTEXITCODE
    }
    Write-Ok "Dependencies installed."
}

# 6. Check package.json vs package-lock.json sync (critical for Dockerfile npm ci)
$lockPath = Join-Path $RepoRoot 'package-lock.json'
if (Test-Path $lockPath) {
    $lockCheckScript = @'
const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const root = (lock.packages && lock.packages['']) || {};
const diffs = [];
for (const section of ['dependencies', 'devDependencies']) {
  const pSec = pkg[section] || {};
  const lSec = root[section] || {};
  const keys = new Set([...Object.keys(pSec), ...Object.keys(lSec)]);
  for (const k of keys) {
    if (pSec[k] !== lSec[k]) diffs.push(`${section}.${k}: pkg=${pSec[k]} lock=${lSec[k]}`);
  }
}
console.log(JSON.stringify({ diffs }));
'@
    $lockStatus = (& $nodeCmd.Source -e $lockCheckScript) | ConvertFrom-Json
    $lockDiffs = @($lockStatus.diffs | Where-Object { $_ })
    if ($lockDiffs.Count -eq 0) {
        Write-Ok "package-lock.json is in sync with package.json."
    } else {
        Write-Warn "package-lock.json drift detected ($($lockDiffs.Count) mismatch(es)):"
        foreach ($d in $lockDiffs) { Write-Warn "  - $d" }
        Write-Warn "Run: npm.cmd install --package-lock-only --ignore-scripts"
    }
} else {
    Write-Warn "package-lock.json not found. Run: npm.cmd install --package-lock-only --ignore-scripts"
}

# 7. Type-check & build
if (-not $SkipChecks) {
    Write-Info "Running TypeScript check (npm run lint)..."
    & $npmCmd.Source run lint
    if ($LASTEXITCODE -ne 0) { Write-Err "lint failed."; exit $LASTEXITCODE }
    Write-Ok "TypeScript check passed."

    Write-Info "Running production build (npm run build)..."
    & $npmCmd.Source run build
    if ($LASTEXITCODE -ne 0) { Write-Err "build failed."; exit $LASTEXITCODE }
    Write-Ok "Production build passed."
}

# 8. Optional test suite
if ($RunTests) {
    Write-Info "Running all test suites (npm run test:all)..."
    & $npmCmd.Source run test:all
    if ($LASTEXITCODE -ne 0) { Write-Err "test:all failed."; exit $LASTEXITCODE }
    Write-Ok "All test suites passed."
}

Write-Host ""
Write-Host "=== Setup Complete ===" -ForegroundColor Green
Write-Host "Next steps:"
Write-Host "  1. Open a new terminal (if Git/gh were just installed) and run: gh auth login"
Write-Host "  2. Start the local app: npm run dev  (http://localhost:3000)"
Write-Host "  3. For Cloud Run + Firebase deployment, see docs/GOOGLE_LAUNCH_GUIDE.md"
