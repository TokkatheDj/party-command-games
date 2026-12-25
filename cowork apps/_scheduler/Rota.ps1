# Rota.ps1 - is today one of this routine's days? (25 Dec 2026). Dot-sourced by Run-CoworkRoutine.ps1 and
# Invoke-CatchUp.ps1; tested by test_rota.ps1; mirrored in projects\readiness-sweep\factory_check.py.
#
# Why: 27 routines a day kept using up the Claude plan. A manifest entry may carry "rota": "A" or "B": the two groups
# take alternate days. No rota = every day. The Windows tasks still fire daily and an off-day run just logs OFF DAY and
# exits, so changing the rota is an edit to manifest.json - no task has to be registered again.
# Days are counted from 1 Jan 2026 (day 0 = A), not from the calendar date, so a month or year end never gives one
# group two days in a row.

function Get-RotaGroup {
    param([datetime]$Date)
    $n = [int]($Date.Date - [datetime]::new(2026, 1, 1)).TotalDays
    if ((($n % 2) + 2) % 2 -eq 0) { return "A" } else { return "B" }
}

function Test-RotaDay {
    # $true when the entry runs on $Date. Anything but A or B counts as every day: a typo must not stop a routine.
    param($Entry, [datetime]$Date)
    $r = ""
    if ($Entry -and $Entry.PSObject.Properties.Name -contains 'rota') { $r = ([string]$Entry.rota).Trim().ToUpper() }
    if ($r -ne "A" -and $r -ne "B") { return $true }
    return ($r -eq (Get-RotaGroup $Date))
}
