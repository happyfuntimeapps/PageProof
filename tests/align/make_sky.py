"""Different photos of the same thing in the sky (the Sun in an eclipse, the full Moon): the checker
must NOT call these copies. Run by make_test_copies.py (adds to its manifest). Made-up pictures only.

Ben (2026-12-18): a client's partial eclipse photo matched another photographer's eclipse shot
"Maybe 64%". Same Sun, same day (the same sunspots), but another moment: the Moon's bite sits
somewhere else. Many clients have countless Moon and Sun photos, and so do thousands of others.

1. sun-other-moment: same Sun and sunspots, the Moon's bite moved, new grain, square with bars.
2. moon-other-night: same full Moon (same craters), turned a little, other exposure and grain.
3. sun__real-crop / moon__real-crop: REAL copies (must still be found)."""
import math
import numpy as np
from PIL import Image, ImageFilter


def _sun_disk(R, seed):
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[-R:R, -R:R].astype(float)
    r = np.hypot(xx, yy) / R
    mu = np.sqrt(np.clip(1 - r * r, 0, 1))
    a = 235 * (0.4 + 0.6 * mu)                                  # limb darkening
    for _ in range(14):                                         # sunspots (the same each shot: same day)
        cx, cy = rng.uniform(-0.7, 0.7, 2) * R; s = rng.uniform(1.5, 4)
        a -= 140 * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * s * s))
        for _ in range(3):
            ox, oy = rng.normal(0, 6, 2); a -= 70 * np.exp(-((xx - cx - ox) ** 2 + (yy - cy - oy) ** 2) / (2 * 1.3 ** 2))
    return a, r


def _moon_map(R, seed):
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[-R:R, -R:R].astype(float)
    r = np.hypot(xx, yy) / R
    n = rng.normal(0, 1, (R // 6, R // 6))
    n = np.array(Image.fromarray(((n - n.min()) / np.ptp(n) * 255).astype('uint8')).resize((2 * R, 2 * R), Image.BICUBIC)).astype(float)
    a = 170 + (n - 128) * 0.35
    for _ in range(9):                                           # dark seas
        cx, cy = rng.uniform(-0.6, 0.6, 2) * R; s = rng.uniform(0.12, 0.3) * R
        a -= 55 * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * s * s))
    for _ in range(120):                                         # craters
        cx, cy = rng.uniform(-0.95, 0.95, 2) * R; s = rng.uniform(2, 9)
        d = np.hypot(xx - cx, yy - cy)
        a += 50 * np.exp(-((d - s) ** 2) / 3) - 30 * np.exp(-(d ** 2) / (s * s))
    return a, r


def _place(canvas, disk, r, cx, cy, grain, rng, blur=0.8):
    H, W = canvas.shape; R = disk.shape[0] // 2
    d = np.where(r <= 1, disk, 0.0)
    img = Image.fromarray(np.clip(d, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(blur))
    d = np.asarray(img).astype(float); m = np.asarray(Image.fromarray(((r <= 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(blur))).astype(float) / 255
    x0, y0 = int(cx - R), int(cy - R)
    canvas[y0:y0 + 2 * R, x0:x0 + 2 * R] = canvas[y0:y0 + 2 * R, x0:x0 + 2 * R] * (1 - m) + d * m
    return np.clip(canvas + rng.normal(0, grain, canvas.shape), 0, 255)


def _bite(a, cx, cy, mx, my, R):
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(float)
    a[np.hypot(xx - (cx + mx), yy - (cy + my)) < R * 1.03] = 4
    return a


def add_cases(OUT, D, manifest, make, S, T, jpeg):
    rgb = lambda a: Image.fromarray(np.clip(a, 0, 255).astype('uint8')).convert('RGB')
    # --- the Sun in a partial eclipse
    R = 150; sun, r = _sun_disk(R, 4)
    A = _place(np.full((436, 651), 6.0), sun, r, 230, 218, 2.5, np.random.default_rng(1))
    A = _bite(A, 230, 218, 205, -20, R)                         # Moon coming in from the right
    rgb(A).save(f'{OUT}/sun.png')
    rot = np.array(Image.fromarray(sun).rotate(8, Image.BICUBIC))   # field turned a little
    B = _place(np.full((600, 600), 3.0), rot, r, 300, 300, 3.5, np.random.default_rng(2), blur=1.2)
    B = _bite(B, 300, 300, 150, -140, R)                         # later: the bite is top right
    B[:, :90] = 40; B[:, 510:] = 40                              # grey bars at the sides
    jpeg(rgb(B), 82).save(f'{OUT}/sun-other-moment.png'); manifest.append({'orig': 'sun.png', 'copy': 'sun-other-moment.png', 'G': None})
    img, G = make(rgb(A).convert('RGB'), S(0.92) @ T(-20, -10), (560, 380), (0, 0, 0))
    jpeg(img, 78).save(f'{OUT}/sun__real-crop.png'); manifest.append({'orig': 'sun.png', 'copy': 'sun__real-crop.png', 'G': G[:2].tolist()})
    # --- the full Moon on two nights
    R = 190; moon, r = _moon_map(R, 7)
    A = _place(np.full((500, 700), 5.0), moon, r, 350, 250, 3.0, np.random.default_rng(3))
    rgb(A).save(f'{OUT}/moon.png')
    m2 = np.array(Image.fromarray(np.clip(moon * 1.12 + 6, 0, 255).astype('uint8')).rotate(-12, Image.BICUBIC)).astype(float)
    B = _place(np.full((640, 640), 8.0), m2, r, 320, 320, 4.0, np.random.default_rng(4), blur=1.3)
    jpeg(rgb(B), 80).save(f'{OUT}/moon-other-night.png'); manifest.append({'orig': 'moon.png', 'copy': 'moon-other-night.png', 'G': None})
    img, G = make(rgb(A), S(0.8) @ T(-60, -30), (480, 350), (0, 0, 0))
    jpeg(img, 75).save(f'{OUT}/moon__real-crop.png'); manifest.append({'orig': 'moon.png', 'copy': 'moon__real-crop.png', 'G': G[:2].tolist()})
