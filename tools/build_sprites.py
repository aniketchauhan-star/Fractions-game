#!/usr/bin/env python3
"""build_sprites.py: turns the raw sprite sheets in art-source/ into game-ready art.

Each raw sheet is a grid of frames on some background (transparent, flat navy, a navy
gradient, a painted water scene, green or magenta screen, black or orange). This script:
  1. cuts the background away (the method depends on the sheet: see SHEETS below);
  2. finds the character in every cell and lines the frames up on one anchor point,
     so a sheet plays without jitter;
  3. writes one horizontal strip per sheet to assets/img/sprites/<name>.webp;
  4. writes js/sprite-data.js (frame size, count, where each strip sits on the fish rig).

Run it again whenever a sheet is regenerated (save it over its file in art-source/, same name):
    python3 tools/build_sprites.py
(or only some:  python3 tools/build_sprites.py talk rest swim)
Needs Pillow, NumPy and SciPy (pip3 install --user pillow numpy scipy).
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art-source')   # the original sheets, by folder (see art-source/README.md)
OUT = os.path.join(ROOT, 'assets', 'img', 'sprites')
DATA = os.path.join(ROOT, 'js', 'sprite-data.js')

FISH = dict(cell=(560, 500), ay=0.54, anchor='mass', size=330.0, by='area', fish=True)

# name: source file, grid, how the background comes off (matte), and how frames line up
SHEETS = {
    # the narrator's own body: at rest (blink, glances), talking (mouth shapes), swimming (a tail loop)
    'rest':      dict(FISH, file='fish/resting.png', grid=(4, 2), matte='alpha'),
    'talk':      dict(FISH, file='fish/talking.png', grid=(4, 2), matte='alpha'),
    'swim':      dict(FISH, file='fish/swimming.png', grid=(4, 2), matte='alpha', anchor='body', match='rest'),
    'explain':   dict(FISH, file='fish/explaining.png', grid=(4, 2), matte='alpha'),
    'happy':     dict(FISH, file='fish/happy.png', grid=(4, 2), matte='alpha'),
    'celebrate': dict(FISH, file='fish/celebrating.png', grid=(4, 2), matte='alpha'),
    'oops':      dict(FISH, file='fish/sad-then-encouraging.png', grid=(4, 2), matte='alpha'),
    'think':     dict(FISH, file='fish/thinking.png', grid=(4, 2), matte='navy'),
    'wow':       dict(FISH, file='fish/giggling.png', grid=(4, 2), matte='navy'),     # the file holds the Surprised sheet
    'sleepy':    dict(FISH, file='fish/sleepy.png', grid=(4, 2), matte='navy'),
    'dizzy':     dict(FISH, file='fish/dizzy.png', grid=(4, 2), matte='navy'),
    'shellOpen': dict(file='shell/shell-opening.png', grid=(4, 2), matte='navy', soft=True, cell=(420, 380), ay=None, anchor='ground', size=300.0, by='width'),
    'shellIdle': dict(file='shell/shell-idle.png', grid=(4, 2), matte='navy', soft=True, cell=(420, 380), ay=None, anchor='ground', size=300.0, by='width'),
    'glow':      dict(file='effects/glow-burst.png', grid=(4, 2), matte='black', cell=(440, 440), ay=0.5, anchor='light', size=None),
    'sparkle':   dict(file='effects/sparkle-burst.png', grid=(4, 2), matte='black', cell=(440, 440), ay=0.5, anchor='light', size=None),
    'crab':      dict(file='creatures/crab-cheerleader.png', grid=(4, 2), matte='alpha', cell=(420, 520), ay=None, below=70, anchor='ground', rowground=True, size=300.0, by='height'),
    'puffer':    dict(file='creatures/pufferfish.png', grid=(4, 2), matte='alpha', cell=(440, 400), ay=0.52, anchor='mass', size=230.0, by='area'),
    'chest':     dict(file='end-screen/treasure-chest.png', grid=(4, 2), matte='alpha', cell=(460, 430), ay=None, anchor='ground', size=380.0, by='width'),
    'guppy':     dict(file='creatures/guppy.png', grid=(4, 1), matte='outline', cell=(300, 210), ay=0.5, anchor='mass', size=150.0, by='area'),
    'school':    dict(file='creatures/school-of-fish.png', grid=(4, 1), matte='alpha', cell=(260, 170), ay=0.5, anchor='mass', size=110.0, by='area'),
    'turtle':    dict(file='creatures/sea-turtle.png', grid=(4, 2), matte='magenta', cell=(440, 300), ay=0.5, anchor='mass', size=240.0, by='area'),
}
PARTS = 'fish/expression-parts.png'
PANEL = 'shell/shell-panel.png'
CONFETTI = 'effects/ocean-confetti.png'
BADGE = 'end-screen/diver-badge.png'
INK = np.array([8, 14, 30], np.float32)       # the outline colour, for clean dark edges


def load(name):
    return np.array(Image.open(os.path.join(SRC, name)).convert('RGBA')).astype(np.float32)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save_webp(img, name, q=90):
    path = os.path.join(OUT, name)
    img.save(path, 'WEBP', quality=q, alpha_quality=100, method=6)
    return path


# ---------------------------------------------------------------- background removal
def matte_alpha(px):
    a = px[..., 3] / 255.0
    a[a < 0.03] = 0
    # drop specks left by an earlier cut-out (tiny islands away from everything)
    fg = a > 0.25
    lab, n = ndi.label(fg)
    if n:
        sizes = ndi.sum(fg, lab, range(1, n + 1))
        small = np.isin(lab, [k + 1 for k in range(n) if sizes[k] < 60])
        a[ndi.binary_dilation(small, iterations=2) & (a < 0.98)] = 0
        a[small] = 0
    return a


def matte_navy(px, soft_outside=False):
    """Navy backdrops: the bg is blue-green and fairly bright in G and B; the character's
    outline is near-black. Flood from the frame edges through bg-like pixels only, so an
    iris (also navy) inside the character is never reached. Very dark navy (the vignette in
    the corners) looks like the outline, so it only counts as bg far from any bright colour."""
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    s = smooth(g, 22, 36) * smooth(b - r, 28, 48) * smooth(70 - r, 0, 25)   # 1 = background
    bright = (r > 110) | (g > 140)
    far = ndi.distance_transform_edt(~bright) > 18
    dark_bg = (r < 45) & (b > r + 12) & far
    s = np.maximum(s, dark_bg.astype(np.float32))
    seed = s > 0.5
    lab, n = ndi.label(seed)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, edge[edge > 0])
    near = ndi.binary_dilation(bg, iterations=2)
    alpha = np.ones(r.shape, np.float32)
    alpha[near] = 1 - s[near]
    alpha[bg] = np.minimum(alpha[bg], 1 - s[bg])
    alpha[bg & (s > 0.8)] = 0
    fg = alpha > 0.5
    lab2, n2 = ndi.label(fg)
    sizes = ndi.sum(fg, lab2, range(1, n2 + 1)) if n2 else []
    # pockets of backdrop enclosed by small loose pieces (inside a bubble ring, between stars)
    for i in range(1, n2 + 1):
        if sizes[i - 1] > 0.02 * fg.size:
            continue
        filled = ndi.binary_fill_holes(lab2 == i)
        alpha[filled & ~(lab2 == i) & (s > 0.5)] = 0
    if soft_outside:
        # a glow spilling onto the backdrop: keep it as soft light, not an opaque muddy halo
        body = np.zeros_like(fg)
        for i in range(1, n2 + 1):
            if sizes[i - 1] > 0.004 * fg.size:
                body |= ndi.binary_fill_holes(ndi.binary_closing(lab2 == i, iterations=3))
        core = ndi.binary_erosion(body, iterations=5)
        outline = (r < 60) & (g < 60) & (b < 70)
        hard = core | ndi.binary_dilation(outline & body, iterations=1)
        glowy = ~hard & (alpha > 0)
        alpha[glowy] = np.minimum(alpha[glowy], smooth(np.maximum(r, g)[glowy], 60, 200))
    return alpha


def matte_outline(px):
    """A character drawn on a painted scene: keep only what its dark outline encloses."""
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    ink = (r < 70) & (g < 62) & (b < 110)
    ink = ndi.binary_closing(ink, iterations=1)
    outside = ~ink
    lab, n = ndi.label(outside)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    out = np.isin(lab, edge[edge > 0])
    inside = ~out
    # keep sizeable enclosed shapes only (not stray dark specks in the water)
    lab2, n2 = ndi.label(inside)
    if n2:
        sizes = ndi.sum(inside, lab2, range(1, n2 + 1))
        inside = np.isin(lab2, [k + 1 for k in range(n2) if sizes[k] > 400])
    a = ndi.gaussian_filter(inside.astype(np.float32), 0.8)
    a[inside] = 1
    a[a < 0.05] = 0
    return a


def matte_black(px):
    """Light on black: brightness becomes alpha and the colour is un-darkened."""
    m = px[..., :3].max(axis=2) / 255.0
    a = np.clip(m * 1.08, 0, 1) ** 1.1
    a[a < 0.02] = 0
    return a


def matte_key(px, key):
    """Green or magenta screen."""
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    if key == 'green':
        k = np.clip((g - np.maximum(r, b)) / 235.0, 0, 1)
    else:
        k = np.clip((np.minimum(r, b) - g) / 245.0, 0, 1)
    return 1 - smooth(k, 0.12, 0.92)


def unmix(px, alpha, bgc):
    """Take a known background colour out of the soft edge pixels."""
    out = px.copy()
    a = np.clip(alpha, 1e-3, 1)[..., None]
    rgb = (px[..., :3] - (1 - a) * np.array(bgc, np.float32)) / a
    soft = (alpha > 0) & (alpha < 0.98)
    out[..., :3][soft] = np.clip(rgb[soft], 0, 255)
    return out


def defringe(px, alpha):
    """Soft edge pixels next to the dark outline take the outline's colour, so no tint of the
    old background (a red or blue rim) shows around a character."""
    lum = px[..., :3].mean(axis=2)
    dark = (alpha > 0.9) & (lum < 70)
    near = ndi.binary_dilation(dark, iterations=3)
    soft = (alpha > 0) & (alpha < 0.92) & near
    px[..., :3][soft] = INK
    return px


def cut(px, spec):
    m = spec['matte']
    if m == 'alpha':
        alpha = matte_alpha(px)
    elif m == 'navy':
        alpha = matte_navy(px, soft_outside=spec.get('soft', False))
        px = unmix(px, alpha, np.median(px[:8, :, :3].reshape(-1, 3), axis=0))
    elif m == 'black':
        alpha = matte_black(px) * (px[..., 3] / 255.0)     # some 'light on black' sheets also carry an alpha
        a = np.clip(alpha, 1e-3, 1)[..., None]
        px[..., :3] = np.clip(px[..., :3] / a, 0, 255)
    elif m == 'outline':
        alpha = matte_outline(px)
    elif m == 'magenta':
        alpha = matte_key(px, 'magenta')
        px = unmix(px, alpha, (252, 1, 252))
    else:
        alpha = matte_key(px, 'green')
        px = unmix(px, alpha, (2, 250, 3))
    if m != 'black' and not spec.get('keepfringe'):
        px = defringe(px, alpha)
    px[..., 3] = np.clip(alpha, 0, 1) * 255
    px[px[..., 3] < 2] = 0
    return px


# ---------------------------------------------------------------- frames
def cells(img, cols, rows):
    H, W = img.shape[:2]
    for j in range(rows):
        for i in range(cols):
            x0, x1 = round(i * W / cols), round((i + 1) * W / cols)
            y0, y1 = round(j * H / rows), round((j + 1) * H / rows)
            yield img[y0:y1, x0:x1]


def trim_edge_specks(c):
    """Small pieces touching the cell border are bleed from the neighbouring frame: drop them."""
    a = c[..., 3]
    fg = a > 25
    lab, n = ndi.label(fg)
    if not n:
        return c
    sizes = ndi.sum(fg, lab, range(1, n + 1))
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    drop = [k for k in edge if sizes[k - 1] < 0.015 * fg.size]
    if drop:
        kill = ndi.binary_dilation(np.isin(lab, drop), iterations=2)
        c = c.copy()
        c[kill] = 0
    return c


def main_body(alpha):
    fg = alpha > 0.5
    fg = ndi.binary_closing(fg, iterations=2)
    lab, n = ndi.label(fg)
    if not n:
        return fg
    sizes = ndi.sum(fg, lab, range(1, n + 1))
    return lab == (1 + int(np.argmax(sizes)))


def place(cell, scale, src_pt, out_size, out_pt):
    """Resample a cell into an output frame so src_pt lands on out_pt at `scale`."""
    arr = cell.copy()
    arr[..., :3] *= arr[..., 3:4] / 255.0            # premultiplied, for clean edges
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    w, h = im.size
    im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    out = Image.new('RGBA', out_size, (0, 0, 0, 0))
    out.paste(im, (round(out_pt[0] - src_pt[0] * scale), round(out_pt[1] - src_pt[1] * scale)))
    o = np.array(out).astype(np.float32)
    a = o[..., 3:4] / 255.0
    o[..., :3] = np.where(a > 0, o[..., :3] / np.maximum(a, 1e-3), 0)
    return np.clip(o, 0, 255)


def fish_body(f):
    """The fish's orange body alone, without its coral fins (eyes and mouth filled in).
    Fins are red (G under ~0.45 R), the body orange (G ~0.5-0.65 R)."""
    rgb, a = f[..., :3], f[..., 3] > 128
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    orange = a & (r > 150) & (g > 0.47 * r) & (b < 0.6 * r)
    m = ndi.binary_fill_holes(ndi.binary_closing(orange, iterations=3))
    m = ndi.binary_opening(m, iterations=2)
    lab, n = ndi.label(m)
    if not n:
        return m
    sizes = ndi.sum(m, lab, range(1, n + 1))
    return lab == 1 + int(np.argmax(sizes))


def strip_frames(name):
    s = np.array(Image.open(os.path.join(OUT, name + '.webp')).convert('RGBA')).astype(np.float32)
    W = SHEETS[name]['cell'][0]
    return [s[:, i * W:(i + 1) * W] for i in range(s.shape[1] // W)]


def body_ref(name):
    """Where the body sits, and how big it is, in a built fish strip (median over its frames)."""
    pts = []
    for f in strip_frames(name):
        ys, xs = np.nonzero(fish_body(f))
        if len(xs):
            pts.append((xs.mean(), ys.mean(), np.sqrt(len(xs))))
    p = np.median(np.array(pts), axis=0)
    return {'pt': (float(p[0]), float(p[1])), 'size': float(p[2])}


def build_sheet(name, spec):
    img = cut(load(spec['file']), spec)
    cols, rows = spec['grid']
    frames, metrics = [], []
    for c in cells(img, cols, rows):
        if spec['anchor'] != 'light':
            c = trim_edge_specks(c)
        a = c[..., 3] / 255.0
        # 'body': a swim loop lines up on the body, so the tail sweeps while the body holds still
        body = fish_body(c) if spec['anchor'] == 'body' else main_body(a)
        ys, xs = np.nonzero(body)
        frames.append(c)
        if not len(xs):
            metrics.append(None)
            continue
        if spec['anchor'] == 'light':
            wsum = max(1e-6, a.sum())
            yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
            cx, cy = (xx * a).sum() / wsum, (yy * a).sum() / wsum
        elif spec['anchor'] == 'ground':
            cx, cy = xs.mean(), ys.max()
        else:
            cx, cy = xs.mean(), ys.mean()
        metrics.append({'cx': cx, 'cy': cy, 'area': float(len(xs)),
                        'w': float(xs.max() - xs.min()), 'h': float(ys.max() - ys.min())})
    ok = [m for m in metrics if m]
    if spec.get('rowground'):
        # one ground line per row of the sheet, so a frame drawn mid-hop keeps its hop
        for j in range(rows):
            row = [m for m in metrics[j * cols:(j + 1) * cols] if m]
            g = float(np.median([m['cy'] for m in row]))
            for m in row:
                m['cy'] = g
    W, H = spec['cell']
    anchor = (W / 2, H * spec['ay']) if spec.get('ay') is not None else (W / 2, H - spec.get('below', 22))
    if spec['anchor'] == 'body':
        # the body lands where (and as big as) the matched sheet's body is, so the two swap cleanly
        ref = body_ref(spec['match'])
        anchor = ref['pt']
        scale = ref['size'] / float(np.median([np.sqrt(m['area']) for m in ok]))
    elif not spec.get('size'):
        scale = 1.0
    elif spec['by'] == 'area':
        scale = spec['size'] / float(np.median([np.sqrt(m['area']) for m in ok]))
    elif spec['by'] == 'height':
        scale = spec['size'] / float(np.median([m['h'] for m in ok]))
    else:
        scale = spec['size'] / float(np.median([m['w'] for m in ok]))
    strip = Image.new('RGBA', (W * len(frames), H), (0, 0, 0, 0))
    for i, (c, m) in enumerate(zip(frames, metrics)):
        src = (m['cx'], m['cy']) if m else (c.shape[1] / 2, c.shape[0] / 2)
        f = place(c, scale, src, (W, H), anchor)
        strip.paste(Image.fromarray(f.astype(np.uint8)), (i * W, 0))
    path = save_webp(strip, name + '.webp')
    print('%-10s %2d frames  %dx%d  scale %.2f  -> %s (%d KB)' % (name, len(frames), W, H, scale, os.path.relpath(path, ROOT), os.path.getsize(path) // 1024))
    return {'src': 'assets/img/sprites/' + name + '.webp', 'n': len(frames), 'w': W, 'h': H,
            'ax': anchor[0], 'ay': anchor[1], 'size': spec['size'] if spec.get('fish') else None}


# ---------------------------------------------------------------- the rig, for registration
def rig_metrics():
    """Centre of mass and size of the layered fish as the game draws it (944 x 613 canvas)."""
    canvas = Image.new('RGBA', (944, 613), (0, 0, 0, 0))
    parts = {'tail': (106.64, 112.22, 258, 470), 'dorsal': (336.66, 27.9, 324, 250),
             'pelvic': (540.64, 484.22, 177, 109), 'body': (14.88, 14.88, 914, 583)}
    for n in ['tail', 'dorsal', 'pelvic', 'body']:
        x, y, w, h = parts[n]
        im = Image.open(os.path.join(ROOT, 'assets', 'img', 'fish-%s.png' % n)).convert('RGBA').resize((w, h))
        canvas.alpha_composite(im, (round(x), round(y)))
    a = np.array(canvas)[..., 3] / 255.0
    ys, xs = np.nonzero(main_body(a))
    return {'cx': float(xs.mean()), 'cy': float(ys.mean()), 'size': float(np.sqrt(len(xs)))}


# ---------------------------------------------------------------- the narrator's face, measured
def face_boxes(f):
    """Eye boxes (white, iris and dark rim) and the mouth's box, in strip-frame pixels."""
    sil = ndi.binary_fill_holes(f[..., 3] > 128)
    rgb = f[..., :3]
    lum = rgb.mean(axis=2)
    white = sil & (rgb.min(axis=2) > 200)
    lab, n = ndi.label(white)
    sizes = ndi.sum(white, lab, range(1, n + 1))
    eyes = []
    for k in list(np.argsort(sizes)[::-1][:2] + 1):
        m = ndi.binary_fill_holes(lab == k)
        ys, xs = np.nonzero(m)
        eyes.append({'m': m, 'box': [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]})
    eyes.sort(key=lambda e: e['box'][0])
    # the rim's thickness: grow the near eye while the new ring is mostly dark
    g, t, dark = eyes[0]['m'], 0, lum < 130
    for i in range(1, 16):
        g2 = ndi.binary_dilation(g)
        frac = dark[g2 & ~g].mean()
        g = g2
        if frac > 0.4:
            t = i
        elif t:
            break
    L, R = [[e['box'][0] - t, e['box'][1] - t, e['box'][2] + t, e['box'][3] + t] for e in eyes]
    # the mouth: the dark line just under the eyes (not the belly's outline, not the fins)
    H, eb = L[3] - L[1], max(L[3], R[3])
    inner = ndi.binary_erosion(sil, iterations=t + 2)
    yy, xx = np.mgrid[0:f.shape[0], 0:f.shape[1]]
    cand = inner & (lum < 90) & (yy > eb - 0.25 * H) & (yy < eb + 0.9 * H) & (xx > L[0]) & (xx < R[2] + 10)
    for x0, y0, x1, y1 in (L, R):
        cand[y0:y1 + 1, x0:x1 + 1] = False
    lab, n = ndi.label(cand)
    k = 1 + int(np.argmax(ndi.sum(cand, lab, range(1, n + 1))))
    ys, xs = np.nonzero(lab == k)
    return {'L': L, 'R': R, 'mouth': [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]}


def build_face(sheets, rig):
    """Where the narrator's eyes and mouth are, in the rig's 944 x 613 frame (the box every
    fish strip and sticker is registered to). Talking and resting frames share one face."""
    a, b = face_boxes(strip_frames('talk')[0]), face_boxes(strip_frames('rest')[0])
    s = sheets['talk']
    k = rig['size'] / s['size']
    to_rig = lambda box: [round(rig['cx'] + (box[0] - s['ax']) * k, 2), round(rig['cy'] + (box[1] - s['ay']) * k, 2),
                          round(rig['cx'] + (box[2] - s['ax']) * k, 2), round(rig['cy'] + (box[3] - s['ay']) * k, 2)]
    face = {}
    for key in ('L', 'R'):
        face[key] = to_rig([(p + q) / 2 for p, q in zip(a[key], b[key])])
    face['mouth'] = to_rig(a['mouth'])
    L, R, M = face['L'], face['R'], face['mouth']
    face['head'] = [round((L[0] + R[2]) / 2, 2), round((L[1] + M[3]) / 2, 2)]
    print('face       eyes L %s R %s, mouth %s (rig px)' % ([round(v) for v in L], [round(v) for v in R], [round(v) for v in M]))
    return face


# ---------------------------------------------------------------- expression parts
def build_parts(face=None):
    px = load(PARTS)
    H, W = px.shape[:2]
    out = np.zeros_like(px)
    items = []
    for j in range(4):
        for i in range(4):
            x0, x1 = round(i * W / 4), round((i + 1) * W / 4)
            y0, y1 = round(j * H / 4), round((j + 1) * H / 4)
            c = px[y0:y1, x0:x1].copy()
            patch = c[..., 3] > 200
            bgc = np.median(c[patch][:, :3], axis=0) if patch.any() else np.array([253, 145, 12], np.float32)
            d = np.sqrt(((c[..., :3] - bgc) ** 2).sum(axis=2))
            alpha = smooth(d, 30, 85) * (c[..., 3] / 255.0)
            c = unmix(c, alpha, bgc)
            c[..., 3] = alpha * 255
            fg = alpha > 0.5
            lab, n = ndi.label(fg)
            if n:
                sizes = ndi.sum(fg, lab, range(1, n + 1))
                keep = np.isin(lab, [k + 1 for k in range(n) if sizes[k] > 60])
                c[..., 3] *= ndi.binary_dilation(keep, iterations=3)
                lab, n = ndi.label(keep)
            comps = []
            for k in range(1, n + 1):
                ys, xs = np.nonzero(lab == k)
                comps.append({'cx': float(xs.mean() + x0), 'cy': float(ys.mean() + y0), 'n': len(xs),
                              'x0': int(xs.min() + x0), 'x1': int(xs.max() + x0), 'y0': int(ys.min() + y0), 'y1': int(ys.max() + y0)})
            out[y0:y1, x0:x1] = c
            items.append({'comps': sorted(comps, key=lambda q: -q['n'])})
    save_webp(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), 'face-parts.webp', 92)

    # registration. The narrator's eyes are part of its sprite, so a sticker eye has to cover one
    # whole: each round sticker eye (white, rim and all) is fitted over the matching sprite eye,
    # a touch larger. Eyes that are not a full round eye (closed arcs, lidded) cannot hide the
    # one under them: they are kept but marked cover: false, and the game does not use them.
    eye_names = ['happy', 'stars', 'hearts', 'teary', 'shocked', 'sleepy', 'spiral', 'determined']
    covers = {'stars', 'hearts', 'teary', 'shocked', 'spiral'}
    mouth_names = ['grin', 'oh', 'frown', 'wavy', 'yawn', 'laugh', 'smirk', 'tongue']
    face = face or {'L': [517, 235, 631, 358], 'R': [700, 233, 775, 347], 'mouth': [632, 365, 720, 400]}
    PAD, GROW = 6, 1.06
    eyes, scales = {}, []
    for k, nm in enumerate(eye_names):
        two = sorted(items[k]['comps'][:2], key=lambda q: q['cx'])
        if len(two) < 2:
            continue
        pair = {}
        for q, key in zip(two, ('L', 'R')):
            bx0, by0, bx1, by1 = face[key]
            cx, cy = (bx0 + bx1) / 2, (by0 + by1) / 2
            bw, bh = (bx1 - bx0) * GROW, (by1 - by0) * GROW
            cw, ch = q['x1'] - q['x0'] + 1, q['y1'] - q['y0'] + 1
            sx, sy = bw / cw, bh / ch
            scales.append((sx + sy) / 2)
            pair[key] = {'crop': [q['x0'] - PAD, q['y0'] - PAD, cw + 2 * PAD, ch + 2 * PAD],
                         'rig': [round(cx - bw / 2 - PAD * sx, 2), round(cy - bh / 2 - PAD * sy, 2),
                                 round((cw + 2 * PAD) * sx, 2), round((ch + 2 * PAD) * sy, 2)]}
        pair['cover'] = nm in covers
        eyes[nm] = pair
    ms = float(np.median(scales)) * 0.92
    mx, my = (face['mouth'][0] + face['mouth'][2]) / 2, face['mouth'][1]
    box = lambda it: (min(q['x0'] for q in it['comps']) - PAD, max(q['x1'] for q in it['comps']) + PAD,
                      min(q['y0'] for q in it['comps']) - PAD, max(q['y1'] for q in it['comps']) + PAD)
    mouths = {}
    for k, nm in enumerate(mouth_names):
        it = items[8 + k]
        if not it['comps']:
            continue
        x0, x1, y0, y1 = box(it)
        w, h = (x1 - x0) * ms, (y1 - y0) * ms
        mouths[nm] = {'crop': [x0, y0, x1 - x0, y1 - y0], 'rig': [round(mx - w / 2, 2), round(my - min(18, h * 0.12), 2), round(w, 2), round(h, 2)]}
    print('parts      eyes %d (%d cover), mouths %d, scale %.2f' % (len(eyes), sum(e['cover'] for e in eyes.values()), len(mouths), ms))
    return {'src': 'assets/img/sprites/face-parts.webp', 'W': W, 'H': H, 'eyes': eyes, 'mouths': mouths}


# ---------------------------------------------------------------- the panel (a nine-slice frame + its two ornaments)
def build_panel():
    px = load(PANEL)
    alpha = matte_key(px, 'green')
    px = unmix(px, alpha, (5, 245, 10))
    px[..., 3] = alpha * 255
    px[px[..., 3] < 2] = 0
    H, W = px.shape[:2]
    img = Image.fromarray(np.clip(px, 0, 255).astype(np.uint8))
    # the clean left 760 px, mirrored, make a frame with no ornaments
    L = img.crop((0, 0, 760, H))
    frame = Image.new('RGBA', (1520, H), (0, 0, 0, 0))
    frame.paste(L, (0, 0))
    frame.paste(L.transpose(Image.FLIP_LEFT_RIGHT), (760, 0))
    frame.save(os.path.join(OUT, 'panel-frame.png'), optimize=True)
    star_box, shell_box = (1860, 0, W, 270), (880, 440, 1290, H)
    img.crop(star_box).save(os.path.join(OUT, 'panel-star.png'), optimize=True)
    img.crop(shell_box).save(os.path.join(OUT, 'panel-shell.png'), optimize=True)
    print('panel      frame 1520x%d, star %s, shell %s' % (H, star_box, shell_box))
    return {'frame': [1520, H], 'star': list(star_box), 'shell': list(shell_box), 'H': H, 'W': W}


# ---------------------------------------------------------------- confetti pieces and the badge
def build_confetti():
    px = cut(load(CONFETTI), {'matte': 'alpha'})
    CELL, n = 200, 0
    atlas = Image.new('RGBA', (CELL * 12, CELL), (0, 0, 0, 0))
    for c in cells(px, 4, 3):
        a = c[..., 3] / 255.0
        ys, xs = np.nonzero(a > 0.3)
        if not len(xs):
            continue
        piece = c[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        s = 180.0 / max(piece.shape[:2])
        f = place(piece, s, (piece.shape[1] / 2, piece.shape[0] / 2), (CELL, CELL), (CELL / 2, CELL / 2))
        atlas.paste(Image.fromarray(f.astype(np.uint8)), (n * CELL, 0))
        n += 1
    save_webp(atlas, 'confetti.webp', 90)
    print('confetti   %d pieces' % n)
    return {'src': 'assets/img/sprites/confetti.webp', 'n': n, 'w': CELL, 'h': CELL}


def build_badge():
    px = cut(load(BADGE), {'matte': 'green'})
    a = px[..., 3] > 30
    ys, xs = np.nonzero(a)
    px = px[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    im = Image.fromarray(np.clip(px, 0, 255).astype(np.uint8))
    s = 520.0 / im.width
    im = im.resize((520, round(im.height * s)), Image.LANCZOS)
    save_webp(im, 'badge.webp', 92)
    print('badge      %dx%d' % im.size)
    return {'src': 'assets/img/sprites/badge.webp', 'w': im.width, 'h': im.height}


def main():
    only = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    old = {}
    if only and os.path.exists(DATA):
        txt = open(DATA).read()
        old = json.loads(txt[txt.index('=') + 1:txt.rstrip().rindex(';')])
    data = {'sheets': dict(old.get('sheets', {}))}
    for k in ('face', 'parts', 'panel', 'confetti', 'badge'):
        if k in old:
            data[k] = old[k]
    for name, spec in SHEETS.items():
        if only and name not in only:
            continue
        if not os.path.exists(os.path.join(SRC, spec['file'])):
            print('missing', spec['file'], '(skipped)')
            continue
        data['sheets'][name] = build_sheet(name, spec)
    data['rig'] = rig_metrics()
    refit = False
    if 'talk' in data['sheets'] and 'rest' in data['sheets'] and (not only or only & {'talk', 'rest', 'face'}):
        data['face'] = build_face(data['sheets'], data['rig'])
        refit = True                     # the sticker eyes are fitted to the face: redo them too
    extras = [('parts', PARTS, lambda: build_parts(data.get('face'))), ('panel', PANEL, build_panel),
              ('confetti', CONFETTI, build_confetti), ('badge', BADGE, build_badge)]
    for key, fn, build in extras:
        if only and key not in only and not (key == 'parts' and refit):
            continue
        if os.path.exists(os.path.join(SRC, fn)):
            data[key] = build()
    with open(DATA, 'w') as f:
        f.write('/* sprite-data.js: written by tools/build_sprites.py. Do not edit by hand. */\n')
        f.write('window.SPRITE_DATA = ' + json.dumps(data, indent=1) + ';\n')
    print('wrote', os.path.relpath(DATA, ROOT))


if __name__ == '__main__':
    sys.exit(main())
