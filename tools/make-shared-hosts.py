#!/usr/bin/env python3
"""Builds extension/shared-hosts.js: web addresses where ANYONE can make their own sub-site
(free and shared hosting, website builders, blog hosts, app hosts).

On those, a sub-site like c95179kt.beget.tech belongs to one customer, not to the hosting
company, so it must never get the hosting company's popularity (Top 10K) or its bad-site tag.

Made from the "private domains" part of the Public Suffix List (the list browsers use for the
same reason), plus a few free hosts the list doesn't name (EXTRA below).

Run it again now and then to pick up new hosts:
    curl -sL -o /tmp/psl.dat https://raw.githubusercontent.com/publicsuffix/list/main/public_suffix_list.dat
    python3 tools/make-shared-hosts.py /tmp/psl.dat
"""
import json
import os
import sys

# Free and shared hosts the Public Suffix List leaves out (seen on copies, or well known).
EXTRA = """
beget.tech ucoz.ru ucoz.net ucoz.com ucoz.ua ucoz.org narod.ru narod2.ru 3dn.ru at.ua do.am my1.ru
000webhostapp.com epizy.com rf.gd infinityfreeapp.com 42web.io great-site.net free.nf wuaze.com
kesug.com lovestoblog.com byethost.com byethost7.com byethost8.com byethost9.com byethost10.com
byethost11.com byethost12.com byethost13.com byethost14.com byethost15.com byethost16.com
byethost17.com byethost18.com byethost22.com byethost24.com byethost31.com byethost32.com
weebly.com glitch.me tilda.ws webnode.page webnode.com mozello.com site123.me jimdo.com
jimdofree.com jimdosite.com tw1.ru tw1.su awardspace.info atwebpages.com x10host.com x10.mx
freehostia.com hostingersite.com strikingly.com mystrikingly.com wordpress.com blogspot.com
blogger.com tumblr.com livejournal.com neocities.org angelfire.com tripod.com freewebs.com webs.com
yolasite.com wixsite.com squarespace.com over-blog.com ghost.io typepad.com webflow.io carrd.co
canva.site myshopify.com ddns.net duckdns.org trycloudflare.com workers.dev pages.dev vercel.app
netlify.app github.io gitlab.io onrender.com fly.dev surge.sh pythonanywhere.com herokuapp.com
firebaseapp.com web.app appspot.com azurewebsites.net cloudfront.net amazonaws.com
sites.google.com mysapo.net wapka.mobi wap.sh hpage.com ucraft.site godaddysites.com
""".split()


def main(path):
    out, private = set(), False
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if '===BEGIN PRIVATE DOMAINS===' in line:
            private = True
        if not private or not line or line.startswith('//') or line.startswith('!'):
            continue
        out.add(line.lstrip('*.').lower())
    out.update(x.lower() for x in EXTRA)
    names = sorted(x for x in out if '.' in x and x.isascii())
    here = os.path.dirname(os.path.abspath(__file__))
    dest = os.path.join(here, '..', 'extension', 'shared-hosts.js')
    with open(dest, 'w', encoding='utf-8') as f:
        f.write('// Made by tools/make-shared-hosts.py (do not edit by hand): web addresses where anyone can\n'
                '// make their own sub-site. From the Public Suffix List (private part, publicsuffix.org,\n'
                '// Mozilla Public License 2.0) plus a few free hosts it leaves out.\n')
        f.write('const PP_SHARED_HOSTS = new Set(' + json.dumps(' '.join(names)) + '.split(\' \'));\n')
    print(len(names), 'shared hosts written to', os.path.normpath(dest))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/psl.dat')
