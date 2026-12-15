#!/usr/bin/env python3
"""fetch_intro_sfx.py: the opening film's sound effects, cut from real recordings.

Every sound in the film above and under the water comes from a real field or hydrophone
recording made by a person with a microphone: no synthesizer, and nothing AI-generated.
Each source is public domain: CC0 on Freesound, or a US Government work (NOAA).
assets/audio/sfx/SOURCES.md credits each one.

    python3 tools/fetch_intro_sfx.py      # fetch the sources, cut the clips
    python3 tools/build_intro_sfx.py      # pack them into js/intro-sfx-data.js

For each clip in CLIPS this script:
  1. downloads its source recording once into tools/.sfx-cache/ (not committed);
  2. decodes it silently (macOS afconvert; nothing is played);
  3. cuts the moment the film needs, filters out rumble or hiss the moment doesn't need, and
     softens the cut edges; `gate` quietens the room between separate hits (bubbles, clicks)
     so each one can be played on its own;
  4. writes assets/audio/sfx/<name>.m4a (AAC; the game decodes it with decodeAudioData).
Needs NumPy and SciPy (pip3 install --user numpy scipy) and macOS (afconvert).
"""
import os
import subprocess
import sys
import tempfile
import urllib.request
import wave

import numpy as np
from scipy.signal import butter, sosfiltfilt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', '.sfx-cache')
OUT = os.path.join(ROOT, 'assets', 'audio', 'sfx')
SR = 44100
FS = 'https://cdn.freesound.org/previews/'

# The recordings (all public domain). page: where to read about it; by: who recorded it.
SOURCES = {
    'coral-waves':  dict(url=FS + '253/253607_1748804-hq.mp3', page='https://freesound.org/s/253607/', by='floating tree',
                         what='Waves washing across a beach of dead coral, Fitzroy Island, Great Barrier Reef', lic='CC0'),
    'gulls':        dict(url=FS + '510/510917_11157357-hq.mp3', page='https://freesound.org/s/510917/', by='Lydmakeren',
                         what='Seagulls calling (field recording)', lic='CC0'),
    'dolphins':     dict(url=FS + '161/161691_1661766-hq.mp3', page='https://freesound.org/s/161691/', by='felix.blume',
                         what='Dolphins calling underwater, Caribbean Sea, Mexico (hydrophone)', lic='CC0'),
    'hand-splash':  dict(url=FS + '637/637974_612689-hq.mp3', page='https://freesound.org/s/637974/', by='kyles',
                         what='Big hand splashes, spray and a wave', lic='CC0'),
    'body-dive':    dict(url=FS + '637/637823_612689-hq.mp3', page='https://freesound.org/s/637823/', by='kyles',
                         what='A body diving into a pool', lic='CC0'),
    'high-dive':    dict(url=FS + '529/529794_11519060-hq.mp3', page='https://freesound.org/s/529794/', by='bruno.auzet',
                         what='A dive from the 5 m board, outdoor pool, France', lic='CC0'),
    'pool-under':   dict(url=FS + '209/209459_1661766-hq.mp3', page='https://freesound.org/s/209459/', by='felix.blume',
                         what='Impacts and bubbles heard underwater in a swimming pool, Morocco', lic='CC0'),
    'wind-gust':    dict(url=FS + '381/381853_4277312-hq.mp3', page='https://freesound.org/s/381853/', by='sqeeeek',
                         what='A short gust of wind', lic='CC0'),
    'sea-under':    dict(url=FS + '815/815116_14042309-hq.mp3', page='https://freesound.org/s/815116/', by='L.Finck',
                         what='Underwater at the seashore at low tide, France (crackling sea life)', lic='CC0'),
    'humpback':     dict(url='https://www.pmel.noaa.gov/acoustics/whales/sounds/whalewav/akhumphi1x.wav',
                         page='https://www.pmel.noaa.gov/acoustics/whales/sounds/sounds_akhump.html', by='NOAA PMEL Acoustics Program',
                         what='Alaska humpback whale moans (hydrophone)', lic='Public domain (US Government work)'),
    'hydro-moves':  dict(url=FS + '484/484187_4838691-hq.mp3', page='https://freesound.org/s/484187/', by='Tim_Verberne',
                         what='Water moved past a hydrophone', lic='CC0'),
    'lobsters':     dict(url=FS + '567/567727_97550-hq.mp3', page='https://freesound.org/s/567727/', by='TRP',
                         what='Lobsters clicking, close up', lic='CC0'),
    'bottle-gulp':  dict(url=FS + '792/792933_71257-hq.mp3', page='https://freesound.org/s/792933/', by='qubodup',
                         what='Water gulping inside a flask as it turns', lic='CC0'),
    'bubble-rise':  dict(url=FS + '865/865358_15375955-hq.mp3', page='https://freesound.org/s/865358/', by='Valerie-Vivegnis',
                         what='Air bubbles released and rising underwater (hydrophone)', lic='CC0'),
    'straw-bubbles': dict(url=FS + '349/349885_2205380-hq.mp3', page='https://freesound.org/s/349885/', by='thaighaudio',
                          what='Single bubbles blown through a straw into water (hydrophone)', lic='CC0'),
}

# The clips the film plays (names as in tools/build_intro_sfx.py). cut: seconds in the source.
# hp / lp: filters (Hz). gate: quieten the room between hits. stereo: keep both channels.
# mix: several cuts laid together, each placed `at` seconds into the clip.
CLIPS = {
    'surf':        dict(src='coral-waves', cut=(14.3, 17.9), hp=60, lp=9000, stereo=True, fade=(0.08, 0.4)),
    'gulls':       dict(src='gulls', cut=(2.95, 6.25), hp=320, fade=(0.02, 0.25)),
    'dolphin':     dict(src='dolphins', cut=(8.88, 9.7), hp=950, fade=(0.03, 0.12)),
    'dolphin-far': dict(src='dolphins', cut=(12.06, 12.9), hp=950, fade=(0.03, 0.12)),
    'leap':        dict(src='hand-splash', cut=(7.98, 9.5), hp=90, fade=(0.004, 0.3)),
    'dive-in':     dict(src='body-dive', cut=(0.44, 2.6), hp=60, fade=(0.004, 0.5)),
    'wind':        dict(src='wind-gust', cut=(0.38, 1.8), hp=240, fade=(0.1, 0.3)),
    'plunge':      dict(mix=[dict(src='high-dive', cut=(0.04, 0.62), hp=60, fade=(0.004, 0.34)),
                             dict(src='pool-under', cut=(32.15, 34.2), hp=45, fade=(0.004, 0.6), at=0.0)]),
    'underwater':  dict(src='sea-under', cut=(5.0, 15.0), hp=35, fade=(0.02, 0.02)),
    'whale':       dict(src='humpback', cut=(25.2, 28.0), hp=160, lp=1400, fade=(0.3, 0.6)),
    'school':      dict(src='hydro-moves', cut=(2.95, 3.98), hp=70, fade=(0.03, 0.2)),
    'turtle':      dict(src='hydro-moves', cut=(9.0, 9.9), hp=70, fade=(0.03, 0.2)),
    'swim-by':     dict(src='hydro-moves', cut=(29.95, 31.0), hp=70, fade=(0.03, 0.2)),
    'crab':        dict(src='lobsters', cut=(4.0, 8.0), hp=520, gate=True, fade=(0.01, 0.05)),
    'puff':        dict(src='bottle-gulp', cut=(0.0, 0.2), hp=120, fade=(0.003, 0.05)),
    'deflate':     dict(src='bubble-rise', cut=(0.5, 2.0), hp=70, fade=(0.02, 0.2)),
    'bubble':      dict(src='straw-bubbles', cut=(9.85, 15.75), hp=130, gate=True, fade=(0.01, 0.05)),
}


def fetch(name):
    s = SOURCES[name]
    ext = os.path.splitext(s['url'])[1]
    path = os.path.join(CACHE, name + ext)
    if not os.path.exists(path) or os.path.getsize(path) == 0:
        os.makedirs(CACHE, exist_ok=True)
        print('  fetching %s' % s['url'])
        req = urllib.request.Request(s['url'], headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=600) as r, open(path + '.part', 'wb') as fh:
            fh.write(r.read())
        os.replace(path + '.part', path)
    return path


def decode(path, ch):
    """the recording as float samples [n, ch] at 44.1 kHz, decoded without playing it"""
    with tempfile.TemporaryDirectory() as tmp:
        out = os.path.join(tmp, 'x.wav')
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@%d' % SR, '-c', str(ch), path, out],
                       check=True, capture_output=True)
        with wave.open(out, 'rb') as w:
            raw = w.readframes(w.getnframes())
    return np.frombuffer(raw, dtype='<i2').astype(np.float64).reshape(-1, ch) / 32768.0


def gate(x, floor_pct=40, open_db=10, att=0.002, rel=0.06):
    """a soft downward expander: the room between hits drops away, the hits stay whole"""
    m = np.sqrt(np.mean(x ** 2, axis=1))
    win = int(SR * 0.004)
    env = np.sqrt(np.convolve(m ** 2, np.ones(win) / win, mode='same')) + 1e-9
    db = 20 * np.log10(env)
    floor = np.percentile(db, floor_pct)
    g = np.clip((db - floor) / open_db, 0, 1) ** 2          # 0 at the room's level, 1 a little above it
    # smooth: fast to open (look ahead a little so attacks stay crisp), slow to close
    a, r = np.exp(-1 / (SR * att)), np.exp(-1 / (SR * rel))
    out = np.empty_like(g)
    look = int(SR * 0.003)
    g = np.concatenate([g[look:], np.zeros(look)])
    v = 0.0
    for i, t in enumerate(g):
        v = t + (v - t) * (a if t > v else r)
        out[i] = v
    return x * out[:, None]


def cut(c):
    s = SOURCES[c['src']]
    ch = 2 if c.get('stereo') else 1
    x = decode(fetch(c['src']), ch)
    a, b = int(c['cut'][0] * SR), int(c['cut'][1] * SR)
    x = x[a:b].copy()
    if c.get('hp'):
        x = sosfiltfilt(butter(2, c['hp'], 'highpass', fs=SR, output='sos'), x, axis=0)
    if c.get('lp'):
        x = sosfiltfilt(butter(2, c['lp'], 'lowpass', fs=SR, output='sos'), x, axis=0)
    if c.get('gate'):
        x = gate(x)
    fi, fo = c.get('fade', (0.005, 0.05))
    n = len(x)
    ni, no = max(1, int(fi * SR)), max(1, int(fo * SR))
    x[:ni] *= (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, ni)))[:, None]
    x[n - no:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, no)))[:, None]
    return x, s


def write_m4a(x, path):
    peak = np.abs(x).max() + 1e-9
    x = x * (0.89 / peak)                                     # a healthy level for the encoder
    ch = x.shape[1]
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'x.wav')
        with wave.open(wav, 'wb') as w:
            w.setnchannels(ch); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
        subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', str(128000 if ch == 2 else 96000), wav, path],
                       check=True, capture_output=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    only = set(sys.argv[1:])
    for name, c in CLIPS.items():
        if only and name not in only:
            continue
        if 'mix' in c:
            parts = [(cut(p)[0], p.get('at', 0)) for p in c['mix']]
            n = max(int(at * SR) + len(x) for x, at in parts)
            x = np.zeros((n, 1))
            for p, at in parts:
                i = int(at * SR)
                x[i:i + len(p)] += p.mean(axis=1, keepdims=True) / (np.abs(p).max() + 1e-9)
            srcs = [p['src'] for p in c['mix']]
        else:
            x, _ = cut(c)
            srcs = [c['src']]
        for ext in ('.mp3', '.wav', '.m4a'):                 # one take per name
            old = os.path.join(OUT, name + ext)
            if os.path.exists(old):
                os.remove(old)
        path = os.path.join(OUT, name + '.m4a')
        write_m4a(x, path)
        print('  %-11s %5.2f s  %3d KB  from %s' % (name, len(x) / SR, os.path.getsize(path) // 1024, ', '.join(srcs)))
    print('now run: python3 tools/build_intro_sfx.py')


if __name__ == '__main__':
    sys.exit(main())
