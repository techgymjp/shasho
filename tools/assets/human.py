"""people.py と faces.py が共に使う部品。CC0のMakeHumanデータを読み、体を組み立てる"""
import sys, json, gzip, struct
import numpy as np
from PIL import Image, ImageFilter
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
A, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
rand = np.random.default_rng(3)

def load(f):
    b = gzip.decompress(open(A + f, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    h = json.loads(b[8:8 + n].rstrip(b'\0 ')); o = 8 + n
    T = dict(Uint32Array='<u4', Uint8Array='u1', Float32Array='<f4', Uint16Array='<u2', Int16Array='<i2')
    return h['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], o + a['offset']) for a in h['arrays']}

BM, B = load('base.pack'); TM, T = load('targets.pack')
P0 = B['positions'].reshape(-1, 3).astype(float)
def target(name, w):
    s, n, sc = TM['targets'][name]; i = T['idx'][s:s + n].astype(int); d = np.zeros_like(P0)
    # 番号も値も、前との差で入っている
    i = np.cumsum(i)
    v = np.stack([np.cumsum(T[a + 'lo'][s:s + n].astype(np.int64) | T[a + 'hi'][s:s + n].astype(np.int64) << 8).astype(np.uint16).view(np.int16) for a in 'xyz'], 1)
    d[i] = v * sc
    return d * w

BONES = [b['name'] for b in BM['bones']]; PAR = {b['name']: b['parent'] for b in BM['bones']}
RED = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'clavR', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR']
RPAR = [-1, 0, 1, 2, 3, 2, 2, 5, 6, 7, 8, 9, 10, 0, 0, 13, 14, 15, 16]
RHEAD = ['root', 'spine04', 'spine02', 'neck01', 'head', 'clavicle.L', 'clavicle.R', 'upperarm01.L', 'upperarm01.R', 'lowerarm01.L', 'lowerarm01.R', 'wrist.L', 'wrist.R', 'upperleg01.L', 'upperleg01.R', 'lowerleg01.L', 'lowerleg01.R', 'foot.L', 'foot.R']
def reduce(n):
    while n:
        s = n[-1] if n[-2:] in ('.L', '.R') else ''; b = n[:-2] if s else n
        if b.startswith('clavicle') or b.startswith('shoulder'): return RED.index('clav' + s)
        for k, v in (('upperarm', 'arm'), ('lowerarm', 'fore'), ('wrist', 'hand'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot')):
            if b.startswith(k): return RED.index(v + s)
        if b == 'head': return 4
        if b.startswith('neck'): return 3
        if b in ('spine01', 'spine02', 'spine03'): return 2
        if b in ('spine04', 'spine05'): return 1
        if b == 'root': return 0
        n = PAR[n]
RMAP = np.array([reduce(b) for b in BONES])
W = np.zeros((len(P0), len(BONES)))
for v in range(len(P0)):
    a, b = B['wOff'][v], B['wOff'][v + 1]; W[v, B['wBone'][a:b]] = B['wVal'][a:b]
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

def rot(axis, ang):
    x, y, z = axis / np.linalg.norm(axis); c, s = np.cos(ang), np.sin(ang); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def align(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); ax = np.cross(a, b); s = np.linalg.norm(ax)
    return np.eye(3) if s < 1e-6 else rot(ax, np.arctan2(s, a @ b))

def pose(P):
    """腕を下ろし、指を軽く曲げた姿勢に焼き直す。以後は関節の回転を0から足すだけで動かせる"""
    J = {n: P[BM['joints'][n + '____head']].mean(0) for n in BONES}; E = {n: P[BM['joints'][n + '____tail']].mean(0) for n in BONES}
    G = {}
    def solve(n):
        if n in G: return G[n]
        p = PAR[n]; R, o = (np.eye(3), J[n]) if p is None else (solve(p)[0], solve(p)[0] @ (J[n] - J[p]) + solve(p)[1])
        side = 1 if n.endswith('.L') else -1; b = n[:-2]
        if b == 'upperarm01': R = align(R @ (J['lowerarm01' + n[-2:]] - J[n]), np.array([side * .15, -1, .02])) @ R
        if b == 'lowerarm01': R = align(R @ (J['wrist' + n[-2:]] - J[n]), np.array([side * .06, -1, .1])) @ R
        if b == 'upperleg01': R = align(R @ (J['lowerleg01' + n[-2:]] - J[n]), np.array([side * .035, -1, .01])) @ R
        if b == 'lowerleg01': R = align(R @ (J['foot' + n[-2:]] - J[n]), np.array([side * .01, -1, -.05])) @ R
        if b == 'foot': R = np.eye(3)
        if b.startswith('finger') and b[6] != '1':
            hand = solve('wrist' + n[-2:])[0]; f = J['finger2-1' + n[-2:]] - J['finger5-1' + n[-2:]]
            R = rot(hand @ f, side * -.36 * (1 if b[-1] == '1' else 1.1)) @ R
        G[n] = (R, o); return G[n]
    for n in BONES: solve(n)
    M = np.stack([G[n][0] for n in BONES]); O = np.stack([G[n][1] - G[n][0] @ J[n] for n in BONES])
    return (np.einsum('vb,bij->vij', W, M), W @ O, np.stack([G[n][1] for n in RHEAD]))

def tris(sizes, fv, fu):
    a, b, o = [], [], 0
    for s in map(int, sizes):
        for k in range(1, s - 1): a.append((fv[o], fv[o + k], fv[o + k + 1])); b.append((fu[o], fu[o + k], fu[o + k + 1]))
        o += s
    return np.array(a, int), np.array(b, int)

def proxy(f, P, dead=None):
    m, a = load('proxies/' + f + '.pack')
    r, w = a['refs'].reshape(-1, 3).astype(int), a['weights'].reshape(-1, 3).astype(float); off = a['offsets'].reshape(-1, 3).astype(float)
    sc = np.array([abs(P[s[0], k] - P[s[1], k]) / s[2] for k, s in enumerate(m['scale'])])
    v = np.einsum('vk,vkc->vc', w, P[r]) + off * sc
    f_, u_ = tris(a['faceSizes'], a['faceVerts'], a['faceUVs'])
    if dead is not None: k = ~dead[r].all(1)[f_].any(1); f_, u_ = f_[k], u_[k]
    return dict(v=v, r=r, w=w, f=f_, uv=a['uvs'].reshape(-1, 2).astype(float), fu=u_, dele=a.get('deleteVerts', np.zeros(0, int)).astype(int))

def tex(name, size, dye=None, alpha=False):
    im = Image.open(A + 'textures/' + name).convert('RGBA').resize((size, size), Image.LANCZOS); a = np.asarray(im).astype(float) / 255
    if dye is not None: g = a[..., :3].mean(-1, keepdims=True); a[..., :3] = g ** 1.15 * np.array(dye) * 1.15
    if not alpha: a[..., 3] = 1
    return a
def wrinkle(a, name):
    n = np.asarray(Image.open(A + 'textures/' + name).convert('RGB').resize(a.shape[1::-1], Image.LANCZOS)).astype(float) / 127.5 - 1
    a[..., :3] *= np.clip(1 + .75 * n[..., 1:2] + .35 * n[..., 0:1], .45, 1.5)
def grey(a, box, lift=1.0):
    x0, y0, x1, y1 = [int(v * a.shape[0]) for v in box]; r = a[y0:y1, x0:x1, :3]; g = r.mean(-1, keepdims=True); r[:] = np.clip(g / np.median(g) * .8 * lift, 0, 1)
def blot(a, cx, cy, r, shift):
    n = a.shape[0]; y, x = np.mgrid[:n, :n] / n; m = (x - cx) ** 2 + (y - cy) ** 2 < r * r
    a[m, :3] = np.roll(a, int(shift * n), 1)[m, :3]  # 背中側の布で埋める

BLACK, BROWN, GREY = (.10, .085, .08), (.23, .15, .10), (.72, .71, .70)
V = [
 dict(id='suit', sex='male', age='young', skin='young_asian_male', body='body_male1591', outfit='toigo_male_double-breasted_suit', shoes='shoes03', hair='short02', dye=BLACK, h=1.73, suit=1),
 dict(id='boss', sex='male', age='young', mix=('old', .55), fat=.55, skin='middleage_asian_male', body='body_male1591', outfit='male_elegantsuit01', shoes='shoes03', hair='short04', dye=(.2, .19, .19), h=1.69),
 dict(id='tee', sex='male', age='young', skin='young_asian_male', body='body_male1591', outfit='male_casualsuit04', shoes='shoes05', hair='short01', dye=BROWN, h=1.75, tee=(0, 0, 1, .41), logo=(.553, .165, .07, .385)),
 dict(id='vest', sex='male', age='young', thin=.4, skin='young_asian_male', body='body_male1591', outfit='male_casualsuit05', shoes='shoes01', hair='short03', dye=BLACK, h=1.71),
 dict(id='lady', sex='female', age='young', skin='young_asian_female', body='body_female1605', outfit='toigo_female_double-breasted_suit', shoes='shoes03', hair='toigo_inverted_bob_with_bangs', dye=BLACK, h=1.61, suit=1),
 dict(id='pony', sex='female', age='young', thin=.3, skin='young_asian_female', body='body_female1605', outfit='female_casualsuit01', shoes='shoes04', hair='ponytail01', dye=BROWN, h=1.59, tee=(0, 0, 1, .42), sleeve=(.73, .55, 1, .87), logo=(.795, .235, .085, .5)),
 dict(id='long', sex='female', age='young', skin='young_asian_female', body='body_female1605', outfit='female_elegantsuit01', shoes='shoes04', hair='long01', dye=(.16, .11, .09), h=1.63),
 dict(id='elder', sex='female', age='old', fat=.25, skin='old_asian_female', body='body_female1605', outfit='female_elegantsuit01', shoes='shoes01', hair='bob02', dye=GREY, h=1.51, fade=.8),
]
C = dict(cloth=(0, 0, 640, 640), head=(640, 0, 384, 512), hair=(512 + 128, 512, 384, 512), skin=(0, 640, 320, 320), shoes=(320, 640, 288, 288), eye=(0, 960, 64, 64), brow=(64, 960, 128, 64))
N = 1024
catalog = json.load(open(A + 'catalog.json'))
def mat(kind, i): return next(x for x in catalog[kind] if x['id'] == i)['material']

def body(v):
    P = P0.copy(); s = v['sex']
    for age, k in [(v['age'], 1 - v['mix'][1]), (v['mix'][0], v['mix'][1])] if 'mix' in v else [(v['age'], 1)]:
        P += target(f'macrodetails/asian-{s}-{age}', k)
        fat, thin = v.get('fat', 0), v.get('thin', 0)
        for n, w in (('averageweight', 1 - fat - thin), ('maxweight', fat), ('minweight', thin)):
            if w > 0: P += target(f'macrodetails/universal-{s}-{age}-averagemuscle-{n}', k * w)
    return P
