# test_update_routines.ps1 - every way Update-Routines can meet the Surface's clone,
# against throwaway repos (29 Oct 2026). Exits 1 on any failure.
#   powershell -NoProfile -File test_update_routines.ps1      (Windows PowerShell 5.1, like the tasks)
#   pwsh -NoProfile -File test_update_routines.ps1
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "Update-Routines.ps1")

$script:fails = 0
function Check([string]$name, [bool]$ok, [string]$detail = "") {
    if ($ok) { Write-Host "PASS  $name" } else { Write-Host "FAIL  $name  -- $detail"; $script:fails++ }
}
function G { param([string]$dir) $ErrorActionPreference = "Continue"; $a = $args; & git -C $dir @a 2>&1 | Out-Null }   # setup only: PS 5.1 would stop on git's warnings

$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("upd-routines-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Path $tmp | Out-Null
$origin = Join-Path $tmp "origin.git"; $desk = Join-Path $tmp "desk"; $surf = Join-Path $tmp "surface"
G $tmp init -q --bare -b master origin.git
G $tmp clone -q origin.git desk
foreach ($d in @($desk)) { G $d config user.email t@t; G $d config user.name t }
New-Item -ItemType Directory -Path "$desk\Routines" | Out-Null
Set-Content "$desk\Routines\Kids.txt" "v1"
G $desk add -A; G $desk commit -q -m v1; G $desk push -q origin master
G $tmp clone -q origin.git surface
G $surf config user.email s@s; G $surf config user.name s

function Push-Desk([string]$file, [string]$text) {
    Set-Content "$desk\$file" $text; G $desk add -A; G $desk commit -q -m $text; G $desk push -q origin master
}
$logged = New-Object System.Collections.Generic.List[string]
$log = { param($m) $logged.Add($m) }

try {
    # 1. nothing new
    $r = Update-Routines -Repo $surf -Say $log
    Check "already current -> 'routines up to date'" ($r -eq "current" -and $logged[-1] -like "routines up to date*") $logged[-1]

    # 2. GitHub has a newer prompt
    Push-Desk "Routines\Kids.txt" "v2"
    $r = Update-Routines -Repo $surf -Say $log
    Check "behind -> pulled, prompt is v2" ($r -eq "updated" -and (Get-Content "$surf\Routines\Kids.txt") -eq "v2") "$r / $($logged[-1])"

    # 3. offline: the remote can't be reached
    Push-Desk "Routines\Kids.txt" "v3"
    Rename-Item $origin "$origin.away"
    $r = Update-Routines -Repo $surf -Say $log
    Rename-Item "$origin.away" $origin
    Check "offline -> kept, warned, prompt still v2" ($r -eq "kept" -and $logged[-1] -like "WARN*" -and (Get-Content "$surf\Routines\Kids.txt") -eq "v2") "$r / $($logged[-1])"

    # 4. the Surface has its own unpushed commit (diverged)
    Set-Content "$surf\surface-app.html" "made on the surface"; G $surf add -A; G $surf commit -q -m "surface app"
    $head = (& git -C $surf rev-parse HEAD)
    $r = Update-Routines -Repo $surf -Say $log
    Check "diverged -> kept, HEAD unchanged, nothing lost" ($r -eq "kept" -and (& git -C $surf rev-parse HEAD) -eq $head -and (Test-Path "$surf\surface-app.html")) "$r / $($logged[-1])"
    G $surf reset -q --hard origin/master    # test cleanup only (the real script never resets)
    G $surf pull -q --ff-only

    # 5. an uncommitted edit to a prompt GitHub also changed
    Set-Content "$surf\Routines\Kids.txt" "hand edit on the surface"
    Push-Desk "Routines\Kids.txt" "v4"
    $r = Update-Routines -Repo $surf -Say $log
    Check "local edit in the way -> kept, the edit survives" ($r -eq "kept" -and (Get-Content "$surf\Routines\Kids.txt") -eq "hand edit on the surface") "$r / $($logged[-1])"
    G $surf checkout -q -- Routines/Kids.txt; G $surf pull -q --ff-only

    # 6. an untracked file where GitHub adds a tracked one (the 29 Oct desktop case)
    Set-Content "$surf\Routines\New.txt" "untracked copy"
    Push-Desk "Routines\New.txt" "tracked version"
    $r = Update-Routines -Repo $surf -Say $log
    Check "untracked file in the way -> kept, the file survives" ($r -eq "kept" -and (Get-Content "$surf\Routines\New.txt") -eq "untracked copy") "$r / $($logged[-1])"

    # 6b. the SAME untracked file, now identical to GitHub's (the 9 Nov case: the desktop committed
    #     three apps the Surface already had; it sat 17 behind). Moved aside, never deleted, then pulled.
    $moved = Join-Path $tmp "moved"
    Set-Content "$surf\Routines\New.txt" "tracked version"
    $r = Update-Routines -Repo $surf -Say $log -MovedTo $moved
    $copy = Get-ChildItem -Recurse -File $moved -ErrorAction SilentlyContinue | Where-Object Name -eq "New.txt"
    $tracked = [bool](& git -C $surf ls-files Routines/New.txt)
    Check "identical untracked copy -> moved aside, pulled, now tracked" ($r -eq "updated" -and $tracked -and @($copy).Count -eq 1 -and (Get-Content "$surf\Routines\New.txt") -eq "tracked version" -and $logged[-1] -like "*moved 1 untracked*") "$r / $($logged[-1])"

    # 6c. two blocking files, one identical and one different: touch NOTHING (could be real work)
    Push-Desk "Routines\A.txt" "same"; Push-Desk "Routines\B.txt" "github b"
    Set-Content "$surf\Routines\A.txt" "same"; Set-Content "$surf\Routines\B.txt" "surface b"
    $movedBefore = @(Get-ChildItem -Directory $moved -ErrorAction SilentlyContinue).Count
    $r = Update-Routines -Repo $surf -Say $log -MovedTo $moved
    $movedAfter = @(Get-ChildItem -Directory $moved -ErrorAction SilentlyContinue).Count
    Check "one identical + one different -> kept, both left in place, nothing moved" ($r -eq "kept" -and (Get-Content "$surf\Routines\A.txt") -eq "same" -and (Get-Content "$surf\Routines\B.txt") -eq "surface b" -and $movedAfter -eq $movedBefore -and $logged[-1] -like "*B.txt*" -and $logged[-1] -notlike "*A.txt*") "$r / $($logged[-1])"
    Remove-Item "$surf\Routines\A.txt", "$surf\Routines\B.txt"; G $surf pull -q --ff-only     # test cleanup

    # 6e. the 27-29 Nov case: the desktop adopted a Surface game, then FIXED it. The Surface still holds
    #     the untouched original: it matches an EARLIER GitHub version, not the newest. Moved aside, pulled.
    Push-Desk "Routines\Game.txt" "original from the surface"
    Push-Desk "Routines\Game.txt" "fixed on the desktop"
    Set-Content "$surf\Routines\Game.txt" "original from the surface"
    $r = Update-Routines -Repo $surf -Say $log -MovedTo $moved
    $copy = Get-ChildItem -Recurse -File $moved -ErrorAction SilentlyContinue | Where-Object Name -eq "Game.txt"
    Check "copy of an EARLIER GitHub version -> moved aside, pulled, newest copy in place" ($r -eq "updated" -and @($copy).Count -eq 1 -and (Get-Content "$surf\Routines\Game.txt") -eq "fixed on the desktop" -and $logged[-1] -like "*identical to a GitHub version*") "$r / $($logged[-1])"

    # 6f. a file that matches NO GitHub version (real Surface work) still blocks and is left alone
    Push-Desk "Routines\Other.txt" "github other v1"; Push-Desk "Routines\Other.txt" "github other v2"
    Set-Content "$surf\Routines\Other.txt" "surface's own other"
    $r = Update-Routines -Repo $surf -Say $log -MovedTo $moved
    Check "matches no GitHub version -> kept, left in place, warned" ($r -eq "kept" -and (Get-Content "$surf\Routines\Other.txt") -eq "surface's own other" -and $logged[-1] -like "*match no GitHub version*Other.txt*") "$r / $($logged[-1])"
    Remove-Item "$surf\Routines\Other.txt"; G $surf pull -q --ff-only     # test cleanup

    # 6d. the real paths have a space in them ("cowork apps/kids_apps/...")
    New-Item -ItemType Directory -Force "$desk\cowork apps\kids_apps" | Out-Null
    Push-Desk "cowork apps\kids_apps\2026-11-09-flipsy.html" "<p>flipsy</p>"
    New-Item -ItemType Directory -Force "$surf\cowork apps\kids_apps" | Out-Null
    Set-Content "$surf\cowork apps\kids_apps\2026-11-09-flipsy.html" "<p>flipsy</p>"
    $r = Update-Routines -Repo $surf -Say $log -MovedTo $moved
    $tracked = [bool](& git -C $surf ls-files "cowork apps/kids_apps/2026-11-09-flipsy.html")
    Check "path with a space -> moved aside and pulled" ($r -eq "updated" -and $tracked) "$r / $($logged[-1])"

    # 6g. a factory game that matches NO GitHub version: kept aside, pulled, WARN says where
    Push-Desk "cowork apps\kids_apps\2026-12-01-duel.html" "desk original"; Push-Desk "cowork apps\kids_apps\2026-12-01-duel.html" "desk fix"
    Set-Content "$surf\cowork apps\kids_apps\2026-12-01-duel.html" "surface fix"
    $r = Update-Routines -Repo $surf -Say $log -MovedTo $moved
    $copy = @(Get-ChildItem -Recurse -File $moved | Where-Object Name -eq "2026-12-01-duel.html")
    Check "factory game matching no GitHub version -> kept aside, pulled, warned" ($r -eq "updated" -and $copy.Count -eq 1 -and (Get-Content $copy[0].FullName) -eq "surface fix" -and (Get-Content "$surf\cowork apps\kids_apps\2026-12-01-duel.html") -eq "desk fix" -and $logged[-1] -like "WARN: routines updated*kept aside*duel.html*") "$r / $($logged[-1])"

    # 6h. the same, plus a differing prompt: touch NOTHING
    Push-Desk "cowork apps\kids_apps\2026-12-02-mix.html" "desk mix"; Push-Desk "Routines\Mix.txt" "desk prompt"
    Set-Content "$surf\cowork apps\kids_apps\2026-12-02-mix.html" "surface mix"; Set-Content "$surf\Routines\Mix.txt" "surface prompt"
    $r = Update-Routines -Repo $surf -Say $log -MovedTo $moved
    Check "game + prompt both differ -> kept, both left in place" ($r -eq "kept" -and (Get-Content "$surf\cowork apps\kids_apps\2026-12-02-mix.html") -eq "surface mix" -and (Get-Content "$surf\Routines\Mix.txt") -eq "surface prompt" -and $logged[-1] -like "*Mix.txt*") "$r / $($logged[-1])"
    Remove-Item "$surf\Routines\Mix.txt"

    # 6i. the second pull fails after the files moved: everything is put back. A git shim fails pull no. 2.
    $real = (Get-Command git -CommandType Application | Select-Object -First 1).Source
    $shim = Join-Path $tmp "shim"; New-Item -ItemType Directory -Force $shim | Out-Null; $count = Join-Path $shim "n.txt"
    Set-Content -Encoding ASCII (Join-Path $shim "git.cmd") @"
@echo off
echo %* | findstr /c:" pull " >nul || goto run
if exist "$count" (echo second pull fails 1>&2 & exit /b 1)
echo 1 > "$count"
:run
"$real" %*
"@
    $oldPath = $env:PATH; $env:PATH = "$shim;$oldPath"
    try { $r = Update-Routines -Repo $surf -Say $log -MovedTo $moved } finally { $env:PATH = $oldPath }
    Check "second pull fails -> the game is put back" ($r -eq "kept" -and (Test-Path $count) -and (Get-Content "$surf\cowork apps\kids_apps\2026-12-02-mix.html") -eq "surface mix" -and $logged[-1] -like "*second pull fails*") "$r / $($logged[-1])"
    $r = Update-Routines -Repo $surf -Say $log -MovedTo $moved
    Check "next run after that -> pulls normally" ($r -eq "updated" -and (Get-Content "$surf\cowork apps\kids_apps\2026-12-02-mix.html") -eq "desk mix") "$r / $($logged[-1])"

    # 7. not a git repo at all
    $r = Update-Routines -Repo $tmp -Say $log
    Check "not a repo -> kept, warned" ($r -eq "kept" -and $logged[-1] -like "WARN*") "$r / $($logged[-1])"

    # 8. called the way Run-CoworkRoutine.ps1 calls it: its W() writes to a script-level
    #    $Log FILE PATH, which a function parameter of the same name would shadow
    if (-not (& git -C $surf ls-files Routines/New.txt)) { Remove-Item "$surf\Routines\New.txt" -ErrorAction SilentlyContinue }
    G $surf pull -q --ff-only     # clear case 6's leftover (after 6b New.txt is tracked: keep it)
    $Log = Join-Path $tmp "routine.log"
    function W([string]$m) { Add-Content -LiteralPath $Log -Value "ts  $m" -Encoding UTF8 }
    Push-Desk "Routines\Kids.txt" "v5"
    $r = Update-Routines -Repo $surf -Say ${function:W}
    $text = if (Test-Path $Log) { Get-Content -Raw $Log } else { "" }
    Check "runner's W logs to its file" ($r -eq "updated" -and $text -match "routines updated") "$r / log: $text"

    # 9. the Surface waking up (30 Oct, 14:55): its catch-up started four missed routines in the
    #    same second, and their four pulls collided. Four processes, released together.
    Push-Desk "Routines\Kids.txt" "v6"
    $script = Join-Path $PSScriptRoot "Update-Routines.ps1"
    $go = (Get-Date).AddSeconds(4)
    $jobs = 1..4 | ForEach-Object {
        Start-Job -ArgumentList $script, $surf, $go -ScriptBlock {
            param($script, $repo, $go)
            . $script
            while ((Get-Date) -lt $go) { Start-Sleep -Milliseconds 5 }
            $said = New-Object System.Collections.Generic.List[string]
            $r = Update-Routines -Repo $repo -Say { param($m) $said.Add($m) }
            "$r | $($said -join ' ; ')"
        }
    }
    # Wait, THEN receive (22 Nov 2026). In Windows PowerShell 5.1 each git call inside a background job
    # takes ~17 s (not in real runs: their logs show the pull done 3-9 s after the task fires, and 0.4 s
    # outside jobs), so four queued pulls took 70-90 s here and overran the old 120 s wait. And
    # `Wait-Job -Timeout | Receive-Job` passes NOTHING on when it times out, so the check failed with an
    # empty detail, every time, in 5.1 only. 300 s, and a timeout now says so.
    $t9 = Get-Date
    $null = $jobs | Wait-Job -Timeout 300
    $secs = [int]((Get-Date) - $t9).TotalSeconds
    $states = ($jobs | ForEach-Object { $_.State }) -join ","
    $got = @($jobs | Receive-Job -ErrorAction SilentlyContinue)
    $jobs | Remove-Job -Force
    $kinds = $got | ForEach-Object { ($_ -split ' \| ')[0] }
    Check "four routines waking at once -> one pulls, three find it current, none fail" (
        ($kinds | Where-Object { $_ -eq "updated" }).Count -eq 1 -and
        ($kinds | Where-Object { $_ -eq "current" }).Count -eq 3 -and
        (Get-Content "$surf\Routines\Kids.txt") -eq "v6") ("jobs [$states] after ${secs}s: " + ($got -join "`n"))
} finally {
    Set-Location $env:TEMP
    Remove-Item -Recurse -Force -LiteralPath $tmp -ErrorAction SilentlyContinue
}
Write-Host ""
Write-Host ("{0} failed" -f $script:fails)
exit ([int]($script:fails -gt 0))
