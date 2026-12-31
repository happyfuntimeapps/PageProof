# PageProof: every feature and improvement

This is the running list of everything PageProof can do and every improvement made to it.
It is grouped by **what the tool does**, then there is a **version timeline** at the bottom.

> **Keeping it up to date:** don't edit this file by hand for a new change. Add a note in
> `changes/` (see CONTRIBUTING.md): the release build adds it here, in the right group and as
> one line in the timeline, with the version number. Plain words only. No client names, real photos or real
> case details (this repository is public).

Last updated: version **4.190.0** (31 Dec 2026).

---

## 1. Capture a web page as evidence

- **Whole page in one picture.** Scrolls the page for you from the very top and stitches it into one tall image (like GoFullPage or FireShot). (1.0)
- **Where it came from, printed on top.** A banner shows the domain, the full web address, the page title, date, time, time zone and window size. (1.0, richer in 1.2)
- **Hidden scroll boxes captured too.** Boxes that scroll on their own (Instagram comments, chat panes, long tables) are marked "Section 1, 2, 3…" and shown in full underneath, not squashed. (1.0)
- **Pages that live inside one big scroll box** (for example some property sites) are captured as the page itself. (1.1)
- **Dropdown lists written out**, with the chosen option marked. (1.8)
- **Endless pages stop where they ended** when you clicked, so the capture doesn't run forever. (1.8)
- **Stop early** and keep what's captured, from the icon. (1.8)
- **Reels, Shorts and TikToks:** only the video on screen is captured, and a shortened caption ("…more") is opened first so the full text shows. Works on Instagram, Facebook Reels, YouTube Shorts and TikTok. (2.7 to 2.8)
- **Sticky bars hidden** (bars that follow you down the page, like the Google search bar) so they don't repeat on every screen. (3.2.3)
- **Cookie and newsletter pop-ups closed** before the capture, and written down in the pack. (4.14)
- **Capture holds still:** if you switch tabs or minimise the window it pauses and waits, and blocks accidental scrolling while it works. (4.15)
- **"Ready to save?" check:** asks once before saving if something looks wrong, finds your client's photo on the page, and warns when the page shows a login wall or "blocked" message. (4.15)
- **Tricky layouts captured properly:** side panels, slide-ins, sticky headings, pictures that load late, bottom bars and locked pages. Checked on 60 test pages. (4.19)
- **Capture page proof checklist:** page, pictures, printout and timestamp each get a tick, with numbered steps (case details, then save). (4.3)
- **Who hosts this site:** hosting company and domain registrar looked up for every capture (IPv6 too). (2.2, 2.6)
- **Collected by** name remembered; case number and notes start empty each time so they never carry over by mistake. (2.9)
- **Needs a capture list:** copies marked Stolen that don't have an evidence pack yet. (4.14)
- **TikTok slideshows in a capture.** A capture of a TikTok photo post lists every picture's link in post-pictures.txt (the files are in images/). (4.33)
- **Fit the window or Real size.** The capture page preview fits the window or shows the capture at its real size, with the size in pixels. (4.91)
- **Post date on the capture banner.** When the page holds its post's date (even one Facebook or LinkedIn hides), the banner gets a line saying when it was posted and where the date was read. (4.94)
- **Capture them one by one.** Tick the Stolen copies waiting for a capture, add case numbers, press Start: each page is captured and its pack saved by itself. It stops and asks when a page looks wrong (log-in wall, page gone, your photo not on it). Only runs when you press Start. (4.95)
- **Quick PDF.** A small button inside the pop-up's Capture this page card saves the whole page (with the banner and scroll boxes) as a plain PDF in Downloads › PageProof › Quick PDFs. No evidence pack, fingerprints, timestamps or capture log line, and nothing is kept in the browser after. (4.101)
- **Where the photo is.** Capture packs from Copies found get where-the-photo-is.pdf: the screen with your client's photo boxed in red. The capture itself is never drawn on. (4.117)
- **Facebook post pop-ups.** The post's scroll box is captured only as wide as the pop-up window, and hidden replies and long comments are opened first. (4.136.3)
- **Post date in Video controls.** The video panel shows when the post went up, in your time zone, or "Not found". (4.145)
- **Capture self-check.** After saving, every capture checks for blank PDF pages, pictures that did not load, a missing timestamp and changed files; a failed one shows on Home with Capture again. (4.147)

## 2. Prove it (the evidence pack)

- **One zip per capture,** named `CASE_domain_date_time_PP-captureID.zip`, with a unique Capture ID on every file. (1.2, 1.6)
- **PDF + self-contained HTML backup** (every picture, font and style inside the file, so it still opens if the site deletes them). PNG dropped to save space. (1.2, 1.4)
- **Original server copy** of the page source, the original image files, and the server's IP address, clock time and headers. (1.3)
- **SHA-256 fingerprints** for every file. (1.2)
- **Trusted timestamps** from three independent services: DigiCert, Sectigo and FreeTSA. (1.3, 2.0)
- **README.txt in every pack** explaining every file, and how the capture was taken, in plain English for lawyers and courts. (1.5, 2.7.4)
- **VERIFY-THIS-PACK.html** inside every zip: anyone can double-click it to check the pack, offline, without PageProof. (2.1)
- **Verify page** in PageProof: drop a pack, get a clear green or red result. (2.0)
- **Hidden picture data in every pack** (`image-data.txt` + a PDF page). (3.3)
- **Capture log** of every capture and pack, downloadable as a spreadsheet. (1.3)
- **Evidence report PDF per copy found:** your photo and their copy side by side, links, sizes, hidden data, match check, fingerprints of both, and a Match ID. (3.12)
- **Clock check:** warns if this computer's clock is off compared with the timestamp services. (4.15)
- Guides: VERIFYING.md (how anyone checks a pack), TUTORIAL.md, and a Word install guide for the team.
- **Never short on timestamps.** A timestamp service that doesn't answer is asked again twice, then GlobalSign or Entrust stand in, so every pack gets three trusted timestamps. (4.41)
- **Calm All evidence.** Captures and Evidence reports tabs, picture cards by week and month or a list, badges for what is missing, quick filters, a details panel per capture, Group: Case number, Match ID copy, Download list for both tabs, Show in Downloads. (4.78)
- **Waiting for a capture.** Stolen copies with no evidence pack show in a bar and a filter in All evidence, on Copies found › Not finished and on Home, with how long the oldest has waited. (4.78)
- **Evidence Overview.** Tiles, captures per week, Needs you, newest captures, where captures come from, most captured sites and cases, how captures went, how often each trusted time service answered, where the packs are. How to capture sits behind one button. (4.79)
- **Calm Weekly summary.** Week picker, six tiles with arrows against the week before, the last 8 weeks as a chart, By client table you can sort, clients not searched, first searches, evidence reports with case tags, and a PDF that shows the same as the screen. (4.80)
- **Calm All tools.** Six real tools, one box that takes any file and opens the right tool, and Opened lately with Open again (kept only on this computer). (4.81)
- **Calm Verify a pack.** In the Tools menu: one big answer, four tiles, capture details and timestamps as rows, file names in a fold. The checker inside each pack is unchanged. (4.81)
- **Calm Inspect a photo.** The file on one line with its buttons, the picture on the left, yes or no chips and one row per fact on the right. Save evidence pack asks for the case details first, and Copy the details copies every row. (4.82)
- **Calm Compare two photos.** Both files on one line with Swap, the view bar floating on the picture, the result and three folds on the right. (4.83)
- **Calm Mark up a copy.** One toolbar across the top of the picture that stays in view on long captures. (4.83)
- **Calm Convert files.** Two tabs (Convert files, Open odd files), numbered steps on the right, and one box to drop files in. (4.84)
- **Settings, six pages.** General, Searching, Site lists, Backups and team, Health, Help and about. One row per setting, folds for the longer notes, and old addresses still open the right place. (4.85)
- **Find a setting.** A box at the top of every Settings page. Type a word, press Enter, and PageProof opens the page and lights up the row. (4.85)
- **Site lists.** Hidden sites, approved sites, rejected links, stolen-before links and social sites as six tabs, with a calm list that says what each entry covers and who added it. (4.86)
- **Help and about.** The version with Copy version, the five newest changes, Tutorial, Take the tour, Checking a pack, Run setup again and Keyboard keys. (4.86)
- **Health.** One page with three tabs: Right now (every light, with what needs you first on top), Stats, and Space used (what takes room and Free up space). (4.87)
- **Stats.** A tab of Health: tiles with trends, a card per search site, speed bars, the checker test ring, a week grid for Keep searching, and "What is this?" on every card. (4.88)
- **No timestamp, said plainly.** If no timestamp service answers, an amber bar says so and folds what each service said underneath. (4.91)
- **Register in time.** Home lists photos with copies, no registration number yet, whose 3-month window closes in the next 14 days, by client. (4.92)
- **"Posted on" in the evidence pack.** The date their post went up, with how PageProof knows it (the LinkedIn post number, Facebook's own post data), so anyone can check it. (4.94)
- **Case binder (PDF).** In All evidence › Group: Case number, one button makes an exhibit list for the lawyer: every pack as Exhibit A, B, C… with address, capture time, Capture ID, zip fingerprint and timestamps, then one page per exhibit with the first screen and both photos. (4.95)
- **The picture's own page in the pack.** A capture from a copy also saves image-url.pdf and the picture itself, fingerprinted and timestamped. (4.99)
- **Discovery date = report day.** The Evidence report and the portal card show the day the report is made as the Discovery date. (4.112.1)

## 3. Look closer at pictures

- **Image Inspector:** point at a picture, pick from all pictures on the page, upload one, or right-click. Shows a plain-English summary ("Taken on a Canon EOS R6 on 3 Jun 2025 by …"), camera, date, place, editing software, author, copyright, edit history and Content Credentials (including signs of AI). Warns when the data was stripped. Always grabs the biggest version the site offers. (3.3)
- **Compare two pictures** (like Photoshop layers): fade, slide aside and back, nudge, Difference view, Colour check, and a score for how much of the shared area lines up. Save as PDF, picture or short MP4 video. (3.3 to 3.5)
- **Automatic line-up** handles resized, cropped, zoomed, stretched, tilted and mirrored copies, and copies with headlines or logos on top. Checked by a built-in test set of 200+ distorted copies. (3.3.1, 3.4)
- **Shows what an AI edit changed:** green for untouched, red for redrawn, "Same photo, heavily edited" verdict, Pick a spot for a close-up score, and Check nearby shots to see which of several similar frames the copy came from. (4.8)
- **No false matches** from tiny shrunk guesses or press walls (sponsor backdrops with repeating logos). (4.2.2, 4.8.3)
- **Logos and buildings are not copies.** When only printed logos, signs or lettering line up (a sponsor wall, a red carpet backdrop, a shop sign, a logo file), it says "Different photo, only the logos match". When a scene lines up but things at different distances shift against each other (a building shot from a few steps away), it says "Different photo of the same place". Both are thrown out of searches and show a low %. Unanswered copies already found are checked again once. (4.31)
- **Mark up a copy:** highlight, box, circle, arrow, text, pick an area; copy to clipboard or save as PNG/PDF. Labelled "Marked-up copy" and never added to the pack. (3.0)
- **Copy picture link.** Right-click a picture: its own web address is copied (on TikTok slideshows, with the slide number). (4.33)
- **Only a seal, a slice or a pattern.** Different photos that share only a podium seal or wall crest, only a small slice of each picture, or only a repeating pattern (fence, checkered floor, tiles) are called "Different photo" and show a low %. (4.39)
- **Video controls on Instagram and Facebook Reels.** PageProof's own bar over the video: seek bar, one frame back / on, speed, sound, stop at the end, videos wait for you, keys, save the frame as a JPG (and search it), copy the time with the link. Never in a capture. (4.96)
- **Embed tag.** A copy that shows the picture straight from another website says Embed and names that site; cloud hosting, image services and sister sites don't count. (4.142)
- **Compare video title card.** Every Compare video opens with what is compared and where the copy is, and keeps a caption bar with the client, photo, match, time and PageProof version. (4.151)

## 4. Find copies of client photos

- **Reverse image search** on Google Lens, Yandex and Bing, many photos at once, with each link given a % match by PageProof's own photo check (Same photo / Maybe / Different). (3.8 to 3.10)
- **Connect the shared Google Drive** through Drive for desktop. Pick only the folders to search; each ticked folder is a client. Reads the team's `client_info.txt` and `client_info_ignore.txt` files. Drive is only ever read, never written. (4.0 to 4.3.2)
- **Keep searching:** one photo at a time all day in a pinned tab, at a gentle, steady or faster pace, inside work hours. If a site shows a robot check, that site rests for an hour (never bypassed). (4.0, 4.4.3)
- **Daily batch** (the next 50 photos, or the size you pick, searched at once) alongside Keep searching. (4.0; called Today's 50 until 4.97)
- **Smart order:** High priority photos, priority clients, newest photos, popular and stolen-before photos, then the rest. Quiet photos are searched less often. (4.0)
- **Every photo searched at least once,** with a progress bar per client on Keep searching and Home. (4.10)
- **Clients and photos** table for 30+ clients and 100,000s of photos: star priority clients, choose which clients you search, bulk changes. (4.0)
- **New Drive photos join automatically** (hourly check of recent folders, full check once a week on a weekday). (4.0, 4.0.7)
- **Searches never pull you away:** they run in the pinned Keep searching tab, tabs show the PageProof logo, finished tabs always close. (4.0.12 to 4.13)
- **Copyright registration number** found from the photo's folders or files, plus the full Drive path. (4.0)
- **Skipped photos list**, broken search site detection, POOL photos left out. (4.1, 4.4)
- **Built for big libraries and many kinds of PCs:** photo checks run in the background, cached folder lists, computer check (Light/Normal/Strong). (3.10 to 4.3.1)
- **Faster photo checker:** now uses WebAssembly, gives the same answers, and is about 3x faster on photos that are different. (4.16)
- **Mirror check** flips your photo once instead of every time. (4.16)
- **Links on hidden sites are not downloaded or checked;** approved sites are checked last. (4.16)
- **Photo checker uses the graphics card** (WebGPU) for finding details, pairing and lining up, but only when that PC's own timing shows it is faster. (4.17)
- **Owner check tabs** open pinned in the background with the PageProof logo. (4.20)
- **Computer check sets every part of a search** to suit the PC, and big searches ease off when the computer is busy. (4.21)
- **Reddit and forums never show.** Your team never pursues forums, so every Reddit link (reddit.com, old.reddit.com, redd.it, i.redd.it, preview.redd.it, redditmedia.com) is dropped from searches. Clear forum addresses go too: forum.*, forums.* or boards.* sites, pages under /forum/, /forums/ or /threads/, phpBB / vBulletin / Simple Machines pages (viewtopic.php, showthread.php...) and Discourse topics (/t/title/123). Copies found before are off Copies found; ones already marked Stolen stay. (4.34)
- **The photo must be on their page itself.** A match made on Google's small preview is checked against the page during the search: the article's own pictures count, comments, sidebars and "related" boxes don't. If the photo isn't there, the match is left out; if the page can't be read, it's only a Maybe. (4.35)
- **Moved or renamed photos keep their history.** When a folder is renamed or a shoot is moved in Google Drive, PageProof recognises the photos and keeps their copies, answers, flags and search dates. A ticked folder that can't be found any more gets a red line on Home. (4.41)
- **One search line.** Big searches no longer stop Keep searching; it carries on at half speed and skips their photos. (4.42)
- **Each search site at its own speed.** Google keeps the pace; Yandex and Bing search another photo (a re-search) while Google is busy. Every first search still uses all three. (4.42)
- **New photo fast lane.** Photos that arrive in a client PageProof already knows are searched first, then again 3, 7 and 14 days later. (4.42)
- **A goal instead of a pace.** Set a date for every photo's first search; PageProof picks the pace (never faster than is safe) and says on track or behind, with the real end date. (4.42)
- **Hot shoots.** Marking a copy Stolen sends the other photos from that folder and day to the front of the line (Undo puts them back). (4.42)
- **Bursts.** A frame that looks almost the same as one already searched with nothing found waits until every other photo had its first search, and goes at once if its twin finds copies. (4.42)
- **Camera dates.** A photo whose folders give no year gets its date from the camera (EXIF). (4.42)
- **The match in the Evidence report.** Page 2 shows your client's photo with their copy laid over it where it fits, the matching details marked and the shared area outlined, with one plain sentence: "N details line up across P% of the shared area." (4.47)
- **Search pages filled out.** A square per photo, time left, per-site cards, copies as pictures, What's happening; All searches by day with weekly numbers. (4.48)
- **Speed ladder.** On Faster, Keep searching speeds up one step after every calm hour (2 min, 90 s, 60 s, 40 s; 30 s if picked) and drops two steps for the day after a robot check. (4.49)
- **Quick looks.** Yandex and Bing give every never-searched photo a quick look in their own lane; Google follows, and a copy found in a quick look sends the photo to Google next. (4.49)
- **Look-alike frames share a search.** Nearly identical frames from the same shoot come along with a photo's search and every find is checked against them; they get their own search after the first pass. (4.49)
- **Speed meter.** Photos searched a day this week, plus a done-by date per client and overall, on Clients and photos and Keep searching. First searches mix in random older years (1 in 3). (4.49)
- **Copies inside collages are found.** Side by side, stacked, three panels or a photo pasted over a corner: the other picture is left out of the score. (4.49.1)
- **Search tabs at full speed.** The waits inside a background search tab come from PageProof's own clock (a hidden tab's waits are stretched to a second each), and every result picture is told to load straight away, so results lower down the list keep their picture. (4.50)
- **Google exact matches read on their page.** When Google lists a page under Exact matches but its small preview doesn't line up, the page's own pictures are checked at full size (up to 10 links a photo). (4.50)
- **Posts with several pictures.** A post a search site listed whose cover is another photo is kept as "Checking the post", and the post check looks at every picture in your browser before it stays or goes. (4.50)
- **Credit search.** Once a week per wording, in your hours, PageProof asks Google for pages that print a client's photo credit ("Photo: Harbor Times", made-up example) and compares their pictures with that client's photos. Matches go to New as "Found by credit search"; pages that credit the client but show none of their photos are listed to look at by hand. A robot check rests Google for an hour and is never got around. (4.51)
- **Watching.** A site or social account with 2 or more Stolen copies is watched: once a week only its new posts (its news feed or sitemap, or the account's newest posts) are compared with every client's photos. Old Stolen pages are never opened again. Add or stop watching any site or account by hand. (4.51)
- **Seal close-ups aren't copies.** A close-up showing only a seal or emblem that also appears in your photo is thrown out. (4.51.3)
- **Search now on Credit search runs on that page**, with a progress bar (wordings searched, pages read, copies found, credit but no photo) and a summary when it finishes. A page showing a copy already in Copies found is no longer listed as "credit but none of their photos". (4.52)
- **Extra searches card on Keep searching.** Credit search and Watching each show what they are doing now and their last 7 days: work done, copies found and time spent. (4.52)
- **Credit search on Google and Bing.** Each wording is searched on both; a page both list (even spelled a little differently) is read once. A robot check rests only that site for an hour and the other carries on. (4.52)
- **Photos you stopped.** The client's photos page counts photos nobody searches any more, can show only those, and has Stop searching / Search again for picked photos. (4.55)
- **Searches run in their own minimized window.** All search tabs open in one minimized "PageProof searching" window instead of pinned tabs in yours; Keep searching › Where searches run switches back to pinned tabs. (4.61)
- **Calm Clients and photos, Registrations inside.** Tiles, command bar, one line per client (Done by and Registration columns, switched-off clients at the bottom), floating bar for ticked clients and photos, Registrations panel (Not registered / Applied / Registered lately, one number box per folder, Copy for the registrar, opens from a copy's Claim tab on that folder), client page with folder number lights, filters, sort, picture size, photos grouped by folder and a photo panel. (4.76)
- **Calm Skipped photos.** Four reason cards that filter, find box, group by client or flat, sort, Download list (CSV), Try all again, tick boxes with a floating bar, a photo panel (what to do, Copy folder path, Take off this list with Undo) and an "N skipped" chip on each client. (4.77)
- **TIFF and HEIC photos are searched.** PageProof reads them in memory with its own readers (read only, nothing is saved or changed in Drive). Files over the size limit are left out. (4.77)
- **Smooth PC while searching.** While you use the mouse or keyboard, searches ease off by an amount set for that computer (a strong PC keeps 2 photo checks, a smaller one 1 with short rests, built-in graphics only when you're away), then go back to full speed a minute after you step away. Settings › Searching › While I'm using my PC: Gentle, Full speed or Pause Keep searching. (4.93)
- **Lighter search pages.** PageProof's own search tabs skip videos, web fonts and ads, and search sites open a few seconds apart. A site that stops answering gets normal pages for a day. (4.93)
- **Hidden post dates found.** LinkedIn, X and TikTok dates are read from the post number in the link; Facebook dates from the post in a quiet signed-in tab (Find the hidden date), with the reel's video page as a backup. Facebook posts marked Stolen get their date read straight away. (4.94)
- **Which photos, explained.** The Today's batch choice "Usual order" or "Never searched first" now has a short explanation under it. (4.96.6)
- **Google Drive can't freeze Keep searching.** Every question to Google Drive has a time limit, so a stuck Drive only skips that folder or photo for now and the rest carries on. (4.96.15)
- **Every shoot gets a first look.** Never-searched photos go 2 per shoot (one folder, one day) before the rest of any shoot, and a first search that finds the same photo sends the rest of its shoot next. Progress shows shoots looked at. (4.97)
- **Credit search full check.** A credited page whose pictures missed the quick look gets the full photo check against that client's photos from the 2 weeks before the article. (4.98)
- **A Maybe says why.** Each Maybe row says in one line why the check isn't sure (cropped tight, next frame, small picture, few details, preview only, fingerprint only). (4.98)
- **Where each client sells.** A list of agencies and sites per client: copies there are Licensed by themselves (Undo works) and searches don't download their pictures. (4.98)
- **Whole library check.** Every photo gets a fingerprint from the small preview inside it (64 KB read, never the whole photo), so every search also spots copies of your other photos ("Found while searching another photo", as a Maybe). On/off in Keep searching › Settings. (4.98)
- **Client folders page.** Folders on the left, the open folder in the middle, Your clients on the right with the folder check. Says what gets searched, years can be left out, find any client by name or ID, "Can't find this folder" with Find it, nothing changes until Save changes. (4.103)
- **Keep in touch.** Switch it on per client (or for picked clients in Clients and photos). A watched client whose newest work was published over 31 days ago (date in the file name, then the folder name) goes quiet: Home's "N clients have gone quiet" line with a chip per client, a Gone quiet tab and Newest work column in Clients and photos, and "Clients gone quiet" in the toolbar pop-up. (4.104)
- **Keep in touch list.** "See who" opens a side panel: newest photo and its publish date, usual rhythm (shoot days, not photo counts), contact with Copy, last check-in, and Reached out (how, note, ask again in 30 days, ready message) or Snooze (2 weeks, until next month's check-in, a date, they're away, stop watching). Shared with the team through the team lists, never written to Drive. (4.104)
- **Monthly check-in.** On the reminder day (Settings › General › Keep in touch) Home shows "<Month> check-in: N clients to reach out to" for a week. While you were away says when a quiet client sent new work (and how long after someone reached out) or went quiet. (4.104)
- **Client rhythm.** Each watched client's page shows photos and shoot days published per month for the last 12 months, and a history card with check-ins and contact details. Optional: quiet after twice their usual gap. (4.104)
- **More dates in file names.** Dates like 11302026, 20261130, 07.07.2020, 7-7-20 and 2020-07-07 are read (also for the damages check). Camera numbers and dates in the future are ignored. (4.104)
- **Check in even when they send work.** During the monthly check-in week, Keep in touch also lists watched clients nobody has reached out to for 30 days (Settings: 30, 45, 60, 90 days or Off), under "Time for a check-in" in the panel and on their page, with Reached out and Snooze. (4.106)
- **Skip for now.** Keep searching › Now: skip the photo being searched and go straight to the next one. It comes back about an hour later (Stop searching this photo is still the for-good choice). (4.107)
- **Site bar on top.** The Fold / All stolen / All licensed / Remove all bar heads each site or account group. (4.109.5)
- **Pinterest and Substack never show.** Like Reddit, every Pinterest link (pinterest.com and its country sites, pin.it, pinimg.com pictures) and every Substack link (substack.com and its blogs) is dropped from searches, and older copies from them stay off Copies found. Stolen ones stay. (4.109.6)
- **Their page must show the photo.** When the picture lives on another website, the copy's page is read once and kept only if the photo is on it; "Page not found" pages are thrown out (Page gone tag for older copies). (4.111)
- **Skip photos in a big search.** Skip on a photo's square (or tick several and press Skip ticked) leaves it out of that search only; the photo being searched has its tabs closed and the search moves on. (4.114)
- **Close-crop second search.** When Google, Yandex and Bing all find nothing, Keep searching tries once more with the middle of the photo (at most every 6 months per photo). (4.117)
- **Folder-by-folder photo counts.** Open a client on Client folders: every folder with its number of photos, empty and skipped folders, photos that won't open, folders Drive can't open, and files that aren't photos (RAW, .psd, video). Count in Google Drive and compare, Read this client again, Copy the list / Download CSV, and the steps to check it yourself in Windows. (4.121)
- **Smart big shoots.** Shoots over 100 photos are grouped into look-alike sets; one lead frame searches per set, likely frames always search, the rest rest (one Yandex + Bing look a year). Per-client switch, Mark likely / Rest these / Make lead frame, Wake this shoot. (4.125)
- **Big shoots card.** Keep searching › Progress counts resting frames apart and shows the days of searching Smart saved. (4.125)
- **Published frames.** A frame found on the client's own paper is tagged Published and searched every 7 days. (4.125)
- **Catching up after rests.** Photos searched while a site rested get that site's search once the rest is over: every other Keep searching turn, and big searches finish the skipped photos by themselves. (4.126)
- **Big shoots test.** Tools › Big shoots test: pick a folder, PageProof searches the Smart frames and then every frame, and reports copies caught or missed, searches and time saved. Print or save as PDF, hide the name. Test photos never join a client. (4.127)
- **Tracking tags taken off found links.** ?utm_…, yclid, gclid, fbclid, ved and the like come off every link a search finds (content tags like id= stay), older copies cleaned once and repeats joined with their answer kept; "Link as found" keeps the original address. (4.128)
- **Big shoots test: Quick or Full check.** A Quick check searches 1 in 5 of the rested frames and estimates the misses with a range; a Full check searches every frame. (4.132)
- **Big shoots test: plan first, tests in line, carry on.** The plan shows searches and time before anything is searched; several folders line up; a stopped test carries on with one click. (4.132)
- **Big shoots test: Test goes first and a done notice.** Keep searching can wait for a test, and Windows says when it is done. (4.132)
- **Big shoots test report for management.** Cost at a price per 1,000 searches, a year worked out, real look-alike sets, a one-page summary print, CSV downloads, and one combined report for several tests. (4.132)
- **Big shoots test: why each miss, and what if.** Click a missed page to see why Smart skipped it; replay a Full check with 2 or 3 lead frames per set and use that setting for real searches. (4.132)
- **Big shoots test: finishes in a work day.** Sets by moment, Quick check 1 in 5 or 1 in 10, finish times in work hours with overnight pauses shown, photos ready while the plan shows, quick pace with Google catching up after a rest, and Smart's answer first. The what-if also replays strict, by-moment or loose sets. (4.133)
- **Smart big shoots group look-alike sets by moment.** Frames taken within about a minute that look alike share one set, so fewer frames are searched. Strict or loose can be picked from a test's what-if. (4.133)
- **Big shoots test: one shoot at a time.** A folder with several shoots (split by subfolder and camera time) asks which to test, with small pictures of each. (4.135)
- **Big shoots test: why Smart searches these.** The plan and report count Smart's photos by reason (lead, each likely tag, small shoot) and the rested ones. (4.135)
- **Savings across the whole library.** Counts every photo by file name, sorts a random sample of big shoots the Smart way (no searching), and prints searches, hours and dollars saved with a range, plus copy pages at risk from finished tests. (4.136)
- **Yandex and Bing at their own speed.** On every pace their quick looks speed up after each calm hour (90 s to 30 s) and slow down after a robot check. Google keeps your pace. (4.138)
- **No waiting on page reads.** A search site takes the next photo as soon as its own tab is done; the last photo's pages are read behind it (at most 3 photos at once). (4.138)
- **Close-crop try when it pays.** 1 in 5 photos that found nothing, every one for 30 days after a crop finds a copy. Switch and count in Keep searching › Settings. (4.138)
- **Low social media Maybes thrown out.** A social media Maybe under 90% no longer reaches Copies found. (4.139.2)
- **Folders left out.** Each client's page lists the folders PageProof can't open and why. (4.140)
- **Smart big shoots: safety rules.** Sets of 2 or 3 and curated shoots (nearly every photo different) search every photo, and a photo rests only when it is at least 90% like its lead. One switch in Big shoot settings; the test's what-if replays it on or off. (4.141)
- **Two lanes on Keep searching › Now.** Google Lens and Yandex + Bing each have their own box: photo, Skip for now, countdown, last Google result and Up next. (4.144)
- **Photo of a screen.** A copy that is only what was on a TV or screen in your client's photo (a courtroom video call) is never called Same: Maybe, with a grey "Photo of a screen" tag. (4.145.1)
- **Adult sites kept out.** Adult signs on their page (age check, adult label, adult words) give a red "Adult site" tag, a "Checking your browser" page with the photo from another site gives "Hidden page", and sites on the adult and gambling lists are hidden too; all hide with the spam blogs. (4.152)
- **Faster by default.** Keep searching starts on Faster, drops Google to Steady for the rest of the day after an "are you a robot" check, and is back on Faster the next morning. (4.154)
- **Sun and Moon photos.** Another moment of the same eclipse is Different; a Sun or Moon match is never more than a Maybe, with a grey tag. (4.157.3)
- **Artwork, logos, flags and signs.** A website that only shows the artwork, logo, flag, banner or sign that is in your client's photo is Different; a doubtful one is at most a Maybe with a grey "Artwork or sign" tag. Real copies cropped to that part still count. (4.161.2)
- **Search fewer photos.** Tools › Search fewer photos works out, from past searches, how many copies you would still find if only the first 3, 5 or 8 photos of each shoot were searched first, client by client. (4.163)
- **First photos first.** Turned on for a client, a shoot of 10 or more photos gets its first photos searched (spread over the people in it). A copy opens the whole shoot; the rest is searched last. 1 in 10 is searched in full to check. (4.163)
- **Test this client.** PageProof picks 5 shoots and up to 30 photos from each, searches them, shows the answer while it runs and stops by itself when it is clear. (4.163)
- **Credit search goes monthly.** After 4 weeks without a copy it runs once a month, until it finds one or you press Keep it weekly. (4.164)
- **Hours by finish date.** Three sets of hours with their finish time from your own speed, and one button to switch. (4.164)
- **Photos without a small preview.** The Whole library check reads them in full while nobody is at the computer, at most 500 a day. Only read, never changed. (4.164)
- **What pausing costs.** One line under the 7-day chart: hours searched, hours paused, and about how many Google searches that held back. (4.164)
- **Pause until I step away.** Searching starts 5 minutes after your last click or key and pauses again when you are back. (4.164)
- **Years that find copies.** A chart of the photo years that find copies, and 2 of every 3 first searches go to them. (4.164)
- **What is around a logo counts.** When only a logo or lettering lines up and the scene around it in your client's photo is missing, the match is Different (or at most a Maybe when it could be a real crop of just the logo). (4.164.1)
- **Blocked news pages in a quiet tab.** One try per page, 3 a day per website, 40 a day in all. Robot checks are never answered: the tab closes and the site rests. (4.165)
- **Google follows the years that find copies.** Every first Google search follows that setting (it was 1 in 3 before). Keep searching › Progress shows what you asked for next to what was searched in the last 7 days. (4.168)
- **Photos with a Stolen copy are searched again.** 1 in 10 Google searches goes to photos that had a Stolen copy, Popular and Published photos, every 7 days each, with their own ring on Progress. (4.168)
- **Search with their version too.** When you mark a copy Stolen, their picture is searched once on each search site. Every find is checked against your client's own photo and waits for your answer. The row says how it was found. (4.168)
- **Four kinds of second try.** When Google finds nothing, 1 in 10 of those photos gets one more try: the middle, the photo with the name from its file name, left and right swapped, or the busiest part. The kind that finds the most gets more turns. (4.168)
- **Test this client, better.** 10 shoots with 15 photos from all over each, the answer counts for the whole shoot, and 10 more shoots can be added. Any client can be tested. (4.168.2)
- **Remove a client.** Clients and photos: the bin on a row, or tick several and press Remove. Stolen and Licensed copies, captures and photo history stay, unanswered copies leave Copies found, and the Removed tab puts everything back. (4.172)
- **Different social posts stay out of New.** A post whose picture is plainly another photo waits under Set aside until every picture in it was looked at. (4.178.3)
- **Every client gets a turn.** ★ priority clients still get most first searches, and 1 in 5 goes to the other clients, the one that has waited longest first. (4.179)
- **Every folder has a switch.** Open a client on Client folders: every folder inside it shows, at any depth, and Search anyway adds one that is normally left out (like a folder next to Registered images). (4.180)
- **Video search.** One card per video client with every name and handle; Search now looks on Google and Bing for articles from the past 2 months that name, credit or embed them. (4.182)
- **Embedded posts are certain.** PageProof reads each page's code and recognises a client's own Instagram, TikTok, Facebook, YouTube or X post, even when the article does not name them. (4.182)
- **Video search repeats by itself.** Weekly or every 3 days for each client, new pages only, inside your Keep searching hours. (4.182)
- **Search with pictures of a video.** On Their videos, add a post's link (Instagram, TikTok, Facebook, YouTube or X) and PageProof searches with its cover and stills, so it finds pages that never name your client. (4.183)
- **Drop in the original video.** Stills are taken on your computer. The video itself is never sent anywhere or copied into PageProof. (4.183)
- **Best stills ticked for you.** Two clear ones from different moments. Dark, blurry, repeated and talking-to-camera stills are left unticked, and you can tick others. (4.183)
- **New videos shelf.** Every account on a video client's card is looked at once a day (YouTube every 6 hours), and new videos wait on Their videos until you search them. (4.183)
- **Search any client by hand.** Credit search takes photo and video clients, also ones the weekly search leaves out, with extra words and how far back (the past 2 months unless you change it). (4.184)
- **All your lists in Credit search.** Hidden and approved sites and accounts, Stolen before, adult and gambling sites, spam blogs and the countries you show are left out, counted in one line you can open. Hide or approve a site from the ⋯ menu on a result; pages marked Stolen always stay. (4.185)
- **First publication.** Every video client result names the client's own post the page took from, with date and link. Not known is said plainly, and you can put it in or change it yourself. (4.186)
- **Evidence report for video clients.** The PDF shows the client's still beside their picture, the first publication, their page and how the pictures line up. It is saved under Evidence reports. (4.187)
- **The right page.** When a picture is only a link to another story on the site, PageProof goes to that story, and a page older than the video is flagged. No report names a wrong page. (4.187)
- **Credit search on one page.** The list on the left (fewest days left of the 3 months first), one page large on the right, and Stolen, Licensed and Remove with the keys S, L and R. After an answer the next page opens. One Filter button holds the dates, how sure and which clients. (4.188)
- **Next steps after Stolen, on the same page.** First publication, Capture their page and Evidence report tick themselves when done, and the Stolen tab says how many steps are left on each page. (4.188)
- **Same story, one answer.** The same headline on several websites is grouped, with one button to answer them all. Undo takes them all back. (4.188)
- **Clients one after another.** When everything is answered, tick the clients to search next. PageProof searches them in turn while you work, and carries on with the list if the tab was closed. (4.188)
- **Client card from the side.** Names, handles, wordings, repeat and what it will search slide in over the page. (4.188)
- **Buttons stay in view.** Scrolled far down the Credit search list, the open page keeps its buttons and the three answers on screen. (4.188.1)
- **Wrong page, clear way forward.** Use that story is the first step on a Stolen page that only links to the real story. A capture of the wrong page doesn't count. (4.188.1)
- **Add a client.** One form takes the name and all social media accounts, checks them, and can search straight away. (4.189)
- **Weekly searches.** One page, opened from a button on Credit search, shows which video and photo clients are searched by themselves. Each has a switch and Search now. (4.189)
- **Websites and Social media.** Credit search shows them apart. A post says who posted it and if it is a repost of your client, and Hide and Approve work on that one account. (4.190)
- **Approve is per account on social media.** A whole network can't be approved, and results marked Licensed that way can be put back in one press. (4.190)

## 5. Review the copies found

- **Copies found** list with answers right on each row: Stolen, Licensed, Remove, Skip. Every answer opens the next copy. (4.0, 4.2)
- **Undo anything,** step by step, with a list of the last 10 answers. (4.0, 4.2)
- **Calm details panel:** pinned answer bar, a "Look at these" box that only shows problems, tabs (Summary / Their page / Claim / Site), side by side or slider picture view, fact chips. (4.7)
- **Their page picture** kept in the panel, and **their copy kept** in case they delete it. (4.2)
- **Filters you can see:** quick filter buttons, chosen filters in solid blue with ✓, "Showing 3 of 8 … Clear filters". Found-when, match strength, year and quarter filters. (4.2, 4.11)
- **Group by site or site owner,** fold "N more from this site", sister sites together, one row per page (same page at different addresses merged). (4.2, 4.14)
- **Hide a site** (this account / this sub-site / whole domain), **Approve a site** for one client or all, hidden countries. (3.10 to 4.6.5)
- **Countries: pick the ones to show.** Website copies show only from the countries you pick (United States and Puerto Rico to start); sites whose country isn't known always show. (4.27)
- **Country for .com sites too.** When a site's ending doesn't say a country (.com, .net, .fit ...), PageProof reads the page for its address, its language setting (tr_TR, bg-BG) or a one-country language (Bulgarian, Turkish ...). English and other many-country languages never count on their own. The copy's Site tab says how it was worked out. (4.56.1)
- **Before you mark Stolen:** rule check by kind of site, photo credit read from their page, signs it was on purpose, date first published, damages hint, and a Ready for legal checklist. (4.4)
- **Site owners** page groups sites run by one company (footer name, shared analytics IDs). **Who's behind this site** helps with OpenCorporates, USPTO and Google lookups. (4.0)
- **Stolen copies are protected:** never hidden by a bulk Remove or a site hide. (4.15)
- **Stolen before links:** add a file of links already claimed. A copy on one of those pages gets a red "Stolen before" tag, other pages on the same site or account count as repeat offenders, with a quick filter. (4.23)
- **Spam blogs hidden:** copies on random-looking addresses of throwaway sites get a grey Spam blog tag and stay out of the list until you choose Show them. Hide all of those sites in one click (undoable). Nothing is answered for you. (4.24)
- **Undo a file added** to hidden or approved sites, or take out all of a file's sites. (4.22, 4.23.1)
- **Team lists:** hidden and approved sites shared through one PageProof Team folder, showing who added each one, with a flag when the team disagrees. (4.18)
- **No double answers** from a held-down key, and a "too fast?" check. (4.15)
- **Picture link and TikTok slides.** The copy panel shows the address of their picture itself (Copy link, Open), and the Evidence report lists it. TikTok slideshows are checked slide by slide ("Slide 3 of 4"). (4.33)
- **Rule suggestions.** 3 Licensed for one client suggest approving it for that client; a site named like the client asks if it is their own site. Undo, Not now and Never ask. (4.43)
- **One row per page.** Several of your photos on one page show as one row ("3 of your photos on this page") with one answer for all, or Answer one by one. (4.43)
- **Same story on many sites.** The same headline on 3 or more sites within 3 days shows as one row (often a news feed the client licenses). (4.43)
- **Weak Maybes put themselves away.** A Maybe under 50% nobody answered in 30 days moves to Removed ("Weak Maybe, never answered"); not on sites with a Stolen copy; not learned as your answer. (4.43)
- **Registrations.** Clients › Registrations lists photos that have copies found but only an application number or no number, Stolen ones first, with a list to copy for the registrar. A VA number added later moves the photo to Registered lately. (4.51)
- **Find the company, the firm's way.** Who's behind this site lists every name the site goes by (footer, Terms of service, Privacy, About, the site's data, the domain record and the site's Facebook Page transparency), marks each as a brand or a company, and gives a 3-step checklist: names, brand to company (Justia, USPTO, OpenCorporates, SEC), is it active (state search, past lawsuits, DMCA agent directory, Delaware last). (4.51)
- **Company card and status.** Each site gets a company card with the firm's fields (entity name type, entity name, other names, state, entity number, what the registry says, registered agent, addresses, DMCA agent) and status: Seemingly viable, Not a viable entity or Not checked yet. The status shows on every copy from that site, Ready for legal needs an active company, and copies on a site that is not a viable entity go to the bottom. (4.51)
- **Legal portal card.** A Stolen copy's Claim tab shows the portal's Add Infringement boxes in the portal's order (Artwork, Discovery Date and Method, Infringing Domain, Page URL, Infringer Use, Paid Ads, Sells Product, Agency Case #, Damages, Infringing Image Url, Note), filled from the copy. Click a line to copy it, or Copy all. It also shows the Certificate and Application numbers to check and the screengrab file to upload. (4.52)
- **Portal card drop-downs.** Lines that are drop-downs in the portal say exactly which choice to pick (Reverse Image Search; Website, Social Media or Embed; Commercial or Editorial; Yes or No; Statutory, Actual or Cannot Determine Damages). (4.52.3)
- **Stop searching this photo.** From a copy's details panel, or ⋯ menu; Keep searching and the daily batch skip it, copies stay, Undo or "Search again" on the client's photos page brings it back. (4.55)
- **Check later.** A copy you're not sure about goes to its own Check later tab (button or C key), out of the New list, until you answer it. Undo works. (4.58)
- **How popular the site is.** Website copies get Top 1K / 10K / 100K / 1M tags from the free Tranco list (downloaded weekly, looked up offline). Gold tag and edge for the top 10K, "Big sites" quick filter, Site popularity filter, "Most popular site" sort, World rank in the Download file and a card on the stats page. Social sites, free blog hosts and marketplaces get no rank. (4.60)
- **Known bad sites.** Free lists of piracy, scam, phishing and malware sites (The Block List Project, URLhaus, OpenPhish), downloaded by themselves and looked up offline. Red tag, counts as Suspicious, "Known bad sites" quick filter. A top 10K site is only flagged by the piracy list. (4.60)
- **Stopping a photo clears its matches.** Unanswered matches of a stopped photo move to Removed (tagged "Photo stopped"); Stolen and Licensed stay; Undo or Search again brings them back. (4.62)
- **Finish this claim.** Pressing Stolen opens the claim steps in the copy panel: good case first (right photo, on their page, viable owner), then capture, evidence report and legal portal boxes, then Sent to legal. "Not a viable entity" closes the claim with nothing captured. Unfinished claims wait in the Not finished tab. (4.63)
- **Calm All copies list.** One command bar (Group, Filters, Sort, Download, Columns), the column names once above the list (click Match or Found to sort), copies as cards, a tick box that picks every copy showing, a blue dot on copies found since your last visit. (4.66)
- **Calm copy panel.** Three tabs (This copy, Claim, The site), the two pictures named "Your client's" and "Theirs", a line of facts under them, and a left edge you can drag to make the panel wider (remembered on this computer). (4.66)
- **Calm Keep searching in four tabs.** Now (Searching now card, Up next with the reason, Search sites and Social media with today's counts, rest and cool-down times, four number tiles, Last searches with what each found, Daily batch, Extra searches), Progress (ring, Google and Quick look bars, goal line, Kept up to date rings, how searches are shared, 7-day chart), Clients (find, All / ★ Priority / Not done, sort) and Settings (rows for Speed, When, Search sites, Where and what, Daily batch). The tab stays open after a reload. (4.68)
- **Calm New search and Search results.** New search: photos as real thumbnails with Add photos, From my clients' photos, Paste a link (a box on the page) and Clear all; Search on switches, Speed choices and one Search button that says how long or what is missing; Recent searches. Search results: one progress card (ring, sent to Copies found, thrown out, time, a light per search site), every photo as a picture coloured by what it found, the picked photo with its facts, a line per search site, Copies it found, Thrown out folded, and What's happening. (4.69)
- **Calm All searches.** Command bar (New search, All / New searches / Daily batch / Keep searching with counts, Only searches that found copies, Find a photo or client, one Delete for the ticked searches with Undo), last 7 days as tiles and a chart, a Running now card (progress, photos, Open, Stop), named columns, a heading per day with totals, thumbnails, numbers for Same photo / Maybe / New, Keep searching's fold opening as a photo grid, and Search the last N on a search that did not finish. (4.70)
- **Calm Credit search in three tabs.** Overview (live search card with Stop, search site lights and the next weekly search, four tiles, Last searches in columns, Wordings that find copies over 30 days, How it works in 3 steps), Clients (find, All / On / Off / Own wordings, sort, wording chips, a panel per client to add and remove wordings and see what each found, Change the usual wordings for every client at once) and Credit but no photo (find, client box, sort, Open page, Look closer in Inspect a photo, Take off). The tab stays open after a reload. (4.71)
- **Calm Watching with turns.** Tabs All / Websites / Social accounts / Not watching, Checking now card with Stop, Needs a look, four tiles, Turns card (every week, month or 3 months, with the reason on every row; down after 3 and 6 empty checks, back to weekly on a find), This hour on this PC (one shared slot for sweeps, Credit search and Watching: 12 minutes an hour, 6 on a Light computer; Watching 3, 6 or 12, changeable; uses the time Google or Bing rest; 5 social accounts an hour), lighter checks for quiet turns (15 or 10 posts, main picture only), opt-in watching of stolen before list sites with 2 or more links every 3 months, find, sort, a ⋯ menu, and a panel per site with its last 5 checks. (4.72)
- **Calm Site owners under Copies found.** Tabs Owners / Look up a site, list with Sites, Copies, New and Stolen columns, find, kinds, sort, owner header with four clickable tiles, Why they're one owner with proof, Their sites table, What their sites say grouped, Clients they copied, Copy owner details, sites read lately on the Look up tab. (4.73)
- **Finish this claim in the Settings look.** Step N of 5 card with one bar, steps as fold rows with a tag (Next step, Done, Skipped, To do), checks as rows with a round tick, Part 2 locked until Part 1 is done. (4.89)
- **Legal portal form shows what you copied.** Each line's Copy turns into Copied, and the top says "3 of 10 lines copied". Drop-down lines are marked. (4.89)
- **Not finished shows the step.** A chip says which of the 5 claim steps a copy is on, and Continue opens it. Change answer is in the ··· menu. (4.90)
- **"Worth a look" says why.** The yellow tag names its sign (new site, .info ending, odd name, copycat name); a hidden owner alone and popular sites never get it. (4.91.1)
- **Stolen copies always show.** The country list never hides a Stolen copy; one from a country you don't show gets a grey country tag. (4.92)
- **Home's numbers match Copies found.** New copies to answer leaves out exactly what Copies found and the menu number leave out. (4.92)
- **Posted column and their post date in the damages check.** The Social media tab shows when each post went up; the damages box and Date of Infringement use it. (4.94)
- **3-year time limit.** A Stolen copy not sent to legal gets a red "3-year limit" tag in its last 6 months (counted from the day PageProof found it), and Home warns. (4.95)
- **Sites start open.** Grouped by site or owner, every group starts open; click a heading to fold it. (4.96.13)
- **Stolen before filter covers sites too.** The quick filter shows exact pages on your list and copies on sites stolen from before; its number matches the tab you are on. (4.96.14)
- **Claim strength on every row.** 1 to 5 dots with the reasons in words; the sort "Best claims first" uses them. (4.99)
- **Export all lists.** One spreadsheet of every Hidden, Approved, Stolen, Licensed and Stolen before site or account (Settings › Site lists), and a Stolen copies spreadsheet with claim details (All copies › Download). (4.100)
- **Nothing folds by itself.** Copies from one site all show, with a bar to fold them or answer them together. (4.103.2)
- **Roomy / Compact rows in All copies.** Compact shows smaller pictures and puts the file name on the link line, about half again as many copies on the screen. Remembered on this computer. (4.105)
- **More bad-site lists.** Adult (Block List Project, HaGeZi), dangerous sites (HaGeZi Threat Intelligence) and gambling or dating sites (UT1 Toulouse) get red tags and count as Suspicious sites. (4.111)
- **Quick clicks in All copies.** Opening a copy, stepping, closing and answering in the panel only draw the panel; an answer or a background change swaps just the rows that changed, so pictures stay loaded and nothing jumps. The panel keeps its scroll while details fill in, and their page keeps its space while it loads. (4.114.2)
- **Stolen without steps.** Stolen moves on to the next copy; a Stolen copy has Portal lines and Mark sent to legal, nothing forced. (4.115)
- **Calmer copy panel.** 2 tabs, the yellow box only for real problems, one Undo, small links in one line. (4.115)
- **Fewer buttons.** Doubled ways in, empty filters and explaining buttons removed across every page. (4.116)
- **Edge cut off.** A copy that leaves out an edge of your client's photo gets a tag in the list (names and watermarks often sit there). (4.117)
- **Posted before your client took it.** Their post or upload date before the photo's camera date shows a red warning, and Stolen asks "Are you sure?" first. (4.117)
- **N more on this site.** After you answer a copy, a bar points out the other new copies on that site (or from that account) for the same client, with Look at them. It never answers them for you: each copy is judged on its own. (4.117)
- **Uploaded date.** The month in their picture's address (like /uploads/2025/03/) and their server's file date show as an Uploaded row and in the Evidence report. (4.117)
- **Set aside for you.** Home says how many copies PageProof put away by itself and why, and how many need you. The Set aside tab lists each one with its reason and Bring back (that rule then leaves it alone). (4.118)
- **Weekly spot check.** 10 of the week's set-aside copies, picked across the reasons: Right or Bring back on each. Brought-back ones go into the stats for Claude, so a wrong rule gets fixed. (4.118)
- **All copies, clearer (two-team review).** Sure copies before Maybes, ★ clients first, To send to legal with the one thing left per row, one Same / Maybe chip, Pick all per client, hidden countries said out loud, Removed by you or by PageProof, filters as pill buttons. (4.119)
- **Countries by web address ending only.** Only a country ending (.co.uk, .com.au, .de ...) hides a website copy; a country read from the page is shown but never hides. (4.120)
- **We can pursue this site.** Foreign sites with a US company (like dailymail.co.uk) always show; add one from a copy's details, the Hidden by country list or by typing it under Filters. Kept in your settings backup. (4.120)
- **Pages already pursued stay out of New.** A copy on an exact page from your Stolen before links list (tracking tags, http/https, www and the end slash ignored) is left out of New and the new-copies number; the Stolen before quick filter shows them. (4.129)
- **Sister sites together.** In All copies, copies of one client on sites with the same owner sit one under the other, under a "Sister sites · owned by …" line. (4.130)
- **Registration date in any wording.** "reg by Neil on 2.3.15", "registered w/ CO 2/3/15", "filed 2.3.15" and similar folder names all give the date; date ranges and numbers are never taken for it. (4.131)
- **Type or fix the registration date** in the copy panel's Copyright registration box. It wins over the folder name, counts for every photo of that registration, and can be removed again. (4.131)
- **"Registration date: maybe …?"** When a folder name has a number, a date range and exactly one other date, that date is offered for you to confirm. (4.131)
- **Weak social matches set aside.** Preview-only Facebook/Instagram Maybes the post itself speaks against go to Set aside; posts whose own picture lines up become Same photo. (4.143)
- **Stolen asks 3 questions.** Capture, evidence report and Compare video, each with a button that makes it; then it moves to Stolen. No "sent to legal" step. (4.150)
- **Make all 3 for me.** The Stolen questions can make the capture, the evidence report and the Compare video in a row, then mark the copy Stolen by themselves. (4.151)
- **Hide tags.** Tick any row tag (Embed, Suspicious site, Worth a look ...) to take those copies out of Copies found; click a tag on a row to hide it or show only it; Hide embeds quick filter; Stolen copies always show. (4.153)
- **Every company behind a site.** Find the company lists every company, ™ brand mark and law firm the site's pages name, with the sentence it came from; hosting, SEO and payment companies are marked as service companies. The site's own Facebook Page transparency is read by itself. (4.155)
- **Company tag and filter.** Copies found rows show "Company: …" when a company is named behind the site or account, with a "Company named" quick filter. (4.155)
- **Steady order while reviewing.** Headings and site bars keep their place as you answer copies. (4.157.4)
- **Pages older than the photo.** Stolen is never suggested for them, and one that shows only a small part of the photo goes to Set aside ("Artwork older than the photo") with Bring back. (4.161.2)
- **Large rows.** All copies › Columns › Row size › Large shows photos almost twice as wide, plus the article's title. (4.162)
- **Could not check tab.** Google exact matches whose page would not open, with the reason, your photo and theirs, and two answers (both with Undo). (4.165)
- **You removed this before.** A grey reminder tag on new copies from a page, site or account you removed before. Nothing is answered by itself. (4.165)
- **Who gets the ad money.** A site's Google ad number (on its pages or in its ads.txt) is looked up in Google's public list of ad sellers, on your computer. The name shows in Find the company and as an "Ads paid to: …" tag when nothing else names a company. Ad companies that work for many sites are told apart. (4.166)
- **A Signs column.** On a wide list, the warnings and hints of a copy (Suspicious site, Selling it, Why Maybe, claim strength, Suggested) stand in one lined-up column beside its name and link. (4.167)
- **Your photo once, the site once.** Group: Photo shows your client's photo once, big, next to all its copies. Group: Site says the site's name and tags once; sites with one copy share one heading. (4.167)
- **Group: When found.** Today, Yesterday, Last 7 days, Last 30 days and Older. (4.167)
- **Short rows for answered copies.** Stolen, Licensed and Removed show one short line per copy (Row size Large brings the big rows back). (4.167)
- **Whole pictures in the list.** The small photos are shown whole, so you can see at a glance that a copy is cropped. (4.167)
- **The copy window.** Click a row and the copy opens in a window in the middle of the screen, sized to your screen: both pictures with a magnifier at the same spot, "See it on their website", the registration or application number, the picture's own link, and the answers at the bottom. (4.170)
- **All copies, simpler.** Four tabs, one Filter window (Show only, Leave out, Narrow down, Set up once), one View window (Group, Sort, Row size, Columns, Download) and one "left out" note with a Show button for each kind. (4.171)
- **One box per site.** The site's name, warnings, owner and one ••• button stand once beside its copies, headline first. Usual order under each client: stolen before, best matches, then A to Z. Several of your photos on one page: the headline, the link and Stolen all, Licensed all, Remove all stand once over them. (4.171)
- **Maybe pile in All copies.** On the New tab, Maybe pile shows the copies PageProof is not sure about as pictures, 18 at a time: click the real ones, one button removes the rest (Undo works). It replaces One at a time, whose job the copy window now does. (4.173)
- **Bigger photos in the copy window.** The window fills nearly the whole screen and the two photos take all the room the words leave. Warnings stand on the line under them. Which part of the photo was cut off is no longer shown there; the row keeps its Edge cut off tag. (4.174)
- **Registration date in the copy window.** It stands under the registration number. Not known: a small box right there takes it, saved for every photo of that registration. A likely date from the folder name waits in the box for a Save. (4.176)
- **Actual Damages stands out.** A red tag in the Damages column and the first sign in the copy window, also for photos with no first publication date when the registration date and their post's date prove it. (4.178.1)
- **Video results sorted by how sure they are.** Embedded post, their own copy, credited, name only, would not open. An embed says when the video was posted and when 3 months is up, if the post's address holds its date. (4.182)
- **Same video check.** Your client's still beside their page's picture, Same or Maybe with how sure, which moment of the video found it, and Compare. (4.183)

## 6. Social media accounts

- **Websites and Social media tabs.** On social sites, Stolen, Hide and Approve work per **account**, not the whole site. About 80 social sites known, new ones spotted automatically. A whole social site can never be hidden. (4.9, 4.9.5)
- **Account finder** from the link, short links, public post info, page tags or your own browser. **Same person** joins accounts across platforms. (4.9)
- **Followers, Verified, account type, country and company** read automatically (no typing by hand), with filters and sorting. (4.12)
- **X details read right.** Followers, check mark and type come from the account itself, not your own account or X's page footer ("X Corp."). (4.27)
- **Kinds of check mark, drawn like the site.** X blue = Paid (bought), X gold = Verified organisation, grey = Government, Instagram/Facebook = Meta check (paid or earned look the same), others = Verified. Filter "Really verified (not bought)". (4.27)
- **Government accounts hidden.** Anyone in or running for public office (Congresswoman, Councilman, "for Council", campaign or .gov sites, grey check) is type Government and hidden unless you tick Show government. (4.27)
- **Real names on accounts.** "Jamie Rivera" (made-up example) instead of the number from the link, with the handle small beside it (Facebook numbers, YouTube channel IDs and more). Country filled from Facebook Page transparency or the place on the profile. (4.27)
- **Never your own name on someone else's account.** Instagram, Threads and TikTok pages also carry the signed-in person's own details (name, followers). PageProof now reads only the viewed account's own part of the page, and Facebook's hidden page data is not used at all. Accounts read before this fix are read again by themselves. (4.30.1)
- **Only the post's own picture counts.** Google Lens can show your client's photo next to a Facebook or Instagram link when the post itself shows something else (a video, another photo). PageProof now lines up the post's own picture (or video cover) with your client's photo; a clearly different picture sends the match to Removed by itself ("Not seen in the post", Put back still works). The panel also says where "Theirs" came from: the search site's small preview or a picture from their page. (4.30)
- **Social media means the 14 main platforms only** (YouTube, Facebook, Instagram, TikTok, X, LinkedIn, Threads, Snapchat, Tumblr, Bluesky, Nextdoor, Truth Social, Vimeo, Behance; Pinterest and Substack taken out in December). Every other site is a normal website again, so country filters and whole-site hiding work on it. No more "is this social?" questions. (4.25)
- **Reposts and shares spotted and hidden.** Facebook shares, X reposts and quotes, Instagram, Threads, TikTok and Bluesky reposts and Tumblr reblogs are tagged "Share of …" / "Repost of …", hidden until you tick Show reposts and shares, and point to the original post and account as the lead. Never answered for you. (4.32)
- **Exact post found when the link is only an account page.** PageProof scrolls the account page in a quiet background tab (following Pause, hours and per-site limits), lines each post's pictures up with your client's photo and links the post that holds it. Capture captures that post. (4.32)
- **Every picture of a social post checked.** When a post's main picture isn't the photo, the post is opened in your signed-in browser and every picture (albums, video covers) is looked at, leaving out comments, replies, link previews and "More posts" grids. Only then is a match moved to Removed (Put back works). (4.35)
- **Personal accounts hidden.** Copies from someone's own account (just a person's name, no company, website or contact details; a Facebook profile with friends, a LinkedIn /in/ profile, an X name-only account under 100k followers) are hidden until you tick Show personal accounts. Stolen copies always stay. "Type is wrong?" sets an account's type by hand. (4.36)
- **Politicians caught more often.** Also "serving … District", "(R-Ohio)", committee badges, @Rep… / @Sen… handles and "Rep." in the post title, even before the profile is read. (4.36)
- **Link previews are not copies.** A match that is only the picture in a link preview card (a LinkedIn, X or Facebook post sharing an article) is thrown out during the search, or moved to Removed ("Only in a link preview", Put back works). (4.36)
- **Second look for close calls.** A Same photo with a thin margin is checked again more slowly with both pictures at full size; if that disagrees it becomes Maybe or is thrown out ("Different on a closer look"). (4.47)
- **Second chance for exact matches.** A link Google lists under "Exact matches" that the fast check throws out is checked again at full size first. If it is still different it shows "Google said exact" in the thrown-out list. (4.47)
- **Your own real test set.** Removing a Same photo or pressing "It is a copy" keeps a small pair (both pictures, at most 800 pixels) in Documents\PageProof\checker-tests, on this computer only. The Checker test runs these real pairs as well as the made-up ones. (4.47)
- **Where the checker goes wrong.** How PageProof is doing shows the checker's answers next to yours for the last 30 days, by kind of site (news, social media, shops, stock photo sites, blogs). (4.47)
- **Accounts start open.** Grouped by account on Social media, every account starts open; click a heading to fold it. (4.96.11)
- **Rumble is social media.** Rumble copies show on the Social media tab, grouped by channel; video pages find their channel. (4.113)
- **Country of X accounts.** Read from "About this account", only for accounts you marked Stolen. (4.165)
- **The real account on X posts.** The name in an X link can be wrong (x.com/twitter/…). PageProof asks X who posted it, shows the real account and link, and tags a repost with the original poster. Stolen copies are never hidden for being a repost. (4.179.1)

## 7. Everyday tools

- **Convert files:** picture types (incl. iPhone HEIC, TIFF, AVIF), make pictures and PDFs smaller, rotate/crop/resize, join and split PDFs, save Word/Excel/email files as PDF. Nothing is uploaded. (3.6)
- **Open odd files:** Outlook .msg and .eml (with attachments), ZIP/RAR/7-Zip/TAR, Mac Pages/Numbers/Keynote. (3.6)
- **Right-click menu:** Inspect this photo, Find copies of it, Save biggest copy (Save As window), Open biggest copy, Capture this page, Capture the linked page. Finds pictures hidden under Instagram/Facebook covers. (3.7 to 4.5.1)
- **Copy** a whole capture to the clipboard. (3.0)
- **Post date finder (Tools).** Paste a post link and get the date it went up. (4.94)
- **Stolen per 1,000 searched.** A column on Clients that shows where searching pays off, with a hint to give the best clients a ★. (4.165)

## 8. Easy to use

- **Two full redesigns** (4.0 and 4.2): clean menu, top search, new blue shield logo, one blue theme everywhere. (4.0, 4.2, 4.9.3)
- **Short menu:** Home, Copies found, Clients, Evidence, Settings. (4.14)
- **Home to-do list** of what to do now, status line at the bottom, same page headers everywhere. (4.14)
- **Toolbar popup** with a big Capture button. (4.0; the side panel was removed later)
- **First-time setup** in a few steps, a 5-step tour, and a What's new page after updates. (4.0)
- **Light and dark mode** (dark inside every tool), text size switch, line icons, keyboard help on `?`. (4.3)
- **Evidence library** with picture cards. (4.14)
- **Hover help** on terms, and buttons that say why they're greyed out. (4.0, 4.15)
- Fills wide screens and works in narrow windows. (4.2.3, 4.5)
- **One-click install and update on Windows:** Update-PageProof.cmd on the download page puts the newest version into Documents › PageProof › Install for whoever runs it. (4.32.1)
- **Home opens at once.** Home keeps a small summary of the copies found and only works it out again when something changes. (4.45)
- **Look at these first.** Copies that are the same photo on a site stolen from before, a shop, or with the credit removed get their own red line on Home. (4.45)
- **Since you were last here.** After 4 hours away (or the first visit of the day) Home lists new copies, clients finished, search sites that rested and anything that stopped. (4.45)
- **Clients falling behind.** A ★ priority client not searched for 10 days, switched off, or with its folder missing, and a goal date that can't be met, show on Home. (4.45)
- **One first-time setup.** A picture of how the photo folders should look, Google Drive and client folders inside setup, a check of each client folder (photos, year folders, registration numbers), and a "What this computer can do" step comparing Light, Normal and Strong. Skip photos for now if you only capture pages. (4.57)
- **The calm look (Windows 11 style).** One font (Lexend), Windows 11 colours in light and a grey dark mode, 4 px buttons and 8 px cards, Windows tick boxes and switches, coloured menu icons with a cogwheel for Settings, page titles like "Copies found › Keep searching". (4.65)
- **Status tiles at the top right.** Google Drive, Keep searching and Search sites show as three small tiles beside every page title, and turn red with a Fix it link when something stopped. (4.65)
- **Calm Home.** Number-first tiles (answered today, oldest capture wait in days), jobs and Most copied photos on one level, client and site chips, folded While you were away line, Clients board, photo panel from a most copied photo, red warning when a Stolen copy has waited 3 days or more for its capture. (4.74)
- **Calm pop-up.** Blue Capture this page with the site and the shortcut, New copies / To capture / Searched today as rows, five tool buttons (Inspect, Compare, Mark up, Convert, Open file), Keep searching row with switch and Pause link, bottom bar with Open full PageProof and light/dark, slim warning bars that fold so the pop-up stays under the browser's height limit. (4.75)
- **The browser tab names the page** ("All copies (145) · PageProof"), so several PageProof tabs can be told apart. (4.92)
- **Same page title everywhere.** New search, All searches and the tool pages have the usual title and status tiles. (4.92)
- **Counts that add up.** Client headings name weak Maybes apart, quick filter numbers follow the search and filters, and evidence reports are never cut at 2,000. (4.95)
- **Keyboard folds.** "More from" rows, client headings and Settings switches all work with Tab, Enter and the arrow keys. (4.95)
- **The pop-up opens at once.** Its numbers are kept until something changes, and To capture counts the same copies as Home. (4.96.15)
- **Training round.** 20 made-up copies to practise on, then where you differ from the trainer and why. On/off in Settings › Backups and team. (4.99)
- **Health lists every problem.** Each one on its own line with its own button; the Settings menu shows how many. (4.105)
- **Update bar.** A bar at the top says when a new version is out and to double-click Update-PageProof.cmd (Show me how, What's new, Later until tomorrow; yellow when 3+ behind, red for important fixes). Finish update restarts PageProof once the new files are in. Reads only the version number from the downloads page. (4.149)
- **Small improvements (17 Dec).** The New number counts what the list shows; no "Hiding 0 copies" line; no Compare video when the pictures can't be lined up; the update bar turns yellow after 3 days; the Stolen questions show their keys. (4.157)
- **The glass look.** A soft wallpaper with frosted glass cards, menu, copy panel and pop-up; rows, lists, the top bar and warnings stay solid. Settings › General › Look › Glass: Auto, Full, Light or Off, plus five wallpaper tints. Auto turns itself to Light on slower computers and Off when Windows asks for less see-through. (4.159)
- **Glass that saves clicks.** Jump rail on All copies, Who's behind this site as a peek beside the panel, Stolen steps by the button, drop a file anywhere, "Working in" client chip, answered colour edge, bigger hover card, loading rows, a corner glow when something needs you. (4.160)
- **Tidier boxes.** One number-tile layout with a 2-week line, Health rows in one line with an (i), small print behind an (i), copy panel fact pills, one-line empty boxes, and the first three copies in line on Home. (4.161)
- **One look for sizes and lists.** Six text sizes, the same button heights and the same drop-down menu on every page. (4.162)
- **Fits a laptop.** Home and the menu rearrange themselves on a smaller screen, so nothing is squeezed or off the bottom. (4.162)
- **What's new by day.** Every change under its day and version, with a box to find one. (4.162)
- **Helpers you haven't switched on.** Settings › Health lists the ones not in use, one step away, with Not for us. (4.165)
- **The menu folds away.** On every page the menu on the left is a strip of icons until you point at it; a pin keeps it open on this computer. (4.171)
- **The new Home.** Searching now with the photo and the last ten, Daily routine and this week, six large most copied photos, clients with the most, sites that keep taking (Stolen for two or more clients) and new work from your clients. (4.177)
- **Find copies from Home.** Drop, paste or choose a photo on Home. It waits on New search until you press Search. (4.177)
- **You decide.** PageProof shows the signs on a copy and never suggests Stolen, Licensed or Remove. (4.177)

## 9. Safety nets

- **Settings backup** in `Documents\PageProof` and a "Bring them back" offer after reinstalling. (4.0)
- **Daily backup to your own Google Drive** on work days (last 14 kept), Back up now, and restore by date with a preview and a safety copy first. Moving to a new computer page. (4.18)
- **One PageProof folder** and a fixed extension ID, so data survives moving the folder. (4.6)
- **Reconnect your folders first** after every update. (4.3.7)
- **Pages never hang on Google Drive** (every Drive question has a time limit); a red bar says what Drive answered. (4.3.3 to 4.3.6)
- **Is everything working?** health page, Copy details for support, storage meter with safe clean-up (never touches Stolen). (4.1, 4.3)
- **Where the time goes** is shown on Is everything working. (4.16)
- **Graphics card row** on Is everything working. (4.17)
- **Pause really stops everything.** Pause or Off stops the photo being searched, any big search (the daily batch, New search) and the account details reader at once, and closes their tabs. Resume picks up where it stopped, including the rest of a big search. The account reader only works in your Keep searching hours, only for accounts with copies still to review (or when you open a copy), keeps what it read for 90 days, and has hard limits per site (X: one profile every 2 minutes, 30 a day; a site showing empty pages is left alone for 6 hours). Only the profile is opened for X, Instagram and Threads (their "About this account" is skipped; Facebook still reads Page transparency). "Read account details" switch on Keep searching, which shows "Reading account details 12 of 80". No more "beforeunload" errors on edge://extensions. (4.30.2)
- **Keep searching guards:** reopens if closed by mistake, tab title says leave open, starts fresh after updates. (4.4.3, 4.9.4, 4.15)
- **A long hidden sites list no longer slows PageProof down** (9,000 copies against 25,000 hidden sites: from 7 seconds to under a tenth of a second). (4.22.1)
- **Folder name warnings** when a photo folder looks wrong. (4.15)
- **Automatic tests** run before every release. (4.1)
- **Nothing writes into its own program folder** (after Windows Defender flagged a self-updater, it was removed). (4.2.1)
- **New versions in about a minute:** the download link is updated a minute after each change, and the automatic checks run side by side before it. (4.31.1)
- **Bing only brings back real matches.** Only Bing's "Pages with this image" list is read, never its look-alike photos. (4.36.1)
- **How PageProof is doing.** Day-by-day stats for this computer (found, speed, links thrown out and why, each search site, Keep searching on-time, Drive, photos covered, computer strain), "Something looks off" alerts, a Checker test with made-up pictures, and Save stats for Claude (one file, numbers and website names only) plus a weekly file on Fridays. (4.37)
- **Bing finds copies again.** Bing's "Pages with this image" and top 60 "Visual matches" are read, each with its picture, and checked like Google's. (4.37.1)
- **Signed-in check.** Settings › Is everything working? shows whether this browser is signed in to Facebook, Instagram, X, TikTok, LinkedIn, Google and Bing (only whether the sign-in is there, nothing else is read), with why it matters and a Sign in button. (4.38)
- **Room to grow.** PageProof asks for unlimited browser storage and keeps its data safe from the browser's clean-up. If a save ever fails, Home and Is everything working say so in red. (4.41)
- **Backups keep the search history.** Restoring, or moving to a new computer, carries on where you were instead of searching every photo again. (4.41)
- **Error diary.** Problems PageProof handles quietly are counted by where they happened (with names, links and folders taken out) and listed under What went wrong in Save stats for Claude. (4.41)
- **Check-up after every update.** About a minute after a new version opens, PageProof checks the photo checker, opening a Drive photo, saving, the timestamp services and the search sites, and Home says "everything checked" or what broke. (4.41)
- **Are the extra searches worth it?** How PageProof is doing (and the stats file for Claude) counts each extra search's work, copies found, time spent and time per copy. (4.52)
- **Big searches stay in All searches.** Kept 90 days, apart from Keep searching's one-photo searches (2 days). (4.53.1)
- **Updater never stuck on a missing download.** Update-PageProof.cmd retries and falls back to the newest numbered version; the release build retries and puts a lost download page back. (4.55.1)
- **Copies found stays put.** New copies wait behind a "N new copies came in" button, and rows never move under you. (4.60.2)
- **Social sites paced.** Each social site has a safe pace for all of PageProof (Instagram one page every 30 seconds); a "too many requests" answer makes that site rest 1 hour (up to 12). Searches never wait for it. (4.63.1)
- **Carries on after an update.** Searches, checks and open PageProof pages pick up where they were after an update; paused things stay paused, and a small note says what carried on. (4.64)
- **Pages open straight away.** Keep searching and All copies show the last numbers and copies at once while fresh ones load, and a slow page shows "Opening …" with a spinner instead of looking frozen. (4.92.2)
- **Stutter meter.** How PageProof is doing counts any stutter while searching and what was running when it happened (photo checks, graphics card, search tabs, gentle mode). (4.93)
- **Outside pages can never run code.** Every click or load code in a page PageProof reads is renamed first, including code written without a space. (4.93.1)
- **Speed level fits the PC.** 4-core laptops count as Normal unless they have 16 GB, and every PC does less at once while little memory is free. (4.93.3)
- **Small PCs keep searching.** With little memory free, Keep searching goes one photo at a time instead of waiting, and only waits when under 5% of the memory is free. (4.93.4)
- **Lighter on memory.** Big searches keep only the last few photos open, and built-in graphics are left alone while memory is short. (4.93.5)
- **Calm reads.** Every website is read at a calm pace (one page every 3 seconds, 2 pictures at once), never with your cookies, and a website that shows a robot check (to PageProof or in your own tab) is left alone for 6 hours or more. (4.93.6)
- **Never a guessed date.** When two dates for one post are more than a day apart, none is used until you pick one. (4.94)
- **Drive stops asking.** Allow opens the Reconnect page, which shows the browser's "Allow on every visit" choice, why it asked and how often; a slow Drive gets Try again before Pick the folder again. (4.94.1)
- **Own downloads page.** The zips and Update-PageProof.cmd live on a public downloads-only page, so the code can stay private. (4.96.2)
- **Help inside PageProof.** Tutorial and Checking a pack open as PageProof pages, offline, matching your version. (4.96.2)
- **Answers show at once.** The match changes the moment you click; saving happens behind and a failed save puts it back. (4.96.3)
- **Year folders join their client.** A ticked year folder ("…/Client/2025") is read as part of the client folder above it, and clients saved as "2025" / "2026" are joined into that client. (4.96.7)
- **Paused searches say so.** A big search held by Keep searching's Pause shows a yellow "Searching is paused" bar with a Resume button. (4.96.9)
- **Searches fully saved before closing.** A Keep searching or Daily batch page waits until every photo's copies, "searched" mark and stats are saved before it closes; page crashes in the stats name the file and line. (4.96.10)
- **Folders Drive can't open.** Home names any folder inside a client that Google Drive can't open, with the reason (name ends in a dot or space, or address too long for Windows). (4.96.12)
- **Stuck Drive time limits.** Reading the folders, opening a photo and the folder tree each give up on a Drive that never answers and try again later, instead of waiting forever. (4.96.15)
- **Pause for a while.** Pause asks how long (15 minutes, 1 hour, until tomorrow morning, or until Resume) and starts again by itself; a yellow bar says when, with Add 1 hour. (4.97)
- **Finished searches free their memory.** A search page left open closes its photo checkers a minute after the last check. (4.97.1)
- **Big libraries stay quick.** Home, Copies found, Site owners and All evidence were timed with 100,000 photos and 20,000 copies and sped up where they were slow. (4.99.1)
- **Searches stay light on big libraries.** Each photo search uses one shared list of your photos' looks, so it no longer reads your whole library again. (4.99.2)
- **Damages only says what is sure.** No registration found means Unknown, never Actual only; registration dates are read from folder names and checked against the 3-month rule. (4.99.5)
- **"Drive needs one click" clears itself.** Once a PageProof page reads Google Drive, the pop-up, Health and Keep searching stop asking for Allow. (4.101.1)
- **Team folder pick fixed.** My Drive, a shortcut or a PageProof Team shared drive can be picked; folders inside the photos drives are still refused. Team lists shows the folder with Change folder. (4.101.2)
- **Google Drive comes first in setup.** Install Google Drive for desktop is step 3, before any Drive folder is picked, with a "Check that Drive is installed" button that says "Install Google Drive first" when it isn't there. (4.101.5)
- **Keep in touch in the backup.** Watched clients, check-ins, contacts and Keep in touch settings are in the daily backup; a restore joins them with what is already there. (4.106.1)
- **Google's blank pages spotted.** A blank Google results page means Google is limiting your connection: Lens rests an hour, and the photo is not marked "nothing found". (4.106.2)
- **Pauses and cool-downs in the stats.** Every robot check, "too many requests", broken-site rest, speed ladder step down, daily limit and Keep searching break is kept (when, how long, searches in between, speed setting at the time) and shown per site in How PageProof is doing and in the Save stats for Claude file. Pacing is not changed by it. (4.108)
- **Google's coded links read.** When Google hides its results behind coded links, PageProof reads the real pages from Google's own page details, or asks Google where each link goes. (4.109.4)
- **Search site changes spotted early.** A daily check with a famous test photo, results pages that can't be read flagged after 2 photos, and a copy of the page saved in Documents › PageProof › problems. (4.110)
- **A page that answers "not found" is not a copy.** A 404 or 410 page found during a search is thrown out instead of kept as a Maybe. (4.111)
- **Saved searches in Space used.** Settings › Space used shows how much room saved searches take. (4.112)
- **Internet Archive copy.** Settings › General › Capturing can ask archive.org to save every page you mark Stolen, with your archive.org sign-in when you have one (off unless turned on; the saved page is public). (4.117)
- **Problem pages saved without code.** Copies of changed search pages kept for checking have their code removed, and the Windows update file no longer skips the script safety setting. (4.117.1)
- **No false "stopped" warning.** When the search window opens again, every spot (top status, Keep searching, Home, pop-up) says Starting at once instead of Stopped. (4.119.1)
- **No fingerprint-only library matches.** A picture found while searching another photo is added only when the full photo check says Same or Maybe. (4.122.1)
- **Signs and posters inside your photo don't count.** A small shared part that had to be stretched or slanted to line up is a flat thing in the photo, not the photo. (4.122.1)
- **One row per post.** A page matched to several frames of one shoot shows once, with its best match. (4.122.1)
- **Works on a Mac.** Same PageProof on Windows and Mac: Mac pages say Finder, show ⌘ keys, draw the Mac folder window for Google Drive and write photo paths with /; Update-PageProof.command installs and updates it with one double-click. (4.124)
- **Real reason for every rest.** Search sites show whether a site asked "are you a robot?" (and in which search) or only sent blank pages; blank pages get a second look and a 20-minute first rest. (4.124.1)
- **Nothing missed after a rest.** The Search sites card and Health say how many photos each site still has to catch up on. (4.126)
- **Text searches rest on their own.** A robot check in Credit search rests only those Google text searches; Google Lens keeps searching. A Lens robot check rests 30 minutes first, longer if it asks again. (4.127.2)
- **Evidence reports print cleanly.** US Letter at 300 dots per inch; a long report flows onto a follow-on page so no part (like the fingerprints) is ever dropped; tables are never split mid-row. (4.128.2)
- **Clearer folder notices.** A too-long folder says how long its address is and which name is longest; a new folder shows its own name with its client ID. (4.132.1)
- **Posts made before the photo was taken are set aside.** A social post whose own date (from its link) is before the photo's date (file name) goes to Set aside, never deleted. (4.136.2)
- **Answer Google's robot check yourself.** Keep searching brings it to the front when you are at the computer, then carries on; away, Google rests as before. (4.137)
- **Shared hosting tag.** Sub-sites on free or shared hosting (about 3,700 hosts, from the Public Suffix List) never borrow the host's popularity and are tagged Shared hosting. (4.139.1)
- **Next photo line kept between searches.** A big library no longer works out its whole search line after every photo. (4.139.1)
- **Daily check tries twice.** Waits 5 minutes after the browser starts; a site that gives no answer is tried again 30 minutes later before any notice. (4.140.1)
- **Broken pictures fix themselves.** A copy picture that comes up broken (for example right after an update) is read again from PageProof's saved copy, no refresh needed. (4.143.2)
- **Suspended or deleted X posts set aside.** X's own answer is read for each X post copy; New ones go to Set aside, Stolen ones get an Account suspended tag. (4.144.1)
- **A calmer Home.** Problems in a red box only when something is broken; Needs you, Answer new copies and Daily routine each in their own card. (4.146)
- **Blank reader alarm.** Account details, post pictures, post dates and their-page reads are counted per site; one coming back blank far more than usual is a red alarm on Home, and "Not known" account types jumping is a yellow one. (4.147)
- **Daily social check.** Once a work day one famous public account per social site and two old posts with known dates are read, to make sure PageProof still reads them (Settings › Health). (4.147)
- **After an update.** The first 3 days after an update are compared with the 3 days before; a big drop shows on Home with the version. (4.147)
- **Repeated errors on Home.** The same error many times in a day, or a new crash, shows on Home. (4.147)
- **Schedules.** Settings › Health lists everything PageProof does by itself and when it last ran; a late one turns yellow, then red. (4.147)
- **Backup checks.** No backup for 2 work days = yellow, 3 = red; once a week the newest backup is opened and checked. (4.147)
- **Drive drop hold.** When Google Drive suddenly lists far fewer of a client's photos, they are not marked gone until you press "The change is real" on Home. (4.147)
- **Problem pages.** A page a reader could not read is saved (code taken out) to Documents › PageProof › problems, so Claude can fix it from the real page. (4.147)
- **Clients never named by a number.** A client_info.txt with only a number keeps the folder's name; old number-named clients join it by themselves. (4.147.1)
- **A failing search site is flagged early.** At the 3rd failure in a row (2nd if it never worked on that computer) Home and Health say so, with the reason, and the stuck page is saved for Claude. (4.147.2)
- **Hide works on sites in other letters.** Sites like .рф are hidden for good, and show their readable name instead of the xn-- code. (4.147.4)
- **Quiet Extensions page.** Page copies and outside pages never trigger "inline event handler" errors, and folders Drive can't open are listed on the client's page, not as errors. (4.147.5)
- **Google speeds back up after a hiccup.** Only a real robot check slows Keep searching for the day; a blank page slows it one step for an hour. (4.147.6)
- **LinkedIn's signed-out answer (999) is not "too many requests".** Only a real 429 rests LinkedIn. (4.147.7)
- **LinkedIn personal profiles (linkedin.com/in/...) never show.** Company pages and posts still do. (4.147.7)
- **Hide covers every version of Cloud Run / App Engine sites.** New version names of a hidden site stay hidden. (4.147.8)
- **Problem pages from Dec 14 fixed.** Facebook/LinkedIn/TikTok names in their new layouts, gone accounts not counted as broken, whole-page forms, link-only X posts, Bing "Unable to process" and Google 502 no longer rest a search site. (4.147.9)
- **All sites silent at once isn't the sites' fault.** When Google, Yandex and Bing all give no answer for the same photo, none of them is counted as failing. (4.147.10)
- **Internet down pauses searching.** Keep searching and big searches wait while the internet is down and carry on by themselves after; the search sites are not blamed. (4.148)
- **Long lists stay quick.** The hidden sites and Stolen before lists are only gone through again when they change, however long they are. (4.153.3)
- **Bug check 5.** Enter no longer cancels the Stolen questions; the Mac update bar names the Mac file; evening file names carry today's date; a two-client photo is searched again once the owner's copy is gone; quiet work and Schedules recover after an internet outage. (4.153.4)
- **Bug check 6.** The 3 months to register end on the last day of a short month (November 30 to February 28); the goal's "done about" day is right in the evening. (4.154.1)
- **No stutter while searching.** Open pages keep their copies list when a search found nothing, and the photo library is read in small parts. (4.154.2)
- **A pinned PageProof tab for everyone.** Added at browser start, after updates and when the setup ends, never twice. Its icon shows the copies waiting for an answer (blue, shortened); the tab name has the exact number. (4.156)
- **One odd page is not a limit.** A single blank or "Image not found" Google page never rests Google or slows the pace; the photo is searched again later. Two blank pages in a row still rest it. (4.157.1)
- **"No matches" is not a blank page.** When Google Lens says it has no matches for a photo, Google keeps going and that photo is asked once more later. Only 4 different photos in a row with that answer rest Google Lens. (4.163.1)
- **Google's ad list is checked before it is used.** A cut off or far too small download is refused and the last good list kept; Health warns when downloads keep failing, and Stats counts how many sites got a name. (4.166)
- **Quicker pages and answers.** The list is read again once after you stop answering, not after every answer. Big jobs in Keep searching pause many times a second so the page you are on keeps working. The support details and the stats file say how quick pages and answers really are. (4.167.1)
- **One status light.** The top right of every page says "All working", or names what needs you with its button. Press it for Google Drive, Keep searching and Search sites. (4.169)
- **Look-alikes get the full photo check.** A photo only counts as a double, and Credit search and Watching only add a copy, after the full photo check. A page that can't be checked because Google Drive is away is tried once more. (4.170.1)
- **Clients and photos opens at once.** The list shows first with last time's numbers, and fresh ones are filled in when they are counted, also with 500,000 photos. (4.172)
- **Starts again by itself.** When Keep searching or a big search gets no answer for a long time, it starts again (or lets a stuck search go) and notes it for Claude. (4.174.1)
- **No list change is lost.** Hide, Approve, Remove and Stolen before changes wait until they are really in your Documents folder, and an empty or locked file never empties a list. (4.174.1)
- **Fuller backups are kept.** After a reinstall, the old backup in Documents is kept beside the new one instead of being written over. (4.174.1)
- **Tabs stay quick while Keep searching runs.** The big library jobs (which photo is next, look-alike sets, the progress numbers) and the shrinking of found pictures run beside the pages. Only copies that changed are read again, and slower computers get longer rests between background work. (4.174.2)
- **Opening a tab doesn't hold up your clicks.** The checks a PageProof tab does on all copies as it opens are done in small pieces. (4.174.4)
- **Picking a photo never trips over a changing list.** When clients, folders or flags change while Keep searching picks its next photo, it carries on with the list it has, and makes a fresh one after. (4.174.4)
- **Moved or deleted is checked twice.** One wrong answer from Google Drive no longer skips a photo, and skipped photos are looked for again every work day. (4.174.5)
- **Quick right after an update.** PageProof tabs that open again in the background take turns, so the one you are looking at goes first. (4.174.6)
- **Short drive letter.** On Windows, photos and folders whose address is too long for the browser are read through a short drive letter that a small file sets up. (4.175)
- **A freeze says what caused it.** Copy details for support lists the last freezes with the step behind each one, and how long a copy takes to open. (4.175.1)
- **Slow pages say why.** Copy details for support lists the pages that opened slowly with where the time went, and every freeze now has a name, also in search tabs. (4.175.2)
- **Fewer slow pages.** Site owners and Keep searching open with the last known list and numbers at once, and fresh ones follow by themselves. (4.175.4)
- **No freeze from saved searches.** Saved searches are read a few at a time, and Home shows its last numbers while it counts new ones. (4.175.5)
- **Quiet robot checks.** A search site's robot check gets 15 seconds to pass by itself. Bing's never opens the searching window during Keep searching: you get a notice to click. (4.177.3)
- **Drive off is not "folder missing".** A ticked folder only counts as missing when Google Drive is there and really doesn't list it. Saving client folders waits until Drive answers. (4.180.2)
- **Old Breaking News records.** Settings › Backups and team saves the days and client list from the removed Breaking News search as spreadsheets. (4.181)
- **Is it working? for Video search.** Which searches bring real pages, how many pages found by hand it had too, what got in the way and what would help. (4.182)
- **Is it working? counts pictures too.** How many videos were found on other pages, and if covers, stills or dropped-in videos bring the real ones. (4.183)
- **The daily look says what it could not read.** Each account shows its last look. An early warning tells you when a network can't be read, for example because this browser is signed out. (4.183)
- **Photo and video clients side by side.** Is it working? shows pages read, found and Stolen for photo clients by hand, photo clients by themselves, and video clients. (4.184)

---

## Things we tried and took out

So nobody asks for them again by accident:
PNG output (1.4), carousels / fold-outs / sideways scroll (1.8), Wayback Machine saving (2.6), batch "capture a list of links" (4.0), abuse contacts and takedowns (4.0), the self-updater and Update button (4.2.1, 4.13.1), the "_timestamps.zip" saved next to each evidence report (the report PDF is enough), the "still online" checker (4.15), dark mode switch on old pages (3.2.2), the Breaking News saver (4.53; the team checks by hand and their platform already checks file-name dates), the red "new copies" dot on the toolbar icon (4.5; there are nearly always new copies, so it never went away), the sweep of Stolen sites (30 Nov 2026; 2,786 pictures checked in 30 days, no copies found), Pinterest and Substack (Dec 2026, not worth it), suggested answers on copies (4.176), the Breaking News search with its portal fill box, check-in alert and look back in the papers (Dec 2026; too inconsistent).

---

## Version timeline

| Version | Date | What changed |
|---|---|---|
| 1.0 | 4 Nov 2026 | Whole-page capture with domain banner, scroll boxes as sections, PDF + HTML |
| 1.1 | 4 Nov | Full-screen scroll box pages, always start at the top |
| 1.2 | 4 Nov | Evidence pack zip, self-contained HTML, SHA-256 fingerprints, richer banner |
| 1.3 | 4 Nov | Case details, server details, page source, trusted timestamp, capture log |
| 1.4–1.6 | 4 Nov | PNG dropped, README in every zip, zip naming with Capture ID |
| 1.8 | 4 Nov | Dropdowns written out, endless pages stop, click to stop |
| 2.0 | 5 Nov | Verify page, three timestamp services, VERIFYING.md and TUTORIAL.md |
| 2.1 | 5 Nov | Offline checker inside every pack |
| 2.2 | Nov | Who hosts this site |
| 2.6 | Nov | Wayback removed, IPv6 host lookup |
| 2.7–2.8 | Nov | Reels, Shorts and TikTok capture only the visible video |
| 2.9 | Nov | Collected by remembered, case number starts empty |
| 3.0 | 10 Nov | Mark up a copy |
| 3.1–3.2 | 10 Nov | New top bar, then left sidebar; sticky bars hidden |
| 3.3 | 16 Nov | Image Inspector, Compare page, icon menu |
| 3.4–3.5 | 17 Nov | Line-up for stretched/tilted/mirrored copies, Colour check, MP4 video |
| 3.6 | 17 Nov | Convert files, Open odd files |
| 3.7–3.8 | 19 Nov | Right-click menu, biggest copy, reverse search |
| 3.10–3.12 | 19 Nov | Batch reverse search, own photo check, Evidence report PDF |
| 4.0 | 20 Nov | Redesign + Find copies: Drive, clients, Keep searching, Copies found, Undo, owners |
| 4.1 | 20 Nov | Health page, skipped photos, broken search site check, auto tests |
| 4.2 | 20 Nov | The New Look: answers on rows, quick filters, their page, new logo |
| 4.3 | 21 Nov | Proof checklist, dark tools, storage meter, keyboard help, text size; Drive read-only guard |
| 4.4 | 23 Nov | Rule check, their page read for you, Breaking News saver; pinned Keep searching tab |
| 4.5–4.6 | 23 Nov | Wide screens, right-click symbols, one PageProof folder |
| 4.7 | 23 Nov | Calmer Copies found list and details panel |
| 4.8 | 23 Nov | Compare shows AI edits; press-wall false matches gone |
| 4.9 | 23 Nov | Websites and Social media tabs, per-account answers |
| 4.10 | 23 Nov | Every photo searched at least once, with progress |
| 4.11 | 23 Nov | Chosen filters easy to see |
| 4.12 | 23 Nov | Followers, verified, account type, country, company |
| 4.13 | 23 Nov | Big searches run in the background tab; update check removed |
| 4.14 | 23 Nov | 5-item menu, Home to-do list, pop-ups closed, one row per page, Needs a capture |
| 4.15 | 24 Nov | Mistake-proofing; Still online check removed |
| 4.16 | 24 Nov | Faster photo checker (WebAssembly) |
| 4.17 | 24 Nov | Graphics-card photo checker |
| 4.18 | 24 Nov | Daily backup to your own Google Drive, safe restore, team lists |
| 4.19 | 24 Nov | Full-page capture fixes for tricky layouts |
| 4.20 | 24 Nov | Owner check tabs open pinned in the background |
| 4.21 | 24 Nov | Computer check sets every part of a search |
| 4.22 | 24 Nov | Undo a file added to hidden or approved sites; long lists fast |
| 4.23 | 24 Nov | Stolen before links in Copies found |
| 4.24 | 24 Nov | Spam blog copies hidden until you show them |
| 4.25 | 24 Nov | Social media means the 17 main platforms only |
| 4.27 | 24 Nov | X details fixed, check kinds, Government hidden, countries to show, real account names |
| 4.30 | 24 Nov | Social matches only count when the post's own picture is the photo; "Theirs" source shown |
| 4.30.1 | 24 Nov | Fix: Instagram accounts showed your own name; viewer's details left out, accounts read again |
| 4.30.2 | 24 Nov | Pause and Off stop everything at once (big searches, account reader, their tabs); Resume picks up where it stopped |
| 4.31 | 24 Nov | Logos and buildings no longer count as copies (only-logos and same-place checks) |
| 4.31.1 | 24 Nov | Fix: New versions reach the download page in about a minute |
| 4.32 | 24 Nov | Reposts and shares spotted and hidden, original poster as lead, exact post found on account-page links |
| 4.32.1 | 24 Nov | Fix: Update-PageProof.cmd on the download page for the team |
| 4.33 | 24 Nov | Picture links on every copy; TikTok slideshows checked slide by slide |
| 4.34 | 24 Nov | Reddit and forums dropped from searches; social list is 16 platforms |
| 4.35 | 24 Nov | Photo must be on their page itself (checked during the search, every picture of social posts) |
| 4.36 | 24 Nov | Personal accounts hidden, politicians caught more often, link previews are not copies |
| 4.36.1 | 24 Nov | Fix: Bing reads only "Pages with this image" |
| 4.36.2 | 24 Nov | Fix: Social media tab number leaves out hidden copies |
| 4.37 | 24 Nov | Stats page, Checker test and Save stats for Claude |
| 4.37.1 | 24 Nov | Fix: Bing reads its Visual matches with their pictures |
| 4.38 | 24 Nov | Far fewer "Picture blocked" links (lazy pictures, Facebook/X links, page fallback) |
| 4.39 | 24 Nov | Seals, crests, small slices and patterns (fences, floors) no longer count as copies |
| 4.40 | 24 Nov | New look part 1: menu, top bar and Home |
| 4.41 | 24 Nov | Safety nets: storage, search history in backups, moved photos, timestamp spares, error diary, update check-up |
| 4.42 | 24 Nov | One search line, per-site lanes, new photo fast lane, goal date, hot shoots, bursts, camera dates, new client folders |
| 4.43 | 24 Nov | Rule suggestions, own sites and partners, one row per page, same story groups, weak Maybes put away, sweep a Stolen site |
| 4.44 | 24 Nov | New look part 4: clients, photos and site owners; New look part 2: Copies found and One at a time; New look part 5: evidence pages; New look part 3: searches and Keep searching |
| 4.45 | 24 Nov | Home instant, strong claims line, since you were last here, clients falling behind, who's behind it in the same pack |
| 4.46 | 24 Nov | New look part 8: pop-up, side panel, capture card; New look part 7: Settings, health, help; New look part 6: Tools |
| 4.47 | 24 Nov | Second look for close calls, second chance for exact matches, your own real checker test set, checker vs your answers by kind of site, match picture in the Evidence report |
| 4.47.1 | 24 Nov | Fix: Search pages: full speed, rows light up, list keeps its scroll |
| 4.47.2 | 24 Nov | Fix: All years of every client are read; "No longer monitoring" folders skipped |
| 4.47.3 | 24 Nov | Fix: Untick folders inside a client; "No longer monitoring" searched again |
| 4.47.4 | 24 Nov | Fix: Photo counts update while folders are read |
| 4.47.5 | 24 Nov | Fix: Search a Skipped folder anyway |
| 4.48 | 24 Nov | Search pages filled out |
| 4.49 | 24 Nov | Speed ladder, Yandex + Bing quick looks, look-alike frames share a search, speed meter |
| 4.49.1 | 24 Nov | Fix: Copies inside collages are found |
| 4.49.2 | 24 Nov | Fix: Personal X accounts are no longer called Business |
| 4.49.3 | 24 Nov | Fix: Stopped searches say so, and years mix better |
| 4.50 | 24 Nov | Search tabs at full speed in the background, every result picture loads, Google exact matches read on their page, multi-picture posts checked, fewer slow second looks |
| 4.51 | 24 Nov | Credit search, Watching, Registrations, company card |
| 4.51.1 | 25 Nov | Fix: Set-aside folders skipped, fewer extension page errors |
| 4.51.2 | 25 Nov | Fix: Two searches never pick the same photos |
| 4.51.3 | 25 Nov | Fix: Close-ups of a podium seal no longer count as copies |
| 4.52 | 25 Nov | Credit search on Google and Bing, progress on its own page, Extra searches card and stats |
| 4.52.1 | 25 Nov | Fix: Keep searching flag counts fairly |
| 4.52.2 | 25 Nov | Fix: Fewer wasted slow looks on Google matches |
| 4.52.3 | 25 Nov | Fix: Portal card shows the exact drop-down choices |
| 4.53 | 25 Nov | Breaking News saver removed |
| 4.53.1 | 25 Nov | Fix: Big searches kept 90 days, one-photo searches 2 days |
| 4.54 | 25 Nov | Checker tuned on your answers (few-detail Same is Maybe, Weak Maybes folded, test pairs from every answer) |
| 4.55 | 25 Nov | Stop searching a photo from Copies found |
| 4.55.1 | 25 Nov | Fix: Updater and release build retry GitHub hiccups |
| 4.56 | 25 Nov | One at a time can show Websites only or Social media only |
| 4.56.1 | 25 Nov | Fix: Country filled in for .com sites from the page's address and language |
| 4.56.1 | 25 Nov | Small fixes |
| 4.57 | 25 Nov | One first-time setup with folder guide, folder check and computer limits |
| 4.57.1 | 25 Nov | Fix: Spam blogs filter catches amphtml and made-up site names |
| 4.58 | 25 Nov | Check later button and tab for copies you're not sure about |
| 4.58.1 | 25 Nov | Fix: Resume shows at once on the Keep searching tab |
| 4.59 | 25 Nov | Just hidden list folded away; Site gone tag for copies on websites that no longer exist; Spam blogs filter catches search-words pages and spam-only endings |
| 4.60 | 25 Nov | Site popularity tags and known bad site lists |
| 4.60.1 | 25 Nov | Fix: "Who's behind it" box removed from the capture page |
| 4.60.2 | 25 Nov | Fix: Copies found and One at a time stay put while you look |
| 4.61 | 25 Nov | Search tabs move to a separate minimized window (setting to keep pinned tabs) |
| 4.62 | 25 Nov | Stop searching a photo also removes its unanswered matches |
| 4.63 | 25 Nov | Finish this claim steps after Stolen, Not finished tab, Sent to legal |
| 4.63.1 | 25 Nov | Fix: Social sites paced, rest after "too many requests" |
| 4.64 | 25 Nov | Everything that was running carries on after an update, with a "Picked up after the update" note |
| 4.64.1 | 25 Nov | Fix: Side panel removed (use the pop-up) |
| 4.65 | 25 Nov | Calm look step 1: Lexend font, Windows 11 colours, status tiles at the top right |
| 4.66 | 25 Nov | Calm look step 2: All copies list and the copy panel |
| 4.67 | 26 Nov | Calm look step 3: One at a time |
| 4.68 | 26 Nov | Calm look step 4: Keep searching in four tabs |
| 4.69 | 26 Nov | Calm look step 5: New search and Search results |
| 4.70 | 26 Nov | Calm look step 6: All searches |
| 4.71 | 26 Nov | Calm look step 7: Credit search in three tabs, Stop, usual wordings for everyone |
| 4.72 | 26 Nov | Calm look step 8: Watching with turns, time limit per computer, Stop |
| 4.73 | 26 Nov | Calm look step 9: Site owners under Copies found, Look up a site as a tab, Copy owner details |
| 4.74 | 26 Nov | Calm look step 10: Home with number-first tiles, chips, Clients board, photo panel |
| 4.75 | 26 Nov | Calm look step 11: pop-up with blue Capture, number rows, five tool buttons, bottom bar |
| 4.76 | 26 Nov | Calm look step 12: Clients and photos with Registrations inside, photo panel, filters |
| 4.77 | 26 Nov | Calm look step 13: Skipped photos; TIFF and HEIC photos are read and searched (read only) |
| 4.78 | 26 Nov | Calm look step 14: All evidence (tabs, badges, quick filters, details panel, group by case number); Needs a capture folded into it |
| 4.79 | 26 Nov | Calm look step 15: Capture a page becomes Evidence › Overview (tiles, weekly chart, Needs you, newest captures, sources, time services) |
| 4.80 | 26 Nov | Calm look step 16: Weekly summary (week picker, six tiles, 8 week chart, sortable By client, PDF that matches the screen) |
| 4.81 | 26 Nov | Calm look step 17, part 1: All tools (six tools, drop any file, Opened lately) and Verify a pack in the Tools menu |
| 4.82 | 26 Nov | Calm look step 17, part 2: Inspect a photo (file on one line, picture left, answers right, case details asked when saving a pack) |
| 4.83 | 26 Nov | Calm look step 17, part 3: Compare two photos (files on one line, floating view bar, result card and folds) and Mark up a copy (one toolbar across the top) |
| 4.84 | 26 Nov | Calm look step 17, part 4: Convert files with Open odd files as its second tab, and numbered steps |
| 4.85 | 26 Nov | Settings redrawn in the calm look (part 1): six pages, General, Searching, Backups and team, Find a setting, menu dot. |
| 4.86 | 26 Nov | Settings redrawn in the calm look (part 2): Site lists, Help and about. |
| 4.87 | 26 Nov | Settings redrawn in the calm look (part 3): Health with Right now, Stats and Space used. |
| 4.88 | 26 Nov | Settings redrawn in the calm look (part 4): Stats charts. |
| 4.88.1 | 26 Nov | Fix: Old page names ("Hidden and approved sites", "Is everything working", "How PageProof is doing") replaced in hints, the tour and the tutorial; the tour gained a Tools stop. |
| 4.89 | 26 Nov | Finish this claim in the Windows 11 look, portal form counts copied lines |
| 4.90 | 26 Nov | Not finished rows show the step and Continue, sweep questions fold into one line |
| 4.91 | 26 Nov | Capture page: blue Save, one row of four, timestamp bar, Fit the window / Real size |
| 4.91.1 | 26 Nov | Fix: "Worth a look" much rarer, and says why |
| 4.92 | 29 Nov | Check-up: Stolen always shows, matching numbers, register-in-time card, tidier pages |
| 4.92.1 | 30 Nov | Fix: Red "new copies" dot taken off the toolbar icon |
| 4.92.2 | 30 Nov | Fix: Keep searching and All copies open straight away, with an "Opening …" spinner when needed |
| 4.93 | 30 Nov | Searches go gentle while you use your PC, sized to each computer, with a stutter meter |
| 4.93.1 | 30 Nov | Fix: No more "inline event handler" errors on the extensions page |
| 4.93.2 | 30 Nov | Fix: Stats count every searched photo, gentle minutes and graphics kind fixed |
| 4.93.3 | 30 Nov | Fix: Speed level fits 4-core laptops and low free memory |
| 4.93.4 | 30 Nov | Fix: Keep searching keeps going on 8 GB laptops |
| 4.93.5 | 30 Nov | Fix: Searches use less memory on smaller PCs |
| 4.93.6 | 30 Nov | Fix: Calm reads: no more news sites blocking your browser |
| 4.94 | 30 Nov | Hidden post dates (Facebook Reels, LinkedIn) |
| 4.94.1 | 30 Nov | Fix: Drive asks less: "Allow on every visit" shown, Allow opens a real tab |
| 4.94.2 | 30 Nov | Fix: Each PC picks its own speed level |
| 4.95 | 30 Nov | Capture them one by one, case binder, 3-year limit, 7 fixes |
| 4.96 | 30 Nov | Video controls on Instagram and Facebook Reels |
| 4.96.1 | 30 Nov | Fix: Icons centered in their squares on every page |
| 4.96.2 | 30 Nov | Fix: Downloads move to their own public page; new Update file; Help pages inside PageProof, no outside links |
| 4.96.3 | 30 Nov | Fix: Answers and Stop searching show at once |
| 4.96.4 | 30 Nov | Fix: Sweep of Stolen sites removed (found nothing in 30 days) |
| 4.96.5 | 30 Nov | Fix: Not finished shows the real next step; post captures count |
| 4.96.6 | 30 Nov | Fix: Which photos choice explained in plain words |
| 4.96.7 | 30 Nov | Fix: Ticked year folders join their client; Case Evidence left out |
| 4.96.8 | 30 Nov | Fix: Percent fits inside the progress rings |
| 4.96.9 | 30 Nov | Fix: Paused searches say so, with Resume |
| 4.96.10 | 30 Nov | Fix: Daily batch (was Today's 50); searches fully saved before their page closes |
| 4.96.11 | 30 Nov | Fix: Social media accounts start open |
| 4.96.12 | 30 Nov | Fix: Approved accounts kept, Drive folders that can't open shown on Home |
| 4.96.13 | 30 Nov | Fix: Sites and owners start open |
| 4.96.14 | 30 Nov | Fix: Stolen before filter shows page and site matches, number matches the tab |
| 4.96.15 | 1 Dec | Fix: Drive can't freeze Keep searching, faster pop-up, exact daily and weekly counts |
| 4.97 | 1 Dec | Every shoot gets a first look; Pause for a while; Pause for a while |
| 4.97.1 | 1 Dec | Fix: Faster Copies found redraws, finished searches free memory |
| 4.98 | 1 Dec | Credit search full check; A Maybe says why; Where each client sells; Whole library check; Credit search full check |
| 4.99 | 1 Dec | Claim strength on every row; Maybe pile as a picture grid; The picture's own page in the pack, and timestamped reports; Training round |
| 4.99.1 | 1 Dec | Fix: Faster Home, Copies found, Site owners and All evidence |
| 4.99.2 | 1 Dec | Fix: Photo searches stop re-reading the whole library |
| 4.99.3 | 1 Dec | Fix: Copies found reads its list a third faster |
| 4.99.4 | 1 Dec | Fix: Video controls: one play button, bar on top, Instagram's own sound |
| 4.99.5 | 1 Dec | Fix: Damages tag only shows what is sure; registration dates read from folder names |
| 4.100 | 1 Dec | Export all lists + Stolen copies spreadsheets |
| 4.100.1 | 1 Dec | Fix: Video bar play / pause really works on Instagram and Facebook |
| 4.101 | 1 Dec | Quick PDF button for simple full-page PDFs |
| 4.101.1 | 1 Dec | Fix: Stale "Drive needs one click" note clears itself |
| 4.101.2 | 1 Dec | Fix: Team folder pick fixed, folder shown with Change folder, PageProof Team shared drive |
| 4.101.3 | 1 Dec | Fix: Picture slider keeps hold and moves smoothly |
| 4.101.4 | 1 Dec | Fix: Their page stays live instead of turning into a picture |
| 4.101.5 | 1 Dec | Fix: Setup installs Google Drive first, with a Drive check |
| 4.102 | 1 Dec | Video controls move to a side panel left of the video |
| 4.103 | 1 Dec | New Client folders page (find a client, what gets searched, Save changes) |
| 4.103.1 | 1 Dec | Fix: Video play / pause works first time |
| 4.103.2 | 1 Dec | Fix: Copies from one site all show |
| 4.104 | 2 Dec | Keep in touch: quiet clients on Home, monthly check-in, rhythm per client |
| 4.105 | 2 Dec | Page walk: Home client lines, menu headings, Compact rows, zoom lens, How it works folds, Health list |
| 4.105.1 | 2 Dec | Fix: Menu headings stand out |
| 4.106 | 2 Dec | Monthly check-in also lists clients nobody has spoken with lately |
| 4.106.1 | 2 Dec | Fix: Keep in touch is in the daily backup |
| 4.106.2 | 2 Dec | Fix: Google's blank pages spotted as limiting, not "nothing found" |
| 4.107 | 2 Dec | Skip for now on the photo being searched |
| 4.108 | 2 Dec | Stats: pauses and cool-downs per search site, with the speed setting |
| 4.109 | 2 Dec | Breaking News helper: daily search of yesterday, credited photos, portal rows and portal fill |
| 4.109.1 | 2 Dec | Fix: Google Drive download link goes straight to the installer |
| 4.109.2 | 2 Dec | Fix: Google tabs opened through Google's own links, empty pages noted for support |
| 4.109.3 | 2 Dec | Fix: Reinstall keeps ticked client folders |
| 4.109.4 | 2 Dec | Fix: Google's coded result links read (Lens, credit search, Breaking News) |
| 4.109.5 | 2 Dec | Fix: Site bar sits above its copies |
| 4.109.6 | 2 Dec | Fix: Pinterest and Substack dropped from social media and every search |
| 4.110 | 2 Dec | Search site changes spotted early (daily check, unreadable pages, problems folder) |
| 4.110.1 | 2 Dec | Fix: Evidence reports save just the PDF (no timestamps zip) |
| 4.110.2 | 2 Dec | Fix: Breaking News: Google only, Search again keeps your answers, Google link lookups can't get stuck |
| 4.111 | 2 Dec | Pages that answer "not found" are no longer kept as copies; Gone pages and pages without the photo weeded out; adult, dangerous and gambling site lists |
| 4.112 | 2 Dec | Space used shows Saved searches; Breaking News re-runs a day Google skipped; faster Watching checks |
| 4.112.1 | 2 Dec | Fix: Discovery date = the day the report is made |
| 4.113 | 2 Dec | Rumble moves to Social media, grouped by channel |
| 4.113.1 | 2 Dec | Fix: Client links open Copies found on New |
| 4.114 | 2 Dec | Skip photos in a big search |
| 4.114.1 | 2 Dec | Fix: Registration dates read from more folder names |
| 4.114.2 | 2 Dec | Fix: Faster, steadier All copies and One at a time (only what changed is redrawn) |
| 4.115 | 2 Dec | Stolen without steps, calmer copy panel |
| 4.116 | 2 Dec | Fewer buttons and doubled ways |
| 4.117 | 2 Dec | Close-crop search, Edge cut off, camera date check, N more on this site, Uploaded date, photo boxed in red, Internet Archive copy |
| 4.117.1 | 3 Dec | Fix: Problem pages saved without code, update file asks Windows for less |
| 4.118 | 3 Dec | Set aside tab, Home line, weekly spot check, suggested answers |
| 4.119 | 3 Dec | All copies review: sure copies first, To send to legal, one match chip, Removed by PageProof |
| 4.119.1 | 3 Dec | Fix: Keep searching says Starting, not Stopped, while it opens |
| 4.120 | 3 Dec | Countries by web address ending only, plus a "We can pursue" site list |
| 4.121 | 3 Dec | Folder-by-folder photo counts on Client folders |
| 4.122 | 3 Dec | Breaking News check-in alert after 7 days with no photo found |
| 4.122.1 | 3 Dec | Fix: Whole library check matches need the real photo check; Sign artwork no longer matches; one row per post for a shoot's frames |
| 4.123 | 3 Dec | Breaking News date range search (several days at once) |
| 4.124 | 3 Dec | Works on a Mac: Mac words and keys, Mac Google Drive steps, Mac update file |
| 4.124.1 | 3 Dec | Fix: Search sites say why they are resting |
| 4.125 | 3 Dec | Smart big shoots: look-alike sets, lead frames, likely frames, resting frames |
| 4.125.1 | 3 Dec | Fix: Client folders lists keep their scroll place |
| 4.126 | 3 Dec | Catching up after a search site rests |
| 4.127 | 3 Dec | Big shoots test: Smart vs every frame, printable report |
| 4.127.1 | 3 Dec | Fix: Big shoots test reads photos faster |
| 4.127.2 | 3 Dec | Fix: Lens keeps going after a text-search robot check |
| 4.128 | 3 Dec | Tracking tags taken off found links (old ones too) |
| 4.128.1 | 3 Dec | Fix: Big shoots test says Step 1 of 2 and Step 2 of 2 |
| 4.128.2 | 3 Dec | Fix: Evidence reports print cleanly on US Letter, nothing left out |
| 4.129 | 3 Dec | Stolen before pages stay out of New |
| 4.130 | 3 Dec | Sister-site copies sit together in All copies |
| 4.131 | 3 Dec | Registration dates in more wordings, typed in by hand, maybe-dates to confirm |
| 4.132 | 4 Dec | Big shoots test: quick check, plan, line, cost, year, what-if, combined report |
| 4.132.1 | 4 Dec | Fix: Clearer too-long folder and new folder notices |
| 4.132.2 | 4 Dec | Fix: Weekly spot check counts right and finishes |
| 4.132.3 | 4 Dec | Fix: Breaking News robot checks no longer finish the day |
| 4.132.4 | 4 Dec | Fix: Big shoots test: All tests link fixed, no redraws while reading |
| 4.133 | 4 Dec | Big shoots test: sets by moment, 1 in 10, work-day plan, Smart answer first |
| 4.134 | 4 Dec | Breaking News Try anyway during a Google rest |
| 4.135 | 4 Dec | Big shoots test: pick one shoot, why Smart searches these |
| 4.135.1 | 4 Dec | Fix: Big shoots test: live updates while searching |
| 4.136 | 4 Dec | Savings across the whole library (sampled, no searching) |
| 4.136.1 | 4 Dec | Fix: Big shoots test: print tiles fixed |
| 4.136.2 | 4 Dec | Fix: Posts made before the photo was taken are set aside; Instagram post dates read from the link |
| 4.136.3 | 4 Dec | Fix: Facebook post pop-ups capture cleanly, with every comment open |
| 4.137 | 4 Dec | Robot check shown for you to answer in Keep searching |
| 4.137.1 | 4 Dec | Fix: Breaking News searches like the team does by hand |
| 4.137.2 | 4 Dec | Fix: Search pages stay in the searching window after a robot check |
| 4.137.3 | 7 Dec | Fix: Bug check: BN Check by hand kept, catch-up respects Skip for now, no focus steal |
| 4.138 | 7 Dec | Stats: copies only one site found, first vs repeat searches, crop tries; Yandex and Bing own speed, sites free as soon as their tab is done, close crop 1 in 5, Google step times |
| 4.138.1 | 7 Dec | Fix: Lens searches skip Google's default results page |
| 4.139 | 7 Dec | Google Visual matches stop after the top 60 |
| 4.139.1 | 9 Dec | Fix: Shared hosting sub-sites no longer borrow the host's Top 10K; Next photo worked out far less often on big libraries |
| 4.139.2 | 9 Dec | Fix: Exact-page step off, low social Maybes thrown out |
| 4.140 | 9 Dec | Folders left out listed on each client's page |
| 4.140.1 | 10 Dec | Fix: Daily check waits for the browser to settle and tries again before warning |
| 4.141 | 10 Dec | Smart big shoots: safety rules for small sets, curated shoots and 90% likeness |
| 4.141.1 | 10 Dec | Fix: Bing's word search spotted and told plainly |
| 4.142 | 10 Dec | Embed tag for pictures pulled from another site |
| 4.143 | 10 Dec | Weak social media matches set aside, confirmed posts marked Same |
| 4.143.1 | 10 Dec | Fix: X account types work again, gold check = Business |
| 4.143.2 | 10 Dec | Fix: Broken copy pictures load again by themselves |
| 4.144 | 10 Dec | Keep searching › Now in two boxes (Google Lens / Yandex + Bing) |
| 4.144.1 | 10 Dec | Fix: X posts from suspended accounts set aside |
| 4.144.2 | 10 Dec | Fix: Breaking News finds every article Google lists |
| 4.145 | 10 Dec | Video controls show when the post went up |
| 4.145.1 | 10 Dec | Fix: Photos of a TV screen are never called Same |
| 4.146 | 10 Dec | Calmer Home: problems box, Needs you, one work card, daily routine |
| 4.147 | 10 Dec | PageProof checks itself (blank readers, daily social check, Schedules, backup test, Drive drop hold, capture self-check) |
| 4.147.1 | 10 Dec | Fix: Clients no longer show as a number |
| 4.147.2 | 10 Dec | Fix: Google Lens reads its new tabs; failing search sites flagged at the 3rd failure |
| 4.147.3 | 10 Dec | Fix: Google Lens works on Chrome again |
| 4.147.4 | 11 Dec | Fix: Hide works on sites in other letters, readable names |
| 4.147.5 | 11 Dec | Fix: No more PageProof errors on the Extensions page |
| 4.147.6 | 11 Dec | Fix: Google speeds back up sooner after a hiccup |
| 4.147.7 | 11 Dec | Fix: LinkedIn stops cooling down after every page; LinkedIn personal profiles dropped |
| 4.147.8 | 11 Dec | Fix: Hide covers every version of Cloud Run sites |
| 4.147.9 | 15 Dec | Fix: Facebook, LinkedIn and TikTok account names read again; fewer false search site alarms |
| 4.147.10 | 15 Dec | Fix: Teammate files retried, YouTube subscribers read again, all-site "no answer" no longer rests the sites |
| 4.148 | 15 Dec | Internet down pauses searching, sites not blamed |
| 4.148.1 | 15 Dec | Fix: N more on this site only points out the other copies |
| 4.149 | 16 Dec | Update bar (tells you to double-click the update file) |
| 4.150 | 16 Dec | Stolen asks capture, report and video, no "sent to legal" step |
| 4.151 | 16 Dec | Make all 3 for me, Compare video title card, photos under two clients |
| 4.151.1 | 16 Dec | Fix: Edge cut off picture keeps its shape |
| 4.152 | 16 Dec | Adult sites, hidden pages and listed adult/gambling sites hidden |
| 4.153 | 16 Dec | Hide copies by their tag (Embed and the rest) |
| 4.153.1 | 16 Dec | Fix: Approve clears the site's or account's copies from the list at once |
| 4.153.2 | 16 Dec | Fix: All copies opens quickly again (page check waits, no photo re-reads) |
| 4.153.3 | 16 Dec | Fix: Long hidden and Stolen before lists no longer slow every page |
| 4.153.4 | 16 Dec | Fix: Bug check: Stolen questions, Mac update bar, file dates, two-client photos, internet-down leftovers |
| 4.154 | 17 Dec | Faster is the starting pace; Steady for the day after a robot check |
| 4.154.1 | 17 Dec | Fix: Bug check: 3-month registration deadline on month ends, goal date in the evening |
| 4.154.2 | 17 Dec | Fix: Open pages no longer stutter while Keep searching runs |
| 4.155 | 17 Dec | Every company behind a site, Company tag and filter |
| 4.156 | 17 Dec | Pinned PageProof tab for everyone, with the copies waiting on its icon |
| 4.157 | 17 Dec | New copies number matches the list, no video when pictures don't line up, calmer update bar, keys on the Stolen questions |
| 4.157.1 | 17 Dec | Fix: One odd Google page no longer rests Google (only two blank pages in a row do) |
| 4.157.2 | 17 Dec | Fix: Rows no longer show through the top bar while scrolling |
| 4.157.3 | 18 Dec | Fix: Sun and Moon photos, Edge cut off strip fixed |
| 4.157.4 | 18 Dec | Fix: All copies keeps its order while you review |
| 4.158 | 21 Dec | Two-client photo box shows both photos + Not the same photo |
| 4.159 | 21 Dec | The glass look (Auto/Full/Light/Off, wallpaper tints) |
| 4.160 | 21 Dec | Glass that saves clicks (jump rail, peek, drop anywhere) |
| 4.161 | 21 Dec | Tidier boxes (one tile layout, first three in line on Home); Glass look gaps closed (peek refresh, Home on laptops, rail marks, blur rests in big searches) |
| 4.161.1 | 21 Dec | Fix: Company tag no longer shows names hidden in a site's code |
| 4.161.2 | 21 Dec | Fix: Artwork, logos, flags and signs in a photo no longer match |
| 4.162 | 21 Dec | One set of text and button sizes, titles that stay put, matching drop-down lists; Laptop screens, menu, scroll bars, button icons and green for Same photo; What's new by day, tutorial sections, one empty-page design, even Tools cards, Large rows; One shared "is the internet back?" check |
| 4.162.1 | 21 Dec | Fix: Photos Bing keeps refusing no longer take every other turn; X picture links, posts with only words and gone LinkedIn pages are read right |
| 4.163 | 21 Dec | Search fewer photos: first photos of each shoot first, the rest last |
| 4.163.1 | 22 Dec | Fix: Google's "no matches" answer no longer pauses Google Lens |
| 4.164 | 22 Dec | Credit search goes monthly when it finds nothing; Hours by finish date; Whole library check reads photos without a preview; What pausing costs, on Progress; Pause until I step away; First searches go to the years that find copies |
| 4.164.1 | 22 Dec | Fix: What is around a logo counts, so a band's logo alone is not a match |
| 4.165 | 22 Dec | Could not check tab; List of helpers not switched on; Blocked news pages opened in a quiet tab; "You removed this before" tag; Stolen per 1,000 searched on Clients; Optional reasons after Remove; Country of Stolen X accounts |
| 4.166 | 23 Dec | Names from Google's public list of ad sellers; Archive URL line fixed |
| 4.167 | 23 Dec | All copies: a Signs column, your photo and the site's name said once, Group: When found, one line per answered copy |
| 4.167.1 | 23 Dec | Fix: Quicker All copies, no stutter after an answer, Keep searching no longer freezes other PageProof pages |
| 4.168 | 23 Dec | Searches follow the years that find copies, stolen versions are searched too, look back 3 years in the papers |
| 4.168.1 | 23 Dec | Fix: Hover help readable on the glass look, light and dark; YouTube subscriber counts read on its new channel page |
| 4.168.2 | 23 Dec | Fix: Test this client answers for the whole shoot |
| 4.168.3 | 23 Dec | Fix: Google Drive starting slowly no longer shows an error or holds up the background jobs |
| 4.168.4 | 23 Dec | Fix: Glass look easier to read (rows beside an open copy, zero tiles, paused clients, client letters) |
| 4.169 | 23 Dec | Find copies on the drop screen, one status light instead of three |
| 4.169.1 | 23 Dec | Fix: Priority clients keep their ★ after folder reads and saves |
| 4.169.2 | 23 Dec | Fix: Remove no longer asks why |
| 4.169.3 | 23 Dec | Fix: "In two clients' folders" box removed; photos it left out are searched again; Status menu opens on top of the page |
| 4.170 | 23 Dec | Copy details in a window in the middle, with a magnifier on both photos |
| 4.170.1 | 23 Dec | Fix: Doubles, Credit search and Watching use the full photo check; wrongly skipped photos are back in line |
| 4.171 | 23 Dec | All copies simpler (one Filter, one View, a box per site, new order), the menu on the left folds away |
| 4.172 | 23 Dec | Remove and put back clients; Clients and photos opens at once |
| 4.173 | 23 Dec | One at a time removed, the Maybe pile moved into All copies |
| 4.174 | 23 Dec | Copy window fills the screen, photos much bigger, cut off part no longer shown |
| 4.174.1 | 23 Dec | Fix: Stability check: searches restart by themselves, no list change is lost, honest backup light |
| 4.174.2 | 23 Dec | Fix: Tabs stay quick while Keep searching runs |
| 4.174.3 | 23 Dec | Fix: "You removed N copies, hide this site?" questions removed |
| 4.174.4 | 23 Dec | Fix: Opening a PageProof tab no longer freezes the others for a moment; Keep searching no longer trips when its list changes while it picks a photo |
| 4.174.5 | 23 Dec | Fix: Skipped photos: "moved or deleted" is checked twice, and photos that are there after all go back to the line |
| 4.174.6 | 23 Dec | Fix: Tabs that open again after an update take turns, so the first pages open quickly |
| 4.175 | 24 Dec | Short drive letter: photos and folders with too long an address are read without renaming folders; Skipped photos: the recheck puts the reason right for photos that are still in Drive |
| 4.175.1 | 24 Dec | Fix: The compare window opens faster, fewer freezes on big libraries |
| 4.175.2 | 24 Dec | Fix: All copies opens faster in a new tab |
| 4.175.3 | 24 Dec | Fix: Support details show the short drive letter: connected or not, and how often it was used; Skipped photos: "Get the file" downloads the short drive letter file instead of showing it as text; Photos that can't be opened don't slow Keep searching or shrink the daily batch |
| 4.175.4 | 24 Dec | Fix: Site owners, Keep searching, Home and Health open faster |
| 4.175.5 | 24 Dec | Fix: Faster damages check, Home, New search, All searches and Health |
| 4.175.6 | 24 Dec | Fix: Short drive letter: a second letter for one shared drive reaches photos that were still too long |
| 4.176 | 24 Dec | Registration date in the copy window, with a box to type it in |
| 4.177 | 28 Dec | Calmer look on every page, new Home, no more suggested answers |
| 4.177.1 | 28 Dec | Fix: Background tabs only open secure pages |
| 4.177.2 | 28 Dec | Fix: Right-click search sends the photo itself, not its web address |
| 4.177.3 | 28 Dec | Fix: Bing's robot check no longer pops the searching window up; Background tabs open old http pages again |
| 4.178 | 28 Dec | Breaking News shows clients one by one, carries on after a refresh, and searches up to 3 days together |
| 4.178.1 | 28 Dec | Fix: Actual Damages stands out, and is worked out without a first publication date when the other dates settle it |
| 4.178.2 | 28 Dec | Fix: New folder alerts removed from Home |
| 4.178.3 | 28 Dec | Fix: Different social media posts wait under Set aside, not in New |
| 4.178.4 | 28 Dec | Fix: The client stays picked between Websites and Social media |
| 4.178.5 | 28 Dec | Fix: Different social posts go straight to Set aside and are not opened |
| 4.179 | 29 Dec | 1 in 5 first searches goes to clients without a ★ |
| 4.179.1 | 29 Dec | Fix: X posts under their real account, X reposts spotted |
| 4.180 | 29 Dec | Every folder of a client shows, with a switch to search it |
| 4.180.1 | 29 Dec | Fix: Suspended or deleted X posts spotted again |
| 4.180.2 | 30 Dec | Fix: Drive being off is no longer mistaken for missing folders |
| 4.181 | 30 Dec | Breaking News search removed; its old records can be saved as a spreadsheet |
| 4.182 | 30 Dec | Video search: names and handles searched on demand, sorted by how sure, weekly repeat, its own stats |
| 4.183 | 30 Dec | Video search with covers and stills, or a dropped-in video; A shelf of each video client's new videos, looked for once a day |
| 4.183.1 | 30 Dec | Fix: The check after an update waits for Google Drive |
| 4.184 | 30 Dec | Credit search and Video search joined into one page, with any client by hand; any channel link or name works |
| 4.185 | 30 Dec | Credit search reads all your lists, and a site is hidden or approved from its ⋯ menu |
| 4.186 | 30 Dec | First publication, with a link to the client's own post, on every Credit search result |
| 4.187 | 30 Dec | Evidence report on Credit search results; wrong pages point to the right story |
| 4.188 | 30 Dec | Credit search is one page: list, one page large, answers with keys, next steps after Stolen |
| 4.188.1 | 31 Dec | Fix: Credit search keeps the open page's buttons in view while you scroll; Credit search shows Use that story as the first step when the page is wrong |
| 4.189 | 31 Dec | Add a video client with one form; One Weekly searches page for photo and video clients, with its own button |
| 4.190 | 31 Dec | Credit search splits websites and social media, with Hide and Approve per account; Only accounts can be approved on social media, never a whole network |
