"""
Renders the terrain tiles as little 3D dioramas with Blender (Cycles), as transparent sprites.

  pip install bpy pillow numpy
  python art/render_tiles.py [name ...]        # no names: everything
  python art/render_tiles.py --draft forest    # quick look

Units: 1 = the tile's center-to-corner radius (50 board units in src/). The camera is orthographic and
leans back, and each picture is then stretched vertically by 1/cos(lean). That leaves the ground plane
true to scale, so tiles still line up on the flat hex grid, while anything tall stands up by LEAN * height.
Everything is original geometry generated here; there are no outside assets.
"""
import math, os, sys
import bpy, numpy as np
from PIL import Image

LEAN = 0.62                 # how far one unit of height rises in the picture
SW, UP, DOWN = 2.0, 1.75, 1.25  # sprite size in units: width, above the tile's center, below it
PX = 180                    # pixels per unit in the finished sprite
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tiles')
TH = math.atan(LEAN)
R = 0.985                   # hex radius of a tile: leaves a hairline groove between neighbors
THICK = 0.17

# ------------------------------------------------------------------ helpers
def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
C = srgb
mix = lambda a, b, t: a + (b - a) * t
def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

class Noise:
    def __init__(s, seed): s.t = np.random.default_rng(seed).random((64, 64))
    def v(s, x, y):
        xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); u, w = x - xi, y - yi
        u, w = u * u * (3 - 2 * u), w * w * (3 - 2 * w); t = s.t
        g = lambda a, b: t[(xi + a) % 64, (yi + b) % 64]
        return mix(mix(g(0, 0), g(1, 0), u), mix(g(0, 1), g(1, 1), u), w)
    def fbm(s, x, y, o=4):
        x, y = np.asarray(x, float), np.asarray(y, float); r, a, n = 0, .5, 0
        for _ in range(o): r = r + a * s.v(x, y); n += a; x, y, a = x * 2.03 + 7.1, y * 2.03 + 3.7, a / 2
        return r / n
    def ridge(s, x, y, o=5):
        x, y = np.asarray(x, float), np.asarray(y, float); r, a, n = 0, .5, 0
        for _ in range(o): r = r + a * (1 - np.abs(2 * s.v(x, y) - 1)) ** 2; n += a; x, y, a = x * 2.1 + 5.3, y * 2.1 + 1.9, a / 2
        return r / n

def edge_dist(x, y, flat=False):
    """distance inside the hex outline (positive inside)"""
    if flat: x, y = y, x
    ap = R * math.sqrt(3) / 2
    return ap - np.maximum.reduce([np.abs(x), np.abs(x * .5 + y * math.sqrt(3) / 2), np.abs(x * .5 - y * math.sqrt(3) / 2)])

def ico(sub):
    p = (1 + 5 ** .5) / 2
    v = [(-1, p, 0), (1, p, 0), (-1, -p, 0), (1, -p, 0), (0, -1, p), (0, 1, p), (0, -1, -p), (0, 1, -p), (p, 0, -1), (p, 0, 1), (-p, 0, -1), (-p, 0, 1)]
    fs = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    v = [np.array(q) / np.linalg.norm(q) for q in v]
    for _ in range(sub):
        c, nf = {}, []
        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in c: q = v[a] + v[b]; v.append(q / np.linalg.norm(q)); c[k] = len(v) - 1
            return c[k]
        for a, b, d in fs: x, y, z = m(a, b), m(b, d), m(d, a); nf += [(a, x, z), (b, y, x), (d, z, y), (x, y, z)]
        fs = nf
    return np.array(v), fs
ICO = [ico(i) for i in range(4)]

class Tile:
    """Collects geometry per material, with a color on every vertex."""
    def __init__(s, seed, flat=False):
        s.g = {}; s.rng = np.random.default_rng(seed); s.n = Noise(seed + 1); s.flat = flat; s.h = lambda x, y: 0 * x
    def add(s, v, faces, col, mat='matte', shade=True):
        v = np.asarray(v, float); col = np.broadcast_to(np.asarray(col, float), v.shape)
        G = s.g.setdefault((mat, shade), [[], [], [], 0])
        G[0].append(v); G[1] += [tuple(i + G[3] for i in q) for q in faces]; G[2].append(col); G[3] += len(v)
    def z(s, x, y): return float(s.h(np.array([x]), np.array([y]))[0])
    def edge(s, x, y): return float(edge_dist(np.array([x]), np.array([y]), s.flat)[0])
    def u(s, a, b): return float(s.rng.uniform(a, b))
    def tint(s, c, k=.12): return np.clip(np.asarray(c) * (1 + s.rng.uniform(-k, k)), 0, 1)

    # -- primitives
    def cone(s, p, r, h, col, r2=0., seg=9, jit=0., mat='matte', shade=False, tip=None, lean=(0, 0)):
        a = np.arange(seg) / seg * 2 * np.pi + s.u(0, 6)
        k = 1 + s.rng.uniform(-jit, jit, seg)
        b = np.c_[np.cos(a) * r * k, np.sin(a) * r * k, s.rng.uniform(-jit, jit, seg) * r * .5]
        t = np.c_[np.cos(a) * r2 + lean[0], np.sin(a) * r2 + lean[1], np.full(seg, h)]
        v = np.r_[b, t, [[0, 0, 0]], [[lean[0], lean[1], h]]] + np.asarray(p)
        n = seg; f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n + 1) for i in range(n)] + [((i + 1) % n, i, 2 * n) for i in range(n)]
        c0, c1 = np.asarray(col), np.asarray(col if tip is None else tip)
        s.add(v, f, np.r_[np.tile(c0, (n, 1)), np.tile(c1, (n, 1)), [c0], [c1]], mat, shade)
    def ball(s, p, r, col, sub=2, jit=0., mat='matte', shade=True, top=None):
        v, f = ICO[sub]; r = np.broadcast_to(np.asarray(r, float), 3)
        q = v * (1 + s.rng.uniform(-jit, jit, (len(v), 1))) * r + np.asarray(p)
        c = np.asarray(col) if top is None else mix(np.asarray(col), np.asarray(top), smooth(-.4, .9, v[:, 2:3]))
        s.add(q, f, c, mat, shade)
    def box(s, p, d, col, rot=0., mat='matte', tilt=0.):
        v = np.array([(x, y, z) for x in (-.5, .5) for y in (-.5, .5) for z in (0, 1)]) * np.asarray(d)
        ct, st = math.cos(tilt), math.sin(tilt); v = np.c_[v[:, 0] * ct + v[:, 2] * st, v[:, 1], -v[:, 0] * st + v[:, 2] * ct]
        c, q = math.cos(rot), math.sin(rot); v = np.c_[v[:, 0] * c - v[:, 1] * q, v[:, 0] * q + v[:, 1] * c, v[:, 2]] + np.asarray(p)
        s.add(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], col, mat, False)

    # -- the ground
    def ground(s, h, color, side='#7a5230', n=110, mat='matte', rim=.1):
        """height field h(x,y) with colors color(x,y,z,slope), eased to a rounded edge, on a thick base"""
        def H(x, y):
            e = edge_dist(x, y, s.flat); return h(x, y) * smooth(0, rim, e) - .035 * (1 - smooth(0, .045, e)) ** 2
        s.h = H
        rs = np.linspace(0, 1, n) ** .9; m = 6 * 40
        ang = np.arange(m) / m * 2 * np.pi
        ux, uy = np.cos(ang), np.sin(ang)
        # reach of the outline in each direction
        lo, hi = np.zeros(m), np.full(m, 1.2)
        for _ in range(40):
            mid = (lo + hi) / 2; ins = edge_dist(ux * mid, uy * mid, s.flat) > 0; lo, hi = np.where(ins, mid, lo), np.where(ins, hi, mid)
        X = np.outer(rs, ux * lo); Y = np.outer(rs, uy * lo); Z = H(X, Y)
        d = 1e-2; sl = np.hypot(h(X + d, Y) - h(X - d, Y), h(X, Y + d) - h(X, Y - d)) / (2 * d) * smooth(0, rim, edge_dist(X, Y, s.flat))
        col = np.stack(color(X, Y, Z, sl), -1) if isinstance(color(X, Y, Z, sl), tuple) else color(X, Y, Z, sl)
        idx = np.arange(n * m).reshape(n, m)
        a, b = idx[:-1], np.roll(idx[:-1], -1, 1); c, e = np.roll(idx[1:], -1, 1), idx[1:]
        s.add(np.stack([X, Y, Z], -1).reshape(-1, 3), np.stack([a, e, c, b], -1).reshape(-1, 4).tolist(), col.reshape(-1, 3), mat)
        x, y = X[-1], Y[-1]; lv = [(Z[-1], 1.0), (Z[-1] * 0 - .06, 1.0), (Z[-1] * 0 - THICK, .985)]
        v = np.concatenate([np.c_[x * k, y * k, z] for z, k in lv]); sc = C(side)
        cc = np.concatenate([np.tile(sc * q, (m, 1)) for q in (1.15, 1., .6)])
        f = [(j * m + i, (j + 1) * m + i, (j + 1) * m + (i + 1) % m, j * m + (i + 1) % m) for j in range(2) for i in range(m)]
        s.add(v, f, cc)

    def scatter(s, n, gap, rmin=.0, inset=.09, tries=40, ok=None):
        """points in the hex, at least `gap` apart, outside radius rmin (where the number sits); back to front"""
        P = []
        for _ in range(n * tries):
            x, y = s.rng.uniform(-1, 1, 2)
            if s.edge(x, y) < inset or math.hypot(x, y) < rmin or (ok and not ok(x, y)): continue
            if any((x - a) ** 2 + (y - b) ** 2 < gap * gap for a, b in P): continue
            P.append((x, y))
            if len(P) >= n: break
        return sorted(P, key=lambda q: -q[1])

    # -- things that live on tiles
    def pine(s, x, y, h, col=None):
        z = s.z(x, y) - .01; g = s.tint(C(col or s.rng.choice(['#1f6b3a', '#2a7d3f', '#17573a', '#3a8a3e'])), .15)
        s.cone((x, y, z), h * .06, h * .3, C('#5b3a20'), h * .05, 6)
        L = (s.u(-.02, .02), s.u(-.02, .02))
        for k, (r, a, b) in enumerate([(.36, .13, .5), (.285, .36, .68), (.205, .56, .85), (.125, .74, 1.05)]):
            s.cone((x + L[0] * a, y + L[1] * a, z + h * a), h * r, h * (b - a), g * (.42 + k * .06), seg=12, jit=.09, tip=np.clip(g * (1.75 + k * .2) + [.03, .04, .0], 0, 1))
    def tree(s, x, y, h, col='#5c9b35'):
        z = s.z(x, y) - .01; g = s.tint(C(col), .15)
        s.cone((x, y, z), h * .08, h * .5, C('#6b4526'), h * .05, 6)
        for dx, dy, dz, r in [(0, 0, .66, .3), (-.17, -.06, .54, .22), (.18, -.03, .55, .21), (.03, -.15, .52, .2), (-.02, .08, .84, .19)]:
            s.ball((x + dx * h, y + dy * h, z + dz * h), h * r, g * .62, 2, .09, shade=False, top=np.clip(g * 1.35, 0, 1))
    def bush(s, x, y, r, col='#5f8f3a'):
        z = s.z(x, y); g = s.tint(C(col), .18)
        for _ in range(3): s.ball((x + s.u(-r, r) * .6, y + s.u(-r, r) * .5, z + r * .4), r * s.u(.6, .9), g * .65, 1, .12, shade=False, top=g * 1.3)
    def rock(s, x, y, r, col='#9a9da3', mat='matte'):
        g = s.tint(C(col), .12); s.ball((x, y, s.z(x, y) + r * .25), (r, r * .85, r * .75), g * .7, 1, .22, mat, False, top=np.clip(g * 1.15, 0, 1))
    def tufts(s, n, cols, h=(.03, .06), rmin=0., ok=None):
        k = 0
        while k < n:
            x, y = s.rng.uniform(-1, 1, 2)
            if s.edge(x, y) < .03 or math.hypot(x, y) < rmin or (ok and not ok(x, y)): k += .2; continue
            k += 1; z = s.z(x, y); c = s.tint(C(s.rng.choice(cols)), .15)
            for _ in range(3): s.cone((x + s.u(-.012, .012), y + s.u(-.012, .012), z - .004), .006, s.u(*h), c * .75, 0, 3, tip=np.clip(c * 1.35, 0, 1), lean=(s.u(-.02, .02), s.u(-.02, .02)))
    def sheep(s, x, y, k=1., face=None):
        z = s.z(x, y); a = s.u(0, 6.28) if face is None else face; dx, dy = math.cos(a), math.sin(a); W = s.tint(C('#f6f1e6'), .04)
        at = lambda f, l: (x + (dx * f - dy * l) * k, y + (dy * f + dx * l) * k)
        for f in (-.055, .055):
            for l in (-.032, .032): s.cone((*at(f, l), z - .01), .012 * k, .07 * k, C('#2d2723'), .012 * k, 5)
        s.ball((x, y, z + .1 * k), (.1 * k if abs(dx) > .7 else .08 * k, .1 * k if abs(dy) > .7 else .08 * k, .07 * k), W * .85, 2, .06, top=W)
        for _ in range(16):
            f, l = s.u(-.075, .075), s.u(-.045, .045); s.ball((*at(f, l), z + s.u(.1, .15) * k), .04 * k, W * .9, 1, .05, top=W)
        hx, hy = at(.12, 0); s.ball((hx, hy, z + .125 * k), .034 * k, C('#2d2723'), 2); s.ball((*at(.145, 0), z + .11 * k), .024 * k, C('#3b332d'), 2)
        s.ball((*at(.1, 0), z + .155 * k), .032 * k, W, 1, .06)
        for l in (-.036, .036): s.ball((*at(.112, l), z + .135 * k), (.018 * k, .018 * k, .009 * k), C('#2d2723'), 1)
    def fence(s, pts, col='#a8743f'):
        for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
            L = math.hypot(x1 - x0, y1 - y0); a = math.atan2(y1 - y0, x1 - x0); z0, z1 = s.z(x0, y0), s.z(x1, y1); t = math.atan2(z1 - z0, L)
            for h in (.04, .075): s.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 + h), (L * 1.04, .012, .014), s.tint(C(col)), a, tilt=-t)
        for x, y in pts: s.box((x, y, s.z(x, y) - .02), (.022, .022, .125), s.tint(C('#8a5a2f')), s.u(0, 1))

# ------------------------------------------------------------------ terrains
def grass(t, base='#5da035', lit='#8ec44b', dark='#3f7f2c', amp=.09):
    n = t.n; h = lambda x, y: amp * (n.fbm(x * 1.5 + 9, y * 1.5 + 9, 3) - .35)
    def col(x, y, z, sl):
        a = n.fbm(x * 3 + 3, y * 3, 4)[..., None]; b = n.fbm(x * 14, y * 14 + 5, 2)[..., None]
        return mix(mix(C(dark), C(base), smooth(.25, .5, a)), C(lit), smooth(.45, .75, a)) * (.85 + .3 * b)
    t.ground(h, col)

def forest(t, v):
    grass(t, '#3b6f2c', '#5c8f39', '#2a5426', .07)
    for x, y in t.scatter(85, .125, .30, .075):
        near = smooth(-.75, .5, y); k = t.rng.random()
        if k < (.12, .26, .06)[v % 3]: t.tree(x, y, t.u(.27, .36), t.rng.choice(['#5a9a33', '#7cab34', '#4a8c38', '#c08a2c' if v % 3 == 1 else '#6aa338']))
        else: t.pine(x, y, t.u(.3, .44) + .1 * near)
    for x, y in t.scatter(14, .1, .28, .05): t.bush(x, y, .04, '#4d8433')
    for x, y in t.scatter(4, .3, .3): t.rock(x, y, .045)
    t.tufts(160, ['#5c9337', '#7bab45'])

def pasture(t, v):
    grass(t, '#6fa540', '#a4c95c', '#4f8a38', .16)
    s = [1, -1, 1][v % 3]
    pts = [(s * (-.8 + i * .145), -.42 - .1 * math.sin(i * .5 + v) + (-.05 if i > 6 else 0)) for i in range(12)]
    t.fence([p for p in pts if t.edge(*p) > .05])
    P = [[(-.52, .2), (.5, .42), (.56, -.12), (-.12, .66), (-.3, -.62), (.2, -.66)], [(-.5, .38), (.12, .62), (.56, .1), (-.56, -.12), (.32, -.62)], [(-.1, .68), (.46, .34), (-.56, .16), (-.36, -.6), (.12, -.72), (.6, -.16)]][v % 3]
    for x, y in P: t.sheep(x + t.u(-.03, .03), y + t.u(-.03, .03), t.u(1.12, 1.3), t.rng.choice([.3, 2.8, 3.4, -.3, -1.1, -2.1]))
    T = [(.62, .22 + .12, .4), (-.36, .56, .34)] if v % 3 == 0 else [(-.2, .7, .38), (.5, .42, .33)] if v % 3 == 1 else [(-.52, .46, .42), (.3, .64, .3)]
    for x, y, h in T: t.tree(x, y, h, '#5b9c36')
    free = lambda x, y: all(math.hypot(x - a, y - b) > .1 for a, b in P)
    t.tufts(650, ['#7cb048', '#a9cc62', '#5c9340'], (.025, .055), ok=free)
    for x, y in t.scatter(60, .05, .3, .04, ok=free): t.ball((x, y, t.z(x, y) + .035), .011, C(t.rng.choice(['#fff8d8', '#ffffff', '#ffd84d', '#f3a6c8'])), 1)
    for x, y in t.scatter(5, .25, .35, ok=free): t.rock(x, y, t.u(.03, .05), '#b9b8ae')

def wheat(t, x, y, h, c):
    z = t.z(x, y); L = (t.u(-.02, .035), t.u(-.02, .02)); g = t.tint(C(c), .14)
    t.cone((x, y, z), .006, h, C('#dba53c'), .005, 3, lean=L)
    t.ball((x + L[0], y + L[1], z + h), (.0125, .0125, .034), g * .95, 1, .1, shade=False, top=np.clip(g * 1.35, 0, 1))

def fields(t, v):
    n = t.n; a = [.35, -.45, .12][v % 3]; ca, sa = math.cos(a), math.sin(a)
    row = lambda x, y: x * sa + y * ca; along = lambda x, y: x * ca - y * sa
    h = lambda x, y: .1 * (n.fbm(x * 1.3 + 4, y * 1.3, 2) - .4) + .012 * np.sin(row(x, y) * 2 * np.pi / .085)
    def col(x, y, z, sl):
        k = .5 + .5 * np.sin(row(x, y) * 2 * np.pi / .085)[..., None]
        return mix(C('#c4862c'), C('#f0c258'), k) * (.85 + .3 * n.fbm(x * 9, y * 9, 2)[..., None])
    t.ground(h, col, '#8a5a2a')
    mx, my = [(.5, .36), (-.48, .38), (9, 9)][v % 3]                    # a mill, or a stubble field with bales
    path = lambda x, y: abs(along(x, y) - [.08, -.12, .3][v % 3]) < .05
    stub = lambda x, y: v % 3 == 2 and row(x, y) < -.18 or (v % 3 != 2 and row(x, y) > .1 and math.hypot(x - mx, y - my) < .27)
    for r in np.arange(-1, 1, .0425):
        for q in np.arange(-1, 1, .031):
            x, y = q * ca + r * sa + t.u(-.008, .008), -q * sa + r * ca + t.u(-.008, .008)
            if t.edge(x, y) < .035 or path(x, y): continue
            if stub(x, y): t.cone((x, y, t.z(x, y)), .006, .028, C('#d9a63c'), .005, 3); continue
            if math.hypot(x, y) < .3: continue
            wheat(t, x, y, t.u(.115, .15), '#fbc437' if (round(r / .0425) // 5) % 2 else '#ffdc6a')
    if mx < 5:
        z = t.z(mx, my); cream, roof = C('#f1e4c8'), C('#b5452c')
        t.cone((mx, my, z - .02), .125, .36, cream * .92, .085, 14, tip=cream); t.cone((mx, my, z + .34), .115, .13, roof, 0, 14, tip=roof * 1.2)
        t.box((mx, my - .118, z), (.05, .02, .1), C('#5a3a20')); t.box((mx, my - .1, z + .2), (.034, .02, .04), C('#5a3a20'))
        hx, hy, hz = mx, my - .13, z + .33; t.ball((hx, hy, hz), .02, C('#5a3a20'), 1)
        for k in range(4):
            b = k * math.pi / 2 + .5; dx, dz = math.cos(b), math.sin(b); L = .25
            for w0, w1, l0, col_, yy in [(-.007, .007, 0, '#6b4526', 0), (.007, .06, .05, '#fbf5e6', .004)]:
                p = [(hx + dx * l - dz * w, hy + yy, hz + dz * l + dx * w) for l, w in ((l0, w0), (L, w0), (L, w1), (l0, w1))]
                p += [(q[0], q[1] + .008, q[2]) for q in p]
                t.add(p, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], C(col_), shade=False)
    else:
        for x, y in [(-.42, -.42), (-.05, -.62), (.36, -.48), (.02, -.86), (-.56, -.2)]: bale(t, x, y, t.u(-.4, .4))
    for x, y in ([(-.6, .3), (-.5, .42)], [(.62, .22), (.54, .36)], [(-.5, .5), (-.62, .3)])[v % 3]: t.tree(x, y, .28, '#6d9a34')

def bale(t, x, y, a, k=1.):
    z = t.z(x, y); r = .075 * k; w = .1 * k; m = 18; dx, dy = math.cos(a), math.sin(a); an = np.arange(m) / m * 2 * np.pi; v = []
    for s_, rr in ((-1, 0), (-1, r * .55), (-1, r), (1, r), (1, r * .55), (1, 0)): v += [(x + dx * w / 2 * s_ - dy * rr * math.cos(q), y + dy * w / 2 * s_ + dx * rr * math.cos(q), z + r * .93 + rr * math.sin(q)) for q in an]
    f = [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(5) for i in range(m)]
    c = np.concatenate([np.tile(C(q), (m, 1)) for q in ('#a86f1c', '#e9bc58', '#c98f2e', '#e3b04a', '#e9bc58', '#a86f1c')])
    t.add(v, f, c * t.u(.92, 1.08), shade=False)

def bricks(t, x, y, a, k=1., z=None):
    z = t.z(x, y) if z is None else z; ca, sa = math.cos(a), math.sin(a); w, d, h = .088 * k, .044 * k, .036 * k
    for l in range(4):
        for i in range(4 - l):
            for j in range(2):
                fx, fy = (i - (3 - l) / 2) * w * 1.06, (j - .5) * d * 1.1
                t.box((x + fx * ca - fy * sa, y + fx * sa + fy * ca, z + l * h * 1.06), (w, d, h), t.tint(C('#d9683c'), .28), a + t.u(-.04, .04))

def kiln(t, x, y):
    z = t.z(x, y) - .01; c = C('#e8b98a')
    t.cone((x + .07, y + .05, z), .035, .3, c * .7, .028, 10, tip=c * .9); t.ball((x, y, z), (.135, .125, .19), c * .62, 3, top=c)
    t.cone((x, y, z), .145, .03, c * .5, .14, 20); t.ball((x, y - .1, z + .01), (.05, .04, .075), C('#2a1008'), 2); t.ball((x, y - .118, z + .012), (.03, .025, .04), C('#ff8a2a'), 2)
    for i, (d, r) in enumerate([(0, .03), (.05, .045), (.12, .06)]): t.ball((x + .07 + d * .5, y + .05, z + .35 + d), r, C('#e9e2da'), 2, .05)

def hills(t, v):
    n = t.n; pk = [[(-.42, .42, .46), (.46, .3, .4), (.5, -.38, .2), (-.5, -.3, .22)], [(.38, .48, .5), (-.5, .22, .38), (-.36, -.48, .18), (.56, -.2, .24)], [(0, .62, .46), (-.58, .1, .4), (.58, .08, .36), (.3, -.56, .14)]][v % 3]
    def raw(x, y):
        z = sum(h * np.exp(-((x - a) ** 2 + (y - b) ** 2) / .062) for a, b, h in pk)
        return z * (.75 + .6 * n.fbm(x * 3, y * 3, 3)) + .05 * n.fbm(x * 4, y * 4 + 8, 3)
    st = .062
    def h(x, y):
        z = raw(x, y); k = z / st; f = k - np.floor(k); return st * (np.floor(k) + smooth(.62, 1., f) * .92 + f * .08)
    pal = np.array([C(q) for q in ('#b5472a', '#d4683a', '#e58a52', '#c4542f', '#eea56b', '#cf6237', '#b04527', '#e07a45', '#f0b07a', '#c4542f')])
    def col(x, y, z, sl):
        i = np.floor(z / st + .3 + .5 * n.fbm(x * 5, y * 5, 2)).astype(int) % 10; c = pal[i]
        flat = 1 - smooth(.25, .9, sl)[..., None]; g = smooth(.52, .64, n.fbm(x * 3.2 + 20, y * 3.2, 3))[..., None] * flat
        c = mix(c * .92, mix(c, C('#e79a62'), .45), flat)
        return mix(c, C('#8f9a45'), g * .35) * (.86 + .28 * n.fbm(x * 16, y * 16, 2)[..., None])
    t.ground(h, col, '#8d3d20', n=170)
    low = lambda x, y: t.z(x, y) < .1
    b = [[(-.2, -.6, .12), (.2, -.62, 0)], [(.24, -.58, -.12), (-.16, -.62, 0)], [(-.34, -.46, .15), (.02, -.68, 0)]][v % 3]
    bricks(t, *b[0], 1.35); kiln(t, *b[1][:2])
    far = lambda x, y: all(math.hypot(x - p, y - q) > .17 for p, q, _ in b)
    for x, y in t.scatter(12, .13, .34, ok=far): t.bush(x, y, t.u(.03, .05), t.rng.choice(['#7d8d3a', '#94993f', '#66802f']))
    for x, y in t.scatter(16, .09, .3, ok=far): t.rock(x, y, t.u(.018, .04), '#c8613a')
    for x, y in t.scatter(3, .3, .4, .14, ok=lambda x, y: far(x, y) and y > -.3): t.tree(x, y, .22, '#7f9438')

def mountains(t, v):
    n = t.n; pk = [[(-.26, .44, .98, .3), (.4, .36, .8, .27), (-.6, -.02, .55, .2), (.6, -.14, .5, .19), (.06, .66, .6, .22)], [(.2, .48, 1.02, .3), (-.42, .32, .78, .27), (.62, 0, .56, .2), (-.6, -.16, .44, .18), (-.1, .7, .55, .2)], [(0, .5, .92, .27), (-.5, .3, .84, .26), (.5, .28, .86, .26), (.62, -.2, .42, .17), (-.6, -.2, .46, .18)]][v % 3]
    def h(x, y):
        wx, wy = x + .12 * (n.fbm(x * 4, y * 4) - .5), y + .12 * (n.fbm(x * 4 + 9, y * 4) - .5)
        z = 0 * x
        for a, b, H, r in pk: z = np.maximum(z, H * np.clip(1 - np.hypot(wx - a, wy - b) / (r * 1.75), 0, 1) ** 1.25)
        return z * (.62 + .62 * n.ridge(x * 2.6 + 1, y * 2.6, 5)) + .05 * n.fbm(x * 5, y * 5, 3)
    def col(x, y, z, sl):
        f = n.fbm(x * 8, y * 8, 4)[..., None]; rk = mix(C('#5d6a7c'), C('#a7afba'), smooth(.3, .7, f)); rk = mix(rk, C('#8a7f78'), .35 * smooth(.45, .7, n.fbm(x * 3 + 30, y * 3)[..., None]))
        g = mix(C('#4d7a35'), C('#7ba548'), f); lowm = (1 - smooth(.07, .17, z + .08 * (f[..., 0] - .5)))[..., None] * (1 - smooth(.6, 1.3, sl))[..., None]
        sn = (smooth(.36, .46, z + .18 * (f[..., 0] - .5)) * (1 - smooth(2.2, 3.6, sl)))[..., None]
        return mix(mix(rk, g, lowm), C('#f8fbff'), sn)
    t.ground(h, col, '#6a645f', n=190, rim=.14)
    low = lambda x, y: t.z(x, y) < .16
    for x, y in t.scatter(26, .085, .3, .07, ok=low): t.pine(x, y, t.u(.17, .25), '#2a6b3c')
    for x, y in t.scatter(16, .09, .3, ok=low): t.rock(x, y, t.u(.025, .06), '#8f98a5')
    for x, y in t.scatter(5, .12, .3, ok=low): t.rock(x, y, .04, '#4a5568')
    t.tufts(150, ['#6f9d40', '#8ab54f'], ok=low)

def dunes(t, amp=.2, flatten=0.):
    n = t.n
    def h(x, y):
        k = y * 1.75 + x * .55 + .55 * n.fbm(x * 1.4, y * 1.4, 2); f = k - np.floor(k)
        d = np.where(f < .72, f / .72, (1 - f) / .28); d = d * d * (3 - 2 * d)
        z = amp * d * (.5 + n.fbm(x * 1.7 + 5, y * 1.7, 2)) + .0035 * np.sin((y + .25 * n.fbm(x * 3, y * 3, 2)) * 95)
        return z * mix(1, smooth(.3, .75, np.hypot(x, y)), flatten)
    t.ground(h, lambda x, y, z, sl: mix(C('#dfb065'), C('#f7dc9d'), smooth(.02, .16, z + .1 * (n.fbm(x * 5, y * 5) - .5))[..., None]) * (.93 + .14 * n.fbm(x * 30, y * 30, 2)[..., None]), '#b58443', n=190)

def cactus(t, x, y, h):
    z = t.z(x, y) - .01; g = C('#4b8f45'); r = h * .13
    t.cone((x, y, z), r, h, g * .8, r * .9, 9, shade=True, tip=g * 1.2); t.ball((x, y, z + h), r * .92, g * 1.2)
    for sd, a, b in ((-1, .4, .34), (1, .55, .3)):
        ax = x + sd * h * .3; t.box(((x + ax) / 2, y, z + h * a), (h * .3, r * 1.2, r * 1.3), g); t.cone((ax, y, z + h * a), r * .75, h * b, g * .85, r * .7, 8, shade=True, tip=g * 1.2); t.ball((ax, y, z + h * (a + b)), r * .72, g * 1.2); t.ball((ax, y, z + h * a + r * .3), r * .8, g)

def desert(t, v):
    dunes(t)
    for x, y, h in [(-.46, .2, .36), (.44, -.32, .28), (.52, .36, .22)]: cactus(t, x, y, h)
    for x, y in [(-.34, .1), (.1, -.2), (.16, -.24), (.04, -.27), (-.5, -.36), (.3, .5)]: t.rock(x, y, t.u(.04, .085), '#c48d58')
    # a sun-bleached ribcage
    for i in range(5):
        for sd in (-1, 1):
            x, y = -.14 + i * .06, .3; z = t.z(x, y); p = [(x, y + sd * .05 * math.sin(q), z - .01 + .1 * (1 - i * .1) * math.sin(q * .5 + .4) * (q / 2.2 + .15)) for q in (0, .7, 1.4, 2.1)]
            for a in p: t.ball(a, .012, C('#f5ecd8'), 1)
    t.tufts(60, ['#b99c4b', '#a08a3e'])

def palm(t, x, y, h):
    z = t.z(x, y); L = t.u(-.12, .12) * h
    for i in range(7): k = i / 7; t.cone((x + L * k * k * 2, y, z + h * k), .028 * (1 - k * .4), h / 6.4, C('#8a6038') * (.85 + .3 * (i % 2)), .02 * (1 - k * .4), 7)
    tx, tz = x + L * 2 * .9, z + h
    for i in range(9):
        a = i / 9 * 6.28 + t.u(-.2, .2); g = t.tint(C('#4f9a3a'), .2); q = [(tx + math.cos(a) * l, y + math.sin(a) * l, tz + .05 * math.sin(l * 9) - l * l * 2.1) for l in (0, .07, .14, .21, .27)]; nx, ny = -math.sin(a), math.cos(a)
        v = [(p[0] + nx * w * s_, p[1] + ny * w * s_, p[2] - abs(s_) * .012) for p, w in zip(q, (.008, .034, .04, .028, .002)) for s_ in (-1, 0, 1)]
        t.add(v, [(3 * j + i_, 3 * j + i_ + 1, 3 * j + i_ + 4, 3 * j + i_ + 3) for j in range(4) for i_ in range(2)], g * 1.1, shade=False)

def disc(t, x, y, z, rx, ry, col, mat, wob=.1, m=48):
    a = np.arange(m) / m * 2 * np.pi; k = 1 + wob * (np.sin(a * 2 + 1) * .6 + np.sin(a * 3 + 2) * .4)
    v = np.r_[np.c_[x + np.cos(a) * rx * k, y + np.sin(a) * ry * k, np.full(m, z)], [[x, y, z]]]; t.add(v, [(i, (i + 1) % m, m) for i in range(m)], C(col), mat)

def oasis(t, v):
    dunes(t, .15, 1.)
    h0 = t.h; z = t.z(0, -.05) + .03
    disc(t, 0, -.06, z - .008, .56, .42, '#7fae45', 'matte'); disc(t, 0, -.06, z + .004, .47, .34, '#d9bd7c', 'matte'); disc(t, 0, -.07, z + .012, .42, .3, '#1f9db0', 'water')
    t.h = lambda x, y: np.maximum(h0(x, y), np.where((x / .6) ** 2 + ((y + .06) / .46) ** 2 < 1, z, -9))
    for x, y, h in [(-.44, .1, .56), (-.3, .26, .46), (.42, .16, .6), (.5, -.12, .42), (.18, .32, .4)]: palm(t, x, y, h)
    ring = lambda x, y: .8 < math.hypot(x / .5, (y + .06) / .37) < 1.15
    t.tufts(200, ['#6fa83c', '#93c04b'], (.05, .1), ok=ring)
    for x, y in t.scatter(8, .1, 0, ok=ring): t.bush(x, y, .045)

def castle(t, v):
    grass(t, '#7ea544', '#a9c561', '#5f8a38', .03)
    st, dk, rf = C('#cfc6b4'), C('#a59b88'), C('#3f6c9c')
    def tower(x, y, r, h, roof=True):
        z = t.z(x, y) - .02; t.cone((x, y, z), r * 1.1, h, dk, r, 18, tip=st); t.cone((x, y, z + h), r * 1.22, .05, st, r * 1.22, 18)
        for i in range(9): a = i / 9 * 6.28; t.box((x + math.cos(a) * r * 1.1, y + math.sin(a) * r * 1.1, z + h + .05), (.035, .035, .035), st, a)
        if roof: t.cone((x, y, z + h + .05), r * 1.12, r * 2.5, rf * .8, 0, 18, tip=rf * 1.5)
        for b in (.45, .75): t.box((x, y - r * 1.02, z + h * b), (.022, .02, .05), C('#2c2620'))
    def wall(x0, y0, x1, y1, h=.24):
        L = math.hypot(x1 - x0, y1 - y0); a = math.atan2(y1 - y0, x1 - x0); t.box(((x0 + x1) / 2, (y0 + y1) / 2, -.02), (L, .06, h + .02), st * .93, a); m = int(L / .07)
        for i in range(m): k = (i + .5) / m; t.box((mix(x0, x1, k), mix(y0, y1, k), h), (.036, .06, .035), st, a)
    A, B, c, D = (-.42, .3), (.42, .3), (.46, -.3), (-.46, -.3)
    wall(*A, *B); wall(*D, *A); wall(*c, *B)
    tower(*A, .1, .36); tower(*B, .1, .36)
    t.box((0, .06, 0), (.34, .3, .4), st * .97)
    for i in range(5): t.box((-.136 + i * .068, -.085, .4), (.04, .03, .04), st)
    t.add([(-.18, -.1, .4), (.18, -.1, .4), (.18, .22, .4), (-.18, .22, .4), (-.18, .06, .58), (.18, .06, .58)], [(0, 1, 5, 4), (2, 3, 4, 5), (3, 0, 4), (1, 2, 5)], rf, shade=False)
    for x in (-.09, .09): t.box((x, -.093, .2), (.03, .02, .08), C('#2c2620'))
    wall(*D, -.12, -.3); wall(.12, -.3, *c); t.box((0, -.3, -.02), (.26, .11, .34), st)
    for i in range(4): t.box((-.1 + i * .067, -.345, .32), (.036, .03, .035), st)
    t.box((0, -.352, 0), (.13, .02, .17), C('#4a2f1a')); t.ball((0, -.352, .165), (.065, .011, .06), C('#4a2f1a'))
    tower(*c, .11, .38); tower(*D, .11, .38); tower(.0, .16, .075, .62)
    t.box((0, .16, .82), (.01, .01, .2), C('#3a2a1a')); t.add([(0, .16, 1.02), (.15, .16, .975), (0, .16, .93), (0, .165, 1.02), (.15, .165, .975), (0, .165, .93)], [(0, 1, 2), (5, 4, 3)], C('#d0352b'), shade=False)
    for i in range(9): t.rock(t.u(-.05, .05), -.44 - i * .045, .025, '#d8c49a')
    for x, y in t.scatter(16, .12, .62, .06): t.tree(x, y, t.u(.18, .26))
    t.tufts(260, ['#8fbf4c', '#6fa33c'], rmin=.56)

def gold(t, v):
    n = t.n; pk = [(-.4, .42, .5), (.44, .34, .42), (-.56, -.18, .26), (.5, -.42, .16)] if v % 2 == 0 else [(.36, .46, .5), (-.48, .28, .42), (.58, -.14, .28), (-.4, -.5, .16)]
    def h(x, y): return sum(H * np.exp(-((x - a) ** 2 + (y - b) ** 2) / .06) for a, b, H in pk) * (.55 + .8 * n.ridge(x * 2.4, y * 2.4, 4)) + .05 * n.fbm(x * 5, y * 5)
    def col(x, y, z, sl):
        f = n.fbm(x * 6, y * 6)[..., None]; c = mix(C('#9a6a2c'), C('#d9a84e'), smooth(.3, .7, f)); return mix(c, C('#8c9a45'), (1 - smooth(.05, .1, z))[..., None] * smooth(.4, .6, f) * .8)
    t.ground(h, col, '#7d5524', n=170)
    for x, y in t.scatter(46, .075, .32, .06):
        if t.rng.random() < .55: t.rock(x, y, t.u(.025, .06), '#ffc021', 'gold')
        else: t.rock(x, y, t.u(.03, .06), '#a37a45')
    for x, y in t.scatter(7, .2, .36, ok=lambda x, y: t.z(x, y) < .15): t.pine(x, y, .2, '#4f7d38')
    t.tufts(140, ['#a4a548', '#c4b455'])

def lake(t, v):
    n = t.n; r = lambda x, y: np.hypot(x / .74, (y + .01) / .72) + .16 * (n.fbm(x * 2.5, y * 2.5, 2) - .5)
    h = lambda x, y: mix(-.09, .05 + .06 * n.fbm(x * 3, y * 3), smooth(.8, 1., r(x, y)))
    def col(x, y, z, sl):
        f = n.fbm(x * 6, y * 6)[..., None]; q = r(x, y)[..., None]; return mix(mix(C('#1f7f98'), C('#e6cf92'), smooth(.7, .86, q)), mix(C('#5da035'), C('#93c94f'), f), smooth(.92, 1., q))
    t.ground(h, col); disc(t, 0, -.01, -.02, .82 * .84, .8 * .84, '#2aa0b8', 'water', 0)
    ring = lambda x, y: .84 < float(r(np.array([x]), np.array([y]))[0]) < 1.02
    t.tufts(130, ['#5c8f34', '#86a83c'], (.1, .18), ok=ring); t.tufts(260, ['#7fc043', '#5fa336'], ok=lambda x, y: float(r(np.array([x]), np.array([y]))[0]) > .97)
    for x, y in t.scatter(12, .12, .4, ok=ring): t.rock(x, y, t.u(.03, .055), '#a9aaa4')
    for x, y in [(-.34, .34), (.4, -.28), (.32, -.38), (-.42, .24), (.42, .3)]:
        t.cone((x, y, -.018), .055, .006, C('#4f9a44'), .055, 12, tip=C('#7cc25a'))
        if t.rng.random() < .6: t.ball((x, y, .0), (.02, .02, .016), C('#f6b7cf'), 1)
    for x, y, q in [(-.62, .5, .3), (.66, .34, .28)]: t.tree(x, y, q)

def fog(t, v):
    t.ground(lambda x, y: 0 * x, lambda x, y, z, sl: np.broadcast_to(C('#8fa3b8'), (*x.shape, 3)), '#6d7f92')
    t.h = lambda x, y: 0 * x
    for x, y in t.scatter(60, .13, 0, .1): r = t.u(.12, .19); t.ball((x, y, .05 + t.u(0, .07)), (r, r, r * .72), C('#7f95ab'), 3, .015, 'cloud', top=C('#c9d6e2'))

# ------------------------------------------------------------------ props
def ship(t, v):
    wood, dk = C('#9a5f33'), C('#6b3f20'); m = 14; v_ = []
    for z, w, L in ((0, .1, .36), (.08, .15, .44), (.17, .17, .5)):
        for i in range(m):
            k = i / (m - 1) * 2 - 1; v_ += [(k * L, w * (1 - abs(k) ** 2.6) + .004, z + .05 * k * k * (z > .1) * 1.6), (k * L, -w * (1 - abs(k) ** 2.6) - .004, z + .05 * k * k * (z > .1) * 1.6)]
    f = [(j * 2 * m + 2 * i + s, j * 2 * m + 2 * i + 2 + s, (j + 1) * 2 * m + 2 * i + 2 + s, (j + 1) * 2 * m + 2 * i + s) for j in range(2) for i in range(m - 1) for s in (0, 1)]
    f += [(4 * m + 2 * i, 4 * m + 2 * i + 1, 4 * m + 2 * i + 3, 4 * m + 2 * i + 2) for i in range(m - 1)]
    t.add(v_, f, np.repeat([dk, wood, wood * 1.25], 2 * m, 0), shade=False)
    t.box((0, 0, .1), (.022, .022, .82), dk)
    def sail(z0, z1, w0, w1, b):
        g = 9; p = [(mix(-1, 1, i / g) * mix(w0, w1, j / g), -.02 - b * math.sin(math.pi * i / g) * math.sin(math.pi * min(1, j / g * .85 + .1)), mix(z0, z1, j / g)) for j in range(g + 1) for i in range(g + 1)]
        c = [C('#fff8e8') if (i // 2) % 2 else C('#f3e3c2') for j in range(g + 1) for i in range(g + 1)]
        t.add(p, [(j * (g + 1) + i, j * (g + 1) + i + 1, (j + 1) * (g + 1) + i + 1, (j + 1) * (g + 1) + i) for j in range(g) for i in range(g)], c)
    sail(.28, .66, .3, .25, .12); sail(.68, .86, .2, .16, .06)
    for z, w in ((.67, .56), (.87, .36), (.275, .62)): t.box((0, -.015, z), (w, .016, .016), dk)
    t.add([(0, 0, .98), (.16, 0, .945), (0, 0, .91)], [(0, 1, 2)], C('#d0352b'), shade=False)

def i_forest(t, v):
    def log(x, z, y0=-.2, y1=.14, r=.13):
        m = 16; an = np.arange(m) / m * 6.283; ring = lambda y, q: [(x + math.cos(a) * q, y, z + math.sin(a) * q) for a in an]
        V = ring(y0, 0) + ring(y0, r * .5) + ring(y0, r * .88) + ring(y0, r) + ring(y1, r) + ring(y1, 0); c = np.concatenate([np.tile(C(q), (m, 1)) for q in ('#c98d4c', '#f0c98c', '#e3b06a', '#8a5730', '#a56c3e', '#e3b06a')])
        t.add(V, [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(5) for i in range(m)], c, shade=False)
    for x, z in ((-.25, .12), (0, .12), (.25, .12), (-.125, .33), (.125, .33), (0, .54)): log(x, z)
def i_pasture(t, v): t.sheep(-.05, 0, 3.4, -.35)
def i_fields(t, v):
    for i in range(46):
        a = t.u(-1, 1); y = t.u(-.06, .06); L = (a * .3, y); g = t.tint(C('#f4bd38'), .15); h = .62 - abs(a) * .12 + t.u(-.05, .05)
        t.cone((a * .07, y, .28), .012, h - .28, C('#d79d33'), .01, 4, lean=L); t.cone((a * .07, y, .28), .012, -.27, C('#b87f28'), .012, 4, lean=(a * .12, y))
        t.ball((a * .07 + L[0], y * 2, h), (.034, .034, .085), g * .8, 1, .08, shade=False, top=np.clip(g * 1.3, 0, 1))
    t.cone((0, 0, .24), .115, .08, C('#b5452c'), .115, 14)
def i_hills(t, v): bricks(t, 0, 0, .25, 2.6, 0)
def i_mountains(t, v):
    for x, y, r in ((-.2, .02, .22), (.18, .05, .25), (.0, -.12, .2), (.03, .1, .3)): t.ball((x, y, r * .7), (r, r * .9, r), C('#36424f'), 1, .2, 'ore', False, top=C('#8495a8'))

# ------------------------------------------------------------------ rendering
def material(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; b = next(x for x in N if x.type == 'BSDF_PRINCIPLED')
    a = N.new('ShaderNodeAttribute'); a.attribute_name = 'Col'; L.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = dict(matte=.85, water=.12, gold=.28, cloud=1., ore=.45).get(kind, .8)
    if kind in ('gold', 'ore'): b.inputs['Metallic'].default_value = .75 if kind == 'gold' else .35
    if kind == 'water':
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 9; u = N.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .25; L.new(n.outputs[0], u.inputs['Height']); L.new(u.outputs[0], b.inputs['Normal'])
    if kind == 'cloud': b.inputs['Subsurface Weight'].default_value = .4; b.inputs['Subsurface Radius'].default_value = (.2, .2, .2)
    return m

def render(name, fn, seed, v=0, flat=False, draft=False, prop=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    t = Tile(seed, flat); fn(t, v)
    for (kind, shade), (V, F, K, _) in t.g.items():
        V, K = np.concatenate(V), np.concatenate(K); me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], F); me.validate()
        at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[np.clip(K, 0, 1), np.ones(len(K))].astype('f').ravel())
        me.polygons.foreach_set('use_smooth', [shade] * len(me.polygons)); me.materials.append(material(kind))
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value = (.62, .78, 1., 1); bg.inputs[1].default_value = .75
    from mathutils import Vector
    def sun(d, e, c, an):
        l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = c; l.angle = math.radians(an); o = bpy.data.objects.new('s', l); o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    # warm key from the upper left; props get it from the front so sails and icons aren't in shadow
    sun((.62, .45, -.78) if prop else (.62, -.42, -.78), 4.3, (1., .9, .74), 3.5)
    sun((-.6, .5, -.6), .5, (.7, .82, 1.), 30)              # cool fill
    W, U, D, px = prop or (SW, UP, DOWN, PX)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; o = bpy.data.objects.new('c', cam); sc.collection.objects.link(o); sc.camera = o
    rx, ry = round(W * px), round((U + D) * px * math.cos(TH)); H = (U + D) * math.cos(TH); cam.ortho_scale = max(W, H)
    mid = (U - D) / 2                                        # picture center, in ground units above the tile's center
    d = Vector((0, -math.sin(TH), math.cos(TH))); o.location = Vector((0, mid, 0)) + d * 8; o.rotation_euler = (TH, 0, 0)
    q = 1 if draft else 1.5
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = round(rx * q), round(ry * q); r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = f'/tmp/r_{name}.png'
    cy = sc.cycles; cy.samples = 24 if draft else 72; cy.use_denoising = True; cy.max_bounces = 4; cy.use_adaptive_sampling = True
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = -.42; sc.view_settings.gamma = 1.0
    bpy.ops.render.render(write_still=True)
    im = Image.open(r.filepath).convert('RGBA').resize((rx, round((U + D) * px)), Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True); im.save(f'{OUT}/{name}.webp', quality=84, alpha_quality=90, method=6)

T = {}
for i, (nm, fn, k) in enumerate([('forest', forest, 3), ('pasture', pasture, 3), ('fields', fields, 3), ('hills', hills, 3), ('mountains', mountains, 3), ('desert', desert, 1), ('gold', gold, 2), ('lake', lake, 1), ('fog', fog, 1), ('oasis', oasis, 1), ('castle', castle, 1)]):
    for v in range(k): T[f'{nm}-{v}'] = (fn, 100 * i + 7 * v + 3, v, False, None)
    # island maps turn a quarter on upright phones, so their terrains also come flat side up
    if nm not in ('lake', 'oasis', 'castle'):
        for v in range(min(k, 2)): T[f'{nm}-{v}-flat'] = (fn, 100 * i + 7 * v + 3, v, True, None)
T['ship'] = (ship, 1, 0, False, (1.3, .95, .25, 150))
for nm, fn in (('forest', i_forest), ('pasture', i_pasture), ('fields', i_fields), ('hills', i_hills), ('mountains', i_mountains)): T[f'icon-{nm}'] = (fn, 5, 0, False, (1.1, .8, .3, 110))

if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if x != '--draft']; dr = '--draft' in sys.argv
    for k, (fn, seed, v, flat, prop) in T.items():
        if a and k not in a: continue
        render(k, fn, seed, v, flat, dr, prop); print('DONE', k, os.path.getsize(f'{OUT}/{k}.webp'), flush=True)
