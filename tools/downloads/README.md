# PageProof downloads

Newest version: **{{VERSION}}**

This page only holds the newest PageProof downloads. It is replaced every time a new version
comes out, so these links always give you the newest one.

| File | What it is for |
| --- | --- |
| [Update-PageProof.cmd](https://github.com/happyfuntimeapps/downloads/blob/main/Update-PageProof.cmd) | **Windows, easiest.** Click the name, then the download arrow at the top right of the text. Download once, keep it in Documents › PageProof, double-click it to install or update. |
| [Update-PageProof-Mac.zip](https://github.com/happyfuntimeapps/downloads/raw/main/Update-PageProof-Mac.zip) | **Mac, easiest.** Download once, double-click it, keep Update-PageProof.command in Documents › PageProof, double-click that to install or update. |
| [PageProof-short-drive.cmd](https://github.com/happyfuntimeapps/downloads/blob/main/PageProof-short-drive.cmd) | **Windows, only if photos "can't be reached".** Click the name, then the download arrow at the top right of the text. Gives Shared drives a short drive letter, so PageProof can read photos in folders with very long names. Double-click it again to remove it. |
| [PageProof.zip](https://github.com/happyfuntimeapps/downloads/raw/main/PageProof.zip) | Chrome, Edge or Brave, by hand |
| [PageProof-Firefox.zip](https://github.com/happyfuntimeapps/downloads/raw/main/PageProof-Firefox.zip) | Firefox |

## Windows: install or update with one double-click

1. Download **Update-PageProof.cmd**: click its name above, then the download arrow ("Download raw file") at the top right of the text. If the browser warns about it, press **Keep**.
2. Move it into **Documents › PageProof** (make that folder if it isn't there yet).
3. Double-click it. If Windows says "Windows protected your PC", press **More info**, then **Run anyway**.
4. It puts PageProof into **Documents › PageProof › Install**. Your saved work is never touched.
5. **First time:** open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**,
   click **Load unpacked** and pick the **Install** folder.
   **Every time after:** press the round arrow (**Reload**) on PageProof's card there.

## Mac: install or update with one double-click

1. Download **Update-PageProof-Mac.zip** (link above) and double-click it in Downloads. You get **Update-PageProof.command**.
2. Move it into **Documents › PageProof** (make that folder in Finder if it isn't there yet).
3. Double-click it. **The first time only**, the Mac blocks it: on macOS 15 or newer press **Done**, then open
   **System Settings › Privacy & Security**, scroll down and press **Open Anyway**. On older macOS, right-click it,
   choose **Open**, then **Open** again. If it asks whether Terminal may use your Documents folder, press **Allow**.
4. It puts PageProof into **Documents › PageProof › Install**. Your saved work is never touched.
5. **First time:** open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**,
   click **Load unpacked** and pick the **Install** folder (Shift+⌘G, then `~/Documents/PageProof/Install`).
   **Every time after:** press the round arrow (**Reload**) on PageProof's card there.

Double-click not working? Open the **Terminal** app, paste `bash ~/Documents/PageProof/Update-PageProof.command` and press Return.

## By hand (Chrome, Edge, Brave)

Download **PageProof.zip**, unzip it into **Documents › PageProof › Install** (on a Mac, double-click it
and rename the folder it makes to **Install**; say yes to replacing files), then press **Reload** on PageProof's card in `chrome://extensions`. The first
time, use **Load unpacked** on that folder instead.

## Firefox

Download **PageProof-Firefox.zip**, unzip it, open `about:debugging#/runtime/this-firefox`,
click **Load Temporary Add-on...** and pick `manifest.json` in the unzipped folder.
