# Restauración controlada de backup de PostgreSQL (Ferretería ERP/POS)
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [string]$PgHost = "localhost",
  [int]$PgPort = 5432,
  [string]$PgUser = "ferreteria",
  [string]$PgDatabase = "ferreteria_db",
  [string]$PgPassword = "ferreteria_secret"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupFile)) {
  throw "No existe el archivo de backup: $BackupFile"
}

$pgRestore = (Get-Command pg_restore -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
if (-not $pgRestore) {
  $candidates = @(
    "C:\Program Files\PostgreSQL\16\bin\pg_restore.exe",
    "C:\Program Files\PostgreSQL\17\bin\pg_restore.exe",
    "C:\Program Files\PostgreSQL\15\bin\pg_restore.exe"
  )
  $pgRestore = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}

if (-not $pgRestore) {
  throw "No se encontró pg_restore.exe."
}

$env:PGPASSWORD = $PgPassword
try {
  & $pgRestore -h $PgHost -p $PgPort -U $PgUser -d $PgDatabase --clean --if-exists $BackupFile
  if ($LASTEXITCODE -ne 0) {
    throw "pg_restore finalizó con código $LASTEXITCODE"
  }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}

Write-Output "Restauración completada desde: $BackupFile"
