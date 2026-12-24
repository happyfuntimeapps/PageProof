@echo off
rem ---------------------------------------------------------------------------------------
rem  PageProof short drive letter (Windows). Double-click this file once.
rem  Windows lets browsers open files only when the whole address (all folder names and the
rem  file name) is under 260 letters. This gives the Google Drive shared drive with your client
rem  folders a short second name, like S:, so addresses get shorter and PageProof can read more photos.
rem  It uses Windows' own "subst" command. Nothing in Google Drive is moved, renamed or copied.
rem  So the letter is there after a restart too, it puts one small file in your own Startup
rem  folder. Double-click this file again to add another shared drive or to take it all away.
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

# The short letters for Shared drives there are now. Windows shows them as "S:\: => H:\Shared drives"
function Short-Letters {
  foreach ($line in (& subst.exe)) {
    if ($line -match '^([A-Z]):\\: => ([A-Z]:\\Shared drives(\\.*)?)$') {
      [pscustomobject]@{ Letter = $matches[1]; Path = $matches[2].TrimEnd('\') }
    }
  }
}

try {
  Write-Host ''
  Write-Host '  PageProof short drive letter' -ForegroundColor Cyan
  Write-Host '  ----------------------------'
  $mine = @(Short-Letters)
  foreach ($m in $mine) { Write-Host ('  ' + $m.Letter + ': is a short name for ' + $m.Path) }

  if ($mine.Count -gt 0 -and (Test-Path -LiteralPath $start)) {
    Write-Host ''
    Write-Host '  Press Enter to keep it like this.'
    Write-Host '  Type A and press Enter to add a letter for one more shared drive.'
    Write-Host '  Type R and press Enter to remove all of these letters.'
    $a = Read-Host '  Your choice'
    if ($a -eq 'R') {
      foreach ($m in $mine) { & subst.exe ($m.Letter + ':') /d }
      Remove-Item -LiteralPath $start
      Write-Host '  Removed. Your photos and Google Drive are not touched.'
      return
    }
    if ($a -ne 'A') { return }
  }

  # Where Google Drive is: the drive that has a "Shared drives" folder.
  $taken = @([IO.DriveInfo]::GetDrives() | ForEach-Object { $_.Name.Substring(0, 1) })
  $base = $null
  foreach ($d in $taken) { if (Test-Path -LiteralPath ($d + ':\Shared drives')) { $base = $d + ':\Shared drives'; break } }
  if (-not $base) { throw 'No "Shared drives" folder was found. Open Google Drive for desktop, wait until it is ready, then double-click this file again.' }

  # Which shared drive has the client folders?
  $list = @(Get-ChildItem -LiteralPath $base -Directory | Sort-Object Name)
  if ($list.Count -eq 0) { throw 'Google Drive shows no shared drives yet. Wait until it is ready, then double-click this file again.' }
  Write-Host ''
  Write-Host '  Your shared drives:'
  for ($i = 0; $i -lt $list.Count; $i++) { Write-Host ('    ' + ($i + 1) + ') ' + $list[$i].Name) }
  $n = 0
  $a = Read-Host '  Type the number in front of the one with your client folders, then press Enter'
  if (-not [int]::TryParse($a, [ref]$n) -or $n -lt 1 -or $n -gt $list.Count) { throw 'That is not a number from the list. Double-click this file again.' }
  $from = $list[$n - 1].FullName.TrimEnd('\')

  $new = $mine | Where-Object { $_.Path -eq $from } | Select-Object -First 1
  if (-not $new) {
    $letter = @('S', 'R', 'P', 'Q', 'T', 'U') | Where-Object { $taken -notcontains $_ } | Select-Object -First 1
    if (-not $letter) { throw 'No free drive letter was found.' }
    & subst.exe ($letter + ':') $from
    if (-not (Test-Path -LiteralPath ($letter + ':\'))) { throw 'Windows did not make the drive letter.' }
    $new = [pscustomobject]@{ Letter = $letter; Path = $from }
    $mine = @($mine) + $new
  }

  # After a restart: wait up to 20 minutes for Google Drive, then make the letters again.
  $lines = @('@echo off', 'rem Made by PageProof-short-drive.cmd. Makes the short drive letters again after a restart. Safe to delete.', 'title PageProof short drive letter: waiting for Google Drive (closes by itself)')
  foreach ($m in $mine) {
    $p = $m.Path.Replace('%', '%%')
    $lines += 'for /l %%i in (1,1,240) do if not exist "' + $p + '\" timeout /t 5 /nobreak >nul'
    $lines += 'if not exist ' + $m.Letter + ':\ subst ' + $m.Letter + ': "' + $p + '"'
  }
  $oem = [Text.Encoding]::GetEncoding([Globalization.CultureInfo]::CurrentCulture.TextInfo.OEMCodePage)
  [IO.File]::WriteAllText($start, ($lines -join "`r`n") + "`r`n", $oem)

  Write-Host ''
  Write-Host ('  Done. ' + $new.Letter + ': is now a short name for ' + $new.Path) -ForegroundColor Green
  Write-Host '  Next, in PageProof: Clients > Skipped photos > Connect,'
  Write-Host ('  and pick the ' + $new.Letter + ': drive.')
} catch {
  Write-Host ''
  Write-Host ('  Nothing was finished: ' + $_.Exception.Message) -ForegroundColor Red
}
