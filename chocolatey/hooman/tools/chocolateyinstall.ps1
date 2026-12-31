$ErrorActionPreference = 'Stop'
if (Get-OSArchitectureWidth -Compare 32) { throw 'Hooman requires 64-bit Windows.' }
$packageArgs = @{
  packageName    = $env:ChocolateyPackageName
  url64bit       = 'https://github.com/vaibhavpandeyvpz/hooman/releases/download/v1.79.0/hoomanjs-desktop-1.79.0-win32-x64.exe'
  checksum64     = 'd3a6dfab12a19b4452c5f52b46f6aec555a1f5793edb3f68e64f76330b8fb681'
  checksumType64 = 'sha256'
  fileType       = 'exe'
  silentArgs     = '/S'
  validExitCodes = @(0)
}
Install-ChocolateyPackage @packageArgs
