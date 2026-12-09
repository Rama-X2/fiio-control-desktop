param([switch]$PreserveExistingShortcuts, [ValidateSet('x64','ia32')][string[]]$Architecture = @('x64'),
    [ValidatePattern('^\d+\.\d+\.\d+$')][string]$UpgradeFrom,
    [ValidateSet('x64','ia32')][string]$UpgradeFromArchitecture)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$version = (Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json).version
$appId = '38d2ecbf-dd10-5763-90d8-0b368b6ebd80'
$run = Join-Path $root ('build\qa\nsis-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $run
$shell = New-Object -ComObject WScript.Shell
$links = @()
foreach ($folder in 'DesktopDirectory', 'Programs') {
    $link = Join-Path ([Environment]::GetFolderPath($folder)) 'FiiO Control.lnk'
    $backup = $null
    if (Test-Path -LiteralPath $link) {
        if (!$PreserveExistingShortcuts) { throw "Existing shortcut: $link. Use an isolated user profile." }
        $backup = Join-Path $run "$folder.original.lnk"
        Copy-Item -LiteralPath $link -Destination $backup
        if ((Get-FileHash -LiteralPath $backup).Hash -ne (Get-FileHash -LiteralPath $link).Hash) { throw 'Shortcut backup failed' }
    }
    $links += [PSCustomObject]@{ Path = $link; Backup = $backup }
}

function Get-InstallKeys {
    foreach ($hive in 'HKCU:', 'HKLM:') {
        foreach ($software in 'Software', 'Software\WOW6432Node') {
            foreach ($sub in $appId, "Microsoft\Windows\CurrentVersion\Uninstall\$appId") {
                $key = Join-Path $hive "$software\$sub"
                if (Test-Path -LiteralPath $key) { Get-ItemProperty -LiteralPath $key }
            }
        }
    }
}
function Invoke-Setup([string]$file, [string]$arguments) {
    $process = Start-Process -FilePath $file -ArgumentList $arguments -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "$file exited with code $($process.ExitCode)" }
}
if (Get-InstallKeys) { throw 'An existing FiiO installation is registered. Use an isolated user profile.' }
if (Get-Process -Name 'FiiO Control' -ErrorAction SilentlyContinue) { throw 'An existing FiiO Control process is active.' }
$cache = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'fiio-control-desktop-updater'
if (Test-Path -LiteralPath $cache) { throw "Existing installer cache: $cache. Use an isolated user profile." }
try {
    foreach ($arch in $Architecture) {
        $destination = Join-Path $run $arch
        $exe = Join-Path $destination 'FiiO Control.exe'
        $setup = Join-Path $root "dist\FiiO-Control-Setup-$version-$arch.exe"
        $uninstaller = Join-Path $destination 'Uninstall FiiO Control.exe'
        try {
            if ($UpgradeFrom) {
                $profile = Join-Path $run "upgrade-profile-$arch"
                $priorArch = if ($UpgradeFromArchitecture) { $UpgradeFromArchitecture } else { $arch }
                $priorSetup = Join-Path $root "dist\FiiO-Control-Setup-$UpgradeFrom-$priorArch.exe"
                Invoke-Setup $priorSetup "/S /currentuser /D=$destination"
                & node (Join-Path $PSScriptRoot 'upgrade-preset-qa.mjs') $exe $profile $UpgradeFrom seed $priorArch
                if ($LASTEXITCODE -ne 0) { throw "Unable to seed $UpgradeFrom profile" }
            }
            Invoke-Setup $setup "/S /currentuser /D=$destination"
            if ($UpgradeFrom) {
                & node (Join-Path $PSScriptRoot 'upgrade-preset-qa.mjs') $exe $profile $version verify $arch
                if ($LASTEXITCODE -ne 0) { throw "Upgrade from $UpgradeFrom failed" }
            }
            foreach ($link in $links) {
                if (!(Test-Path -LiteralPath $link.Path) -or $shell.CreateShortcut($link.Path).TargetPath -ne $exe) { throw "Invalid installed shortcut: $($link.Path)" }
            }
            $registration = @(Get-InstallKeys | Where-Object InstallLocation -eq $destination)
            if (!$registration.Count) { throw 'Per-user install registration missing' }
            if (Test-Path -LiteralPath (Join-Path $destination 'portable.json')) { throw 'Installer has portable marker' }
            & node (Join-Path $PSScriptRoot 'packaged-smoke.mjs') $destination $arch
            if ($LASTEXITCODE -ne 0) { throw "Installed $arch smoke failed" }
            Invoke-Setup $setup "/S /currentuser /D=$destination"
            if (!(Test-Path -LiteralPath $exe)) { throw 'In-place reinstall lost application executable' }
        } finally {
            if (Test-Path -LiteralPath $uninstaller) { Invoke-Setup $uninstaller '/S /currentuser' }
        }
        if ((Test-Path -LiteralPath $exe) -or (Get-InstallKeys)) { throw "Incomplete $arch uninstall" }
        foreach ($link in $links) { if (Test-Path -LiteralPath $link.Path) { throw "Shortcut remains after uninstall: $($link.Path)" } }
        Write-Output "PASS NSIS $arch install, shortcuts, offline smoke, same-version reinstall and uninstall"
    }
} finally {
    foreach ($link in $links) {
        if ($link.Backup) {
            Copy-Item -LiteralPath $link.Backup -Destination $link.Path -Force
            if ((Get-FileHash -LiteralPath $link.Backup).Hash -ne (Get-FileHash -LiteralPath $link.Path).Hash) { throw "Shortcut restore failed: $($link.Path)" }
        }
    }
    $cachedFile = Join-Path $cache 'installer.exe'
    if (Test-Path -LiteralPath $cachedFile) {
        $hash = (Get-FileHash -LiteralPath $cachedFile).Hash
        $testedInstallers = foreach ($arch in $Architecture) {
            Join-Path $root "dist\FiiO-Control-Setup-$version-$arch.exe"
            if ($UpgradeFrom) {
                $priorArch = if ($UpgradeFromArchitecture) { $UpgradeFromArchitecture } else { $arch }
                Join-Path $root "dist\FiiO-Control-Setup-$UpgradeFrom-$priorArch.exe"
            }
        }
        foreach ($setup in $testedInstallers) {
            if ((Test-Path -LiteralPath $setup) -and (Get-FileHash -LiteralPath $setup).Hash -eq $hash) { Remove-Item -LiteralPath $cachedFile; break }
        }
    }
    if ((Test-Path -LiteralPath $cache) -and !(Get-ChildItem -LiteralPath $cache -Force)) { [IO.Directory]::Delete($cache) }
}
