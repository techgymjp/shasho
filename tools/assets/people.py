"""CC0のMakeHumanデータ(npm: ara3d-data の assets)から、ゲーム用の人を組み立てる。
使い方: python3 people.py <assetsフォルダ> <出力先>   人ごとに別の処理で並列に作る。
続けて node simplify.mjs <出力先> <assetsの出力先>"""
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

if len(sys.argv) < 4:
    import subprocess
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as ex: codes = list(ex.map(lambda v: subprocess.call([sys.executable, *sys.argv, v['id']]), V))
    json.dump([v['id'] for v in V], open(OUT + 'ids.json', 'w')); sys.exit(max(codes))
me = sys.argv[3]
meta = dict(bones=RED, parents=RPAR, people=[]); blob = open(OUT + me + '.raw', 'wb'); pos = 0
for v in [v for v in V if v['id'] == me]:
    P = P0.copy(); s = v['sex']
    ages = [(v['age'], 1 - v['mix'][1]), (v['mix'][0], v['mix'][1])] if 'mix' in v else [(v['age'], 1)]
    for age, k in ages:
        P += target(f'macrodetails/asian-{s}-{age}', k)
        fat, thin = v.get('fat', 0), v.get('thin', 0)
        for n, w in (('averageweight', 1 - fat - thin), ('maxweight', fat), ('minweight', thin)):
            if w > 0: P += target(f'macrodetails/universal-{s}-{age}-averagemuscle-{n}', k * w)
    parts = [('cloth', proxy('outfit_' + v['outfit'], P))]
    if v['shoes']: parts.append(('shoes', proxy('shoes_' + v['shoes'], P)))
    dead = np.zeros(len(P), bool)
    for _, p in parts: dead[p['dele']] = True
    parts += [('skin', proxy(v['body'], P, dead)), ('hair', proxy('hair_' + v['hair'], P)), ('eye', proxy('eyes_low-poly', P)), ('brow', proxy('eyebrows_eyebrow0' + ('10' if s == 'female' else '01'), P))]
    M, O, J = pose(P)
    atlas = np.zeros((N, N, 4)); atlas[..., :3] = .3; atlas[..., 3] = 1
    def paste(cell, a): x, y, w, h = C[cell]; atlas[y:y + h, x:x + w] = a[:h, :w]
    def fit(a, w, h): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(float) / 255
    m = mat('outfits', v['outfit']); a = tex(m['diffuse'], 1024)
    if 'logo' in v: blot(a, *v['logo'])
    if 'tee' in v: grey(a, v['tee'], 1.05)
    if 'sleeve' in v: grey(a, v['sleeve'], 1.05)
    if v.get('suit'): b = a[51:330, 430:800, :3]; b[:] = b.mean(-1, keepdims=True) * [.98, .99, 1.02]
    if 'fade' in v: g = a[..., :3].mean(-1, keepdims=True); a[..., :3] = (a[..., :3] + (g - a[..., :3]) * v['fade']) * [1.5, 1.35, 1.5] + .03
    if m.get('normal'): wrinkle(a, m['normal'])
    paste('cloth', fit(a, 640, 640))
    if v['shoes']: sh = tex(mat('shoes', v['shoes'])['diffuse'], 512); sh = fit(fit(sh, 28, 28), 512, 512) if v['shoes'] == 'shoes05' else sh; paste('shoes', fit(sh, 288, 288))  # 運動靴は柄が残らないようにぼかす
    skin = tex(mat('skins', v['skin'])['diffuse'], 2048); paste('skin', fit(skin, 320, 320))
    hm = mat('hair', v['hair']); h = tex(hm.get('dye') or hm['diffuse'], 1024, v['dye'], True); paste('hair', fit(h, 384, 512))
    paste('eye', fit(tex('eyes_darkbrown.png', 256), 64, 64)); br = fit(tex(mat('eyebrows', 'eyebrow0' + ('10' if s == 'female' else '01'))['diffuse'], 256, v['dye'], True), 128, 64); br[..., 3] *= 2.2; paste('brow', br)
    X, NR, UV, JI, JW, TI, F, AO, base = [], [], [], [], [], [], [], [], 0
    soup_v, soup_f, sb = [], [], 0
    for name, p in parts:
        vm = np.einsum('vk,vkij->vij', p['w'], M[p['r']]); vo = np.einsum('vk,vki->vi', p['w'], O[p['r']])
        x = np.einsum('vij,vj->vi', vm, p['v']) + vo; p['x'] = x
        wr = np.zeros((len(P), len(RED))); np.add.at(wr.T, RMAP, W.T); wv = np.clip(np.einsum('vk,vkb->vb', p['w'], wr[p['r']]), 0, None)
        if name in ('hair', 'eye', 'brow'): wv[:] = 0; wv[:, 4] = 1
        if name == 'hair' and v['hair'] == 'long01': k = np.clip((J[4][1] - .3 - x[:, 1]) / 1.2, 0, 1); wv[:, 4] = 1 - k; wv[:, 2] = k
        p['wv'] = wv / wv.sum(1, keepdims=True)
        n = np.zeros_like(x); c = np.cross(x[p['f'][:, 1]] - x[p['f'][:, 0]], x[p['f'][:, 2]] - x[p['f'][:, 0]])
        for k in range(3): np.add.at(n, p['f'][:, k], c)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        if name == 'hair': d = x - (J[4] + [0, .9, 0]); d /= np.linalg.norm(d, axis=1, keepdims=True); n = d * .8 + n * .2 * np.sign((n * d).sum(1, keepdims=True) + 1e-9); n /= np.linalg.norm(n, axis=1, keepdims=True)
        p['n'] = n
        if name not in ('brow', 'eye'): soup_v.append(x); soup_f.append(p['f'] + sb); sb += len(x)
    sv = np.concatenate(soup_v).astype(np.float32); scene = rtcs.EmbreeScene(); TriangleMesh(scene, sv[np.concatenate(soup_f)])
    dirs = rand.normal(size=(96, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    for name, p in parts:
        occ = np.zeros(len(p['x'])); tot = np.zeros(len(p['x']))
        for d in dirs:
            c = np.clip(p['n'] @ d, 0, 1); hit = scene.run((p['x'] + p['n'] * .06).astype(np.float32), np.repeat(d[None].astype(np.float32), len(c), 0), dists=np.full(len(c), 4., np.float32)) >= 0
            occ += c * hit * (.7 + .3 * d[1]); tot += c * (.7 + .3 * d[1])
        ao = 1 - .75 * occ / np.maximum(tot, 1e-6)
        if name == 'eye': ao[:] = .85
        key = p['f'].ravel() * 100000 + p['fu'].ravel(); uq, inv = np.unique(key, return_inverse=True); vi, ui = uq // 100000, uq % 100000
        uv = p['uv'][ui].copy(); uv[:, 1] = 1 - uv[:, 1]; f = inv.reshape(-1, 3)
        x0, y0, w, h = C[name]; tint = np.zeros(len(vi))
        if name == 'cloth':
            u, t = uv.T
            if 'tee' in v: b = v['tee']; tint[(u >= b[0]) & (u < b[2]) & (t >= b[1]) & (t < b[3])] = 1; b = v.get('sleeve', (2, 2, 2, 2)); tint[(u >= b[0]) & (u < b[2]) & (t >= b[1]) & (t < b[3])] = 1
            elif v.get('suit'): tint[~((u > .42) & (u < .78) & (t > .05) & (t < .32))] = 1
            else: tint[:] = 1
        if name == 'skin':
            hd = p['wv'][vi][:, 4] + p['wv'][vi][:, 3] > .5; ht = hd[f].all(1) & (uv[f][..., 0] > .6).all(1); hu = uv[np.unique(f[ht])]; lo, hi = np.clip(hu.min(0) - .004, 0, 1), np.clip(hu.max(0) + .004, 0, 1)
            S = 2048; hx, hy, hw, hh = C['head']; paste('head', fit(skin[int(lo[1] * S):int(hi[1] * S), int(lo[0] * S):int(hi[0] * S)], hw, hh))
            # 頭と体で画像の置き場が違うので、境目の頂点を分ける
            hv, bv = np.unique(f[ht]), np.unique(f[~ht]); mh = np.zeros(len(vi), int); mh[hv] = np.arange(len(hv)); mb = np.zeros(len(vi), int); mb[bv] = np.arange(len(bv)) + len(hv)
            uh = (uv[hv] - lo) / (hi - lo) * [hw, hh] + [hx, hy]; ub = uv[bv] * [w, h] + [x0, y0]
            f = np.concatenate([mh[f[ht]], mb[f[~ht]]]); o = np.concatenate([hv, bv]); vi = vi[o]; tint = tint[o]; q = np.concatenate([uh, ub])
        else: q = np.clip(uv, .003, .997) * [w, h] + [x0, y0]
        ww = p['wv'][vi]; ji = np.argsort(-ww, 1)[:, :4]; jw = np.take_along_axis(ww, ji, 1); jw /= jw.sum(1, keepdims=True)
        X.append(p['x'][vi]); NR.append(p['n'][vi]); UV.append(q / N); JI.append(ji); JW.append(jw); TI.append(tint); AO.append(ao[vi]); F.append((name, f + base)); base += len(vi)
    X = np.concatenate(X); foot = X[:, 1].min(); k = v['h'] / (X[np.concatenate([f.ravel() for n, f in F if n == 'skin'])][:, 1].max() - foot)
    mid = (J[0] * [1, 0, 1]); X = (X - mid - [0, foot, 0]) * k; J = (J - mid - [0, foot, 0]) * k
    rec = dict(id=v['id'], joints=np.round(J, 4).tolist(), count=len(X), parts={}, arrays={}, height=v['h'])
    def put(n, a):
        global pos
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); blob.write(b); at = pos; pos += len(b); return at
    for n, a in dict(pos=X.astype('<f4'), nrm=np.concatenate(NR).astype('<f4'), uv=np.concatenate(UV).astype('<f4'), ji=np.concatenate(JI).astype('u1'), jw=np.concatenate(JW).astype('<f4'), tint=np.concatenate(TI).astype('<f4'), ao=np.concatenate(AO).astype('<f4')).items(): rec['arrays'][n] = put(n, a)
    for n, f in F: rec['parts'][n] = [put(n, f.astype('<u4')), f.size]
    meta['people'].append(rec)
    im = Image.fromarray((np.clip(atlas, 0, 1) * 255).astype(np.uint8)); im.save(OUT + v['id'] + '.webp', quality=82, method=6, exact=True)
    print(v['id'], len(X), {n: f.shape[0] for n, f in F}, f'{len(open(OUT + v["id"] + ".webp", "rb").read()) // 1024}KB', flush=True)
json.dump(meta, open(OUT + me + '.json', 'w'))
