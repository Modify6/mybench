param(
  [ValidateSet('release', 'debug')]
  [string]$Variant = 'release'
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$pkg = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$version = $pkg.version

if ($Variant -eq 'release') {
  $props = Join-Path $root 'android\keystore.properties'
  if (-not (Test-Path $props)) {
    throw '缺少 android\keystore.properties。下一步：先生成 release keystore，或运行 npm run android:apk:debug 构建调试包。'
  }
}

function Find-Java {
  $candidates = @()
  if ($env:JAVA_HOME) { $candidates += (Join-Path $env:JAVA_HOME 'bin\java.exe') }
  $patterns = @(
    "C:\Program Files\Microsoft\jdk-21*\bin\java.exe",
    "C:\Program Files\Java\jdk-21*\bin\java.exe",
    "C:\Program Files\Eclipse Adoptium\jdk-21*\bin\java.exe"
  )
  foreach ($pattern in $patterns) {
    $candidates += @(Get-ChildItem $pattern -ErrorAction SilentlyContinue | ForEach-Object FullName)
  }
  foreach ($candidate in $candidates) {
    if (-not (Test-Path $candidate)) { continue }
    $line = (& cmd.exe /c "`"$candidate`" -version 2>&1" | Select-Object -First 1)
    $major = $line -replace '.*version "([0-9]+).*', '$1'
    if ($major -match '^\d+$' -and [int]$major -ge 21) { return $candidate }
  }
  throw 'JDK 21+ not found. Install one and set JAVA_HOME.'
}

function Find-Sdk {
  foreach ($path in @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk")) {
    if ($path -and (Test-Path (Join-Path $path 'platforms'))) { return $path }
  }
  throw 'Android SDK not found. Install it and set ANDROID_HOME.'
}

$java = Find-Java
$env:JAVA_HOME = Split-Path (Split-Path $java -Parent) -Parent
$sdk = Find-Sdk
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk

Write-Host "JAVA_HOME=$env:JAVA_HOME"
Write-Host "ANDROID_HOME=$env:ANDROID_HOME"

# 版本号唯一来源是 package.json；统一同步到 SW / 前端 / Android。
Push-Location $root
try {
  & node tools\sync-version.mjs
  if ($LASTEXITCODE -ne 0) { throw 'version sync failed' }

  # 出包前先过质量门禁（版本 / 语法 / 文档 / 389 项自检）
  Write-Host 'Running quality gate: npm run verify'
  & npm.cmd run verify
  if ($LASTEXITCODE -ne 0) { throw 'npm run verify failed' }
} finally {
  Pop-Location
}

Set-Content -Path (Join-Path $root 'android\local.properties') `
  -Value ('sdk.dir=' + $sdk.Replace('\', '/')) -Encoding ASCII

Push-Location $root
try {
  & npx.cmd cap sync android
  if ($LASTEXITCODE -ne 0) { throw 'cap sync failed' }

  Push-Location (Join-Path $root 'android')
  try {
    $task = if ($Variant -eq 'release') { 'assembleRelease' } else { 'assembleDebug' }
    & .\gradlew.bat $task --no-daemon
    if ($LASTEXITCODE -ne 0) { throw 'gradle build failed' }
  } finally {
    Pop-Location
  }

  $apk = if ($Variant -eq 'release') {
    Join-Path $root 'android\app\build\outputs\apk\release\app-release.apk'
  } else {
    Join-Path $root 'android\app\build\outputs\apk\debug\app-debug.apk'
  }
  if (-not (Test-Path $apk)) { throw "APK not found: $apk" }

  $dist = Join-Path $root 'dist'
  New-Item -ItemType Directory -Force -Path $dist | Out-Null
  $suffix = if ($Variant -eq 'release') { '' } else { '-debug' }
  $out = Join-Path $dist ("MyBench-{0}-android{1}.apk" -f $version, $suffix)
  Copy-Item $apk $out -Force
  $hash = (Get-FileHash $out -Algorithm SHA256).Hash.ToLower()
  Set-Content -Path ($out + '.sha256') -Value ("{0}  {1}" -f $hash, (Split-Path $out -Leaf)) -Encoding ASCII
  Write-Host "APK: $out ($Variant)"
  Write-Host "SHA256: $hash"

  # 构建后校验：签名与 4 字节对齐
  $btRoot = Join-Path $sdk 'build-tools'
  $bt = if (Test-Path $btRoot) { Get-ChildItem $btRoot -Directory | Sort-Object Name -Descending | Select-Object -First 1 } else { $null }
  if (-not $bt) { throw "Android build-tools not found under $btRoot." }
  $apksigner = Join-Path $bt.FullName 'apksigner.bat'
  $zipalign = Join-Path $bt.FullName 'zipalign.exe'
  if (-not (Test-Path $apksigner) -or -not (Test-Path $zipalign)) { throw "apksigner / zipalign missing in $($bt.FullName)." }

  $certInfo = (& $apksigner verify --print-certs $out 2>&1 | Out-String)
  if ($LASTEXITCODE -ne 0) { throw "apksigner verify failed:`n$certInfo" }
  if ($Variant -eq 'release' -and $certInfo -notmatch 'CN=MyBench') {
    throw "release APK is not signed with CN=MyBench:`n$certInfo"
  }
  & $zipalign -c 4 $out
  if ($LASTEXITCODE -ne 0) { throw 'zipalign -c 4 failed' }
  Write-Host "Verified: apksigner OK, zipalign OK (build-tools $($bt.Name))"

  # dist/ 只保留当前版本的 APK、校验值与 README
  $keep = @($out, ($out + '.sha256'))
  Get-ChildItem $dist -File |
    Where-Object { $_.Name -match '^MyBench-.*-android(-debug)?\.apk(\.sha256)?$' -and $keep -notcontains $_.FullName } |
    Remove-Item -Force
  Write-Host 'Cleaned older APK artifacts in dist/'
} finally {
  Pop-Location
}
