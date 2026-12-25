// 近くで見る形と遠くで見る形を作り、1つのファイルに詰める
// 使い方: node simplify.mjs <people.pyの出力先> <書き出し先>   (npm i meshoptimizer が必要)
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const [, , DIR, OUT] = process.argv;
const path = createRequire(process.cwd() + '/x.js').resolve('meshoptimizer');
const { MeshoptSimplifier: M } = await import(pathToFileURL(path));
await M.ready;
const NEAR = { cloth: 4200, shoes: 700, skin: 2400, hair: 1800, eye: 80, brow: 60 };
const FAR = { cloth: 900, shoes: 130, skin: 900, hair: 520, eye: 24, brow: 0 };
const MIN = { cloth: 330, shoes: 50, skin: 260, hair: 200, eye: 0, brow: 0 };   // 15mより遠い人と、弱い端末用
const ids = JSON.parse(readFileSync(DIR + '/ids.json'));
const head = { people: [] }, chunks = []; let at = 0;
const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc((4 - (b.length % 4)) % 4), o = at; chunks.push(b, pad); at += b.length + pad.length; return [o, a.length]; };
for (const id of ids) {
  const meta = JSON.parse(readFileSync(`${DIR}/${id}.json`)), p = meta.people[0], raw = readFileSync(`${DIR}/${id}.raw`);
  head.bones = meta.bones; head.parents = meta.parents;
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), n = p.count, A = p.arrays;
  const f = (k, c) => new Float32Array(buf, A[k], n * c);
  const pos = f('pos', 3), nrm = f('nrm', 3), uv = f('uv', 2), jw = f('jw', 4), tint = f('tint', 1), ao = f('ao', 1), ji = new Uint8Array(buf, A.ji, n * 4);
  const at5 = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) at5.set([nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2], uv[i * 2] * 4, uv[i * 2 + 1] * 4], i * 5);
  const lods = [NEAR, FAR, MIN].map((goal) => {
    const out = [];
    for (const [k, [o, c]] of Object.entries(p.parts)) {
      if (!goal[k]) continue;
      const idx = new Uint32Array(buf, o, c), want = Math.min(c, goal[k] * 3);
      let r = want < c ? M.simplifyWithAttributes(idx, pos, 3, at5, 5, [0.4, 0.4, 0.4, 1, 1], null, want, 1)[0] : idx;
      out.push(...r);
    }
    return out;
  });
  const map = new Int32Array(n).fill(-1), keep = [];
  for (const l of lods) for (const i of l) if (map[i] < 0) { map[i] = keep.length; keep.push(i); }
  const m = keep.length, q = { pos: new Int16Array(m * 4), nrm: new Int8Array(m * 4), uv: new Uint16Array(m * 2), ji: new Uint8Array(m * 4), jw: new Uint8Array(m * 4), ex: new Uint8Array(m * 4) };
  keep.forEach((i, o) => {
    for (let c = 0; c < 3; c++) { q.pos[o * 4 + c] = Math.round(pos[i * 3 + c] / 2 * 32767); q.nrm[o * 4 + c] = Math.round(nrm[i * 3 + c] * 127); }
    for (let c = 0; c < 2; c++) q.uv[o * 2 + c] = Math.round(uv[i * 2 + c] * 65535);
    let left = 255;
    for (let c = 3; c >= 0; c--) { q.ji[o * 4 + c] = ji[i * 4 + c]; q.jw[o * 4 + c] = c ? Math.round(jw[i * 4 + c] * 255) : left; left -= q.jw[o * 4 + c]; }
    q.ex[o * 4] = tint[i] * 255; q.ex[o * 4 + 1] = Math.max(0, Math.min(255, ao[i] * 255));
  });
  const rec = { id, height: p.height, joints: p.joints };
  for (const k in q) rec[k] = put(q[k]);
  rec.near = put(Uint16Array.from(lods[0], (i) => map[i])); rec.far = put(Uint16Array.from(lods[1], (i) => map[i])); rec.min = put(Uint16Array.from(lods[2], (i) => map[i]));
  head.people.push(rec);
  copyFileSync(`${DIR}/${id}.webp`, `${OUT}/${id}.webp`);
  console.log(id, m, '頂点', lods.map((l) => l.length / 3));
}
const h = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (h.length % 4)) % 4, 32), n = Buffer.alloc(4); n.writeUInt32LE(h.length + pad.length);
writeFileSync(OUT + '/people.bin', Buffer.concat([n, h, pad, ...chunks]));
