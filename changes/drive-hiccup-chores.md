type: fix
title: No more error when Google Drive is slow to start
news: When Google Drive was still starting up, the browser's Extensions page could show "PageProof chores [object DOMException]", and the quiet background jobs (site owners, countries) skipped a turn. PageProof now asks again, waits 5 minutes if Drive is not ready, and carries on with everything else.
timeline: Google Drive starting slowly no longer shows an error or holds up the background jobs
