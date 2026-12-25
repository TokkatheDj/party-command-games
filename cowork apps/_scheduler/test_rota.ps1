# test_rota.ps1 - Rota.ps1 (25 Dec 2026)
. (Join-Path $PSScriptRoot "Rota.ps1")
$script:bad = 0; $script:n = 0
function Check($what, $ok) { $script:n++; if (-not $ok) { $script:bad++ }; Write-Host ("{0} {1}" -f $(if ($ok) { "ok  " } else { "FAIL" }), $what) }
function E($json) { $json | ConvertFrom-Json }
$a = E '{"rota":"A"}'; $b = E '{"rota":"b"}'; $none = E '{"name":"x"}'; $typo = E '{"rota":"C"}'
$d0 = [datetime]"2026-12-20"; $alt = $true; $one = $true
foreach ($i in 0..400) { $d = $d0.AddDays($i).AddHours($i % 24)
    if ((Get-RotaGroup $d) -eq (Get-RotaGroup $d.AddDays(1))) { $alt = $false }
    if ((Test-RotaDay $a $d) -eq (Test-RotaDay $b $d)) { $one = $false } }
Check "groups alternate every day for 400 days, across New Year and both clock changes" $alt
Check "exactly one of A and B runs on each of those days" $one
Check "no rota runs every day" ((Test-RotaDay $none $d0) -and (Test-RotaDay $none $d0.AddDays(1)))
Check "an unknown rota runs every day rather than never" ((Test-RotaDay $typo $d0) -and (Test-RotaDay $typo $d0.AddDays(1)))
Check "the time of day does not matter" ((Get-RotaGroup ([datetime]"2026-12-25 00:01")) -eq (Get-RotaGroup ([datetime]"2026-12-25 23:59")))
Check "a missing entry runs" (Test-RotaDay $null $d0)
Check "fixed point shared with factory_check.py: 25 Dec 2026 is A" ((Get-RotaGroup ([datetime]"2026-12-25")) -eq "A")
Write-Host "$($script:n - $script:bad) of $($script:n) passed"; exit $script:bad
