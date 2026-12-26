"""Pack the redrawn stones for the app: night (light on black, 1024²) and day (tinted glass, 2048 × 1024: its
premultiplied colour on the left and its coverage as grey on the right, because WebP's own alpha either bands or weighs
three times as much), and
outlines.json: the body's reach in 256 directions from its centre (units: half the image). Every stone is centred on
its body and sized to the reach the layout was built for, so no screen moves when a stone's art changes.

usage: STONES_WORK=… python3 4-app.py <apps/web/src/stone/art>"""
import json
import os
import sys
from multiprocessing import Pool
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

W = Path(os.environ['STONES_WORK'])
OUT = Path(sys.argv[1])
N, BINS = 1024, 256
# the pack's names for feelings -> the app's
IDS = {'passion': 'longing', 'longing': 'missing', 'worry': 'anxiety'}
# mean reach of each single stone's body; painted mixes share one
REACH = {'calm': 0.7, 'hope': 0.7, 'joy': 0.74, 'longing': 0.7, 'intimacy': 0.71, 'missing': 0.7, 'sadness': 0.66,
         'hurt': 0.65, 'fear': 0.61, 'anxiety': 0.66, 'confusion': 0.68, 'anger': 0.66}
MIX_REACH, FAR = 0.71, 0.93


def pack(f):
    key = '-'.join(sorted(IDS.get(k, k) for k in f.stem.split('-')[1:]))
    m = (cv2.imread(str(W / 'mask' / f.name), 0) > 127).astype(np.uint8)
    ys, xs = np.nonzero(m)
    cx, cy = xs.mean(), ys.mean()
    a = np.arange(BINS) * 2 * np.pi / BINS
    step = np.arange(1, 900, 0.5)
    ray = cv2.remap(m, (cx + np.cos(a)[:, None] * step).astype(np.float32), (cy - np.sin(a)[:, None] * step).astype(np.float32),
                    cv2.INTER_NEAREST, borderValue=0)
    r = np.array([step[np.nonzero(v)[0][-1]] for v in ray])
    k = np.exp(-0.5 * (np.arange(-6, 7) / 1.6) ** 2)
    r = np.convolve(np.r_[r[-6:], r, r[:6]], k / k.sum(), 'valid')
    s = min(REACH.get(key, MIX_REACH) * N / 2 / r.mean(), FAR * N / 2 / r.max())
    A = np.float32([[s, 0, N / 2 - cx * s], [0, s, N / 2 - cy * s]])
    d = np.minimum(np.arange(N), np.arange(N)[::-1])
    fade = np.clip(np.minimum(d[None], d[:, None]) / 40, 0, 1)[..., None]

    def place(im):
        return np.clip(cv2.warpAffine(im, A, (N, N), flags=cv2.INTER_AREA if s < 0.7 else cv2.INTER_CUBIC), 0, 255)

    night = place(cv2.imread(str(f))[..., ::-1].astype(np.float32)) * fade
    Image.fromarray((night + 0.5).astype(np.uint8)).save(OUT / 'night' / f'{key}.webp', quality=86, method=6)
    day = cv2.imread(str(W / 'day' / f.name), -1)[..., [2, 1, 0, 3]].astype(np.float32)
    al = day[..., 3:] / 255
    pm = place(np.dstack([day[..., :3] * al, day[..., 3]]))
    pm *= fade
    both = np.hstack([pm[..., :3], np.repeat(pm[..., 3:], 3, 2)])
    Image.fromarray((np.clip(both, 0, 255) + 0.5).astype(np.uint8)).save(OUT / 'day' / f'{key}.webp', quality=84, method=6)
    r = r * s / (N / 2)
    return key, [round(float(x), 4) for x in r]


if __name__ == '__main__':
    for d in ('night', 'day'):
        (OUT / d).mkdir(parents=True, exist_ok=True)
    with Pool(4) as p:
        got = p.map(pack, sorted((W / 'fin').glob('*.png')))
    (OUT / 'outlines.json').write_text(json.dumps({k: {'center': [0, 0], 'outline': o} for k, o in sorted(got)}))
    for k, o in got:
        print(k, round(sum(o) / BINS, 3), max(o), min(o))
