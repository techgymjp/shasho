// 人の形を読み込み、関節を動かす。元の形は CC0（MakeHuman）。作り方は tools/assets/people.py
import * as THREE from '../vendor/three.module.min.js';

const { sin, cos, max, min, PI } = Math;
const mix = (a, b, k) => a + (b - a) * k;
const SHIRT = [[.95, .95, .95], [.16, .24, .42], [.75, .22, .18], [.24, .42, .34], [.92, .74, .32], [.30, .31, .34], [.55, .70, .86], [.62, .44, .60]];
const SUIT = [[1, 1, 1], [.62, .62, .66], [1.35, 1.28, 1.15], [.85, .95, 1.15], [.45, .45, .47]];
const BAGS = [0x2a1a12, 0x6a3a1e, 0x141416, 0x7d1f1a, 0x24344a];
import { Faces, LOOKS } from './faces.js';
const STAND = { type: 'steady', v: 0, tell: 0, seed: 0.5, state: 'in' };
const CROWD = ['suit', 'tee', 'boss', 'lady', 'pony', 'vest', 'long'];
export const SUN_DIR = new THREE.Vector3(0.8, 0.5, 0.22).normalize();

// いくつかの形を1つにまとめる
export function merge(list) {
  const g = new THREE.BufferGeometry(), p = [], n = [];
  for (const x of list) { const q = x.index ? x.toNonIndexed() : x; p.push(...q.attributes.position.array); n.push(...q.attributes.normal.array); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return g;
}
const tube = (pts, r, seg = 12, side = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, side);
export function rounded(w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}
const slab = (w, h, d, r, bevel = 0.012) => {
  const g = new THREE.ExtrudeGeometry(rounded(w - bevel * 2, h - bevel * 2, r), { depth: d - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -d / 2 + bevel);
  return g;
};

// [細かい形を使う距離, 中くらいの形を使う距離]。0=パソコン 1=スマホ 2=弱い端末
const FAR = [[20, 99], [9, 17], [4.5, 9]];
// 遠くて小さく見える人の姿勢は、2コマか3コマに1回だけ計算する: [2コマに1回の距離, 3コマに1回の距離]
const LAZY = [[24, 99], [12, 22], [7, 14]];

export class People {
  constructor(scene, light) { this.scene = scene; this.level = light ? 1 : 0; this.used = new Map(); this.free = {}; this.faces = new Faces(); this.tint = new THREE.Color(1, 1, 1); }

  build(buffer, textures, env) {
    const n = new Uint32Array(buffer, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n))), base = 4 + n;
    this.bones = head.bones; this.parents = head.parents; this.env = env; this.kind = {};
    for (const p of head.people) {
      const at = (k, T, size, norm) => new THREE.BufferAttribute(new T(buffer, base + p[k][0], p[k][1]), size, norm);
      const shared = {
        position: at('pos', Int16Array, 4, true), normal: at('nrm', Int8Array, 4, true), uv: at('uv', Uint16Array, 2, true),
        skinIndex: at('ji', Uint8Array, 4), skinWeight: at('jw', Uint8Array, 4, true), extra: at('ex', Uint8Array, 4, true),
      };
      const geo = (k) => { const g = new THREE.BufferGeometry(); Object.assign(g.attributes, shared); g.setIndex(at(k, Uint16Array, 1)); return g; };
      const J = p.joints.map((j) => new THREE.Vector3(...j));
      this.kind[p.id] = { near: geo('near'), far: geo('far'), min: geo('min'), J, map: textures[p.id], thigh: J[13].y - J[15].y, shin: J[15].y - J[17].y };
      this.free[p.id] = [];
    }
    const L = (c, r = 0.55, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMap: env });
    this.bagMat = BAGS.map((c) => L(c, 0.42));
    this.bagGeo = merge([slab(0.40, 0.28, 0.1, 0.03), slab(0.405, 0.11, 0.106, 0.02).translate(0, 0.085, 0), tube([[-0.08, 0.13, 0], [-0.07, 0.19, 0], [0.07, 0.19, 0], [0.08, 0.13, 0]], 0.01)]);
    // つえ
    this.cane = new THREE.Mesh(merge([new THREE.CylinderGeometry(0.011, 0.009, 0.8, 8).translate(0, -0.4, 0), tube([[0, -0.01, 0], [0, 0.03, 0.01], [0, 0.045, 0.06], [0, 0.03, 0.11]], 0.014)]), L(0x4a2c18, 0.4));
    // ベビーカー
    const wheel = (x, z) => new THREE.TorusGeometry(0.085, 0.022, 7, 18).rotateY(PI / 2).translate(x, 0.107, z);
    const frame = merge([...[-0.24, 0.24].flatMap((x) => [tube([[x, 0.98, -0.42], [x, 0.62, -0.1], [x, 0.12, 0.36]], 0.013), tube([[x, 0.58, 0.1], [x, 0.12, -0.24]], 0.013), wheel(x, 0.37), wheel(x, -0.25)]), tube([[-0.24, 0.98, -0.42], [0, 0.985, -0.43], [0.24, 0.98, -0.42]], 0.018)]);
    const hood = new THREE.SphereGeometry(0.27, 18, 10, 0, PI * 2, 0, PI * 0.5).scale(0.88, 0.85, 1).rotateX(-0.35).translate(0, 0.68, -0.02);
    const seat = merge([slab(0.4, 0.44, 0.07, 0.05).rotateX(-0.45).translate(0, 0.62, -0.08), slab(0.4, 0.36, 0.07, 0.05).rotateX(-1.45).translate(0, 0.42, 0.14), slab(0.38, 0.32, 0.1, 0.06).rotateX(-1.2).translate(0, 0.5, 0.17)]);
    this.stroller = new THREE.Group();
    const cloth = L(0x2b4a5e, 0.9), hoodMat = L(0x2b4a5e, 0.9); hoodMat.side = THREE.DoubleSide;
    this.stroller.add(new THREE.Mesh(frame, L(0x2a2c30, 0.35, 0.6)), new THREE.Mesh(hood, hoodMat), new THREE.Mesh(seat, cloth));
    this.scene.add(this.cane, this.stroller);
    this.cane.visible = this.stroller.visible = false;
    // 足元のやわらかい影
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,.72)'); gr.addColorStop(0.45, 'rgba(0,0,0,.36)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 0.95).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }), 48);
    this.shade.frustumCulled = false; this.shade.renderOrder = 1;
    this.scene.add(this.shade);
  }

  // 弱い端末では、映り込みのない軽い塗り方にする
  material(map, weak = this.level === 2) {
    const base = { map, alphaTest: 0.42, side: THREE.DoubleSide };
    const m = weak ? new THREE.MeshLambertMaterial(base) : new THREE.MeshStandardMaterial({ ...base, roughness: 0.78, envMap: this.env, envMapIntensity: 1.15 });
    const u = (m.userData.u = { uTint: { value: new THREE.Color(1, 1, 1) }, uSun: { value: 1 }, uDir: { value: new THREE.Vector3() } });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 extra; varying vec2 vEx;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvEx = extra.xy;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vEx; uniform vec3 uTint; uniform vec3 uDir; uniform float uSun;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), uTint, vEx.x);')
        .replace('#include <opaque_fragment>', 'float ao = vEx.y * vEx.y;\noutgoingLight = outgoingLight * mix(0.25, 1.0, ao) + diffuseColor.rgb * vec3(1.45, 1.27, 1.0) * uSun * ao * max(dot(normal, uDir), 0.0);\n#include <opaque_fragment>');
    };
    return m;
  }

  make(id) {
    const k = this.kind[id], b = this.bones.map((n, i) => { const o = new THREE.Bone(), p = this.parents[i]; o.position.copy(k.J[i]); if (p >= 0) o.position.sub(k.J[p]); return o; });
    this.parents.forEach((p, i) => { if (p >= 0) b[p].add(b[i]); });
    // 骨は scene に入れない。入れると、毎コマ同じ計算が二重に走る
    const root = new THREE.Group(); root.add(b[0]); root.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(b), mat = this.material(k.map), two = new THREE.Matrix4().makeScale(2, 2, 2);
    const mesh = (g) => { const m = new THREE.SkinnedMesh(g, mat); m.bind(sk, two); return this.still(m); };
    const bag = new THREE.Mesh(this.bagGeo, this.bagMat[0]);
    const o = { id, k, root, b, B: Object.fromEntries(this.bones.map((n, i) => [n, b[i]])), near: mesh(k.near), far: mesh(k.far), min: mesh(k.min), mat, bag };
    this.scene.add(o.near, o.far, o.min, bag);
    // 姿勢を計算したコマだけ、骨の情報を送り直す
    const send = sk.update.bind(sk); sk.update = () => { if (o.moved) { o.moved = false; send(); } };
    o.two = two; o.sk = sk; o.moved = true; o.age = 9; o.hug = 0;
    return o;
  }

  // 位置の計算がいらない形（頂点は骨だけで動く）
  still(m) { m.frustumCulled = m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; return m; }
  hide(o) { o.near.visible = o.far.visible = o.min.visible = o.bag.visible = false; if (o.bust) o.bust.visible = false; }
  // 画質の段を変える。塗り方が変わるときは、作ってある人をすべて塗り直す
  setLevel(n) {
    const redo = (n === 2) !== (this.level === 2); this.level = n;
    if (!redo) return;
    this.sun ??= new THREE.HemisphereLight(0xdfe8ee, 0x8d857a, 3.1);
    if (n === 2) this.scene.add(this.sun); else this.scene.remove(this.sun);
    const swap = (old) => { const m = this.material(old.map, n === 2); m.color.copy(old.color); m.alphaTest = old.alphaTest; m.userData.u.uTint.value.copy(old.userData.u.uTint.value); old.dispose(); return m; };
    for (const o of [...this.used.values(), ...Object.values(this.free).flat()]) { o.mat = swap(o.mat); for (const m of [o.near, o.far, o.min, o.bust]) if (m) m.material = o.mat; }
    if (this.faces.ready) for (const m of [this.faces.head, this.faces.bits]) m.material = swap(m.material);
  }

  get(r) {
    let o = this.used.get(r.id);
    if (o) return o;
    const id = r.type === 'cane' ? 'elder' : r.type === 'stroller' ? 'pony' : r.type === 'pair' ? 'long' : r.type === 'mate' ? 'vest' : CROWD[(r.id * 3 + Math.floor(r.seed * 3)) % CROWD.length];
    o = this.free[id].pop() ?? this.make(id);
    const t = (id === 'tee' || id === 'pony' ? SHIRT : SUIT), c = t[Math.floor(r.seed * 97) % t.length];
    o.mat.userData.u.uTint.value.setRGB(...c);
    o.bag.material = this.bagMat[Math.floor(r.seed * 41) % this.bagMat.length];
    o.size = 0.97 + ((r.seed * 13) % 1) * 0.06;
    this.used.set(r.id, o); r.look = id; o.age = 9;
    return o;
  }
  release(keep) {
    for (const [id, o] of this.used) if (!keep.has(id)) {
      this.hide(o);
      this.free[o.id].push(o); this.used.delete(id);
    }
  }
  // 遊び始める前に、使いそうな人数分を作っておく
  warm(n) { for (let i = 0; i < n; i++) for (const id of CROWD) { const o = this.make(id); this.hide(o); this.free[id].push(o); } }

  // 姿勢を決める。ph は歩みの位相（2πで左右1歩ずつ）
  pose(o, r, ph, time, tell) {
    const B = o.B, run = max(0, min(1, (r.v - 1.9) / 1.6)), go = min(1, r.v / 0.7), pushing = r.type === 'stroller', cane = r.type === 'cane';
    const hug = r.type === 'sprint' ? r.tell * min(1, 0.45 + tell * 0.55) : 0;
    const tired = r.type === 'quit' ? r.tell : 0, fast = r.type === 'sprint' && r.acted ? 1 : 0;
    const still = 1 - go, pant = r.state === 'stop' ? still : 0, back = r.back ? -1 : 1;
    const leg = (p) => {
      const c = cos(p), s = max(0, -sin(p - 0.2));
      const thigh = mix(0.04 + 0.4 * c, 0.24 + (0.68 + 0.14 * fast) * c, run) * go * (cane ? 0.62 : 1) * back;
      const knee = mix(0.07 + 0.95 * s, 0.3 + 1.6 * s, run) * go * (cane ? 0.75 : 1) + 0.03;
      return [thigh, knee, mix(0.25 * max(0, cos(p - PI)), 0.5 * max(0, cos(p - PI * 0.95)), run) * go];
    };
    const [l, rr] = [leg(ph), leg(ph + PI)];
    // 低いほうの足が床に着くように、腰の高さを決める
    const reach = (a) => o.k.thigh * cos(a[0]) + o.k.shin * cos(a[0] - a[1]);
    const hop = run * 0.05 * max(0, sin(2 * ph - 0.6));
    B.hips.position.y = o.k.J[0].y - (o.k.thigh + o.k.shin) + max(reach(l), reach(rr)) + hop - 0.012;
    B.hips.rotation.set(0, 0.1 * cos(ph) * go * (1 + run), 0.03 * sin(ph) * go);
    for (const [s, a] of [['L', l], ['R', rr]]) {
      B['thigh' + s].rotation.x = -a[0]; B['shin' + s].rotation.x = a[1];
      B['foot' + s].rotation.x = (a[0] - a[1]) * mix(0.75, 0.45, run) + a[2];
    }
    const twist = -0.16 * cos(ph) * go * (1 + run * 0.6) * (1 - hug * 0.6) * (1 - tired * 0.8);
    const lean = 0.02 + run * 0.13 + hug * 0.14 * tell + fast * 0.08 + tired * 0.12 * tell + pant * 0.1 + (cane ? 0.2 : 0) + (pushing ? 0.08 : 0);
    const breath = sin(time * (4.5 + r.seed) + r.seed * 9) * (0.02 * pant + 0.006);
    B.spine.rotation.set(lean * 0.55, twist * 0.5, 0);
    B.chest.rotation.set(lean * 0.45 + breath, twist, 0);
    B.neck.rotation.set(-lean * 0.35, -twist * 0.7, 0);
    B.head.rotation.set(-lean * 0.35 + tired * 0.38 * tell - hug * 0.05, -twist * 0.7, 0);
    // 腕。あきらめる人は、振りがだんだん消えていく
    const calm = 1 - min(0.96, tired * 0.94 * min(1, 0.4 + tell * 0.6));
    const swing = mix(0.42, 0.98, run) * go * calm, bend = mix(0.22, 1.62, run) * mix(0.18, 1, calm) + 0.08;
    for (const [s, sg, p] of [['L', 1, ph], ['R', -1, ph + PI]]) {
      const w = -cos(p) * swing;                       // 足と反対に振る
      let up = w - 0.12 * run, el = bend + max(0, w) * 0.35 * run, yaw = -sg * 0.25 * run, out = sg * 0.07;
      up = mix(up, 0.62, hug); el = mix(el, 1.72, hug); yaw = mix(yaw, -sg * 0.78, hug);
      if (pushing) { up = 0.62; el = 0.62; yaw = 0; out = 0; }
      if (cane && s === 'R') { up = 0.24 + 0.16 * cos(ph); el = 0.42; }
      if (r.type === 'pair' && !r.called && s === 'R' || r.type === 'mate' && s === 'L') { up = 2.35; el = 0.7 + 0.32 * sin(time * 6); out = sg * 0.35; yaw = 0; }
      B['arm' + s].rotation.set(-up, yaw, out); B['fore' + s].rotation.x = -el; B['hand' + s].rotation.set(0, 0, 0);
      B['clav' + s].rotation.set(0, sg * -0.1 * w, sg * (0.05 * hug + breath * 1.5));
    }
    return hug;
  }

  // 手を決まった場所へ届かせる（肩とひじの角度を逆算する）。to は足元を原点にした人の座標
  aim(o, s, to, hint) {
    const { B, root } = o, V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), J = o.k.J, i = s === 'L' ? 7 : 8;
    const S = B['arm' + s].getWorldPosition(V()), T = root.localToWorld(V().set(...to)), a = J[i].distanceTo(J[i + 2]) * o.size, b = J[i + 2].distanceTo(J[i + 4]) * o.size;
    const D = T.clone().sub(S), l = min(D.length(), (a + b) * 0.995), rq = root.getWorldQuaternion(Q());
    D.normalize(); const c = (a * a + l * l - b * b) / (2 * a * l), H = V().set(...hint).applyQuaternion(rq); H.addScaledVector(D, -H.dot(D)).normalize();
    const E = S.clone().addScaledVector(D, a * c).addScaledVector(H, a * Math.sqrt(max(0, 1 - c * c))), W = S.clone().addScaledVector(D, l);
    const turn = (bone, from, to2, rest) => {
      const q = Q().setFromUnitVectors(rest.clone().normalize().applyQuaternion(rq), to2.clone().sub(from).normalize()).multiply(rq);
      bone.quaternion.copy(bone.parent.getWorldQuaternion(Q()).invert().multiply(q)); bone.updateMatrixWorld(true);
    };
    turn(B['arm' + s], S, E, J[i + 2].clone().sub(J[i])); turn(B['fore' + s], E, W, J[i + 4].clone().sub(J[i + 2]));
  }
  // 窓ごしの顔の場面。k は表情の進み具合
  act(o, name, k, time) {
    const L = LOOKS[name], B = o.B, h = L.head, y = o.k.J[4].y, e = 1 - (1 - k) ** 3;
    B.neck.rotation.set(h[0] * 0.4 * e, h[1] * 0.4 * e, h[2] * 0.4 * e);
    B.head.rotation.set(h[0] * 0.6 * e + (L.pant ? 0.03 * sin(time * 9) : 0), h[1] * 0.6 * e, h[2] * 0.6 * e);
    if (L.pant) for (const s of ['clavL', 'clavR']) B[s].rotation.z = (s === 'clavL' ? 1 : -1) * (0.08 + 0.06 * sin(time * 9));
    if (L.hands === '' && !L.pant) for (const s of ['clavL', 'clavR']) B[s].rotation.z = (s === 'clavL' ? -1 : 1) * 0.12 * e;
    o.root.updateMatrixWorld(true);
    const from = (s, to) => { const r = [s * 0.2, y - 0.62, 0.12]; return to.map((v, i) => mix(r[i], v, e)); };
    const wrist = (s, x, yy, z) => { B['hand' + s].rotation.set(x * e, yy * e, z * e); B['hand' + s].updateMatrixWorld(true); };
    if (L.hands === 'cheeks') for (const [s, g] of [['L', 1], ['R', -1]]) { this.aim(o, s, from(g, [g * 0.098, y - 0.1, 0.15]), [g * 0.4, -1, 0.2]); wrist(s, 0.1, 0, g * 0.2); }
    if (L.hands === 'reach') { this.aim(o, 'R', from(-1, [-0.15, y - 0.1, 0.42]), [-0.6, -1, 0]); wrist('R', -0.9 + 0.12 * sin(time * 13), 0, 0); }
    if (L.hands === 'nape') { this.aim(o, 'R', from(-1, [-0.13, y + 0.02, -0.03]), [-1, 0.1, 0.3]); wrist('R', 0, 0, -0.5); }
    if (L.hands === 'wave') { this.aim(o, 'R', from(-1, [-0.19, y - 0.06, 0.14]), [-0.5, -1, -0.2]); wrist('R', 0, 1.4, 0.35 * sin(time * 10)); }
  }

  update(list, time, tell, sunAt) {
    this.faces.hide();
    const keep = new Set(); let n = 0;
    this.cane.visible = this.stroller.visible = false;
    this.m ??= new THREE.Matrix4(); const { v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion() } = this;
    Object.assign(this, { v1, v2, q1, q2 });
    for (const { r, x, y, z, yaw, ph, dist, act } of list) {
      keep.add(r.id);
      const o = this.get(r), [half, third] = LAZY[this.level];
      if (++o.age >= (act || dist < half ? 1 : dist < third ? 2 : 3)) {
        o.age = 0; o.moved = true; o.hug = this.pose(o, act ? STAND : r, ph, time, tell);
        o.root.position.set(x, y, z); o.root.rotation.y = yaw; o.root.scale.setScalar(o.size);
        o.root.updateMatrixWorld(true);
      }
      const hug = o.hug;
      o.mat.color.copy(this.tint);
      const [a, b] = FAR[this.level];
      o.near.visible = dist < a; o.far.visible = dist >= a && dist < b; o.min.visible = dist >= b; if (o.bust) o.bust.visible = false;
      o.mat.userData.u.uSun.value = sunAt(x, y); o.mat.userData.u.uDir.value.copy(this.sunView);
      if (act && this.faces.ready) {
        if (!o.bust) { o.bust = new THREE.SkinnedMesh(o.k.bust, o.mat); o.bust.bind(o.sk, o.two); this.still(o.bust); this.scene.add(o.bust); }
        o.near.visible = o.far.visible = o.min.visible = false; o.bust.visible = true;
        this.act(o, act.name, act.k, time); this.faces.show(o, act.name, act.k, time);
        this.eye = o.B.head.getWorldPosition(this.eye ?? new THREE.Vector3());
      }
      o.bag.visible = !!r.bag && !act && dist < (this.level === 2 ? 15 : 26);
      if (o.bag.visible) {
        const h = o.B.handR;
        v1.set(-0.01, -0.085, 0.02).applyMatrix4(h.matrixWorld); v1.y -= 0.185; h.getWorldQuaternion(q1);
        q2.setFromAxisAngle(v2.set(0, 1, 0), yaw); q1.slerp(q2, 0.75); q1.multiply(this.side ??= new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), PI / 2));
        v2.set(0, 0.02, 0.27).applyMatrix4(o.B.chest.matrixWorld); o.B.chest.getWorldQuaternion(q2);
        o.bag.position.lerpVectors(v1, v2, hug); o.bag.quaternion.slerpQuaternions(q1, q2, hug);
        o.bag.scale.setScalar(1 + 0.12 * hug * tell);
      }
      if (r.type === 'cane') { this.cane.visible = true; this.cane.position.set(0, -0.06, 0.02).applyMatrix4(o.B.handR.matrixWorld); this.cane.scale.y = max(0.6, (this.cane.position.y - y) / 0.81); this.cane.rotation.set(0.1 * cos(ph), yaw, 0); }
      if (r.type === 'stroller') { this.stroller.visible = true; this.stroller.position.set(x + sin(yaw) * 0.86, y, z + cos(yaw) * 0.86); this.stroller.rotation.y = yaw; }
      if (n < 48) this.shade.setMatrixAt(n++, this.m.makeRotationY(yaw).setPosition(x, y + 0.012, z));
    }
    this.shade.count = n; this.shade.instanceMatrix.needsUpdate = true;
    this.release(keep);
  }
}
