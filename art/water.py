"""Makes the seamless water texture: python art/water.py"""
import os
import numpy as np
from PIL import Image
N = 512; rng = np.random.default_rng(4); y, x = np.mgrid[0:N, 0:N] / N
def cells(n, seed):
    r = np.random.default_rng(seed); P = (np.stack(np.meshgrid(range(n), range(n)), -1).reshape(-1, 2) + r.random((n * n, 2)) * .9) / n
    a = np.full((N, N), 9.); b = a.copy()
    for px, py in P:
        dx, dy = np.abs(x + wx - px) % 1, np.abs(y + wy - py) % 1; d = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy) * 1.35) * n
        b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return b - a
s = lambda fx, fy, p: np.sin(2 * np.pi * (fx * x + fy * y) + p)
wx = .012 * (s(1, 2, 0) + s(3, -1, 1) * .6 + s(2, 4, 4) * .4); wy = .012 * (s(2, 1, 2) + s(-1, 3, 5) * .6 + s(5, 2, 3) * .4)
web = np.exp(-cells(6, 1) * 11) * .6 + np.exp(-cells(9, 2) * 10) * .4
swell = (s(1, 1, 1) + s(2, -1, 3) + s(-1, 2, 0)) / 6
c0, c1 = np.array([24, 112, 140]), np.array([92, 190, 200]); t = np.clip(.26 + .3 * swell + .42 * web, 0, 1)[..., None]
Image.fromarray((c0 + (c1 - c0) * t).astype('uint8')).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tiles', 'water.webp'), quality=72, method=6)
