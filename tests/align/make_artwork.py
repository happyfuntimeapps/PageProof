"""Artwork, logos, flags, banners and signs that are IN a client's photo, matched against the
artwork itself. Run by make_test_copies.py (adds to its manifest). Test pictures only.

Ben (2026-12-21): a concert photo with an album cover on the big screen matched every website
showing that album cover ("Same 98%"). The same goes for logos, banners and flags.

art-*: the artwork, logo, flag, banner or sign itself. Must be thrown out (align.js inset: sure).
art-band*: a band's name on the stage screen, straight on and as exact as a real cut-out, running past
the top of the photo (Ben, 2026-12-22). Only the missing stage and musicians round it can tell.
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

    # a band's logo on the stage screen: perfectly flat, 4% wider, cut off by the top of the photo
    logo = Image.new('RGB', (1280, 720), (6, 8, 10)); d = ImageDraw.Draw(logo)
    d.text((330, 230), 'RIVER', fill=(245, 245, 245), font=_font(125)); d.text((330, 370), 'LANTERNS', fill=(245, 245, 245), font=_font(125))
    d.text((230, 560), 'The Music of the Old Mill Road', fill=(200, 200, 200), font=_font(38))
    d.polygon([(810, 90), (900, 60), (960, 200), (870, 330), (800, 250)], fill=(235, 235, 235)); d.line((700, 80, 1080, 70), fill=(220, 220, 220), width=7)
    A = Image.new('RGB', (1200, 800), (3, 3, 5))
    A.paste(logo.resize((780, 422), Image.LANCZOS), (190, -70))
    band = load('astronaut.png').resize((330, 330), Image.LANCZOS); cat = load('chelsea.png').resize((330, 220), Image.LANCZOS); bike = load('motorcycle_left.png').resize((420, 280), Image.LANCZOS)
    A.paste(band, (440, 440)); A.paste(cat, (60, 520)); A.paste(bike, (780, 480))
    A = jpeg(A, 90); A.save(f'{OUT}/artband.png')
    ticket = Image.new('RGB', (1500, 900), (120, 150, 145)); ImageDraw.Draw(ticket).rectangle((40, 40, 1460, 860), outline=(225, 185, 40), width=16)
    ImageDraw.Draw(ticket).text((420, 60), 'GENERAL ADMISSION', fill=(225, 185, 40), font=_font(50)); ticket.paste(logo, (110, 125))
    for tag, im in (('band', logo), ('band-small', logo.resize((480, 270), Image.LANCZOS)), ('band-ticket', ticket)):
        jpeg(im, 85).save(f'{OUT}/art-{tag}.png'); manifest.append({'orig': 'artband.png', 'copy': f'art-{tag}.png', 'G': None})
    # real copies with the logo AND the stage under it (over half of the photo, and just under)
    for tag, box in (('wide', (150, 0, 1050, 780)), ('half', (330, 60, 960, 780))):
        img, G = make(A, S(0.9) @ T(-box[0], -box[1]), (round((box[2] - box[0]) * 0.9), round((box[3] - box[1]) * 0.9)))
        jpeg(img, 82).save(f'{OUT}/art__band-{tag}-crop.png'); manifest.append({'orig': 'artband.png', 'copy': f'art__band-{tag}-crop.png', 'G': G[:2].tolist()})
