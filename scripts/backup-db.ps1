# Backup comprimido automático de PostgreSQL (Ferretería ERP/POS)
param(
  [string]$PgHost = "localhost",
  [int]$PgPort = 5432,
  [string]$PgUser = "ferreteria",
  [string]$PgDatabase = "ferreteria_db",
  [string]$PgPassword = "ferreteria_secret",
  [string]$BackupDir = (Join-Path $PSScriptRoot "..\backups"),
  [int]$KeepLast = 30
)

$ErrorActionPreference = "Stop"

$pgDump = (Get-Command pg_dump -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
if (-not $pgDump) {
  $candidates = @(
    "C:\Program Files\PostgreSQL\16\bin\pg_dump.exe",
    "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe",
    "C:\Program Files\PostgreSQL\15\bin\pg_dump.exe"
  )
  $pgDump = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}

if (-not $pgDump) {
  throw "No se encontró pg_dump.exe. Verificá que PostgreSQL esté instalado o agregado al PATH."
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $BackupDir "${PgDatabase}_${timestamp}.dump"

$env:PGPASSWORD = $PgPassword
try {
  & $pgDump -h $PgHost -p $PgPort -U $PgUser -F c -Z 6 -f $outFile $PgDatabase
  if ($LASTEXITCODE -ne 0) {
    throw "pg_dump finalizó con código $LASTEXITCODE"
  }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}

# Retención: conserva solo los últimos $KeepLast archivos
$oldFiles = Get-ChildItem -Path $BackupDir -Filter "${PgDatabase}_*.dump" |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip $KeepLast

foreach ($file in $oldFiles) {
  Remove-Item -Force $file.FullName
}

$sizeKb = [math]::Round((Get-Item $outFile).Length / 1KB, 1)
Write-Output "Backup generado correctamente: $outFile ($sizeKb KB)"
