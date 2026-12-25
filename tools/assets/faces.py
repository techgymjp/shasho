"""「あと一歩の顔」用の、細かい頭と表情。people.py のあとに使う。
使い方: python3 faces.py <assetsフォルダ> <people.pyの出力先> <書き出し先>
頭の面の並びは全員同じなので、表情（目、眉、口の動き1つずつ）は1組だけ持つ"""
from human import *
DEST = sys.argv[3].rstrip('/') + '/'
WHO = [v for v in V if v['id'] != 'elder']
SMALL = dict(eye=(0, 0, 256, 256), teeth=(256, 0, 256, 256), tongue=(0, 256, 128, 128), browM=(128, 256, 192, 96), browF=(320, 256, 192, 96), lash=(128, 352, 256, 128))
FILES = dict(eye='eyes_high-poly', teeth='teeth_teeth_base', tongue='tongue_tongue01', browM='eyebrows_eyebrow001', browF='eyebrows_eyebrow010', lash='eyelashes_eyelashes02')

# 頭と首の面（体の元の形から、そのまま取る）
f4, u4 = B['faceVerts'].reshape(-1, 4).astype(int), B['faceUVs'].reshape(-1, 4).astype(int); buv = B['uvs'].reshape(-1, 2).astype(float)
wr = np.zeros((len(P0), len(RED))); np.add.at(wr.T, RMAP, W.T)
hd = wr[:, 3] + wr[:, 4] > .04; k = hd[f4].all(1) & (buv[u4][..., 0] > .6).all(1); f4, u4 = f4[k], u4[k]
tri = lambda q: np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
ref, wei, uv, weld, idx, span, base = [], [], [], [], {}, {}, 0
def split(f, u):
    q, inv = np.unique(f.ravel() * 100000 + u.ravel(), return_inverse=True); return q // 100000, q % 100000, inv.reshape(-1, 3)
vi, ui, t = split(tri(f4), tri(u4)); lo, hi = buv[u4].reshape(-1, 2).min(0) - .003, buv[u4].reshape(-1, 2).max(0) + .003
q = (buv[ui] - lo) / (hi - lo); q[:, 1] = 1 - q[:, 1]
ref.append(np.stack([vi] * 3, 1)); wei.append(np.tile([1., 0, 0], (len(vi), 1))); uv.append(q); weld.append(vi); idx['skin'] = t; span['skin'] = [0, len(vi)]; base = len(vi)
# 首の下の縁を、服の中へ少し延ばす（襟元のすき間をふさぐ）
from collections import Counter
ed = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); wv = weld[0]; cn = Counter(tuple(sorted((wv[a], wv[b]))) for a, b in ed); y = P0[vi][:, 1]
rim = [(a, b) for a, b in ed if cn[tuple(sorted((wv[a], wv[b])))] == 1 and max(y[a], y[b]) < y.min() + 1.1]
old = sorted({i for e in rim for i in e}); new = {i: base + n for n, i in enumerate(old)}; sink = np.arange(base, base + len(old))
ref[0] = np.concatenate([ref[0], ref[0][old]]); wei[0] = np.concatenate([wei[0], wei[0][old]]); uv[0] = np.concatenate([uv[0], uv[0][old]]); weld[0] = np.concatenate([wv, 90000 + wv[old]])
idx['skin'] = t = np.concatenate([t, [(b, a, new[a]) for a, b in rim], [(b, new[a], new[b]) for a, b in rim]]); vi = weld[0]; base += len(old); span['skin'] = [0, base]
print('頭', len(vi), '点', len(t), '面', '画像の範囲', lo, hi)
wb = 200000
for n, (x, y, w, h) in SMALL.items():
    p = proxy(FILES[n], P0); f, u = p['f'], p['fu']
    if n == 'teeth': c = p['v'][f].mean(1); z = p['v'][:, 2]; m = c[:, 2] > z.min() + .55 * (z.max() - z.min()); f, u = f[m], u[m]   # 奥歯は見えない
    vi, ui, t = split(f, u); q = p['uv'][ui].copy(); q[:, 1] = 1 - q[:, 1]; q = (np.clip(q, .002, .998) * [w, h] + [x, y]) / 512
    ref.append(p['r'][vi]); wei.append(p['w'][vi]); uv.append(q); weld.append(wb + vi); wb += len(p['v']); idx[n] = t + base; span[n] = [base, len(vi)]; base += len(vi); print(n, len(vi), len(t))
ref, wei, uv, weld = map(np.concatenate, (ref, wei, uv, weld)); weld = np.unique(weld, return_inverse=True)[1]
ww = np.einsum('vk,vkb->vb', wei, wr[ref]); ww = np.clip(ww, 0, None); ww[span['skin'][1]:] = 0; ww[span['skin'][1]:, 4] = 1
ji = np.argsort(-ww, 1)[:, :4]; jw = np.take_along_axis(ww, ji, 1); jw = np.round(jw / jw.sum(1, keepdims=True) * 255); jw[:, 0] += 255 - jw.sum(1)

head, chunks, at = dict(count=base, span=span, idx={}, units={}, people={}), [], 0
def put(a):
    global at
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); chunks.append(b); o = at; at += len(b); return [o, a.size]
head['uv'] = put(np.round(uv * 65535).astype('<u2')); head['weld'] = put(weld.astype('<u2')); head['ji'] = put(ji.astype('u1')); head['jw'] = put(jw.astype('u1'))
for n in idx: head['idx'][n] = put(idx[n].astype('<u2'))
for n in TM['targets']:
    if not n.startswith('expression/units/asian/'): continue
    d = np.einsum('vk,vkc->vc', wei, target(n, 1.)[ref]); i = np.nonzero(np.abs(d).max(1) > .002)[0]
    head['units'][n.split('/')[-1]] = [put(i.astype('<u2')), put(np.round(d[i] * 10000).astype('<i2'))]   # 10万分の1メートル
for v in WHO:
    P = body(v); M, O, J = pose(P); j2 = np.array(json.load(open(OUT + v['id'] + '.json'))['people'][0]['joints'])
    k = np.ptp(j2, 0)[1] / np.ptp(J, 0)[1]; off = (j2 - J * k).mean(0)
    X = np.zeros((base, 3)); s0, n0 = span['skin']; r = ref[:n0, 0]; X[:n0] = np.einsum('vij,vj->vi', M[r], P[r]) + O[r]
    c = X[sink].mean(0); X[sink] = c + (X[sink] - c) * [.72, 1, .72] + [0, -.28, -.1]
    for n in SMALL:
        s, c = span[n]; p = proxy(FILES[n], P); q = np.unique(np.concatenate([p['f'][:, i] for i in range(3)])); m, a = None, None
        vm = np.einsum('vk,vkij->vij', wei[s:s + c], M[ref[s:s + c]]); vo = np.einsum('vk,vki->vi', wei[s:s + c], O[ref[s:s + c]])
        # 分けた点の、元の番号
        f, u = p['f'], p['fu']
        if n == 'teeth': c0 = proxy(FILES[n], P0)['v']; z = c0[:, 2]; m = c0[f].mean(1)[:, 2] > z.min() + .55 * (z.max() - z.min()); f, u = f[m], u[m]
        X[s:s + c] = np.einsum('vij,vj->vi', vm, p['v'][split(f, u)[0]]) + vo
    X = X * k + off; head['people'][v['id']] = dict(pos=put(np.round(X / 2 * 32767).astype('<i2')), k=k, skin=v['skin'], sex=v['sex'], hits=float(np.abs(j2 - J * k - off).max()))
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); open(DEST + 'faces.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(chunks))
print('faces.bin', at // 1024, 'KB', {n: round(p['hits'], 5) for n, p in head['people'].items()})
# 画像
S = 2048
for n in sorted({v['skin'] for v in WHO}):
    a = Image.open(A + 'textures/skin_' + n + '.jpg').convert('RGB').resize((S, S), Image.LANCZOS)
    a.crop((int(lo[0] * S), int((1 - hi[1]) * S), int(hi[0] * S), int((1 - lo[1]) * S))).resize((768, 1024), Image.LANCZOS).save(DEST + 'face_' + n + '.webp', quality=84, method=6)
sm = np.zeros((512, 512, 4)); sm[..., :3] = .1
def cell(n, a): x, y, w, h = SMALL[n]; sm[y:y + h, x:x + w] = np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)) / 255.
cell('eye', tex('eyes_darkbrown.png', 512, None, True)); cell('teeth', tex('teeth_teeth_base.png', 512)); cell('tongue', tex('tongue_tongue01.jpg', 256))
for n, f in (('browM', 'eyebrows_eyebrow001.png'), ('browF', 'eyebrows_eyebrow010.png'), ('lash', 'eyelashes_eyelashes02.png')):
    a = tex(f, 512, BLACK, True); a[..., 3] *= 1.6; cell(n, a)
Image.fromarray((np.clip(sm, 0, 1) * 255).astype(np.uint8)).save(DEST + 'face_small.webp', quality=88, method=6, exact=True)
