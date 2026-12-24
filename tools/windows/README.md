# Update PageProof with one double-click (Windows)

`Update-PageProof.cmd` installs or updates PageProof for whoever runs it. It is **one file**,
so it is easy to hand to the team. It is on the
[PageProof downloads](https://github.com/happyfuntimeapps/downloads) page next to PageProof.zip:
https://github.com/happyfuntimeapps/downloads/raw/main/Update-PageProof.cmd

Keep it in **Documents › PageProof** (or on the desktop), never inside `Install`. PageProof
itself has no self-updater and never will (Windows Defender flagged one).

What it does: downloads `PageProof.zip` from the PageProof downloads page (two addresses, in case one hiccups), checks it is PageProof,
and makes `Documents\PageProof\Install` (in the Documents folder of the person signed in,
OneDrive too) an exact copy of it. If you already have the newest version it does nothing. If
anything goes wrong it stops and changes nothing. If `Install` holds anything that is not
PageProof, it refuses to touch it. Then press **Reload** (the round arrow) on PageProof's
card in `chrome://extensions` or `edge://extensions`. The very first time, it tells you to
**Load unpacked** the `Install` folder instead.

Your saved work is not in `Install`, so it is not touched. It only uses tools built into
Windows (PowerShell, robocopy), and the PowerShell part is written out at the bottom of the
file, so anyone can read what it does.

When downloaded from the internet, the browser may say the file "can harm your computer"
(press **Keep**), and Windows may show "Windows protected your PC" the first time (press
**More info**, then **Run anyway**). If an antivirus ever flags it, delete it and update by
hand as in the main README.

# A short drive letter for photos with very long folder names

`PageProof-short-drive.cmd` lists the shared drives, asks for the number of the one with the client
folders, and gives it a short second name (`S:`, or the next free letter) with Windows' own `subst`.
Browsers can't open an address over about 260 letters; this leaves out `H:\Shared drives\` and the
shared drive's own name. Nothing in Google Drive changes. It adds `PageProof short drive.cmd` to the
person's own Startup folder, so the letter comes back after a restart. Double-click the file again to
add another shared drive (A) or remove everything (R). PageProof can use several letters, and only when
the normal address does not open.
