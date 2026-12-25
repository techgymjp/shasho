"""ホームと電車（すべて架空）の形、質感の画像、焼き込みの光を作る。  使い方: python3 station.py <書き出し先> [rush]
rush を付けると、階段が3つある朝ラッシュのホーム（rush.bin と rush.jpg だけ）を作る"""
import sys, json, struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
OUT = sys.argv[1].rstrip('/') + '/'
R = np.random.default_rng(5)
RUSH = 'rush' in sys.argv[2:]; EV = .55 if RUSH else 0   # エレベーターを右へずらす
HOLES = [(3.65, 4.95, -15.5), (1.45, 2.85, -20.5)] if RUSH else []; HOLE = 4.0   # 地下からの階段: 左右の端、上り口
DOOR_Z, PITCH, DOORS, W, H = -5.6, 6.4, 9, 1.8, 2.05
CAM = np.array([2.62, 2.75, 0.3])
# 名前: (1枚が何メートルか, 照り返しの色, 発光)
MAT = dict(floor=(2.4, (.42, .41, .39), 0), tactile=(.3, (.75, .52, .06), 0), edge=(.6, (.7, .7, .68), 0), steel=(1.2, (.55, .56, .58), 0), ribs=(.6, (.5, .51, .53), 0),
  coral=(1, (.72, .16, .10), 0), teal=(1, (.05, .27, .30), 0), rubber=(1, (.03, .03, .035), 0), concrete=(3, (.5, .48, .45), 0), deck=(1.2, (.62, .64, .63), 0),
  paint=(2, (.74, .73, .69), 0), dark=(1, (.09, .10, .11), 0), stair=(1.2, (.55, .54, .51), 0), lino=(1.5, (.42, .36, .29), 0), seat=(.6, (.08, .28, .25), 0), panel=(2, (.80, .78, .72), 0),
  orange=(1, (.75, .33, .06), 0), city=(8, (.55, .54, .52), 0), ballast=(1.6, (.25, .23, .21), 0), signs=(1, (.5, .5, .5), .9), lamp=(1, (1, 1, 1), 9.), inlamp=(1, (1, .97, .9), 6.))
Q = []
def quad(o, u, v, mat, uv=None):
    o, u, v = (np.array(a, float) for a in (o, u, v)); n = np.cross(u, v); n /= np.linalg.norm(n)
    if n @ (CAM - o) < -1e-3 and n @ (CAM + [0, 0, -1.2] - o) < -1e-3: return
    Q.append((o, u, v, n, mat, uv))
def box(x0, x1, y0, y1, z0, z1, mat, skip='', uv=None):
    a, b, c = x1 - x0, y1 - y0, z1 - z0
    F = dict(r=((x1, y0, z1), (0, 0, -c), (0, b, 0)), l=((x0, y0, z0), (0, 0, c), (0, b, 0)), f=((x0, y0, z1), (a, 0, 0), (0, b, 0)), b=((x1, y0, z0), (-a, 0, 0), (0, b, 0)),
             t=((x0, y1, z1), (a, 0, 0), (0, 0, -c)), d=((x0, y0, z0), (a, 0, 0), (0, 0, c)))
    for k, q in F.items():
        if k not in skip: quad(*q, mat, uv)
def tube(p, q, r, mat, n=8):
    p, q = np.array(p, float), np.array(q, float); d = q - p; a = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 * np.linalg.norm(d) else [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(d, a); b /= np.linalg.norm(b)
    c = [p + r * (a * np.cos(t) + b * np.sin(t)) for t in np.linspace(0, 2 * np.pi, n + 1)]
    for i in range(n): quad(c[i], c[i + 1] - c[i], d, mat)

# ---- 電車
gaps = [DOOR_Z - PITCH * k - PITCH / 2 for k in (2, 5)]
END = -58
prof = [(0, 2.05), (0, 2.38), (-.05, 2.66), (-.2, 2.92), (-.5, 3.12), (-1.0, 3.22), (-2.9, 3.24)]
def shell(z0, z1):  # 肩から屋根にかけての丸み
    for (a, b), (c, d) in zip(prof, prof[1:]): quad((a, b, z0), (0, 0, z1 - z0), (c - a, d - b, 0), 'steel')
cuts = [3.0] + [z for g in gaps for z in (g + .28, g - .28)] + [END]
for a, b in zip(cuts[::2], cuts[1::2]): shell(a, b)
for g in gaps:
    box(-2.8, -.12, -.9, 3.0, g - .28, g + .28, 'rubber', 'fb'); 
    for s in (-1, 1): quad((0, -.95, g + s * .28), (-.12, 0, 0), (0, 3.9, 0), 'steel') if s < 0 else None
def side(z0, z1, y0, y1, mat='steel', x=0): quad((x, y0, z0), (0, 0, z1 - z0), (0, y1 - y0, 0), mat)
def solid(z0, z1):
    side(z0, z1, .84, 2.05); side(z0, z1, .62, .84, 'coral'); side(z0, z1, .56, .62, 'teal'); side(z0, z1, 0, .56, 'ribs'); side(z0, z1, -.95, 0, 'ribs')
def windowed(z0, z1, w0, w1):
    lo, hi = .92, 1.86
    side(z0, z1, 1.98, 2.05); side(z0, z1, .84, lo); side(z0, w0, lo, 1.98); side(w1, z1, lo, 1.98); side(w0, w1, hi, 1.98)
    side(z0, z1, .62, .84, 'coral'); side(z0, z1, .56, .62, 'teal'); side(z0, z1, -.95, .56, 'ribs')
    e = .045
    for a, b, c, d in ((w0, w1, lo, lo + e), (w0, w1, hi - e, hi), (w0, w0 - e, lo, hi), (w1 + e, w1, lo, hi), ((w0 + w1) / 2 + .02, (w0 + w1) / 2 - .02, lo, hi)): side(a, b, c, d, 'rubber', .012)
    quad((0, lo, w0), (0, 0, w1 - w0), (-.09, 0, 0), 'rubber')
GLASS = []
z = 3.0
for i in range(DOORS):
    dz = DOOR_Z - PITCH * i; a, b = dz + W / 2, dz - W / 2
    c = z
    if i in (3, 6): solid(c, a) if c - a < 1.6 else (windowed(c, a, c - .35, a + .55), GLASS.append((c - .35, a + .55)))
    elif i == 0: solid(c, -.6); side(-.6, -1.5, -.95, 2.05); windowed(-1.5, a, -1.9, a + .62); GLASS.append((-1.9, a + .62))
    else: windowed(c, a, c - 1.0, a + 1.0); GLASS.append((c - 1.0, a + 1.0))
    side(a, b, -.95, -.02, 'ribs'); box(-.12, .05, -.05, 0, b, a, 'edge')
    # 戸袋の縁、くつずり
    quad((0, 0, a), (-.12, 0, 0), (0, H, 0), 'rubber'); quad((-.12, 0, b), (.12, 0, 0), (0, H, 0), 'rubber'); quad((-.12, H, a), (.12, 0, 0), (0, 0, -W), 'rubber')
    box(0, .02, 2.16, 2.26, dz - .16, dz + .16, 'rubber')
    z = b
    if i in (2, 5):
        g = gaps[(i - 2) // 3]; windowed(z, g + .28, z - .55, g + .28 + .35); GLASS.append((z - .55, g + .63)); z = g - .28
solid(z, END)
box(.0, .025, 2.12, 2.42, -9.7, -8.6, 'signs', uv=(.0, .5, .5, .75))
# 車内
for a, b in zip(cuts[::2], cuts[1::2]):
    quad((-2.8, -.0, a), (2.7, 0, 0), (0, 0, b - a), 'lino'); quad((-2.8, 0, a), (0, 0, b - a), (0, .95, 0), 'panel'); quad((-2.8, 1.8, a), (0, 0, b - a), (0, .55, 0), 'panel')
    quad((-.1, 2.35, a), (-2.7, 0, 0), (0, 0, b - a), 'panel'); quad((-2.8, 0, b), (2.7, 0, 0), (0, 2.35, 0), 'panel')
    for x in (-.75, -2.05): quad((x, 2.335, a - .3), (-.14, 0, 0), (0, 0, b - a + .6), 'inlamp')
    z = a - .4
    while z - 1.8 > b: quad((-2.79, .95, z), (0, 0, -1.8), (0, .85, 0), 'signs', (.5, .5, 1, .75)); quad((-2.8, .95, z + .4), (0, 0, -.4), (0, .85, 0), 'panel'); z -= 2.2
for i in range(DOORS):
    z = DOOR_Z - PITCH * i - W / 2 - .35; L = PITCH - W - .7
    box(-2.78, -2.3, .18, .46, z - L, z, 'seat', 'd'); box(-2.79, -2.66, .46, .95, z - L, z, 'seat')
    for s in (z + .06, z - L - .06): box(-2.78, -2.28, 0, 1.15, s - .02, s + .02, 'panel')
    for x in (-2.25, -.5):
        for s in (z, z - L): tube((x, 0, s), (x, 2.33, s), .017, 'steel', 6)
    tube((-2.25, 1.95, z), (-2.25, 1.95, z - L), .014, 'steel', 6)
    for k in range(6): zz = z - .3 - k * .7; box(-2.265, -2.235, 1.7, 1.95, zz - .012, zz + .012, 'panel'); box(-2.262, -2.238, 1.58, 1.7, zz - .055, zz + .055, 'panel')
TRAIN = len(Q)  # ここまでが電車。発車のとき、まとめて動かす
# ---- 線路とホーム
quad((-6, -1.15, 3), (6.1, 0, 0), (0, 0, -63), 'ballast'); quad((.12, -1.15, 3), (0, 0, -63), (0, 1.1, 0), 'concrete')
quad((.12, -.06, 3), (0, 0, -63), (0, .06, 0), 'edge')
for a, b, m, y in ((.12, .42, 'edge', 0), (.42, .82, 'floor', 0), (.82, 1.12, 'tactile', .004)): quad((a, y, 3), (b - a, 0, 0), (0, 0, -62), m)
cut = 3.
for x0, x1, z in HOLES:
    quad((1.12, 0, cut), (7.68, 0, 0), (0, 0, z - cut), 'floor'); cut = z - HOLE
    quad((1.12, 0, z), (x0 - 1.12, 0, 0), (0, 0, -HOLE), 'floor'); quad((x1, 0, z), (8.8 - x1, 0, 0), (0, 0, -HOLE), 'floor')
    # 穴の内側と、奥へ下りる段、手すり
    quad((x0, -3, z), (0, 0, -HOLE), (0, 3, 0), 'paint'); quad((x1, -3, z - HOLE), (0, 0, HOLE), (0, 3, 0), 'paint'); quad((x0, -3, z - HOLE), (x1 - x0, 0, 0), (0, 3, 0), 'paint')
    for i in range(13): quad((x0, -.172 * (i + 1), z - .29 * i), (x1 - x0, 0, 0), (0, 0, -.29), 'stair')
    box(x0, x1, -.02, .006, z, z + .3, 'tactile', 'd')
    for a, b, c, d in ((x0 - .05, x0, z - HOLE, z), (x1, x1 + .05, z - HOLE, z), (x0 - .05, x1 + .05, z - HOLE - .05, z - HOLE)): box(a, b, 0, .16, c, d, 'teal', 'd')
    for y in (.45, .75, 1.05):
        for x in (x0 - .025, x1 + .025): tube((x, y, z), (x, y, z - HOLE), .022 if y > 1 else .012, 'steel', 6)
        tube((x0 - .025, y, z - HOLE), (x1 + .025, y, z - HOLE), .022 if y > 1 else .012, 'steel', 6)
    for x in (x0 - .025, x1 + .025):
        for k in range(4): tube((x, 0, z - k * HOLE / 3), (x, 1.05, z - k * HOLE / 3), .024, 'coral' if k == 0 else 'steel', 6)
quad((1.12, 0, cut), (7.68, 0, 0), (0, 0, -59 - cut), 'floor')
# 階段（奥）
n, rise, run, zs = 22, .172, .29, -28.0
for i in range(n):
    z, y = zs - run * i, rise * i
    quad((1.6, y, z), (3.6, 0, 0), (0, rise, 0), 'stair'); quad((1.6, y + rise, z), (3.6, 0, 0), (0, 0, -run), 'stair'); quad((1.6, y + rise + .003, z), (3.6, 0, 0), (0, 0, -.045), 'tactile')
zt, yt = zs - run * n, rise * n
quad((1.6, yt, zt), (3.6, 0, 0), (0, 0, -6), 'floor'); quad((1.6, yt, zt - 6), (3.6, 0, 0), (0, 3, 0), 'paint'); quad((1.6, yt + 2.6, zt - 6), (3.6, 0, 0), (0, 0, 8), 'deck')
for k in (4, 11, 18): quad((2.6, rise * k + 2.75, zs - run * k), (1.6, 0, 0), (0, 0, .3), 'lamp')
for x in (3.4,): quad((x - .8, yt + 2.58, zt - 4), (1.6, 0, 0), (0, 0, .3), 'lamp')
for x0, x1 in ((1.36, 1.6), (5.2, 5.44)): box(x0, x1, 0, yt + 2.6, zt - 6, zs + .1, 'paint', 'bd')
for x in (1.68, 5.12):
    for h in (.72, .9): tube((x, h, zs + .3), (x, h + yt, zt + .3), .022, 'steel', 6)
tube((3.4, .9, zs + .1), (3.4, .9 + yt, zt), .024, 'steel', 6); 
for k in range(5): i = k * 5; tube((3.4, rise * i, zs - run * i + .02), (3.4, rise * i + .95, zs - run * i + .02), .02, 'steel', 6)
box(1.36, 5.44, 3.45, 4.3, zs - .1, zs + .12, 'paint', 'b'); box(1.9, 4.9, 3.0, 3.42, zs + .1, zs + .2, 'signs', 'b', (0, .75, 1, 1))
box(.4, 1.36, 0, 4.3, -40, -34.4, 'paint', 'b'); box(5.44, 8.8, 0, 4.3, -40, -34.4, 'paint', 'b')
# 屋根
quad((.75, 4.32, 3), (0, 0, -43), (8.1, 0, 0), 'deck'); box(.6, .78, 4.2, 4.5, -40, 3, 'paint', 'b'); box(8.7, 8.95, 4.1, 4.5, -40, 3, 'paint')
for i in range(10):
    z = -1 - 4.4 * i
    if z > -33: box(.8, 8.7, 4.06, 4.3, z - .09, z + .09, 'paint', 't')
    if i in (4,) or z < -27.5: continue
    tube((6.7, 0, z), (6.7, 4.1, z), .15, 'paint', 14); tube((6.7, 0, z), (6.7, 1.0, z), .158, 'teal', 14); box(6.45, 6.95, 0, .05, z - .25, z + .25, 'dark')
for z in np.arange(-1.2, -28, -4.4):
    for x in (2.6, 5.4):
        box(x - .16, x + .16, 4.1, 4.2, z - 3.3, z - .9, 'paint', 't'); quad((x - .13, 4.095, z - 3.28), (.26, 0, 0), (0, 0, 2.36), 'lamp')
for x, r in ((1.35, .035), (1.5, .025), (7.4, .05)): tube((x, 4.2, 3), (x, 4.2, -28), r, 'paint', 7)
# つり下げの案内、時計、いす、自動販売機、柵
box(3.1, 5.3, 3.25, 3.72, -12.55, -12.4, 'dark', uv=None); quad((3.14, 3.29, -12.39), (2.12, 0, 0), (0, .39, 0), 'signs', (0, .25, 1, .5))
for x in (3.3, 5.1): tube((x, 3.7, -12.47), (x, 4.2, -12.47), .02, 'steel', 6)
box(2.2, 2.75, 3.2, 3.75, -20.05, -19.9, 'dark'); quad((2.24, 3.24, -19.89), (.47, 0, 0), (0, .47, 0), 'signs', (0, 0, .25, .25)); tube((2.47, 3.7, -20), (2.47, 4.2, -20), .02, 'steel', 6)
for z0 in (-7.6, -21.4):
    for k in range(3):
        z = z0 - k * .58; box(7.2, 7.66, .4, .45, z - .23, z + .23, 'orange'); box(7.62, 7.68, .45, .86, z - .23, z + .23, 'orange')
    box(7.4, 7.5, .3, .38, z0 - 1.45, z0 + .3, 'steel'); 
    for z in (z0 - 1.2, z0 + .1): box(7.41, 7.49, 0, .32, z - .04, z + .04, 'steel')
box(7.35, 8.1, .06, 1.9, -12.2, -11.1, 'teal', 'l'); quad((7.345, .06, -12.2), (0, 0, 1.1), (0, 1.84, 0), 'signs', (.25, 0, .5, .25)); box(7.4, 8.05, 0, .06, -12.15, -11.15, 'dark')
for z in np.arange(3, -34, -1.15): box(8.66, 8.7, 0, 1.15, z - .02, z + .02, 'paint', 'd')
box(8.64, 8.72, 1.12, 1.18, -34, 3, 'paint'); box(8.67, 8.69, .1, 1.1, -34, 3, 'paint', 'tdfb') if False else None
for y in np.arange(.2, 1.1, .16): box(8.67, 8.69, y - .012, y + .012, -34, 3, 'paint', 'fb')
# エレベーター
box(4.42 + EV, 6.2 + EV, 0, 3.6, -19.2, -17.2, 'paint', 'b'); quad((4.62 + EV, 0, -17.18), (1.3, 0, 0), (0, 2.15, 0), 'steel'); quad((5.26 + EV, 0, -17.17), (.02, 0, 0), (0, 2.15, 0), 'rubber'); 
for a, b, c, d in ((4.55, 4.62, 0, 2.15), (5.92, 5.99, 0, 2.15), (4.55, 5.99, 2.15, 2.25)): box(a + EV, b + EV, c, d, -17.2, -17.13, 'dark')
for x in (4.72, 5.36): quad((x + EV, .9, -17.165), (.46, 0, 0), (0, 1.05, 0), 'signs', (.75, 0, 1, .25))
box(4.62 + EV, 5.92 + EV, 2.45, 2.95, -17.2, -17.1, 'signs', uv=(.5, 0, .75, .25))
# 向こう側の線路と町
quad((8.95, -1.15, 3), (30, 0, 0), (0, 0, -110), 'ballast'); quad((8.95, -1.15, 3), (0, 0, -63), (0, 1.15, 0), 'concrete')
box(16.5, 16.7, -1.15, 1.4, -100, 3, 'concrete', 'b')
for i in range(26):
    z = -6 - i * 3.9 + R.uniform(-1, 1); x = 19 + R.uniform(0, 9); w, h, d = R.uniform(5, 9), R.uniform(5, 15), R.uniform(4, 8)
    box(x, x + w, -1.2, h, z - d, z, 'city', 'b')
for i in range(12):
    z = -62 - i * 6; x = -26 + i * 5 % 40 + R.uniform(-3, 3); box(x, x + R.uniform(5, 9), -1.2, R.uniform(6, 19), z - 6, z, 'city', 'b')
for z in (-22, -44, -56): tube((-3.6, -1, z), (-3.6, 6.5, z), .12, 'paint'); tube((-3.6, 5.9, z), (.5, 5.9, z), .05, 'paint', 6)
for y in (4.95, 5.6): tube((-1.4, y, 3), (-1.4, y, -80), .018, 'rubber', 4)

# ---- 質感の画像
S = 512
def noise(b, seed=0, ax=(1, 1)):
    f = np.random.default_rng(seed).normal(size=(S, S)); k = np.fft.fftfreq(S) * S; kx, ky = np.meshgrid(k * ax[0], k * ax[1])
    g = np.fft.ifft2(np.fft.fft2(f) / (1 + (kx ** 2 + ky ** 2)) ** (b / 2)).real; return (g - g.mean()) / g.std()
yy, xx = np.mgrid[:S, :S] / S
def save(n, rgb, h=None, k=2., q=80):
    if RUSH: return
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(OUT + n + '.jpg', quality=q)
    if h is not None:
        dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; m = np.sqrt(dx ** 2 + dy ** 2 + 1)
        Image.fromarray(((np.stack([-dx / m, dy / m, 1 / m], -1) * .5 + .5) * 255).astype(np.uint8)).save(OUT + n + '_n.jpg', quality=85)
def flat(c, a): return np.array(c)[None, None] * (1 + a[..., None])
t = 4; jx, jy = np.abs((xx * t) % 1 - .5), np.abs((yy * t) % 1 - .5); joint = np.clip((np.maximum(jx, jy) - .488) / .008, 0, 1)
cell = np.random.default_rng(2).normal(size=(t, t))[(yy * t).astype(int) % t, (xx * t).astype(int) % t]
speck = noise(.15, 1); g = noise(1.6, 2)
save('floor', flat((.47, .455, .43), .10 * speck + .06 * g + .035 * cell) * (1 - .5 * joint[..., None]), -joint + .04 * speck, 1.5)
u, v = (xx * 5) % 1 - .5, (yy * 5) % 1 - .5; dome = np.clip(1.25 - np.hypot(u, v) / .3, 0, 1) ** .6; bd = np.clip((np.maximum(abs(xx - .5), abs(yy - .5)) - .488) / .01, 0, 1)
save('tactile', flat((.86, .60, .06), .05 * noise(1.5, 4) + .04 * speck) * (.80 + .25 * dome - .4 * bd)[..., None], dome * 1.0 - bd, 9)
save('edge', flat((.72, .71, .68), .05 * speck + .05 * g) * (1 - .25 * (np.abs((yy * 2) % 1 - .5) > .49))[..., None])
br = noise(1.1, 7, (.03, 1)); save('steel', flat((.70, .71, .72), .012 * br + .012 * noise(1.8, 8)), .012 * br, 1)
bead = np.clip(np.sin(yy * 2 * np.pi * 6) * 3, -1, 1); save('ribs', flat((.60, .61, .63), .04 * br + .05 * bead), bead, 1.6)
save('concrete', flat((.55, .53, .50), .06 * noise(.6, 9) + .09 * noise(1.7, 10)), .1 * noise(.6, 9), 1)
cor = np.clip(np.sin(xx * 2 * np.pi * 8) * 2.5, -1, 1); save('deck', flat((.68, .70, .69), .10 * cor + .03 * g), cor, 2.2)
save('paint', flat((.80, .79, .75), .02 * noise(1.5, 11) + .012 * speck)); save('stair', flat((.58, .57, .54), .10 * speck + .07 * g))
save('lino', flat((.50, .43, .34), .05 * speck + .02 * g)); save('seat', flat((.09, .32, .29), .16 * noise(.3, 12) + .10 * ((xx * 16).astype(int) + (yy * 16).astype(int) & 1)))
save('ballast', flat((.33, .30, .28), .34 * noise(.75, 13)), .5 * noise(.75, 13), 1.5)
c = np.ones((S, S, 3)) * [.66, .64, .60]; wx, wy = (xx * 6) % 1, (yy * 5) % 1; win = (wx > .2) & (wx < .8) & (wy > .25) & (wy < .78); tone = np.random.default_rng(4).uniform(.25, .75, (5, 6))[(yy * 5).astype(int), (xx * 6).astype(int)]
c[win] = np.stack([tone * .75, tone * .88, tone], -1)[win]; c *= (1 + .04 * g)[..., None]; save('city', c)
# 案内板など（文字や駅名は入れず、記号だけ）
im = Image.new('RGB', (1024, 1024), (24, 30, 34)); d = ImageDraw.Draw(im); Y = lambda v: 1024 - v
d.rectangle((0, 0, 1024, 256), fill=(20, 76, 84))
for i in range(6): d.rectangle((300 + i * 40, 190 - i * 24, 340 + i * 40, 200), fill=(245, 245, 240))
d.line((330, 128, 480, 38), fill=(245, 245, 240), width=16); d.polygon([(500, 26), (440, 34), (476, 82)], fill=(245, 245, 240))
for cx in (640, 760): d.ellipse((cx - 22, 40, cx + 22, 84), fill=(245, 245, 240)); d.rounded_rectangle((cx - 30, 92, cx + 30, 206), 22, fill=(245, 245, 240))
d.rectangle((850, 60, 960, 200), fill=(255, 200, 40)); d.text((880, 70), '2', fill=(20, 40, 44), font_size=120)
d.rectangle((0, 256, 512, 512), fill=(12, 12, 14))
for y in range(300, 470, 9):
    for x in range(24, 490, 9):
        on = (y // 60 % 2 and (x // 27) % 5 not in (0, 3)) or R.random() < .02; d.ellipse((x, y, x + 6, y + 6), fill=(255, 150, 30) if on else (34, 26, 20))
d.rectangle((512, 256, 1024, 512), fill=(196, 220, 232)); d.rectangle((512, 420, 1024, 512), fill=(150, 160, 158))
for i in range(12): x = 512 + i * 44; d.rectangle((x, 420 - R.integers(10, 90), x + 40, 440), fill=(170, 180, 184))
d.rectangle((0, 512, 1024, 768), fill=(14, 16, 18))
for r_, wd in ((560, 300), (640, 420), (712, 250)):
    for y in range(r_ - 24, r_ + 24, 8):
        for x in range(40, 940, 8):
            k = (x // 48) % 7; on = (x < 40 + wd and k not in (2, 5) and (y - r_) % 16) or (x > 760 and k in (1, 3, 4)); d.rectangle((x, y, x + 5, y + 5), fill=((255, 160, 40) if x < 700 else (90, 220, 110)) if on else (26, 26, 26))
d.ellipse((8, 776, 248, 1016), fill=(246, 246, 242))
for i in range(12): a = i * np.pi / 6; d.line([(128 + 92 * np.sin(a), 896 - 92 * np.cos(a)), (128 + 110 * np.sin(a), 896 - 110 * np.cos(a))], fill=(20, 20, 20), width=8)
d.line((128, 896, 90, 836), fill=(20, 20, 20), width=11); d.line((128, 896, 196, 850), fill=(20, 20, 20), width=7)
d.rectangle((256, 768, 512, 1024), fill=(232, 234, 232)); d.rectangle((270, 780, 498, 910), fill=(250, 252, 252))
for r_ in range(3):
    for k in range(8): x, y = 276 + k * 28, 786 + r_ * 42; col = [(206, 52, 44), (40, 98, 170), (238, 178, 40), (58, 140, 88), (120, 78, 50), (236, 236, 230)][(k * 5 + r_ * 2) % 6]; d.rounded_rectangle((x, y, x + 18, y + 30), 6, fill=col); d.rectangle((x + 3, y + 10, x + 15, y + 18), fill=(250, 250, 248))
d.rectangle((280, 950, 420, 1000), fill=(30, 32, 34)); d.rectangle((440, 925, 490, 990), fill=(60, 64, 66))
d.rectangle((512, 768, 768, 1024), fill=(20, 76, 84)); f = (245, 245, 240)
for y0, up in ((800, 1), (960, 0)): d.polygon([(560, y0 + (40 if up else 0)), (620, y0 + (40 if up else 0)), (590, y0 + (0 if up else 40))], fill=f)
d.ellipse((655, 800, 685, 830), fill=f); d.line((670, 836, 670, 900, 715, 900, 730, 950), fill=f, width=14); d.arc((630, 870, 720, 960), 40, 260, fill=f, width=10)
d.rectangle((768, 768, 1024, 1024), fill=(92, 112, 118)); d.polygon([(768, 1024), (900, 768), (960, 768), (828, 1024)], fill=(128, 150, 156))
if not RUSH: im.save(OUT + 'signs.jpg', quality=86)

# ---- 光の焼き込み
P = np.stack([np.concatenate([q[0], q[1], q[2]]) for q in Q]); O, U, V = P[:, :3], P[:, 3:6], P[:, 6:]; NN = np.stack([q[3] for q in Q]); lu, lv = np.linalg.norm(U, axis=1), np.linalg.norm(V, axis=1)
near = np.array([max((q[0] + q[1] * a + q[2] * b)[2] for a in (0, 1) for b in (0, 1)) for q in Q]); xm = (O + U / 2)[:, 0]
dens = np.where(near > -16, 20., 10.); dens[near < -34] = 2; dens[(xm > 8.95)] = .5; dens = np.where(np.minimum(lu, lv) < .12, dens * .6, dens); LM = 1024
gw, gh = np.clip(np.ceil(lu * dens), 2, LM - 4).astype(int), np.clip(np.ceil(lv * dens), 2, LM - 4).astype(int)
# 棚に並べる要領で詰める（横長にそろえる）
rotq = gh > gw; aw, ah = np.where(rotq, gh, gw), np.where(rotq, gw, gh); order = np.argsort(-ah); px, py = np.zeros(len(Q), int), np.zeros(len(Q), int); shelves = []; y = 0
for i in order:
    for s in shelves:
        if s[2] + aw[i] + 2 <= LM and s[1] >= ah[i]: px[i], py[i] = s[2], s[0]; s[2] += aw[i] + 2; break
    else: shelves.append([y, ah[i], aw[i] + 2]); px[i], py[i] = 0, y; y += ah[i] + 2
print('面', len(Q), '光の画像の高さ', y); LH = int(np.ceil(y / 4) * 4); assert LH <= 2048
tq = np.repeat(np.arange(len(Q)), aw * ah); st = np.concatenate([[0], np.cumsum(aw * ah)]); k = np.arange(len(tq)) - st[tq]; ax_, ay_ = k % aw[tq], k // aw[tq]
gu, gv = np.where(rotq[tq], ay_, ax_), np.where(rotq[tq], ax_, ay_); s_, t_ = (gu + .5) / gw[tq], (gv + .5) / gh[tq]
X = O[tq] + U[tq] * s_[:, None] + V[tq] * t_[:, None] + NN[tq] * .004; N_ = NN[tq]
vt = np.concatenate([np.stack([O, O + U, O + U + V, O + V], 1).reshape(-1, 3)]).astype(np.float32); idx = np.arange(len(Q))[:, None] * 4
faces = np.concatenate([idx + [0, 1, 2], idx + [0, 2, 3]], 1).reshape(-1, 3); sc = rtcs.EmbreeScene(); TriangleMesh(sc, vt[faces])
emis = np.array([MAT[q[4]][2] for q in Q], float); alb = np.array([MAT[q[4]][1] for q in Q], float); emc = np.where(emis[:, None] > 2, alb, alb * .8) * emis[:, None]
SUN = np.array([.80, .50, .22]); SUN /= np.linalg.norm(SUN)
def sky(D): h = np.clip(D[:, 1:2], 0, 1); return np.where(D[:, 1:2] > -.05, np.array([1.25, 1.4, 1.6]) * (1 - h) + np.array([.55, .8, 1.25]) * h, .25)
def cast(o, D, out=False): return sc.run(o.astype(np.float32), D.astype(np.float32), output=out)
E0 = np.clip(N_ @ SUN, 0, None) * (cast(X, np.repeat(SUN[None], len(X), 0)) < 0); E0 = E0[:, None] * np.array([5.6, 4.9, 3.9])
a = np.where(abs(N_[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]]); T1 = np.cross(a, N_); T1 /= np.linalg.norm(T1, axis=1, keepdims=True); T2 = np.cross(N_, T1)
RAYS = 100; hitix, base = [], np.zeros((len(X), 3)); r1, r2 = R.random(len(X)), R.random(len(X))
for i in range(RAYS):
    a1 = (i + r1) / RAYS; a2 = ((i * .61803) + r2) % 1; r, ph = np.sqrt(a1), 2 * np.pi * a2
    D = T1 * (r * np.cos(ph))[:, None] + T2 * (r * np.sin(ph))[:, None] + N_ * np.sqrt(1 - a1)[:, None]
    h = cast(X, D, True); pid = h['primID']; miss = pid < 0; q = np.where(miss, 0, pid // 2); p = X + D * h['tfar'][:, None].clip(0, 500)
    front = (D * NN[q]).sum(1) < 0; rel = p - O[q]; su = (rel * U[q]).sum(1) / lu[q] ** 2; sv = (rel * V[q]).sum(1) / lv[q] ** 2
    iu, iv = np.clip((su * gw[q]).astype(int), 0, gw[q] - 1), np.clip((sv * gh[q]).astype(int), 0, gh[q] - 1)
    ti = st[q] + np.where(rotq[q], iv, iu) + np.where(rotq[q], iu, iv) * aw[q]
    base += np.where(miss[:, None], sky(D), np.where(front[:, None], emc[q], 0)); hitix.append(np.where(miss | ~front, -1, ti).astype(np.int32))
direct = E0 + base * np.pi / RAYS; E = direct.copy()
for b in range(3):
    rad = np.concatenate([E * alb[tq] / np.pi, np.zeros((1, 3))]); g = np.zeros_like(E)
    for ix in hitix: g += rad[ix]
    E = direct + g * np.pi / RAYS
lm = np.zeros((LH, LM, 3)); full = Image
for i in range(len(Q)):
    e = E[st[i]:st[i + 1]].reshape(ah[i], aw[i], 3)
    if min(e.shape[:2]) > 3:
        p = np.pad(e, ((1, 1), (1, 1), (0, 0)), 'edge'); e = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + 2 * p[1:-1, 1:-1]) / 6
    lm[py[i]:py[i] + ah[i], px[i]:px[i] + aw[i]] = e; y, x = py[i], px[i]
    if y + ah[i] < LH: lm[y + ah[i], x:x + aw[i]] = e[-1]
    if x + aw[i] < LM: lm[y:y + ah[i], x + aw[i]] = e[:, -1]
MAXE = 9.; Image.fromarray((np.clip(lm / MAXE, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(OUT + ('rush.jpg' if RUSH else 'light.jpg'), quality=92, subsampling=0)
# ---- 書き出し
head, chunks, at = dict(light=MAXE, mats=[], glass=GLASS), [], 0
for m, tr in [(m, tr) for m in MAT for tr in (0, 1)]:
    ids = [i for i, q in enumerate(Q) if q[4] == m and (i < TRAIN) == bool(tr)]
    if not ids: continue
    pos, nr, uv, uv2 = [], [], [], []
    for i in ids:
        o, u, v, n, _, r = Q[i]; tile = MAT[m][0]
        pos += [o, o + u, o + u + v, o + v]; nr += [n] * 4
        if r: uv += [(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])]
        else:
            ax = int(np.argmax(abs(n))); hz = [(2, 1), (0, 2), (0, 1)][ax]; uv += [(q[hz[0]] / tile, q[hz[1]] / tile) for q in pos[-4:]]
        c = [(.5, .5), (gw[i] - .5, .5), (gw[i] - .5, gh[i] - .5), (.5, gh[i] - .5)]
        uv2 += [((px[i] + (b if rotq[i] else a)) / LM, (py[i] + (a if rotq[i] else b)) / LH) for a, b in c]
    arr = [np.array(pos, '<f4'), np.array(uv, '<f4'), np.array(uv2, '<f4'), np.array(nr, '<f4')]; rec = dict(name=m, train=tr, n=len(ids) * 4, at=at)
    for a_ in arr: b_ = a_.tobytes(); chunks.append(b_); at += len(b_)
    head['mats'].append(rec)
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); open(OUT + ('rush.bin' if RUSH else 'station.bin'), 'wb').write(struct.pack('<I', len(j)) + j + b''.join(chunks)); print('完了', at // 1024, 'KB')
