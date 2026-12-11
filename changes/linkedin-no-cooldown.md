type: fix
title: LinkedIn no longer cools down after every page
news: LinkedIn answers "999" to any read from a browser that isn't signed in, and PageProof took that as "too many requests", so LinkedIn rested after every single page. Now only a real "too many requests" makes LinkedIn rest, and any rest left from the old rule ends after this update.
timeline: LinkedIn stops cooling down after every page
feature 9: **LinkedIn's signed-out answer (999) is not "too many requests".** Only a real 429 rests LinkedIn.
