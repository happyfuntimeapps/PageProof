@echo off
rem ---------------------------------------------------------------------------------------
rem  PageProof short drive letter (Windows). Double-click this file once.
rem  Windows lets browsers open files only when the whole address (all folder names and the
rem  file name) is under 260 letters. This gives your Google Drive "Shared drives" folder a
rem  short second name, like S:, so addresses get shorter and PageProof can read more photos.
rem  It uses Windows' own "subst" command. Nothing in Google Drive is moved, renamed or copied.
rem  So the letter is there after a restart too, it puts one small file in your own Startup
rem  folder. Double-click this file again to take both away.
rem  The PowerShell part is below the ###POWERSHELL### line, so you can read what it does.
rem ---------------------------------------------------------------------------------------
title PageProof short drive letter
set "PP_SELF=%~f0"
powershell -NoProfile -Command "$t = [IO.File]::ReadAllText($env:PP_SELF); & ([scriptblock]::Create($t.Substring($t.LastIndexOf('###POWERSHELL###'))))"
echo.
pause
exit /b

###POWERSHELL###
$ErrorActionPreference = 'Stop'
$start = Join-Path ([Environment]::GetFolderPath('Startup')) 'PageProof short drive.cmd'

# The short letters there are now: "S:\: => H:\Shared drives"
function Short-Letters {
  foreach ($line in (& subst.exe)) {
    if ($line -match '^([A-Z]):\\: => (.+)$') { [pscustomobject]@{ Letter = $matches[1]; Path = $matches[2] } }
  }
}

try {
  Write-Host ''
  Write-Host '  PageProof short drive letter' -ForegroundColor Cyan
  Write-Host '  ----------------------------'
  $all = @(Short-Letters)
  $mine = $all | Where-Object { $_.Path -match '^[A-Z]:\\Shared drives\\?$' } | Select-Object -First 1

  if ($mine -and (Test-Path -LiteralPath $start)) {
    Write-Host ('  Already set up: ' + $mine.Letter + ': is a short name for ' + $mine.Path) -ForegroundColor Green
    $a = Read-Host '  Press Enter to keep it, or type R and press Enter to remove it'
    if ($a -eq 'R') {
      & subst.exe ($mine.Letter + ':') /d
      Remove-Item -LiteralPath $start
      Write-Host '  Removed. Your photos and Google Drive are not touched.'
    }
    return
  }

  if ($mine) { $letter = $mine.Letter; $from = $mine.Path.TrimEnd('\') }
  else {
    # Where Google Drive is: the drive that has a "Shared drives" folder.
    $taken = @([IO.DriveInfo]::GetDrives() | ForEach-Object { $_.Name.Substring(0, 1) })
    $from = $null
    foreach ($d in $taken) { if (Test-Path -LiteralPath ($d + ':\Shared drives')) { $from = $d + ':\Shared drives'; break } }
    if (-not $from) { throw 'No "Shared drives" folder was found. Open Google Drive for desktop, wait until it is ready, then double-click this file again.' }
    $letter = @('S', 'R', 'P', 'Q', 'T', 'U') | Where-Object { $taken -notcontains $_ } | Select-Object -First 1
    if (-not $letter) { throw 'No free drive letter was found.' }
    & subst.exe ($letter + ':') $from
    if (-not (Test-Path -LiteralPath ($letter + ':\'))) { throw 'Windows did not make the drive letter.' }
  }

  # After a restart: wait up to 20 minutes for Google Drive, then make the letter again.
  $lines = @(
    '@echo off',
    'rem Made by PageProof-short-drive.cmd. Gives Shared drives its short letter again after a restart. Safe to delete.',
    'title PageProof short drive letter: waiting for Google Drive (closes by itself)',
    ('for /l %%i in (1,1,240) do if exist "' + $from + '\" (subst ' + $letter + ': "' + $from + '" & exit) else timeout /t 5 /nobreak >nul')
  )
  [IO.File]::WriteAllText($start, ($lines -join "`r`n") + "`r`n", [Text.Encoding]::ASCII)

  Write-Host ('  Done. ' + $letter + ': is now a short name for ' + $from) -ForegroundColor Green
  Write-Host '  Next, in PageProof: Clients > Skipped photos > Connect the short drive letter,'
  Write-Host ('  and pick the ' + $letter + ': drive.')
} catch {
  Write-Host ''
  Write-Host ('  Nothing was finished: ' + $_.Exception.Message) -ForegroundColor Red
}
