"""Artwork, logos, flags, banners and signs that are IN a client's photo, matched against the
artwork itself. Run by make_test_copies.py (adds to its manifest). Test pictures only.

Ben (2026-12-21): a concert photo with an album cover on the big screen matched every website
showing that album cover ("Same 98%"). The same goes for logos, banners and flags.

art-*: the artwork, logo, flag, banner or sign itself. Must be thrown out (align.js inset: sure).
art__*-crop: REAL copies of the photo cut to just that part. Must never be thrown out."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import os

FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def _font(n):
    return ImageFont.truetype(FONT, n) if os.path.exists(FONT) else ImageFont.load_default()


def _onto(scene, art, box, tilt, bow, tint, soft):
    """The artwork as a camera sees it: a little slanted (tilt) and bowed (a curved screen, a
    creased poster, cloth), tinted by the light, and softened."""
    x0, y0, x1, y1 = box; W, H = x1 - x0, y1 - y0
    a = np.asarray(art.resize((W, H), Image.LANCZOS)).astype(float)
    yy, xx = np.mgrid[0:H, 0:W].astype(float); u, v = xx / W, yy / H
    sx = xx + bow * np.sin(np.pi * v * 1.5) + tilt * W * (u - 0.5) * (v - 0.5)
    sy = yy + bow * np.sin(np.pi * u * 2) + tilt * H * (u - 0.5) * (v - 0.5)
    fx, fy = np.clip(sx, 0, W - 1.001), np.clip(sy, 0, H - 1.001)
    ix, iy = fx.astype(int), fy.astype(int); p, q = (fx - ix)[..., None], (fy - iy)[..., None]
    o = (a[iy, ix] * (1 - p) + a[iy, ix + 1] * p) * (1 - q) + (a[iy + 1, ix] * (1 - p) + a[iy + 1, ix + 1] * p) * q
    o = o * (0.85 + 0.25 * u + 0.1 * np.sin(3 * v))[..., None] * tint
    scene.paste(Image.fromarray(np.clip(o, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(soft)), (x0, y0))


def _logo():
    im = Image.new('RGB', (900, 500), (245, 245, 245)); d = ImageDraw.Draw(im)
    d.ellipse((40, 60, 420, 440), fill=(20, 60, 150)); d.polygon([(230, 95), (380, 350), (80, 350)], fill=(240, 180, 20))
    d.ellipse((170, 200, 290, 320), fill=(200, 30, 40))
    for i, w in enumerate(['NORTH', 'HARBOR', 'COLLEGE']): d.text((450, 75 + i * 120), w, fill=(20, 40, 90), font=_font(88))
    return im


def _flag():
    im = Image.new('RGB', (1000, 640), (190, 25, 45)); d = ImageDraw.Draw(im)
    for i in range(1, 13, 2): d.rectangle((0, i * 49, 1000, i * 49 + 49), fill=(250, 250, 250))
    d.rectangle((0, 0, 440, 343), fill=(20, 40, 110))
    for r in range(6):
        for c in range(7):
            x, y = 45 + c * 58, 35 + r * 54
            d.polygon([(x + (17 if k % 2 == 0 else 7) * np.sin(k * np.pi / 5), y - (17 if k % 2 == 0 else 7) * np.cos(k * np.pi / 5)) for k in range(10)], fill='white')
    return im


def _banner():
    im = Image.new('RGB', (1500, 520), (250, 205, 30)); d = ImageDraw.Draw(im)
    d.rectangle((20, 20, 1480, 500), outline=(20, 20, 20), width=14)
    d.text((70, 60), 'SAVE OUR LIBRARY', fill=(20, 20, 20), font=_font(135))
    d.text((70, 230), 'Rally Saturday 10 AM, City Hall', fill=(160, 20, 30), font=_font(74))
    d.text((70, 360), 'bring friends, signs and a book', fill=(20, 60, 130), font=_font(70))
    return im


def add_cases(OUT, D, manifest, make, S, T, jpeg):
    def load(n): return Image.open(os.path.join(D, n)).convert('RGB')

    def scene(n, seed):       # a busy, darker surrounding, 2400 x 1600
        im = load(n); f = max(2400 / im.width, 1600 / im.height)
        im = im.resize((int(im.width * f) + 1, int(im.height * f) + 1), Image.BICUBIC).crop((0, 0, 2400, 1600))
        a = np.asarray(im).astype(float) * 0.6 + np.random.default_rng(seed).normal(0, 6, (1600, 2400, 1))
        return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))

    # name, artwork, surroundings, where it hangs in the photo, slant, bow (at 2400 px), light, softness
    cases = [
        ('cover', load('chelsea.png').crop((60, 0, 360, 300)).resize((1000, 1000), Image.BICUBIC), 'rocket.jpg', (800, 120, 1700, 1020), 0.012, 3.0, [0.85, 0.9, 1.12], 1.6),
        ('poster', load('astronaut.png').resize((1000, 1000), Image.BICUBIC), 'coffee.png', (300, 200, 1150, 1050), 0.02, 3.5, [1.05, 0.98, 0.85], 1.4),
        ('logo', _logo(), 'motorcycle_left.png', (1250, 250, 2150, 750), 0.015, 3.0, [1.0, 0.95, 0.9], 1.4),
        ('flag', _flag(), 'coffee.png', (900, 200, 1900, 840), 0.02, 6.0, [1.0, 0.97, 0.92], 1.5),
        ('banner', _banner(), 'motorcycle_left.png', (400, 700, 1750, 1168), 0.015, 5.0, [0.95, 0.95, 1.0], 1.4),
    ]
    for i, (name, art, bg, box, tilt, bow, tint, soft) in enumerate(cases):
        A = scene(bg, 40 + i)
        ImageDraw.Draw(A).rectangle((box[0] - 14, box[1] - 14, box[2] + 14, box[3] + 14), fill=(28, 28, 30))
        _onto(A, art, box, tilt, bow, np.array(tint), soft)
        A = jpeg(A.resize((1200, 800), Image.LANCZOS), 90); A.save(f'{OUT}/art{name}.png')
        jpeg(art, 88).save(f'{OUT}/art-{name}.png'); manifest.append({'orig': f'art{name}.png', 'copy': f'art-{name}.png', 'G': None})
        w = 480; sm = jpeg(art.resize((w, round(w * art.height / art.width)), Image.LANCZOS), 80)
        sm.save(f'{OUT}/art-{name}-small.png'); manifest.append({'orig': f'art{name}.png', 'copy': f'art-{name}-small.png', 'G': None})
        # real copies cut out of the photo: to just the artwork, and with some room round it (smaller)
        x0, y0, x1, y1 = [v / 2 for v in box]
        for tag, pad, z, q in (('tight', -4, 1.0, 84), ('room', 45, 0.8, 78)):
            size = (round((x1 - x0 + 2 * pad) * z), round((y1 - y0 + 2 * pad) * z))
            img, G = make(A, S(z) @ T(-(x0 - pad), -(y0 - pad)), size)
            jpeg(img, q).save(f'{OUT}/art__{name}-{tag}-crop.png'); manifest.append({'orig': f'art{name}.png', 'copy': f'art__{name}-{tag}-crop.png', 'G': G[:2].tolist()})
