// Runs every check in this folder. Used by GitHub before each release (see
// .github/workflows/release.yml), and by hand:  node tests/app/run.js
// A check that fails is tried once more, because a slow test computer can make one stumble.
//   node tests/app/run.js checks-43.js      only the files named
//   SHARD=2/8 node tests/app/run.js         only the 2nd of 8 equal-length parts (GitHub runs the
//                                           8 parts side by side, about 10 minutes each)
const { spawnSync } = require('child_process');
const path = require('path');
const FILES = ['checks-driveoff.js', 'checks-allfolders.js', 'checks-quietrobot.js', 'checks-fewer.js', 'checks-selfcheck.js', 'checks-realpages.js', 'checks-home2.js', 'checks-brokenpics.js', 'checks-weaksocial.js', 'checks-foldercounts.js', 'checks-pursue.js', 'checks-smooth.js', 'checks-anticipate.js', 'checks-setup.js', 'checks-export.js', 'checks-vidbar.js', 'checks-openfast.js', 'checks-gentle.js', 'checks-setupguide.js', 'checks-restore.js', 'checks-answers.js', 'checks-rows.js', 'checks-previews.js', 'checks-new.js', 'checks-look.js', 'checks-43.js', 'checks-44.js', 'checks-47.js', 'checks-badge.js', 'checks-49.js', 'checks-410.js', 'checks-accts.js', 'checks-xnewpage.js', 'checks-411.js', 'checks-414.js', 'checks-415.js', 'checks-416.js', 'checks-418.js', 'checks-421.js', 'checks-422.js', 'checks-423.js', 'checks-424.js', 'checks-postcheck.js', 'checks-reposts.js', 'checks-4302.js', 'checks-431.js', 'checks-tiktok.js', 'checks-forums.js', 'checks-433.js', 'checks-435.js', 'checks-stats.js', 'checks-signin.js', 'checks-calm1.js', 'checks-calm2.js', 'checks-calm4.js', 'checks-calm5.js', 'checks-calm6.js', 'checks-calm7.js', 'checks-calm8.js', 'checks-calm9.js', 'checks-calm10.js', 'checks-calm11.js', 'checks-calm12.js', 'checks-calm13.js', 'checks-calm14.js', 'checks-calm15.js', 'checks-calm16.js', 'checks-calm17.js', 'checks-calm17b.js', 'checks-calm17c.js', 'checks-calm17d.js', 'checks-calm18.js', 'checks-calm18b.js', 'checks-calm18c.js', 'checks-calm18d.js', 'checks-calm19b.js', 'checks-calm20.js', 'checks-ui1.js', 'checks-ui2.js', 'checks-ui3.js', 'checks-ui4.js', 'checks-ui5.js', 'checks-439.js', 'checks-440.js', 'checks-443.js', 'checks-444.js', 'checks-447.js', 'checks-ui6.js', 'checks-ui7.js', 'checks-ui8.js', 'checks-ui9.js', 'checks-speed.js', 'checks-stopped.js', 'checks-450.js', 'checks-4512.js', 'checks-keepflag.js', 'checks-452.js', 'checks-newtools.js', 'checks-stopphoto.js', 'checks-later.js', 'checks-claim.js', 'checks-popular.js', 'checks-risk.js', 'checks-steady.js', 'checks-searchwin.js', 'checks-pace.js', 'checks-resume.js', 'checks-checkup.js', 'checks-postdate.js', 'checks-allowdrive.js', 'speed.js', 'checks-checkup2.js', 'checks-icons.js', 'checks-instant.js', 'checks-yearclients.js', 'checks-pausewarn.js', 'checks-fullcheck.js', 'checks-bigcheck.js', 'checks-shootpause.js', 'checks-library.js', 'checks-sells.js', 'checks-maybewhy.js', 'checks-pile.js', 'checks-claimdots.js', 'checks-regnames.js', 'checks-imageurl.js', 'checks-training.js', 'checks-quickpdf.js', 'checks-teamfolder.js', 'checks-slider.js', 'checks-folders.js', 'checks-pagewalk.js', 'checks-touch.js', 'checks-googleblank.js', 'checks-skipnow.js', 'checks-pauses.js', 'checks-reinstallpicks.js', 'checks-bugcheck3.js', 'checks-pagegone.js', 'checks-bugcheck3b.js', 'checks-skipbig.js', 'checks-nextround.js', 'checks-allcopies.js', 'checks-aside.js', 'checks-startstatus.js', 'checks-mac.js', 'checks-restwhy.js', 'checks-bigshoots.js', 'checks-catchup.js', 'checks-bigtest.js', 'checks-textrest.js', 'checks-cleanlinks.js', 'checks-printreport.js', 'checks-sisters.js', 'checks-earlypost.js', 'checks-bugcheck4.js', 'checks-speedpicks.js', 'checks-teamstats.js', 'checks-teamstats2.js', 'checks-bingwords.js', 'checks-embed.js', 'checks-lanes.js', 'checks-bngoto.js', 'checks-screen.js', 'checks-sky.js', 'checks-artwork.js', 'checks-numclients.js', 'checks-puny.js', 'checks-ladderfix.js', 'checks-ideas1216.js', 'checks-adultsites.js', 'checks-approvelist.js', 'checks-sweepfast.js', 'checks-entities.js', 'checks-topbar.js', 'checks-steadyorder.js'];
// About how long each file takes on GitHub, in seconds, so the parts come out even.
// A new file not listed here counts as 40 seconds: add it here once you know its time.
const TIMES = { 'checks-driveoff.js': 20, 'checks-allfolders.js': 25, 'checks-quietrobot.js': 16, 'checks-fewer.js': 35, 'checks-steadyorder.js': 45, 'checks-topbar.js': 8, 'checks-entities.js': 30, 'checks-sweepfast.js': 10, 'checks-approvelist.js': 30, 'checks-adultsites.js': 12, 'checks-ideas1216.js': 60, 'checks-ladderfix.js': 6, 'checks-puny.js': 6, 'checks-numclients.js': 12, 'checks-selfcheck.js': 60, 'checks-realpages.js': 8, 'checks-home2.js': 20, 'checks-screen.js': 5, 'checks-sky.js': 6, 'checks-artwork.js': 12, 'checks-bngoto.js': 6, 'checks-lanes.js': 15, 'checks-brokenpics.js': 15, 'checks-weaksocial.js': 10, 'checks-embed.js': 15, 'checks-bingwords.js': 5, 'checks-teamstats2.js': 8, 'checks-teamstats.js': 10, 'checks-speedpicks.js': 25, 'checks-bugcheck4.js': 8, 'checks-earlypost.js': 10, 'checks-sisters.js': 15, 'checks-printreport.js': 15, 'checks-cleanlinks.js': 15, 'checks-textrest.js': 10, 'checks-bigtest.js': 30, 'checks-catchup.js': 20, 'checks-bigshoots.js': 30, 'checks-restwhy.js': 8, 'checks-mac.js': 20, 'checks-foldercounts.js': 20, 'checks-pursue.js': 20, 'checks-startstatus.js': 10, 'checks-allcopies.js': 30, 'checks-nextround.js': 30, 'checks-smooth.js': 20, 'checks-regnames.js': 10, 'checks-skipbig.js': 15, 'checks-bugcheck3b.js': 25, 'checks-pagegone.js': 30, 'checks-bugcheck3.js': 20, 'checks-anticipate.js': 15, 'checks-googlecoded.js': 6, 'checks-reinstallpicks.js': 5, 'checks-pauses.js': 15, 'checks-skipnow.js': 15, 'checks-googleblank.js': 5, 'checks-pagewalk.js': 45, 'checks-touch.js': 40, 'checks-folders.js': 25, 'checks-slider.js': 20, 'checks-teamfolder.js': 15, 'checks-quickpdf.js': 20, 'checks-export.js': 40, 'checks-pile.js': 20, 'checks-claimdots.js': 20, 'checks-imageurl.js': 30, 'checks-training.js': 20, 'checks-maybewhy.js': 20, 'checks-library.js': 30, 'checks-sells.js': 25, 'checks-shootpause.js': 25, 'checks-bigcheck.js': 25, 'checks-fullcheck.js': 15, 'checks-pausewarn.js': 15, 'checks-yearclients.js': 15, 'checks-instant.js': 45, 'checks-icons.js': 40, 'checks-vidbar.js': 30, 'checks-checkup2.js': 90, 'checks-allowdrive.js': 20, 'checks-postdate.js': 30, 'checks-openfast.js': 70, 'checks-gentle.js': 15, 'checks-checkup.js': 40, 'checks-calm19b.js': 40, 'checks-calm20.js': 40, 'checks-calm18d.js': 60, 'checks-calm18c.js': 60, 'checks-calm18b.js': 60, 'checks-calm18.js': 100, 'checks-calm17d.js': 50, 'checks-calm17c.js': 75, 'checks-calm17b.js': 40, 'checks-calm17.js': 50, 'checks-calm16.js': 45, 'checks-calm15.js': 50, 'checks-calm14.js': 70, 'checks-calm13.js': 60, 'checks-calm12.js': 75, 'checks-calm11.js': 45, 'checks-calm10.js': 40, 'checks-calm9.js': 45, 'checks-calm8.js': 40, 'checks-calm7.js': 40, 'checks-calm6.js': 25, 'checks-calm5.js': 30, 'checks-calm4.js': 45, 'checks-calm2.js': 30, 'checks-calm1.js': 30, 'checks-resume.js': 25, 'checks-pace.js': 15, 'checks-searchwin.js': 12, 'checks-steady.js': 30, 'checks-popular.js': 15, 'checks-risk.js': 15, 'checks-later.js': 15, 'checks-claim.js': 25, 'checks-stopphoto.js': 40, 'checks-452.js': 6, 'checks-keepflag.js': 4, 'checks-4512.js': 8, 'checks-newtools.js': 30, 'checks-450.js': 20, 'checks-stopped.js': 5, 'checks-speed.js': 25, 'checks-ui9.js': 20, 'checks-447.js': 40, 'checks-ui8.js': 15, 'checks-ui7.js': 20, 'checks-ui6.js': 25, 'checks-443.js': 30, 'checks-444.js': 60, 'checks-439.js': 45, 'checks-440.js': 30, 'checks-ui5.js': 12, 'checks-ui4.js': 12, 'checks-ui3.js': 12, 'checks-ui2.js': 12, 'checks-ui1.js': 10, 'checks-signin.js': 8, 'checks-stats.js': 75, 'checks-435.js': 45, 'checks-433.js': 8, 'checks-forums.js': 30, 'checks-setup.js': 16, 'checks-setupguide.js': 30, 'checks-restore.js': 7, 'checks-answers.js': 21, 'checks-rows.js': 90, 'checks-previews.js': 8, 'checks-new.js': 164, 'checks-look.js': 116, 'checks-43.js': 35, 'checks-44.js': 25, 'checks-47.js': 64, 'checks-badge.js': 7, 'checks-49.js': 40, 'checks-410.js': 15, 'checks-accts.js': 46, 'checks-xnewpage.js': 8, 'checks-411.js': 36, 'checks-414.js': 44, 'checks-415.js': 52, 'checks-416.js': 5, 'checks-418.js': 26, 'checks-421.js': 3, 'checks-422.js': 8, 'checks-423.js': 18, 'checks-424.js': 12, 'checks-postcheck.js': 6, 'checks-reposts.js': 15, 'checks-tiktok.js': 10, 'speed.js': 15 };
function pick() {
  const named = process.argv.slice(2);
  if (named.length) return named;
  const m = /^(\d+)\/(\d+)$/.exec(process.env.SHARD || '');
  if (!m) return FILES;
  const [k, n] = [+m[1], +m[2]], parts = Array.from({ length: n }, () => ({ t: 0, f: [] }));
  for (const f of [...FILES].sort((a, b) => (TIMES[b] || 40) - (TIMES[a] || 40))) {
    const p = parts.reduce((x, y) => (y.t < x.t ? y : x)); p.t += TIMES[f] || 40; p.f.push(f);
  }
  return FILES.filter(f => parts[k - 1].f.includes(f));
}
// Added on its own line, away from the lists above, so it never clashes with other changes.
FILES.push('checks-xgone.js'); TIMES['checks-xgone.js'] = 20;
FILES.push('checks-googlelens.js'); TIMES['checks-googlelens.js'] = 20;
FILES.push('checks-netdown.js'); TIMES['checks-netdown.js'] = 10;
FILES.push('checks-inert.js'); TIMES['checks-inert.js'] = 10;
FILES.push('checks-upbar.js'); TIMES['checks-upbar.js'] = 15;
FILES.push('checks-hidetags.js'); TIMES['checks-hidetags.js'] = 20;
FILES.push('checks-bugcheck5.js'); TIMES['checks-bugcheck5.js'] = 35;
FILES.push('checks-nomatch.js'); TIMES['checks-nomatch.js'] = 15;
FILES.push('checks-bugcheck6.js'); TIMES['checks-bugcheck6.js'] = 10;
FILES.push('checks-picks1217.js'); TIMES['checks-picks1217.js'] = 45;
FILES.push('checks-biglists.js'); TIMES['checks-biglists.js'] = 45;
FILES.push('checks-fasterdefault.js'); TIMES['checks-fasterdefault.js'] = 15;
FILES.push('checks-speed2.js'); TIMES['checks-speed2.js'] = 40;
FILES.push('checks-pintab.js'); TIMES['checks-pintab.js'] = 15;
FILES.push('checks-glass.js'); TIMES['checks-glass.js'] = 25;
FILES.push('checks-glass2.js'); TIMES['checks-glass2.js'] = 45;
FILES.push('checks-glass3.js'); TIMES['checks-glass3.js'] = 30;
FILES.push('checks-glass4.js'); TIMES['checks-glass4.js'] = 40;
FILES.push('checks-glass5.js'); TIMES['checks-glass5.js'] = 25;
FILES.push('checks-glass6.js'); TIMES['checks-glass6.js'] = 35;
FILES.push('checks-lookfeel.js'); TIMES['checks-lookfeel.js'] = 45;
FILES.push('checks-lookfeel2.js'); TIMES['checks-lookfeel2.js'] = 40;
FILES.push('checks-lookfeel3.js'); TIMES['checks-lookfeel3.js'] = 30;
FILES.push('checks-matchlayout.js'); TIMES['checks-matchlayout.js'] = 45;
FILES.push('checks-improve1221.js'); TIMES['checks-improve1221.js'] = 12;
FILES.push('checks-improve13a.js'); TIMES['checks-improve13a.js'] = 45;
FILES.push('checks-improve13b.js'); TIMES['checks-improve13b.js'] = 50;
FILES.push('checks-improve13c.js'); TIMES['checks-improve13c.js'] = 40;
FILES.push('checks-search1223.js'); TIMES['checks-search1223.js'] = 45;
FILES.push('checks-nostar.js'); TIMES['checks-nostar.js'] = 20;
FILES.push('checks-bngone.js'); TIMES['checks-bngone.js'] = 15;
FILES.push('checks-uispeed.js'); TIMES['checks-uispeed.js'] = 35;
FILES.push('checks-adowners.js'); TIMES['checks-adowners.js'] = 30;
FILES.push('checks-chores.js'); TIMES['checks-chores.js'] = 15;
FILES.push('checks-hovertext.js'); TIMES['checks-hovertext.js'] = 15;
FILES.push('checks-simplercopies.js'); TIMES['checks-simplercopies.js'] = 55;
FILES.push('checks-copypop.js'); TIMES['checks-copypop.js'] = 35;
FILES.push('checks-coverwait.js'); TIMES['checks-coverwait.js'] = 12;
FILES.push('checks-stars.js'); TIMES['checks-stars.js'] = 35;
FILES.push('checks-removeclient.js'); TIMES['checks-removeclient.js'] = 45;
FILES.push('checks-doubles.js'); TIMES['checks-doubles.js'] = 35;
FILES.push('checks-heavy.js'); TIMES['checks-heavy.js'] = 40;
FILES.push('checks-stability.js'); TIMES['checks-stability.js'] = 75;
FILES.push('checks-skipgone.js'); TIMES['checks-skipgone.js'] = 30;
FILES.push('checks-elegant.js'); TIMES['checks-elegant.js'] = 40;
FILES.push('checks-rcsearch.js'); TIMES['checks-rcsearch.js'] = 45;
FILES.push('checks-xwho.js'); TIMES['checks-xwho.js'] = 12;
FILES.push('checks-video.js'); TIMES['checks-video.js'] = 90;
FILES.push('checks-videopics.js'); TIMES['checks-videopics.js'] = 50;
FILES.push('checks-videoshelf.js'); TIMES['checks-videoshelf.js'] = 45;
FILES.push('checks-videoaccounts.js'); TIMES['checks-videoaccounts.js'] = 40;
FILES.push('checks-creditany.js'); TIMES['checks-creditany.js'] = 30;
FILES.push('checks-creditlists.js'); TIMES['checks-creditlists.js'] = 30;
FILES.push('checks-firstpub.js'); TIMES['checks-firstpub.js'] = 25;
FILES.push('checks-videoreport.js'); TIMES['checks-videoreport.js'] = 30;
FILES.push('checks-creditpage.js'); TIMES['checks-creditpage.js'] = 30;
FILES.push('checks-creditsocial.js'); TIMES['checks-creditsocial.js'] = 20;
// Measured on GitHub on 2026-12-30, where the times above were 10 seconds or more off: one part had grown past its 20 minutes.
Object.assign(TIMES, { 'checks-selfcheck.js': 263, 'checks-new.js': 182, 'checks-videoshelf.js': 171, 'checks-video.js': 108, 'checks-look.js': 104, 'checks-bigtest.js': 89, 'checks-simplercopies.js': 85, 'checks-setupguide.js': 73, 'checks-calm9.js': 72, 'checks-fewer.js': 70, 'checks-newtools.js': 65, 'checks-heavy.js': 64, 'checks-calm7.js': 60, 'checks-hidetags.js': 60, 'checks-calm14.js': 57, 'checks-training.js': 57, 'checks-calm2.js': 56, 'checks-stability.js': 56, 'checks-skipgone.js': 56, 'checks-calm10.js': 56, 'checks-rows.js': 52, 'checks-47.js': 51, 'checks-calm8.js': 51, 'checks-driveoff.js': 49, 'checks-checkup2.js': 47, 'checks-allowdrive.js': 47, 'checks-stars.js': 45, 'checks-openfast.js': 44, 'checks-reposts.js': 44, 'checks-allcopies.js': 43, 'checks-stats.js': 43, 'checks-calm18b.js': 43, 'checks-calm13.js': 39, 'checks-folders.js': 36, 'checks-ideas1216.js': 33, 'checks-icons.js': 30, 'checks-elegant.js': 30, 'checks-speed2.js': 30, 'checks-biglists.js': 30, 'checks-hovertext.js': 29, 'checks-calm18d.js': 28, 'checks-glass4.js': 28, 'checks-later.js': 27, 'checks-calm4.js': 27, 'checks-calm16.js': 26, 'checks-calm17d.js': 26, 'checks-sweepfast.js': 26, 'checks-4302.js': 25, 'checks-picks1217.js': 25, 'checks-uispeed.js': 24, 'checks-calm18c.js': 24, 'checks-424.js': 22, 'checks-copypop.js': 22, 'checks-calm17b.js': 22, 'checks-lookfeel2.js': 22, 'checks-calm5.js': 20, 'checks-calm20.js': 19, 'checks-improve13b.js': 19, 'checks-435.js': 19, 'checks-entities.js': 18, 'checks-lookfeel3.js': 18, 'checks-bigshoots.js': 17, 'checks-matchlayout.js': 17, 'checks-rcsearch.js': 16, 'speed.js': 15, 'checks-speed.js': 15, 'checks-nextround.js': 15, 'checks-creditany.js': 14, 'checks-447.js': 14, 'checks-speedpicks.js': 14, 'checks-bigcheck.js': 13, 'checks-sells.js': 13, 'checks-calm15.js': 13, 'checks-lookfeel.js': 12, 'checks-443.js': 12, 'checks-doubles.js': 11, 'checks-improve13a.js': 10, 'checks-library.js': 10, 'checks-431.js': 10, 'checks-mac.js': 10, 'checks-calm17.js': 10, 'checks-googlelens.js': 9, 'checks-bugcheck5.js': 9, 'checks-bugcheck3.js': 8, 'checks-pagegone.js': 8, 'checks-maybewhy.js': 7, 'checks-ui9.js': 7, 'checks-videoaccounts.js': 7, 'checks-catchup.js': 6, 'checks-450.js': 6, 'checks-calm19b.js': 6, 'checks-shootpause.js': 6, 'checks-teamfolder.js': 5, 'checks-claimdots.js': 5, 'checks-embed.js': 5, 'checks-forums.js': 5, 'checks-imageurl.js': 4, 'checks-gentle.js': 4, 'checks-440.js': 4, 'checks-nostar.js': 3, 'checks-printreport.js': 3, 'checks-bugcheck3b.js': 2, 'checks-pausewarn.js': 2, 'checks-yearclients.js': 2, 'checks-numclients.js': 1 });
const RUN = pick();
let bad = 0;
for (const f of RUN) {
  let ok = false;
  for (let go = 1; go <= 2 && !ok; go++) {
    console.log('\n=== ' + f + (go > 1 ? ' (second try)' : '') + ' ===');
    const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8', timeout: 15 * 60000 });
    const out = (r.stdout || '') + (r.stderr || '');
    console.log(out.split('\n').filter(l => /^(PASS|FAIL|PAGE ?ERROR|ERR|library|ALL|\d+ FAILED)/.test(l) || r.status !== 0).join('\n'));
    ok = r.status === 0 && !/^FAIL /m.test(out);
  }
  if (!ok) { bad++; console.log('>>> ' + f + ' FAILED'); }
}
console.log('\n' + (bad ? bad + ' of ' + RUN.length + ' check files FAILED.' : 'Every check passed (' + RUN.length + ' files).'));
process.exit(bad ? 1 : 0);
