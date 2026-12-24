import * as THREE from '../vendor/three.module.min.js';

const DOOR_Z = -5.6, PITCH = 6.4, DOORS = 9, MAX = 26;
const C = {
  sky: 0x9fdcea, train: 0xf6efe0, band: 0x1f6f78, door: 0xf0563f, glass: 0x9fd4dc,
  floor: 0xcfc6b8, tile: 0xffc928, roof: 0x2f5d62, beam: 0xe9e2d3, stair: 0xb3a99a,
};
const SKIN = [0xffd9b8, 0xf2bf94, 0xc98d62, 0x8f5d3f];
const HAIR = [0x2a2024, 0x4a2f22, 0x7a4a2a, 0x1d2433, 0x9a9a9a];
const COAT = [0x2f6fb0, 0xf2a13a, 0x6b4f9e, 0x3f9a6b, 0xd9527a, 0x39465e, 0xe8e2d6, 0x2aa6a6];
const PANTS = [0x2b3145, 0x5a4a3f, 0x3c5a7a, 0x4b4b52];
const BAG = [0x8a3b1e, 0xd43d2a, 0x1c1c22, 0xffd23e];

// 動かない物は、色つきの1つの形にまとめて描く回数を減らす
class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  box(x, y, z, w, h, d, color) {
    const g = new THREE.BoxGeometry(w, h, d), o = this.p.length / 3, col = new THREE.Color(color);
    g.translate(x, y, z);
    this.p.push(...g.attributes.position.array);
    this.n.push(...g.attributes.normal.array);
    for (let k = 0; k < 24; k++) this.c.push(col.r, col.g, col.b);
    this.i.push(...Array.from(g.index.array, (v) => v + o));
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false;
    return m;
  }
}

export class View {
  constructor(canvas, light) {
    this.light = light;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.maxRatio = Math.min(window.devicePixelRatio || 1, light ? 1.5 : 2);
    this.ratio = this.maxRatio;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(C.sky);
    this.scene.fog = new THREE.Fog(C.sky, 26, 62);
    this.cam = new THREE.PerspectiveCamera(70, 1, 0.1, 80);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xe6d8ca, 2.3));
    const sun = new THREE.DirectionalLight(0xfff0d0, 1.9);
    sun.position.set(5, 7, 6);
    this.scene.add(sun);
    this.station();
    this.people();
    this.shift = 0;
    this.time = 0;
    this.phase = new Map();
  }

  station() {
    const b = new Builder(), glow = new Builder(), W = 1.8, H = 2.15;
    const wall = (z0, z1, y0, y1, col) => b.box(-0.08, (y0 + y1) / 2, (z0 + z1) / 2, 0.16, y1 - y0, Math.abs(z1 - z0), col);
    let from = 4;
    for (let i = 0; i < DOORS; i++) {
      const z = DOOR_Z - i * PITCH, a = z + W / 2, e = z - W / 2;
      wall(from, a, 0, H, C.train);
      b.box(0.005, 0.42, (from + a) / 2, 0.02, 0.5, from - a, C.band);
      const mid = i ? (from + a) / 2 : -2, len = i ? 2.3 : 2.6;
      b.box(0.005, 1.5, mid, 0.03, 0.86, len + 0.14, 0xffffff);
      glow.box(0.012, 1.5, mid, 0.03, 0.74, len, 0x4d8f9f);
      glow.box(0.02, 1.62, mid + len * 0.2, 0.03, 0.3, len * 0.35, 0x86c3cd);
      from = e;
    }
    wall(from, from - 6, 0, H, C.train);
    wall(4, from - 6, H, 2.95, C.train);
    b.box(0.01, 2.5, -26, 0.03, 0.13, 62, C.band);
    b.box(-1.5, 3.02, -26, 3, 0.18, 62, 0xc9d0cf);
    // 車内
    glow.box(-1.5, -0.04, -26, 2.9, 0.08, 62, 0xc99a63);
    glow.box(-2.9, 1.3, -26, 0.1, 2.9, 62, 0xffe9bd);
    glow.box(-1.5, 2.6, -26, 2.8, 0.06, 62, 0xfff6dc);
    glow.box(-2.6, 0.45, -26, 0.5, 0.5, 60, 0x3f9a8c);
    b.box(-1.1, 1.3, DOOR_Z - 0.6, 0.05, 2.6, 0.05, 0xdddddd);
    // 線路側のすき間、ホーム
    b.box(0.09, -0.4, -26, 0.1, 0.5, 62, 0x3a3a42);
    b.box(4.4, -0.2, -26, 8.5, 0.4, 62, C.floor);
    for (let i = 0; i < 16; i++) b.box(4.4, 0.002, 2 - i * 3.2, 8.5, 0.01, 0.05, 0xb9af9f);
    b.box(0.28, 0.006, -26, 0.2, 0.012, 62, 0xffffff);
    b.box(1.0, 0.008, -26, 0.36, 0.016, 62, C.tile);
    b.box(0.5, 0.012, DOOR_Z, 0.75, 0.02, W, 0xffe07a);
    // 階段
    for (let i = 0; i < 16; i++) {
      const h = 0.24 * (i + 1);
      b.box(3.4, h / 2, -28.2 - i * 0.36, 3.6, h, 0.36, i % 2 ? C.stair : 0xa3998a);
      b.box(3.4, h + 0.005, -28.05 - i * 0.36, 3.6, 0.02, 0.06, C.tile);
    }
    for (const x of [1.45, 5.35]) b.box(x, 1.9, -31, 0.25, 3.8, 6, 0xf3ecdd);
    b.box(3.4, 2.6, -34.6, 8.6, 5.2, 0.3, 0x3f5f66);
    glow.box(3.4, 4.3, -34, 3.4, 1.1, 0.2, 0xffe9bd);
    glow.box(3.4, 3.72, -27.7, 3.4, 0.62, 0.14, 0x1f6f78);
    for (let i = 0; i < 4; i++) glow.box(2.75 + i * 0.36, 3.53 + i * 0.12, -27.6, 0.36, 0.1, 0.06, 0xffffff);
    // 屋根と柱
    b.box(5, 4.35, -14, 7.4, 0.16, 32, C.roof);
    for (let i = 0; i < 7; i++) {
      const z = -1 - i * 4.4;
      b.box(5, 4.18, z, 7.4, 0.2, 0.2, C.beam);
      b.box(6.3, 2.1, z, 0.26, 4.2, 0.26, C.beam);
      b.box(6.3, 0.55, z, 0.3, 1.1, 0.3, C.roof);
      glow.box(3, 4.2, z - 2.2, 0.22, 0.06, 2.4, 0xffffff);
    }
    // いす、自動販売機
    for (const z of [-9.8, -18.6]) {
      for (let i = 0; i < 3; i++) { b.box(6.4, 0.45, z - i * 0.62, 0.5, 0.08, 0.5, 0xf2a13a); b.box(6.68, 0.8, z - i * 0.62, 0.08, 0.6, 0.5, 0xf2a13a); }
      b.box(6.4, 0.2, z - 0.62, 0.1, 0.4, 1.6, 0x555555);
    }
    b.box(6.6, 0.95, -14.4, 0.8, 1.9, 1.1, 0xf6efe0);
    glow.box(6.18, 1.3, -14.4, 0.04, 0.8, 0.9, 0xbfeaf0);
    for (let i = 0; i < 8; i++) glow.box(6.15, 1.12 + (i % 2) * 0.36, -14.05 - (i >> 1) * 0.23, 0.05, 0.24, 0.12, [0xf0563f, 0x2f6fb0, 0xffc928, 0x3f9a6b][i % 4]);
    // 向こう側の町
    for (let i = 0; i < 9; i++) b.box(13 + (i % 3) * 2.4, 1 + (i * 7 % 4), -3 - i * 6, 4, 5 + (i * 5 % 4) * 1.6, 5, [0xe9d8c0, 0xc5dfe0, 0xf3c9a8][i % 3]);
    b.box(9.6, 0.1, -26, 0.15, 1.6, 62, 0xd9e6e2);
    b.box(17, -2, -26, 18, 2, 62, 0x8fae7d);
    this.world = new THREE.Group();
    this.world.add(b.mesh(new THREE.MeshLambertMaterial({ vertexColors: true })));
    this.world.add(glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })));
    this.scene.add(this.world);

    const inst = (g, mat) => { const m = new THREE.InstancedMesh(g, mat, DOORS * 2); m.frustumCulled = false; this.scene.add(m); return m; };
    this.panel = inst(new THREE.BoxGeometry(0.08, 2.12, 0.9), new THREE.MeshLambertMaterial({ color: C.door }));
    this.pane = inst(new THREE.BoxGeometry(0.1, 0.92, 0.52), new THREE.MeshBasicMaterial({ color: C.glass }));
    this.edge = inst(new THREE.BoxGeometry(0.1, 2.12, 0.06), new THREE.MeshBasicMaterial({ color: 0x2a2024 }));
    this.lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.42), new THREE.MeshBasicMaterial({ color: 0x553333 }));
    this.lamp.position.set(0.08, 2.32, DOOR_Z);
    this.scene.add(this.lamp);
    this.lastClose = -1;
  }

  people() {
    const seg = this.light ? 8 : 14, L = (c) => new THREE.MeshLambertMaterial({ color: c ?? 0xffffff });
    const limb = (r, len) => { const g = new THREE.CapsuleGeometry(r, len, 3, seg); g.translate(0, -len / 2, 0); return g; };
    const ball = (r) => new THREE.SphereGeometry(r, seg + 4, seg);
    const hair = new THREE.SphereGeometry(0.295, seg + 4, seg, 0, Math.PI * 2, 0, Math.PI * 0.56);
    hair.rotateX(-0.42);
    const shade = new THREE.CircleGeometry(0.42, 16); shade.rotateX(-Math.PI / 2);
    const shoe = ball(0.12); shoe.scale(0.85, 0.65, 1.4); shoe.translate(0, -0.6, 0.06);
    const hand = ball(0.085); hand.translate(0, -0.5, 0);
    const def = {
      body: [new THREE.CapsuleGeometry(0.235, 0.34, 4, seg + 4), L(), 1], head: [ball(0.275), L(), 1], hair: [hair, L(), 1],
      eye: [ball(0.036), new THREE.MeshBasicMaterial({ color: 0x241c20 }), 2],
      mouth: [ball(0.045), new THREE.MeshBasicMaterial({ color: 0x8c3b34 }), 1],
      arm: [limb(0.078, 0.4), L(), 2], hand: [hand, L(), 2], leg: [limb(0.098, 0.5), L(), 2], shoe: [shoe, L(0x33272b), 2],
      bag: [new THREE.BoxGeometry(0.46, 0.34, 0.15), L(), 1], strap: [new THREE.TorusGeometry(0.1, 0.022, 4, 8, Math.PI), L(0x33272b), 1],
      shade: [shade, new THREE.MeshBasicMaterial({ color: 0x3a2b30, transparent: true, opacity: 0.25, depthWrite: false }), 1],
    };
    this.parts = {};
    for (const [k, [g, m, n]] of Object.entries(def)) {
      const mesh = new THREE.InstancedMesh(g, m, MAX * n);
      mesh.frustumCulled = false; mesh.count = 0;
      if (k === 'shade') mesh.renderOrder = 1;
      this.scene.add(mesh); this.parts[k] = mesh;
    }
    // 計算用の骨組み。画面には出さず、位置だけを借りる
    const N = () => new THREE.Object3D(), j = (this.j = { root: N(), torso: N(), head: N(), bag: N(), arm: [N(), N()], leg: [N(), N()], eye: [N(), N()], mouth: N(), shade: N(), body: N() });
    j.root.scale.setScalar(1.12);
    j.root.add(j.torso, ...j.leg);
    j.torso.position.y = 0.7;
    j.torso.add(j.body, j.head, j.bag, ...j.arm);
    j.body.position.y = 0.3;
    j.head.position.y = 0.92;
    j.head.add(...j.eye, j.mouth);
    [-1, 1].forEach((s, i) => { j.leg[i].position.set(s * 0.115, 0.68, 0); j.eye[i].position.set(s * 0.1, 0.0, 0.256); });
    this.path = new THREE.CatmullRomCurve3([
      [-1.9, 0, DOOR_Z + 0.2], [0, 0, DOOR_Z], [1.25, 0, DOOR_Z - 0.9], [2.35, 0, DOOR_Z - 4.4], [3.2, 0, -20], [3.4, 0, -27.9], [3.4, 3.8, -33.8], [3.4, 3.8, -40],
    ].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35);
    this.path.arcLengthDivisions = 300;
    this.len = this.path.getLength();
    // ドアの位置(d=0)が、道のりのどこにあたるかを求める
    let u = 0; const v = new THREE.Vector3();
    while (this.path.getPointAt(u, v).x < 0) u += 0.0005;
    this.doorAt = u * this.len;
    this.table = Array.from({ length: 241 }, (_, i) => this.path.getPointAt(i / 240));
    this.col = new THREE.Color();
  }

  place(d, lane, out) {
    const at = (s) => {
      const k = Math.max(0, Math.min(239.99, ((s + this.doorAt) / this.len) * 240)), i = Math.floor(k), f = k - i;
      const a = this.table[i], b = this.table[i + 1];
      return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f];
    };
    const p = at(d), q = at(d - 0.5), dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1;
    const w = lane * (0.36 + Math.min(1.1, Math.max(0, d) * 0.13));
    out.x = p[0] - (dz / l) * w; out.y = p[1]; out.z = p[2] + (dx / l) * w;
    out.yaw = Math.atan2(dx, dz);
    return out;
  }

  size(w, h) {
    this.w = w; this.h = h;
    this.r.setPixelRatio(this.ratio);
    this.r.setSize(w, h, false);
    const a = w / h;
    this.cam.aspect = a;
    this.cam.fov = Math.min(80, Math.max(56, (2 * Math.atan(Math.tan(0.355) / a) * 180) / Math.PI));
    this.cam.updateProjectionMatrix();
  }
  // 重いときは、画面の細かさを自動で下げる
  slower() {
    if (this.ratio <= 0.8) return;
    this.ratio = Math.max(0.8, this.ratio * 0.82);
    this.size(this.w, this.h);
  }

  put(name, k, obj, color) {
    const m = this.parts[name];
    m.setMatrixAt(k, obj.matrixWorld);
    if (color !== undefined) m.setColorAt(k, this.col.setHex(color));
  }

  draw(round, dt, onStep, tellSize = 1) {
    this.time += dt;
    const { j } = this, pos = {};
    let n = 0, bags = 0;
    for (const r of round.runners) {
      if (n >= MAX) break;
      if (r.d > 34) continue;
      this.place(r.d, r.lane, pos);
      let ph = this.phase.get(r.id) ?? r.seed * 6.28;
      const before = Math.floor(ph / Math.PI);
      ph += (dt * r.v * Math.PI) / (0.5 + r.v * 0.17);
      this.phase.set(r.id, ph);
      if (r.v > 0.4 && Math.floor(ph / Math.PI) !== before && r.state !== 'in') onStep?.(r, pos.x);

      const run = Math.min(1, r.v / 4), s = Math.sin(ph), halted = r.v < 0.3;
      const hug = r.type === 'sprint' ? Math.min(1, r.tell * Math.min(1, 0.45 + tellSize * 0.55)) : 0;
      const tired = r.type === 'quit' ? r.tell : 0;
      const swing = 1.25 * run * (1 - Math.min(0.97, tired * 0.93 * Math.min(1, 0.4 + tellSize * 0.6)));
      j.root.position.set(pos.x, pos.y + Math.abs(Math.cos(ph)) * 0.09 * run, pos.z);
      if (r.bump) j.root.position.x += Math.sin(r.bump * Math.PI) * 0.4;
      j.root.rotation.y = pos.yaw;
      j.torso.rotation.set(0.06 + run * 0.13 + hug * 0.2 * tellSize + tired * 0.16 * tellSize + (halted ? 0.12 + Math.sin(this.time * 7 + r.seed * 9) * 0.04 : 0), s * 0.12 * run, 0);
      j.head.rotation.set(tired * 0.45 * tellSize - hug * 0.15, 0, 0);
      j.leg[0].rotation.x = s * (0.15 + 0.85 * run) * (halted ? 0 : 1);
      j.leg[1].rotation.x = -j.leg[0].rotation.x;
      j.arm.forEach((a, i) => {
        const side = i ? 1 : -1, w = (i ? 1 : -1) * s * swing;
        a.position.set(side * 0.27, 0.55, 0);
        a.rotation.set(w * (1 - hug) - 1.15 * hug, 0, side * (0.32 * (1 - tired * 0.8)) * (1 - hug) - side * 0.75 * hug);
      });
      const g = 1 - hug, aw = j.arm[1].rotation.x;
      j.bag.position.set(0.44 * g, (0.55 - 0.62 * Math.cos(aw)) * g + 0.33 * hug, -0.62 * Math.sin(aw) * g + 0.36 * hug);
      j.bag.rotation.set(aw * 0.5 * g, 1.57 * g, 0);
      j.bag.scale.setScalar(1 + 0.25 * hug * tellSize);
      j.eye[0].scale.y = j.eye[1].scale.y = halted ? 1.7 : tired > 0.6 ? 0.45 : 1;
      j.mouth.position.set(0, -0.11, 0.245);
      j.mouth.scale.set(1, halted || run > 0.6 ? 1.1 : 0.4, 0.5);
      j.root.updateMatrixWorld(true);
      j.shade.position.set(pos.x, pos.y + 0.03, pos.z);
      j.shade.updateMatrixWorld();

      const q = r.id * 7 + 3, skin = SKIN[q % 11 % 4], coat = COAT[(r.id * 5) % 8];
      this.put('body', n, j.body, coat); this.put('head', n, j.head, skin); this.put('hair', n, j.head, HAIR[q % 5]);
      this.put('mouth', n, j.mouth); this.put('shade', n, j.shade);
      for (let i = 0; i < 2; i++) {
        const k = n * 2 + i;
        this.put('eye', k, j.eye[i]); this.put('arm', k, j.arm[i], coat); this.put('hand', k, j.arm[i], skin);
        this.put('leg', k, j.leg[i], PANTS[q % 4]); this.put('shoe', k, j.leg[i]);
      }
      if (r.bag) {
        this.put('bag', bags, j.bag, BAG[(r.id * 3) % 4]);
        j.shade.position.copy(j.bag.position).y += 0.17; // 持ち手の位置に借りる
        j.shade.rotation.copy(j.bag.rotation); j.shade.scale.setScalar(1);
        j.shade.updateMatrix(); j.shade.matrixWorld.multiplyMatrices(j.torso.matrixWorld, j.shade.matrix);
        this.put('strap', bags, j.shade); j.shade.rotation.set(0, 0, 0);
        bags++;
      }
      n++;
    }
    if (this.phase.size > 120) for (const id of this.phase.keys()) if (!round.runners.some((r) => r.id === id)) this.phase.delete(id);
    for (const [k, m] of Object.entries(this.parts)) {
      m.count = k === 'bag' || k === 'strap' ? bags : ['eye', 'arm', 'hand', 'leg', 'shoe'].includes(k) ? n * 2 : n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    if (round.close !== this.lastClose) {
      this.lastClose = round.close;
      const m = new THREE.Matrix4();
      for (let i = 0; i < DOORS; i++) for (const s of [0, 1]) {
        const side = s ? 1 : -1, z = DOOR_Z - i * PITCH + side * (0.45 + 0.92 * (1 - round.close)), k = i * 2 + s;
        this.panel.setMatrixAt(k, m.makeTranslation(0.05, 1.07, z));
        this.pane.setMatrixAt(k, m.makeTranslation(0.05, 1.45, z));
        this.edge.setMatrixAt(k, m.makeTranslation(0.05, 1.07, z - side * 0.43));
      }
      for (const x of [this.panel, this.pane, this.edge]) x.instanceMatrix.needsUpdate = true;
    }
    const busy = round.door === 'closing' || round.door === 'opening';
    this.lamp.material.color.setHex(busy && Math.floor(this.time * 7) % 2 ? 0xffe14a : busy ? 0xff5a3c : round.door === 'closed' ? 0x4be08a : 0x7a3a34);

    const sway = Math.sin(this.time * 0.7) * 0.012;
    this.cam.position.set(2.62 + sway, 2.75, -this.shift);
    this.cam.lookAt(1.12 + sway, 0.95, -7 - this.shift);
    this.r.render(this.scene, this.cam);
  }
}
