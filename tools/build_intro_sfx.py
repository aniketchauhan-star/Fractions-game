#!/usr/bin/env python3
"""build_intro_sfx.py: packs the opening film's recorded sound effects into the game.

Put one take per sound in assets/audio/sfx/<name>.mp3 (or .wav / .m4a), named as in CLIPS
below (tools/fetch_intro_sfx.py makes them from real recordings), then run:
    python3 tools/build_intro_sfx.py

For each clip this script:
  1. decodes it silently (macOS afconvert to a temporary WAV; nothing is played);
  2. finds where the sound really starts and ends (so it lands on its frame, not after
     any silence in front) and the onsets of its separate hits (the crab's clicks and
     the single bubbles are cut from these);
  3. measures its loudness and works out a gain that brings every clip to the same level,
     so the mix is set in js/intro-audio.js and not by how loud a take came out;
  4. writes js/intro-sfx-data.js with the original file bytes in base64, so the game still
     plays them when index.html is opened straight from disk (file:// cannot fetch()).

js/intro-audio.js plays a clip wherever one is present and falls back to its synthesized
sound wherever one is not, so clips can be added one at a time.
Needs NumPy (pip3 install --user numpy) and macOS (afconvert).
"""
import base64
import json
import os
import subprocess
import sys
import tempfile

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'audio', 'sfx')
DATA = os.path.join(ROOT, 'js', 'intro-sfx-data.js')

# name: what it is, when it plays in the film (seconds), and whether it loops.
# tools/fetch_intro_sfx.py cuts each of these from a real recording (see assets/audio/sfx/SOURCES.md).
CLIPS = {
    'surf':        dict(at='0.0',       what='waves washing onto the island\'s coral beach'),
    'gulls':       dict(at='0.3',       what='gulls crossing the sky'),
    'leap':        dict(at='0.82, 1.14', what='a dolphin bursting out of the sea'),
    'dolphin':     dict(at='1.24',      what='the near dolphin calling at the top of its leap'),
    'dolphin-far': dict(at='1.53',      what='the far dolphin calling at the top of its leap'),
    'dive-in':     dict(at='1.95, 2.2',  what='a dolphin diving back in'),
    'wind':        dict(at='2.3',       what='the air rushing past as the camera dives'),
    'plunge':      dict(at='2.97',      what='the camera plunging through the surface'),
    'underwater':  dict(at='2.97 on',   what='the sea itself, under everything', loop=True),
    'whale':       dict(at='4.0',       what='a whale far off'),
    'school':      dict(at='4.35',      what='the school of fish swirling past'),
    'turtle':      dict(at='4.65, 5.2, 5.75', what='the turtle\'s flipper strokes, a jellyfish\'s push'),
    'crab':        dict(at='6.0-7.6',   what='crab claws clicking (cut into single clicks)'),
    'bubble':      dict(at='3.7-9.6',   what='single bubbles: jellyfish, octopus, the puffer, the fish (cut into single bubbles)'),
    'puff':        dict(at='6.82',      what='the pufferfish gulping water as it puffs up'),
    'deflate':     dict(at='7.5',       what='the pufferfish deflating'),
    'swim-by':     dict(at='4.58-9.15', what='the clownfish darting, the narrator fish zooming in, then swimming up'),
}
MIME = {'.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4'}
SR = 44100
WIN = int(SR * 0.005)            # 5 ms envelope windows
TARGET_DB = -20.0                # loudness every clip is brought to (RMS of its active part)
PEAK_MAX = 0.89                  # ... unless that would push its peak past this


def read_wav16(path):
    """16-bit PCM samples of a WAV file, as [n, channels]. Reads the 'extensible' header that
    afconvert writes for .m4a input too (Python's wave module refuses that one)."""
    with open(path, 'rb') as fh:
        b = fh.read()
    i, ch, data = 12, 1, None
    while i + 8 <= len(b):
        cid, size = b[i:i + 4], int.from_bytes(b[i + 4:i + 8], 'little')
        if cid == b'fmt ':
            ch = int.from_bytes(b[i + 10:i + 12], 'little')
        elif cid == b'data':
            data = b[i + 8:i + 8 + size]
        i += 8 + size + (size & 1)
    return np.frombuffer(data, dtype='<i2').reshape(-1, ch)


def decode(path):
    """the clip as mono float samples at 44.1 kHz, decoded without playing it"""
    with tempfile.TemporaryDirectory() as tmp:
        out = os.path.join(tmp, 'clip.wav')
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@%d' % SR, '-c', '1', path, out],
                       check=True, capture_output=True)
        x = read_wav16(out)
    return x[:, 0].astype(np.float32) / 32768.0


def analyse(x):
    n = len(x) // WIN
    if n < 2:
        raise ValueError('clip is too short')
    env = np.sqrt(np.mean(x[:n * WIN].reshape(n, WIN) ** 2, axis=1)) + 1e-9
    db = 20 * np.log10(env)
    top = db.max()
    on = np.nonzero(db > top - 30)[0]
    tail = np.nonzero(db > top - 50)[0]
    start = max(0, on[0] - 2) * WIN / SR                  # 10 ms before it rises
    end = min(n, tail[-1] + 4) * WIN / SR                 # 20 ms after it has died away
    active = env[db > top - 40]
    rms_db = 20 * np.log10(np.sqrt(np.mean(active ** 2)))
    peak = float(np.abs(x).max()) + 1e-9
    gain = min(10 ** ((TARGET_DB - rms_db) / 20), PEAK_MAX / peak)
    # separate hits: envelope peaks well above their surroundings, at least 70 ms apart
    hits = []
    floor = np.percentile(db, 30)
    thr = max(top - 18, floor + 12)
    i, gap = 1, int(0.07 * SR / WIN)
    while i < n - 1:
        if db[i] > thr and db[i] >= db[i - 1] and db[i] >= db[i + 1]:
            j = i
            while j > 0 and db[j - 1] < db[j] and db[j] > db[i] - 20:   # back to its foot
                j -= 1
            hits.append(round(j * WIN / SR, 4))
            i += gap
        else:
            i += 1
    return dict(start=round(start, 4), end=round(end, 4), gain=round(float(gain), 4),
                peak=round(peak, 4), rms_db=round(float(rms_db), 2), hits=hits[:24])


def main():
    if not os.path.isdir(SRC):
        os.makedirs(SRC)
    files = {}
    for f in sorted(os.listdir(SRC)):
        name, ext = os.path.splitext(f)
        if ext.lower() in MIME:
            if name not in CLIPS:
                print('  skip %s (not a clip the film uses; names: %s)' % (f, ', '.join(CLIPS)))
                continue
            files[name] = (os.path.join(SRC, f), MIME[ext.lower()])
    out = {}
    for name in CLIPS:
        if name not in files:
            print('  %-10s missing: the film keeps its synthesized sound' % name)
            continue
        path, mime = files[name]
        try:
            a = analyse(decode(path))
        except Exception as e:                    # noqa: BLE001 (report and keep going)
            print('  %-10s FAILED (%s): the film keeps its synthesized sound' % (name, e))
            continue
        with open(path, 'rb') as fh:
            b64 = base64.b64encode(fh.read()).decode('ascii')
        out[name] = dict(type=mime, start=a['start'], end=a['end'], gain=a['gain'],
                         loop=bool(CLIPS[name].get('loop')), hits=a['hits'], b64=b64)
        print('  %-10s %5.2f–%5.2f s  %6.1f dB rms  peak %.2f  gain %.2f  %d hits  %d KB'
              % (name, a['start'], a['end'], a['rms_db'], a['peak'], a['gain'], len(a['hits']),
                 len(b64) * 3 // 4 // 1024))
    with open(DATA, 'w') as fh:
        fh.write('/* intro-sfx-data.js: written by tools/build_intro_sfx.py. Do not edit by hand.\n'
                 '   The opening film\'s recorded sound effects (see CLIPS in that script). */\n')
        fh.write('window.INTRO_SFX = ')
        json.dump(out, fh, indent=1)
        fh.write(';\n')
    print('wrote %s: %d of %d clips' % (os.path.relpath(DATA, ROOT), len(out), len(CLIPS)))


if __name__ == '__main__':
    sys.exit(main())
