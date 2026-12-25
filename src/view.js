// 画面。ホームと電車の形と光は、tools/assets/station.py で前もって計算してある
import * as THREE from '../vendor/three.module.min.js';
import { People, SUN_DIR, rounded } from './people.js';

const DOOR_Z = -5.6, PITCH = 6.4, DOORS = 9, W = 1.8, H = 2.05;
// 質感: [ざらつき, 金属らしさ, でこぼこ]
const LOOK = {
  floor: [0.42, 0, 1], tactile: [0.6, 0, 1], edge: [0.7, 0], steel: [0.3, 0.5, 1], ribs: [0.36, 0.5, 1], concrete: [0.9, 0, 1], deck: [0.55, 0.1, 1],
  paint: [0.5, 0], stair: [0.75, 0], lino: [0.45, 0], seat: [0.95, 0], ballast: [0.95, 0, 1], city: [0.9, 0], signs: [0.4, 0],
  coral: [0.35, 0, 0, 0xc93a22], teal: [0.35, 0, 0, 0x0f5058], rubber: [0.8, 0, 0, 0x16171a], dark: [0.5, 0, 0, 0x2a2e31], panel: [0.6, 0, 0, 0xe6e2d6], orange: [0.45, 0, 0, 0xd9731a],
};
const RIDERS = [[-1.0, -5.0, 1.3], [-1.5, -6.1, 0.4], [-1.9, -4.3, 2.2], [-0.95, -11.6, 1.6], [-1.6, -12.4, 0.9], [-1.25, -18.2, 1.2]].map(([x, z, yaw], i) => ({ id: 90001 + i, type: 'rider', seed: (i * 0.37 + 0.11) % 1, x, z, yaw, v: 0, d: -1, state: 'in', tell: 0, lane: 0 }));
const HERO_Z = DOOR_Z - W / 4, lerp = (a, b, k) => a + (b - a) * k;
// 駅ごとの [空の色, 光の色, 明るさ]。夜明けから昼前まで
const HOURS = [
  [[1.05, 0.6, 0.66], [0.86, 0.8, 1.06], 0.8], [[1.7, 1.0, 0.66], [1.14, 0.94, 0.78], 0.92], [[1.9, 1.5, 1.15], [1.08, 0.98, 0.88], 1],
  [[2.1, 2.1, 2.1], [1, 1, 1], 1], [[2.0, 2.15, 2.3], [0.98, 1, 1.03], 1.05], [[1.5, 1.95, 2.5], [1, 1.01, 1.02], 1.12],
];
const PEOPLE = ['suit', 'boss', 'tee', 'vest', 'lady', 'pony', 'long', 'elder'];
const url = (f) => new URL('../assets/' + f, import.meta.url).href;

export class View {
  constructor(canvas, light, level = light ? 1 : 0) {
    this.light = light; this.level = 0; this.wish = level;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: level < 2, powerPreference: 'high-performance' });
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.12;
    this.ratio = Math.min(window.devicePixelRatio || 1, level === 2 ? 1 : light ? 1.5 : 2);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xc3d3dc, 30, 150);
    this.cam = new THREE.PerspectiveCamera(70, 1, 0.1, 220);
    this.people = new People(this.scene, light);
    this.shift = 0; this.time = 0; this.act = null; this.shutter = 0; this.expo = 1.12; this.phase = new Map();
    this.sets = {}; this.scene.matrixAutoUpdate = false;
    const main = this.curve([[-1.9, 0, DOOR_Z + 0.2], [0, 0, DOOR_Z], [1.25, 0, DOOR_Z - 0.9], [2.35, 0, DOOR_Z - 4.4], [3.1, 0, -20], [3.4, 0, -27.9], [3.4, 3.78, -34.3], [3.4, 3.78, -40]]);
    const lift = this.curve([[-1.9, 0, DOOR_Z + 0.5], [0, 0, DOOR_Z + 0.3], [1.3, 0, DOOR_Z - 0.2], [2.9, 0, DOOR_Z - 2.6], [4.6, 0, -13.2], [5.25, 0, -16.6], [5.25, 0, -18.4]]);
    // 朝ラッシュ：奥の階段と、地下から上がってくる階段が2つ
    const D = [[-1.9, 0, DOOR_Z + 0.2], [0, 0, DOOR_Z]];
    this.routes = {
      easy: { paths: [main], lift, exits: [] },
      rush: {
        paths: [
          this.curve([...D, [1.25, 0, DOOR_Z - 0.9], [2.2, 0, DOOR_Z - 4.4], [2.35, 0, -14], [2.7, 0, -19], [3.75, 0, -22.6], [3.6, 0, -25], [3.4, 0, -27.9], [3.4, 3.78, -34.3], [3.4, 3.78, -40]]),
          this.curve([...D, [1.4, 0, DOOR_Z - 0.9], [3.0, 0, -10.4], [4.15, 0, -14], [4.3, 0, -15.6], [4.3, -2.3, -19.4], [4.3, -2.6, -30]]),
          this.curve([...D, [1.2, 0, DOOR_Z - 1], [2.0, 0, -10.5], [2.1, 0, -16], [2.15, 0, -20.6], [2.15, -2.3, -24.4], [2.15, -2.6, -40]]),
        ],
        lift: this.curve([[-1.9, 0, DOOR_Z + 0.5], [0, 0, DOOR_Z + 0.3], [1.3, 0, DOOR_Z - 0.2], [2.9, 0, DOOR_Z - 2.6], [5.2, 0, -13.2], [5.8, 0, -16.6], [5.8, 0, -18.4]]),
        exits: [0, -15.5, -20.5],
      },
    };
    this.line = 'easy';
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => this.mirror());
  }
  curve(pts) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35);
    c.arcLengthDivisions = 300;
    const len = c.getLength(), v = new THREE.Vector3(); let u = 0;
    while (c.getPointAt(u, v).x < 0) u += 0.0005;
    return { len, door: u * len, table: Array.from({ length: 241 }, (_, i) => c.getPointAt(i / 240)) };
  }

  async load(onProgress) {
    let done = 0; const step = (p) => p.then((x) => { if (done < total) onProgress?.(++done / total); return x; });
    const { light } = this, loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const tex = (f, srgb = true, flip = false) => step(new Promise((ok, ng) => loader.load(url(f), ok, undefined, ng)).then((img) => {
      const t = new THREE.Texture(img); t.flipY = false; t.needsUpdate = true;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = light ? 4 : 8;
      return t;
    }));
    this.tex = tex;
    const bin = (f) => step(fetch(url(f)).then((r) => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); }));
    const names = Object.keys(LOOK).filter((k) => !LOOK[k][3]), bumps = names.filter((k) => LOOK[k][2] && !(light && ['ballast', 'concrete', 'deck'].includes(k)));
    const total = names.length + bumps.length + PEOPLE.length + 3;
    const [station, crowd, lm, maps, normals, skins] = await Promise.all([
      bin('station.bin'), bin('people.bin'), tex('light.jpg'),
      Promise.all(names.map((k) => tex(k + '.jpg'))), Promise.all(bumps.map((k) => tex(k + '_n.jpg', false))), Promise.all(PEOPLE.map((k) => tex(k + '.webp'))),
    ]);
    this.maps = Object.fromEntries(names.map((k, i) => [k, maps[i]])); this.normals = Object.fromEntries(bumps.map((k, i) => [k, normals[i]]));
    this.train = new THREE.Group(); this.scene.add(this.train);
    this.bin = bin; this.sky = this.makeSky();
    this.station('easy', station, lm); this.setLine('easy');
    // ホームそのものを映り込みに使う
    this.mirror();
    this.doors();
    this.people.build(crowd, Object.fromEntries(PEOPLE.map((k, i) => [k, skins[i]])), this.env);
    this.people.warm(3); this.setLevel(this.wish);
    // 初めて出たときに引っかからないよう、ここで準備を済ませる
    skins.forEach((t) => this.r.initTexture(t));
    const late = [this.people.cane, this.people.stroller, this.ring];
    late.forEach((o) => { o.visible = true; });
    this.r.compile(this.scene, this.cam);
    late.forEach((o) => { o.visible = false; });
  }

  mirror() {
    const pm = new THREE.PMREMGenerator(this.r);
    this.env = pm.fromScene(this.scene, 0, 0.1, 200, { size: 128, position: new THREE.Vector3(1.9, 1.5, -8.5) }).texture;
    this.scene.traverse((o) => { const m = o.material; if (m?.isMeshStandardMaterial) { m.envMap = this.env; m.needsUpdate = true; } });
    for (const s of Object.values(this.sets)) for (const m of s.lit) if (m.isMeshStandardMaterial) { m.envMap = this.env; m.needsUpdate = true; }
    this.people.env = this.env;
  }
  // 朝ラッシュのホーム。遊び始める前に裏で読み込む
  loadRush() {
    return (this.rushing ??= Promise.all([this.bin('rush.bin'), this.tex('rush.jpg')]).then(([b, lm]) => {
      this.station('rush', b, lm); this.setLevel(this.level, true);
      this.r.initTexture(lm);
    }).catch((e) => { this.rushing = null; throw e; }));
  }
  setLine(id) { this.line = id; for (const [k, s] of Object.entries(this.sets)) s.still.visible = s.train.visible = k === id; }

  // 画質の段。0=パソコン 1=スマホ 2=弱い端末（映り込みとでこぼこを省く。光は焼き込みなので見た目は大きく変わらない）
  setLevel(n, force) {
    if (n === this.level && !force) return;
    this.level = n; this.people.setLevel(n);
    for (const s of Object.values(this.sets)) for (const { mesh, rich, plain } of s.swap) mesh.material = n === 2 ? plain : rich;
  }
  // 30人ほどを試しに描き、間に合わないなら遊ぶ前に軽くする
  bench(round) {
    const gl = this.r.getContext(), px = new Uint8Array(4);
    const one = () => { const a = performance.now(); round.step(1 / 60); this.draw(round, 1 / 60, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; };
    for (let k = 0; k < 4; k++) {
      one(); one();
      const ms = [one(), one(), one()].sort((a, b) => a - b)[1];
      this.took = ms;
      if (ms < 15 || !this.lighter()) break;
    }
  }
  lighter() {
    if (this.level < 2) { this.setLevel(this.level + 1); if (this.level === 2) this.ratio = Math.min(this.ratio, 1.15); } else if (this.ratio > 0.65) this.ratio = Math.max(0.65, this.ratio * 0.82); else return false;
    this.size(this.w, this.h);
    return true;
  }

  station(id, buffer, lm) {
    const { maps, normals } = this;
    lm.wrapS = lm.wrapT = THREE.ClampToEdgeWrapping; lm.channel = 1; lm.generateMipmaps = false; lm.minFilter = THREE.LinearFilter;
    const n = new Uint32Array(buffer, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n))), base = 4 + n;
    const set = (this.sets[id] = { lit: [], swap: [], still: new THREE.Group(), train: new THREE.Group() });
    set.still.visible = set.train.visible = false; this.scene.add(set.still); this.train.add(set.train);
    for (const { name, train, n: count, at } of head.mats) {
      const g = new THREE.BufferGeometry(); let o = base + at;
      for (const [k, s] of [['position', 3], ['uv', 2], ['uv1', 2], ['normal', 3]]) { g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(buffer, o, count * s), s)); o += count * s * 4; }
      const idx = new Uint16Array((count / 4) * 6);
      for (let q = 0; q < count / 4; q++) idx.set([0, 1, 2, 0, 2, 3].map((i) => i + q * 4), q * 6);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      let m;
      if (name === 'lamp' || name === 'inlamp') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 0.96).multiplyScalar(name === 'lamp' ? 7 : 5) });
      else {
        const [rough, metal, , color] = LOOK[name], nm = normals[name];
        m = new THREE.MeshStandardMaterial({ map: maps[name] ?? null, color: color ?? 0xffffff, roughness: rough, metalness: metal, lightMap: lm, lightMapIntensity: head.light, normalMap: nm ?? null });
        if (name === 'signs') { m.emissiveMap = maps.signs; m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 1.1; }
        // 明るさは焼き込み済みなので、映り込みのつやだけを足す
        m.onBeforeCompile = (s) => {
          s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', ''));
        };
        set.lit.push(m);
      }
      const mesh = new THREE.Mesh(g, m);
      if (m.isMeshStandardMaterial) {
        m.envMap = this.env ?? null;
        const plain = new THREE.MeshBasicMaterial({ map: m.map, color: m.color, lightMap: lm, lightMapIntensity: head.light });
        if (name === 'signs') plain.color.multiplyScalar(1.3);
        set.lit.push(plain); set.swap.push({ mesh, rich: m, plain });
      }
      mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
      (train ? set.train : set.still).add(mesh);
    }
    this.windows = head.glass;
  }
  makeSky() {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    for (const [p, k] of [[0, '#5d93c4'], [0.3, '#8fb7d6'], [0.47, '#d3e0e6'], [0.52, '#cbd4d6'], [1, '#8d9292']]) gr.addColorStop(p, k);
    x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(190, 20, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, color: new THREE.Color(2.1, 2.1, 2.1) }));
    this.scene.add(sky); return sky;
  }

  doors() {
    const L = (o) => new THREE.MeshStandardMaterial({ envMap: this.env, ...o });
    const glass = this.glass = L({ color: 0x1b2a2e, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.42, envMapIntensity: 1.3 });
    // 窓ガラス
    const p = [], idx = [];
    this.windows.forEach(([a, b], i) => { p.push(-0.035, 0.92, a, -0.035, 0.92, b, -0.035, 1.86, b, -0.035, 1.86, a); idx.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4)); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
    this.train.add(new THREE.Mesh(g, glass));
    // 角の丸い窓のついたドア
    const s = rounded(W / 2, H, 0.012); s.holes.push(rounded(0.52, 0.92, 0.09)); s.holes[0] = new THREE.Path(rounded(0.52, 0.92, 0.09).getPoints(5).map((v) => v.setY(v.y + 0.38)));
    const turn = (q) => q.rotateY(Math.PI / 2);
    const leaf = turn(new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }));
    const rim = rounded(0.55, 0.95, 0.1); rim.holes.push(new THREE.Path(rounded(0.49, 0.89, 0.08).getPoints(5)));
    const inst = (q, m) => { const i = new THREE.InstancedMesh(q, m, DOORS * 2); i.frustumCulled = false; this.train.add(i); return i; };
    this.leaf = [
      [inst(leaf, L({ color: 0xc93a22, roughness: 0.3, envMapIntensity: 1.1 })), 0],
      [inst(turn(new THREE.ShapeGeometry(rounded(0.52, 0.92, 0.09))).translate(0.02, 0.38, 0), glass), 0],
      [inst(turn(new THREE.ExtrudeGeometry(rim, { depth: 0.012, bevelEnabled: false })).translate(0.036, 0.38, 0), L({ color: 0x15171a, roughness: 0.7 })), 0],
      [inst(new THREE.BoxGeometry(0.052, H, 0.045), L({ color: 0x121214, roughness: 0.75 })), W / 4 - 0.02],
      [inst(new THREE.BoxGeometry(0.006, H * 0.96, 0.035).translate(0.043, 0, 0), L({ color: 0xf2b705, roughness: 0.6 })), W / 4 - 0.065],
    ];
    this.lamp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.26), new THREE.MeshBasicMaterial({ color: 0x331111 }));
    this.lamp.position.set(0.03, 2.21, DOOR_Z);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3018, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
    this.ring.renderOrder = 2; this.ring.visible = false;
    this.train.add(this.lamp); this.scene.add(this.ring);
    this.lastClose = -1;
  }

  place(r, out) {
    if (r.type === 'pair') { const k = Math.max(0, r.d - 0.62); out.x = 0.62 + k * 0.95; out.y = 0; out.z = DOOR_Z - 1.05 - k * 0.7; out.yaw = r.called && r.v ? -0.4 : -1.15; return out; }
    if (r.type === 'mate') { out.x = -0.5; out.y = 0; out.z = DOOR_Z - 0.62; out.yaw = 2.0; return out; }
    const way = this.routes[this.line], c = r.assist ? way.lift : way.paths[r.stair ?? 0] ?? way.paths[0], exit = way.exits[r.stair ?? 0];
    const at = (s) => {
      const k = Math.max(0, Math.min(239.99, ((s + c.door) / c.len) * 240)), i = Math.floor(k), f = k - i, a = c.table[i], b = c.table[i + 1];
      return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f];
    };
    const p = at(r.d), q = at(r.d - 0.5), dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1;
    // 地下からの階段は細いので、出口に近いほど列をせばめる
    const w = r.assist ? 0 : r.lane * (0.36 + (this.line === 'easy' ? Math.min(0.8, Math.max(0, r.d) * 0.12) : exit ? 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, r.d) / (-exit - 5))) : 0.3));
    out.x = p[0] - (dz / l) * w; out.y = p[1]; out.z = p[2] + (dx / l) * w; out.yaw = Math.atan2(dx, dz);
    // 階段では段に合わせる
    if (exit && !r.assist) { out.y = out.z < exit ? -Math.ceil((exit - out.z) / 0.29) * 0.172 : 0; return out; }
    if (out.y > 0.02 && out.y < 3.76) out.y = Math.min(3.784, Math.max(0, Math.ceil((-28 - out.z) / 0.29)) * 0.172);
    return out;
  }

  // 今映っている顔を、正方形に切り取る。描いた直後に呼ぶ
  snap() {
    const c = document.createElement('canvas'), s = this.r.domElement, w = s.width; c.width = c.height = Math.min(600, w);
    const p = this.people.eye.clone(); p.y += 0.035; p.project(this.shot);
    const y = ((1 - p.y) / 2) * s.height, side = w * 0.94;
    c.getContext('2d').drawImage(s, (w - side) / 2, Math.max(0, y - side * 0.42), side, side, 0, 0, c.width, c.width);
    return c;
  }

  size(w, h) {
    this.w = w; this.h = h;
    this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false);
    const a = w / h;
    this.cam.aspect = a;
    this.cam.fov = Math.min(80, Math.max(56, (2 * Math.atan(Math.tan(0.36) / a) * 180) / Math.PI));
    this.cam.updateProjectionMatrix();
  }
  // 重いときは、画面の細かさを自動で下げる
  slower() {
    if (this.ratio > (this.level === 2 ? 0.65 : 1)) { this.ratio = Math.max(this.level === 2 ? 0.65 : 1, this.ratio * 0.82); this.size(this.w, this.h); }
    else this.wish = Math.min(2, this.level + 1);     // 塗り方の切りかえは一瞬止まるので、次の駅で行う
  }

  // 裏で読み込む、顔の場面の素材
  loadFaces() { return this.people.faces.load(url, this.tex, this.people).then(() => { this.people.faces.head.visible = this.people.faces.bits.visible = this.people.faces.drop.visible = true; this.r.compile(this.scene, this.cam); this.people.faces.hide(); [this.people.faces.head, this.people.faces.bits].forEach((m) => this.r.initTexture(m.material.map)); }); }
  // 駅ごとの空と光の色。朝が進んでいく
  setStation(i) {
    const [sky, tint, light] = HOURS[Math.min(i, HOURS.length - 1)];
    this.sky.material.color.setRGB(...sky); this.scene.fog.color.setRGB(0.55, 0.66, 0.73).multiply(this.sky.material.color).multiplyScalar(0.5);
    if (this.wish > this.level) this.setLevel(this.wish);
    for (const m of Object.values(this.sets).flatMap((s) => s.lit)) { this.people.tint.setRGB(...tint); m.color.copy(m.userData.base ??= m.color.clone()).multiply(this.people.tint); }
    this.people.tint.setRGB(...tint); this.expo = 1.12 * light;
  }

  draw(round, dt, onStep, tell = 1) {
    this.time += dt;
    this.train.position.z = -this.shift;
    const act = this.act && this.people.faces.ready ? this.act : null;
    if (act) act.t += dt;
    const sway = Math.sin(this.time * 0.7) * 0.012, list = [];
    this.cam.position.set(2.62 + sway, 2.6, -this.shift);
    this.cam.lookAt(1.2 + sway, 0.95, -7 - this.shift);
    this.cam.updateMatrixWorld();
    this.people.sunView = (this.sv ??= new THREE.Vector3()).copy(SUN_DIR).transformDirection(this.cam.matrixWorldInverse);
    this.ring.visible = false;
    let hero = null;
    for (const r of round.runners) {
      if (r.d > 34 || list.length >= 40) continue;
      const p = this.place(r, { r });
      let ph = this.phase.get(r.id) ?? r.seed * 6.28;
      const before = Math.floor(ph / Math.PI), len = r.v < 2.4 ? 0.3 + r.v * 0.26 : 0.5 + r.v * 0.17;
      ph += ((dt * r.v * Math.PI) / len) * (r.type === 'cane' ? 1.15 : 1);
      this.phase.set(r.id, ph);
      if (r.v > 0.4 && Math.floor(ph / Math.PI) !== before && r.state !== 'in') onStep?.(r, p.x);
      if (r.bump) p.x += Math.sin(r.bump * Math.PI) * 0.4;
      if (r.id === round.culprit && r.state !== 'in') { this.ring.visible = true; this.ring.position.set(p.x, p.y + 0.03, p.z); this.ring.scale.setScalar(1 + 0.08 * Math.sin(this.time * 9)); }
      p.ph = ph; p.dist = Math.hypot(p.x - 2.62, p.z + this.shift);
      if (r.d < 0) p.z -= this.shift;   // 乗った人は、電車といっしょに動く
      if (act && r === act.r) { hero = p; continue; }
      if (act && (p.x < 0.2 || (p.x < 4.4 && Math.abs(p.z - HERO_Z) < 1.1))) continue;   // 顔の手前と、すぐ後ろを空ける
      list.push(p);
    }
    // 朝ラッシュの車内に立っている人
    if (this.line === 'rush' && !act && this.level < 2) for (const r of RIDERS) list.push({ r, x: r.x, y: 0, z: r.z - this.shift, yaw: r.yaw, ph: 1.57, dist: 14 + r.z * 0 });
    if (act && !hero) hero = { r: act.r, ph: 0 };
    if (hero) {
      // 黄色い線の外に立つ人を、閉まったドアの窓ごしに映す
      const e = (k) => k * k * (3 - 2 * k), go = e(Math.min(1, act.t / 1.7));
      Object.assign(hero, { x: 1.32, y: 0, z: HERO_Z, yaw: -Math.PI / 2, dist: 0, act: { name: act.name, k: Math.min(1, Math.max(0, act.t - 0.25) / 0.35) } });
      list.push(hero);
      const c = (this.shot ??= new THREE.PerspectiveCamera(30, 1, 0.1, 220));
      c.aspect = this.w / this.h;
      const wide = lerp(0.6, 0.24, go) / 2 / 2;                     // 窓の位置で見える幅から、画角を決める
      c.fov = (2 * Math.atan(wide / c.aspect) * 180) / Math.PI;
      c.position.set(-2, 1.56, HERO_Z - this.shift); c.updateProjectionMatrix();
    }
    this.glass.opacity = hero ? 0.12 : 0.42; this.r.toneMappingExposure = this.expo * (hero ? 1.3 : 1);
    if (this.phase.size > 150) for (const id of this.phase.keys()) if (!round.runners.some((r) => r.id === id)) this.phase.delete(id);
    this.people.update(list, this.time, tell, (x, y) => (y > 0.3 || x < 0.1 ? 0 : Math.max(0.12, Math.min(1, (x - 1.2) / 1.6))));

    const close = Math.max(round.close, this.shutter);
    if (close !== this.lastClose) {
      this.lastClose = close;
      const m = (this.m4 ??= new THREE.Matrix4());
      for (const [mesh, off] of this.leaf) {
        for (let i = 0; i < DOORS; i++) for (const s of [0, 1]) {
          const side = s ? 1 : -1;
          mesh.setMatrixAt(i * 2 + s, m.makeTranslation(0.016, H / 2, DOOR_Z - i * PITCH + side * (W / 4 + 0.88 * (1 - close) * (W / 1.8) - off)));
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    const busy = round.door === 'closing' || round.door === 'opening', blink = Math.floor(this.time * 7) % 2;
    this.lamp.material.color.setRGB(...(busy ? (blink ? [6, 1.4, 0.3] : [0.6, 0.08, 0.04]) : round.door === 'closed' ? [0.06, 0.05, 0.05] : [3.5, 0.35, 0.15]));
    this.sky.position.z = -this.shift;
    if (hero) {
      const y = this.people.eye.y + 0.02;
      this.shot.lookAt(1.32, lerp(1.42, y, 0.85), HERO_Z - this.shift);
      this.r.render(this.scene, this.shot);
    } else this.r.render(this.scene, this.cam);
  }
}
