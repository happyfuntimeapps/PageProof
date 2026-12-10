# Real saved pages

When a PageProof reader stops working on a site (X changed its profile page, a post date moved),
PageProof saves the page it read into `Documents\PageProof\problems` on the computer it ran on
(scripts taken out). Once Claude has fixed the reader from that page, the page is kept here, with
what the reader must find on it. `tests/app/checks-realpages.js` reads every page in this folder on
every change and every Monday, so a reader that was fixed can never quietly break the same way again.

**Only public pages that hold no client information go here** (this repository is public): the
daily check's test accounts (NASA on each social site) and test posts are the ones to use. Never a
client's photo, a copy's page or anything with a client's name in it.

| Folder | What is read | The `.json` next to each page |
| --- | --- | --- |
| `profile/` | Account details (`PP_SOCIAL.readProfileInTab` + `profileFacts`) | `{ "url": "https://x.com/NASA", "expect": { "name": "NASA", "followers": 1000000, "verified": "grey" } }` (followers = at least this many; leave out what the page doesn't show) |
| `postdate/` | Post dates (`PP_POSTDATE.readHere`) | `{ "url": "https://www.youtube.com/watch?v=jNQXAC9IVRw", "day": "2005-04-23" }` |

A file whose name starts with `example-` is a made-up page that only shows the check itself works.

To add a page: copy it from the problems folder, rename it `<site>-<what>-<date>.html`, add the
`.json`, and run `node tests/app/checks-realpages.js`.
