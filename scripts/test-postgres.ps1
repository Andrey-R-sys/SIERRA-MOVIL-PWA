param([string]$PostgresBin = 'C:\Program Files\PostgreSQL\18\bin')
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$testRoot = Join-Path $projectRoot ('tmp\postgres-' + [guid]::NewGuid().ToString('N'))
if (-not $testRoot.StartsWith($projectRoot + [IO.Path]::DirectorySeparatorChar)) { throw 'Ruta de pruebas fuera del proyecto' }
New-Item -ItemType Directory -Path $testRoot -Force | Out-Null
$cluster = Join-Path $testRoot 'cluster'
& (Join-Path $PostgresBin 'initdb.exe') -D $cluster -U pwa_test -A trust --no-locale -E UTF8 | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'No se pudo inicializar PostgreSQL temporal' }
$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$listener.Start()
$testPort = $listener.LocalEndpoint.Port
$listener.Stop()
$started = $false
try {
  & (Join-Path $PostgresBin 'pg_ctl.exe') -D $cluster -l (Join-Path $testRoot 'server.log') -o "-p $testPort -h 127.0.0.1" -w start
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar PostgreSQL temporal' }
  $started = $true
  $env:TEST_DATABASE_URL = "postgresql://pwa_test@127.0.0.1:$testPort/postgres"
  Push-Location -LiteralPath $projectRoot
  try {
    node --test --test-reporter=spec tests/persistence.test.js tests/pwa.test.js | Tee-Object -FilePath 'reporte\evidencias\pruebas_servidor.txt'
    if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de la PWA' }
  } finally { Pop-Location }
} finally {
  if ($started) { & (Join-Path $PostgresBin 'pg_ctl.exe') -D $cluster -w -m fast stop }
  Remove-Item Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
}
