$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$pkg = Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json
$release = Join-Path $root "release"
New-Item -ItemType Directory -Force -Path $release | Out-Null
$zipPath = Join-Path $release "Condata-Batch-Pro-Lookup-v$($pkg.version).zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, "Create")
function Add-File([string]$disk, [string]$entry) {
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $disk, $entry.Replace("\", "/")) | Out-Null
}
Add-File (Join-Path $root "plugin-manifest.json") "plugin-manifest.json"
Get-ChildItem (Join-Path $root "dist") -Recurse -File | ForEach-Object {
  $relative = $_.FullName.Substring((Join-Path $root "dist").Length).TrimStart("\", "/")
  Add-File $_.FullName ("app/" + $relative)
}
$zip.Dispose()
Write-Output $zipPath
