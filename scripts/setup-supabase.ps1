[CmdletBinding(DefaultParameterSetName = 'Setup')]
param(
    [Parameter(ParameterSetName = 'Check')][switch]$CheckOnly,
    [Parameter(ParameterSetName = 'Vercel')][switch]$CopyVercelUrl,
    [Parameter(ParameterSetName = 'Migrate')][switch]$MigrateOnly
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$port = if ($CopyVercelUrl) { 6543 } else { 5432 }
$mode = if ($CopyVercelUrl) { 'Transaction' } else { 'Session' }
$secureUri = Read-Host "Paste the unedited Supabase $mode pooler URI ($port)" -AsSecureString
$previousDatabaseUrl = $env:DATABASE_URL
Push-Location (Split-Path -Parent $PSScriptRoot)

try {
    $template = [System.Net.NetworkCredential]::new('', $secureUri).Password.Trim()
    $parts = [regex]::Match($template, '^postgres(?:ql)?://(postgres\.[a-z0-9]+)(?::[^@]*)?@([a-z0-9-]+\.pooler\.supabase\.com):(\d+)/postgres(?:\?.*)?$')
    if (-not $parts.Success -or $parts.Groups[3].Value -ne "$port") {
        throw "Copy the original $mode pooler URI with postgres.PROJECT_REF and port $port from Connect."
    }
    $password = Read-Host 'Enter the actual database password (raw, no URL encoding)' -AsSecureString
    if ($password.Length -eq 0) { throw 'Database password is required.' }
    $encoded = [Uri]::EscapeDataString([System.Net.NetworkCredential]::new('', $password).Password)
    $env:DATABASE_URL = 'postgresql://{0}:{1}@{2}:{3}/postgres?sslmode=require' -f $parts.Groups[1].Value, $encoded, $parts.Groups[2].Value, $port

    Write-Host 'Checking the Supabase database connection...'
    $checkArgs = if ($CopyVercelUrl) { '--availability' } else { '--schema' }
    & .\node_modules\.bin\tsx.cmd scripts/check-supabase.ts $checkArgs
    if ($LASTEXITCODE -ne 0) {
        throw 'Database connection check failed. Review the error above. No migrations were run.'
    }

    if ($CopyVercelUrl) {
        Set-Clipboard -Value $env:DATABASE_URL
        Write-Host 'Verified DATABASE_URL copied to clipboard. Paste into Vercel Production, then clear your clipboard.'
        return
    }
    if ($CheckOnly) { return }
    Write-Host 'Applying StayFlow database migrations...'
    npm run db:migrate
    if ($LASTEXITCODE -ne 0) {
        throw "Migration failed with exit code $LASTEXITCODE. Rooms were not seeded."
    }
    if ($MigrateOnly) {
        Write-Host 'StayFlow migrations completed. Room seeding skipped.'
        return
    }

    Write-Host 'Seeding the four StayFlow demo room types...'
    npm run db:seed-rooms
    if ($LASTEXITCODE -ne 0) {
        throw "Room seeding failed with exit code $LASTEXITCODE."
    }

    Write-Host 'StayFlow database setup completed.'
}
finally {
    $env:DATABASE_URL = $previousDatabaseUrl
    Pop-Location
    Remove-Variable secureUri, previousDatabaseUrl, template, parts, password, encoded -ErrorAction SilentlyContinue
}
