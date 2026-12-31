$ErrorActionPreference = 'Stop'
$shortcut = Join-Path ([Environment]::GetFolderPath('CommonPrograms')) 'APK Studio.lnk'
if (Test-Path -LiteralPath $shortcut) {
  $target = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut).TargetPath
  if ($target -eq (Join-Path $PSScriptRoot 'ApkStudio.exe')) { Remove-Item -LiteralPath $shortcut }
}
