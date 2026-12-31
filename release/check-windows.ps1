$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if ($env:MANAGER -eq 'scoop') {
    Invoke-WebRequest https://get.scoop.sh -OutFile "$env:RUNNER_TEMP/install-scoop.ps1"
    & "$env:RUNNER_TEMP/install-scoop.ps1" -RunAsAdmin
    $env:Path = "$HOME\scoop\shims;$env:Path"
}
if ($env:MANAGER -eq 'winget') {
    # Older clients reject the 1.28 schema URLs even for valid manifests.
    if (!(Get-Command winget -ErrorAction SilentlyContinue) -or
        [version](winget --version).TrimStart('v') -lt [version]'1.28.0') {
        Install-Module Microsoft.WinGet.Client -Repository PSGallery -Scope CurrentUser -Force
        Repair-WinGetPackageManager -Latest
    }
    winget --version
}
foreach ($id in $env:TARGETS.Split(',')) {
    if ($id -notin 'apkstudio','hooman') { throw "Unexpected app $id" }
    switch ($env:MANAGER) {
        'scoop' {
            $file = (Resolve-Path "candidate/bucket/$id.json").Path
            $version = (Get-Content $file -Raw | ConvertFrom-Json).version
            scoop install $file
            if ($LASTEXITCODE) { throw "Scoop install failed for $id" }
            if ($id -eq 'apkstudio') {
                ApkStudio-cli --help
            } else {
                $actual = (Get-Item "$HOME\scoop\apps\hooman\current\Hooman.exe").VersionInfo.FileVersion
                if (!$actual.StartsWith($version)) { throw "Unexpected Hooman version $actual" }
            }
            scoop uninstall $id
            if ($LASTEXITCODE) { throw "Scoop removal failed for $id" }
        }
        'chocolatey' {
            choco pack "candidate/chocolatey/$id/$id.nuspec" --outdir "$env:RUNNER_TEMP"
            choco install $id --source "$env:RUNNER_TEMP" --no-progress -y
            if ($id -eq 'apkstudio') {
                ApkStudio-cli --help
            } elseif (!(Test-Path "$env:LOCALAPPDATA\Programs\hooman-desktop\Hooman.exe") -and
                      !(Test-Path "$env:LOCALAPPDATA\Programs\Hooman\Hooman.exe")) {
                throw 'Hooman executable missing'
            }
            choco uninstall $id -y
        }
        'winget' {
            $folder = @(Get-ChildItem "candidate/manifests/v/VaibhavPandey/$id" -Directory)
            if ($folder.Count -ne 1) { throw 'Expected one WinGet version' }
            winget validate --manifest $folder[0].FullName --disable-interactivity
            $yaml = Get-Content "$($folder[0].FullName)/*.installer.yaml" -Raw
            $url = [regex]::Match($yaml, 'InstallerUrl: (\S+)').Groups[1].Value
            $sha = [regex]::Match($yaml, 'InstallerSha256: ([A-F0-9]{64})').Groups[1].Value
            $path = Join-Path $env:RUNNER_TEMP "$id.download"
            Invoke-WebRequest $url -OutFile $path
            if ((Get-FileHash $path).Hash -ne $sha) { throw "Incorrect Windows SHA-256 for $id" }
        }
        default { throw 'Unexpected channel' }
    }
}
