// 「あと一歩の顔」。細かい頭の形と、目・眉・口を1つずつ動かす表情。素材の作り方は tools/assets/faces.py
import * as THREE from '../vendor/three.module.min.js';

const both = (n, v, w = v) => ({ [`eye-left-${n}`]: v, [`eye-right-${n}`]: w });
const brow = (n, v, w = v) => ({ [`eyebrows-left-${n}`]: v, [`eyebrows-right-${n}`]: w });
// 表情の強さ（1が元のデータどおり。大きくすると大げさになる）と、頭の向き、目線、手の位置
export const LOOKS = {
  shock: { u: { 'mouth-open': 1.5, ...both('opened-up', 2.3), ...brow('up', 1.9), ...brow('inner-up', 0.8), 'mouth-depression': 0.4 }, head: [0.02, 0, 0], hands: 'cheeks' },
  reach: { u: { 'mouth-open': 0.9, ...both('opened-up', 1.5), ...brow('inner-up', 2.2), 'mouth-depression-retraction': 1, 'neck-platysma': 0.8 }, head: [-0.06, 0, 0.12], hands: 'reach' },
  whistle: { u: { 'mouth-pursing': 1.15, 'mouth-protusion': 0.5, ...brow('up', 1.5), ...both('opened-up', 0.3) }, head: [-0.12, 0.42, 0.06], gaze: [0.5, 0.25], hands: 'nape', sweat: 1 },
  sulk: { u: { 'mouth-depression': 1.6, 'mouth-elevation': 0.9, ...brow('inner-up', 2.2), ...both('slit', 0.5) }, head: [0.2, 0, -0.16], gaze: [0, 0.32], hands: '' },
  pant: { u: { 'mouth-open': 1.1, 'mouth-retraction': 0.5, ...both('closure', 1), ...brow('down', 0.9), 'nose-left-dilatation': 1.5, 'nose-right-dilatation': 1.5 }, head: [-0.22, 0, 0.1], hands: '', pant: 1, sweat: 1 },
  grin: { u: { 'mouth-corner-puller': 1.4, 'mouth-retraction': 0.9, 'mouth-parling': 1.2, ...both('closure', 1, 0.1), ...both('opened-up', 0, 1.6), ...brow('up', 0.1, 2) }, head: [0.04, -0.1, -0.14], hands: 'wave', sweat: 1 },
};
export const LOOK_NAMES = Object.keys(LOOKS);
const SKINS = ['young_asian_male', 'middleage_asian_male', 'young_asian_female'];

export class Faces {
  // 遊び始めたあと、裏で読み込む。間に合わなければ顔の場面を出さないだけ
  async load(url, tex, people) {
    const [buf, small, ...skins] = await Promise.all([fetch(url('faces.bin')).then((r) => { if (!r.ok) throw new Error('faces'); return r.arrayBuffer(); }), tex('face_small.webp'), ...SKINS.map((k) => tex(`face_${k}.webp`))]);
    const n = new Uint32Array(buf, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = 4 + n;
    const get = (T, [o, c]) => new T(buf, at + o, c);
    this.h = h; this.count = h.count; this.weld = get(Uint16Array, h.weld);
    this.units = Object.fromEntries(Object.entries(h.units).map(([k, [i, d]]) => [k, [get(Uint16Array, i), get(Int16Array, d)]]));
    this.base = Object.fromEntries(Object.entries(h.people).map(([k, p]) => [k, get(Int16Array, p.pos)]));
    this.skin = Object.fromEntries(SKINS.map((k, i) => [k, skins[i]]));
    this.pos = new Float32Array(h.count * 3); this.nrm = new Float32Array(h.count * 3); this.sum = new Float32Array((Math.max(...this.weld) + 1) * 3);
    const uv = get(Uint16Array, h.uv), ex = new Uint8Array(h.count * 4).fill(255), [, ns] = h.span.skin;
    this.inner = new Uint8Array(ns);
    // 口の中は暗く、歯は少し暗く
    for (let i = 0; i < ns; i++) { ex[i * 4] = 0; const x = uv[i * 2] / 65535, y = uv[i * 2 + 1] / 65535; if (y > 0.835 && x > 0.3) { ex[i * 4 + 1] = 90; this.inner[i] = 1; } }
    for (let i = ns; i < h.count; i++) { ex[i * 4] = 0; ex[i * 4 + 1] = i < h.span.teeth[0] ? 235 : i < h.span.browM[0] ? 205 : 255; }
    const attrs = {
      position: new THREE.BufferAttribute(this.pos, 3), normal: new THREE.BufferAttribute(this.nrm, 3), uv: new THREE.BufferAttribute(uv, 2, true),
      skinIndex: new THREE.BufferAttribute(get(Uint8Array, h.ji), 4), skinWeight: new THREE.BufferAttribute(get(Uint8Array, h.jw), 4, true), extra: new THREE.BufferAttribute(ex, 4, true),
    };
    const mesh = (map, names) => {
      const g = new THREE.BufferGeometry(); Object.assign(g.attributes, attrs);
      const m = new THREE.SkinnedMesh(g, people.material(map)); m.frustumCulled = false; m.visible = false; m.bindMode = 'detached';
      m.userData.sets = names.map((list) => { const a = list.map((k) => get(Uint16Array, h.idx[k])), all = new Uint16Array(a.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of a) { all.set(x, o); o += x.length; } return new THREE.BufferAttribute(all, 1); });
      g.setIndex(m.userData.sets[0]); people.scene.add(m); return m;
    };
    this.head = mesh(skins[0], [['skin']]);
    this.bits = mesh(small, [['eye', 'teeth', 'tongue', 'browM'], ['eye', 'teeth', 'tongue', 'browF', 'lash']]);
    this.head.material.roughness = 0.55; this.bits.material.roughness = 0.35; this.bits.material.alphaTest = 0.35;
    const drop = new THREE.SphereGeometry(0.0075, 12, 10); const p = drop.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { const k = p.getY(i) / 0.0075; p.setXYZ(i, p.getX(i) * (1 - k * 0.75), p.getY(i) * 2.1, p.getZ(i) * (1 - k * 0.75)); }
    drop.computeVertexNormals();
    this.drop = new THREE.Mesh(drop, new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.05, transparent: true, opacity: 0.8, envMap: people.env, envMapIntensity: 1.6 }));
    this.drop.visible = false; people.scene.add(this.drop);
    // 体のほうは、頭だけを抜いた形を使う
    for (const [id, k] of Object.entries(people.kind)) {
      if (!this.base[id]) continue;
      const q = k.near.attributes.uv, ix = k.near.index.array, keep = [], py = (i) => k.near.attributes.position.getY(i) * 2;
      const cut = (i) => { const x = q.getX(i), y = q.getY(i); return (x > 0.6255 && y < 0.4995) || (y > 0.9375 && x < 0.1875); };
      for (let i = 0; i < ix.length; i += 3) if (!(cut(ix[i]) && cut(ix[i + 1]) && cut(ix[i + 2])) || Math.min(py(ix[i]), py(ix[i + 1]), py(ix[i + 2])) < k.J[3].y + 0.02) keep.push(ix[i], ix[i + 1], ix[i + 2]);
      k.bust = new THREE.BufferGeometry(); Object.assign(k.bust.attributes, k.near.attributes); k.bust.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1));
    }
    this.ready = true;
  }

  hide() { if (this.ready) this.head.visible = this.bits.visible = this.drop.visible = false; }

  // k: 0=ふつうの顔 → 1=表情いっぱい
  show(o, name, k, time) {
    const L = LOOKS[name], P = this.h.people[o.id], b = this.base[o.id], pos = this.pos, sum = this.sum, nrm = this.nrm, s = P.k / 10000;
    for (let i = 0; i < pos.length; i++) pos[i] = (b[i] / 32767) * 2;
    const add = (n, w) => { const [ix, d] = this.units[n]; for (let j = 0; j < ix.length; j++) { const i = ix[j] * 3; pos[i] += d[j * 3] * s * w; pos[i + 1] += d[j * 3 + 1] * s * w; pos[i + 2] += d[j * 3 + 2] * s * w; } };
    for (const [n, w] of Object.entries(L.u)) add(n, w * k * (L.pant && n === 'mouth-open' ? 0.75 + 0.25 * Math.sin(time * 9) : 1));
    // 大きく口を動かしても、歯や口の中が頬から出ないように内側へ寄せる
    const tight = 1 - (L.tight ?? 0.4) * k, { teeth, tongue, skin } = this.h.span, sag = (L.u['mouth-open'] ?? 0) * 0.008 * k;
    for (let i = teeth[0]; i < tongue[0] + tongue[1]; i++) { pos[i * 3] *= tight; pos[i * 3 + 2] -= 0.004 * k; if (i >= tongue[0]) pos[i * 3 + 1] -= sag; }
    for (let i = 0; i < skin[1]; i++) if (this.inner[i]) pos[i * 3] *= tight;
    // 目線：目玉をそれぞれの中心で回す
    const [e0, en] = this.h.span.eye, [gx, gy] = L.gaze ?? [0, 0];
    if (gx || gy) for (const side of [1, -1]) {
      const c = [0, 0, 0]; let n = 0;
      for (let i = e0; i < e0 + en; i++) if (b[i * 3] * side > 0) { for (let a = 0; a < 3; a++) c[a] += pos[i * 3 + a]; n++; }
      const [cx, cy, cz] = c.map((v) => v / n), ca = Math.cos(gx * k), sa = Math.sin(gx * k), cb = Math.cos(gy * k), sb = Math.sin(gy * k);
      for (let i = e0; i < e0 + en; i++) if (b[i * 3] * side > 0) {
        const x = pos[i * 3] - cx, y = pos[i * 3 + 1] - cy, z = pos[i * 3 + 2] - cz, y2 = y * cb - z * sb, z2 = y * sb + z * cb;
        pos[i * 3] = cx + x * ca + z2 * sa; pos[i * 3 + 1] = cy + y2; pos[i * 3 + 2] = cz - x * sa + z2 * ca;
      }
    }
    this.bits.geometry.setIndex(this.bits.userData.sets[P.sex === 'female' ? 1 : 0]);
    sum.fill(0);
    for (const m of [this.head, this.bits]) {
      const ix = m.geometry.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const A = ix[i] * 3, B = ix[i + 1] * 3, C = ix[i + 2] * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (let c = 0; c < 3; c++) { const w = this.weld[ix[i + c]] * 3; sum[w] += nx; sum[w + 1] += ny; sum[w + 2] += nz; }
      }
    }
    for (let i = 0; i < this.count; i++) { const w = this.weld[i] * 3, l = Math.hypot(sum[w], sum[w + 1], sum[w + 2]) || 1; nrm[i * 3] = sum[w] / l; nrm[i * 3 + 1] = sum[w + 1] / l; nrm[i * 3 + 2] = sum[w + 2] / l; }
    this.head.material.map = this.skin[P.skin];
    for (const m of [this.head, this.bits]) {
      m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true;
      m.bind(o.near.skeleton, this.one ??= new THREE.Matrix4()); m.visible = true;
      m.material.color.copy(o.mat.color);
      m.material.userData.u.uSun.value = o.mat.userData.u.uSun.value; m.material.userData.u.uDir.value.copy(o.mat.userData.u.uDir.value);
    }
    this.drop.visible = !!L.sweat && k > 0.3;
    if (L.sweat) { const j = o.k.J[4]; this.drop.position.set(0.07 - j.x, 0.085 - ((time * 0.02) % 0.05), 0.095 - j.z).applyMatrix4(o.B.head.matrixWorld); }
  }
}
