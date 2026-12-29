[CmdletBinding(DefaultParameterSetName = 'Setup')]
param(
    [Parameter(ParameterSetName = 'Check')][switch]$CheckOnly,
    [Parameter(ParameterSetName = 'Migrate')][switch]$MigrateOnly
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$secureUri = Read-Host 'Paste the unedited Supabase Session pooler URI (5432)' -AsSecureString
$previousDatabaseUrl = $env:DATABASE_URL
Push-Location (Split-Path -Parent $PSScriptRoot)

try {
    $template = [System.Net.NetworkCredential]::new('', $secureUri).Password.Trim()
    $parts = [regex]::Match($template, '^postgres(?:ql)?://(postgres\.[a-z0-9]+)(?::[^@]*)?@([a-z0-9-]+\.pooler\.supabase\.com):5432/postgres(?:\?.*)?$')
    if (-not $parts.Success) {
        throw 'Copy the original Session pooler URI with postgres.PROJECT_REF and port 5432 from Connect.'
    }
    $password = Read-Host 'Enter the actual database password (raw, no URL encoding)' -AsSecureString
    if ($password.Length -eq 0) { throw 'Database password is required.' }
    $encoded = [Uri]::EscapeDataString([System.Net.NetworkCredential]::new('', $password).Password)
    $env:DATABASE_URL = 'postgresql://{0}:{1}@{2}:5432/postgres?sslmode=require' -f $parts.Groups[1].Value, $encoded, $parts.Groups[2].Value

    Write-Host 'Checking the Supabase database connection...'
    & .\node_modules\.bin\tsx.cmd scripts/check-supabase.ts
    if ($LASTEXITCODE -ne 0) {
        throw 'Database connection check failed. Review the error above. No migrations were run.'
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
