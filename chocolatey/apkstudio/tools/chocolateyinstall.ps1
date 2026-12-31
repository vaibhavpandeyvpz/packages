$ErrorActionPreference = 'Stop'
if (Get-OSArchitectureWidth -Compare 32) { throw 'APK Studio requires 64-bit Windows.' }
$packageArgs = @{
  packageName    = $env:ChocolateyPackageName
  url64bit       = 'https://github.com/vaibhavpandeyvpz/apkstudio/releases/download/v7.0.1/ApkStudio-Windows-x64.zip'
  checksum64     = '8f754d1068fa0906d9ba7ad5508707acc4751a1e0855038a0cdbdd486b650021'
  checksumType64 = 'sha256'
  unzipLocation  = $PSScriptRoot
}
Install-ChocolateyZipPackage @packageArgs
New-Item -ItemType File -Path (Join-Path $PSScriptRoot 'ApkStudio.exe.gui') -Force | Out-Null
$menu = [Environment]::GetFolderPath('CommonPrograms')
Install-ChocolateyShortcut -ShortcutFilePath (Join-Path $menu 'APK Studio.lnk') -TargetPath (Join-Path $PSScriptRoot 'ApkStudio.exe')
