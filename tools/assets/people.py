"""CC0のMakeHumanデータ(npm: ara3d-data の assets)から、ゲーム用の人を組み立てる。
使い方: python3 people.py <assetsフォルダ> <出力先>   人ごとに別の処理で並列に作る。
続けて node simplify.mjs <出力先> <assetsの出力先>"""
from human import *

if len(sys.argv) < 4:
    import subprocess
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as ex: codes = list(ex.map(lambda v: subprocess.call([sys.executable, *sys.argv, v['id']]), V))
    json.dump([v['id'] for v in V], open(OUT + 'ids.json', 'w')); sys.exit(max(codes))
me = sys.argv[3]
meta = dict(bones=RED, parents=RPAR, people=[]); blob = open(OUT + me + '.raw', 'wb'); pos = 0
for v in [v for v in V if v['id'] == me]:
    P = body(v); s = v['sex']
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
