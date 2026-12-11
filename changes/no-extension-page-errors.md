type: fix
title: No more PageProof errors on the Extensions page
news: Saving a page's HTML copy no longer reloads its pictures (which made Chrome log "inline event handler" errors), outside pages are cleaned more carefully before they are read, and a Drive folder PageProof can't open is only listed under Clients › Folders left out instead of also showing as an error.
feature 9: **Quiet Extensions page.** Page copies and outside pages never trigger "inline event handler" errors, and folders Drive can't open are listed on the client's page, not as errors.
