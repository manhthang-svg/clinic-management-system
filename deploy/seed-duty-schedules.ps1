# Demo server: default duty roster, one fixed person per room for both shifts every day, from today to the end of
# the -Weeks window. See deploy/seed-duty-schedules.sql for who is put where.
# Windows PowerShell 5.1 compatible. Run on the demo laptop from any folder, with the stack up.
#
#   powershell -ExecutionPolicy Bypass -File deploy\seed-duty-schedules.ps1 -Replace    # rebuild the roster
#   powershell -ExecutionPolicy Bypass -File deploy\seed-duty-schedules.ps1             # only fill empty slots
#   powershell -ExecutionPolicy Bypass -File deploy\seed-duty-schedules.ps1 -Weeks 8
#   powershell -ExecutionPolicy Bypass -File deploy\seed-duty-schedules.ps1 -Register   # also run every Monday 00:05
#
# -Replace moves a spare Doctor/Technician into each room nobody is assigned to, deletes the duty schedule from
# tomorrow on and fills it again. Run it outside working hours. Without -Replace nothing is deleted or moved.
# -Register creates (or replaces) the Task Scheduler task "Clinic demo duty schedule", which runs this script
# without -Replace every Monday at 00:05 (and at the next start if the laptop was off then), so each new week is
# filled too. Output of each run is appended to deploy/seed-duty-schedules.log.

param(
    [ValidateRange(1, 26)]
    [int] $Weeks = 4,
    [switch] $Replace,
    [switch] $Register
)

$ErrorActionPreference = 'Continue'
$repo = Split-Path -Parent $PSScriptRoot
$compose = Join-Path $PSScriptRoot 'compose.yml'
$sql = Join-Path $PSScriptRoot 'seed-duty-schedules.sql'
$log = Join-Path $PSScriptRoot 'seed-duty-schedules.log'
$taskName = 'Clinic demo duty schedule'

# psql writes UTF-8; without this Windows PowerShell decodes it with the console code page (garbled Vietnamese).
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

function Write-Log([string] $message) {
    $line = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $message
    Add-Content -Path $log -Value $line -Encoding UTF8
    Write-Output $line
}

if ($Register) {
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' `
        -Argument ('-NoProfile -ExecutionPolicy Bypass -File "{0}" -Weeks {1}' -f $PSCommandPath, $Weeks) `
        -WorkingDirectory $repo
    $trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At '00:05'
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
    Write-Log "Registered task '$taskName' (every Monday 00:05, -Weeks $Weeks)."
}

Push-Location $repo
try {
    # Copy the file in rather than piping it: Windows PowerShell 5.1 would re-encode stdin.
    & docker compose -f $compose cp $sql postgres:/tmp/seed-duty-schedules.sql 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Log 'FAILED: cannot copy the SQL file into the postgres container (is the stack up?).'; exit 1 }

    $replaceValue = if ($Replace) { 1 } else { 0 }
    $psql = 'psql -U $POSTGRES_USER -d $POSTGRES_DB -v weeks=' + $Weeks + ' -v replace=' + $replaceValue +
        ' -f /tmp/seed-duty-schedules.sql'
    $output = & docker compose -f $compose exec -T postgres sh -c $psql 2>&1
    $code = $LASTEXITCODE
    $output | ForEach-Object { "$_" } | Add-Content -Path $log -Encoding UTF8
    $output | ForEach-Object { Write-Output "$_" }
    if ($code -ne 0) { Write-Log "FAILED: psql exit code $code (nothing was written)."; exit $code }
    $mode = if ($Replace) { 'rebuilt' } else { 'filled' }
    Write-Log "Duty roster $mode up to the end of week $Weeks (week 1 = this week)."
}
finally {
    Pop-Location
}
