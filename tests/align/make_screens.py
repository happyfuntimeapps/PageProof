"""A photo of a TV screen (a courtroom video call) and the video itself: the checker must NOT
call the video a Same photo. Run by make_test_copies.py (adds to its manifest). Test photos only.

Ben (2026-12-10): a client photo of a courtroom TV (video call on screen, gallery tiles below,
REC / LIVE labels) matched a news channel's YouTube frame of the same feed "Same 85%". The
channel had the feed itself: another frame (the person moved), zoomed in on the person.

1. tv-other-frame: another frame of the feed, zoomed in, 1280 x 720 (like a YouTube picture).
2. tv-other-frame-small: the same at 480 x 270.
3. tv__screen-crop: a REAL copy of the TV photo cut to the screen (must still be found).
4. tv__real-crop: a real copy of the TV photo with the TV and wall round it."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def _warp(img, dx, dy, cx, cy, r):
    # move the part round (cx, cy) by (dx, dy), fading out smoothly (another moment of the video)
    a = np.asarray(img).astype(float); H, W = a.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    g = np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * r * r))
    sx = np.clip(xx - dx * g, 0, W - 1).astype(int); sy = np.clip(yy - dy * g, 0, H - 1).astype(int)
    return Image.fromarray(a[sy, sx].astype('uint8'))


def add_cases(OUT, D, manifest, make, S, T, jpeg):
    def load(n): return Image.open(os.path.join(D, n)).convert('RGB')
    ast = load('astronaut.png')                       # 512 x 512
    feed = ast.crop((0, 60, 512, 348)).resize((1280, 720), Image.BICUBIC)   # the video, 16:9
    # another frame: head turned a little, arm moved, light a touch different
    f2 = _warp(feed, 26, 14, 620, 210, 130); f2 = _warp(f2, -30, 10, 820, 560, 160)
    f2 = Image.eval(f2, lambda v: min(255, int(v * 1.04 + 3)))

    # the photographer's picture of the courtroom TV
    W, H = 1600, 1100
    rng = np.random.default_rng(11)
    yy, xx = np.mgrid[0:H, 0:W]
    wall = np.stack([200 + 20 * xx / W, 185 + 15 * yy / H, 140 + 10 * xx / W], -1) + rng.normal(0, 3, (H, W, 1))
    A = Image.fromarray(np.clip(wall, 0, 255).astype('uint8'))
    d = ImageDraw.Draw(A)
    d.rectangle((90, 110, 1510, 1010), fill=(12, 12, 14))            # TV body
    d.rectangle((110, 130, 1490, 990), fill=(22, 26, 70))             # the call's dark blue background
    A.paste(feed.resize((1200, 675), Image.LANCZOS), (200, 160))      # the speaker's big tile
    for i, n in enumerate(['coffee.png', 'chelsea.png', 'rocket.jpg']):
        A.paste(load(n).resize((250, 125)), (395 + i * 270, 850))     # gallery tiles below
    d.rounded_rectangle((210, 172, 270, 192), 4, fill=(40, 40, 60)); d.text((218, 176), 'REC', fill=(255, 255, 255))
    d.rounded_rectangle((280, 172, 330, 192), 4, fill=(200, 40, 60)); d.text((288, 176), 'LIVE', fill=(255, 255, 255))
    d.rectangle((200, 805, 470, 835), fill=(20, 20, 30)); d.text((210, 812), 'Video Court Rm 2', fill=(255, 255, 255))
    # a screen on camera: tinted, a little soft, faint lines (moire)
    a = np.asarray(A).astype(float)
    a[110:990, 90:1510] *= (1 + 0.05 * np.sin(np.mgrid[110:990, 90:1510][0] * 2 * np.pi / 3.3))[..., None]
    a[130:990, 110:1490] = a[130:990, 110:1490] * [0.92, 0.9, 1.05] + [0, 0, 8]
    A = Image.fromarray(np.clip(a, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8)).resize((1200, 825), Image.LANCZOS)
    A = jpeg(A, 88); A.save(f'{OUT}/tv.png')

    # the news channel's picture: another frame, zoomed in on the person
    z = f2.crop((200, 60, 1080, 555)).resize((1280, 720), Image.BICUBIC)
    jpeg(z, 85).save(f'{OUT}/tv-other-frame.png'); manifest.append({'orig': 'tv.png', 'copy': 'tv-other-frame.png', 'G': None})
    jpeg(z.resize((480, 270), Image.LANCZOS), 80).save(f'{OUT}/tv-other-frame-small.png'); manifest.append({'orig': 'tv.png', 'copy': 'tv-other-frame-small.png', 'G': None})

    # real copies of the TV photo (must still be found)
    Wa, Ha = A.size
    img, G = make(A, S(1.0) @ T(-150, -120), (900, 506))            # cut to the screen
    img = jpeg(img, 82); img.save(f'{OUT}/tv__screen-crop.png'); manifest.append({'orig': 'tv.png', 'copy': 'tv__screen-crop.png', 'G': G[:2].tolist()})
    img, G = make(A, S(0.6) @ T(-20, -40), (680, 440))              # the TV and the wall round it
    img = jpeg(img, 80); img.save(f'{OUT}/tv__real-crop.png'); manifest.append({'orig': 'tv.png', 'copy': 'tv__real-crop.png', 'G': G[:2].tolist()})
