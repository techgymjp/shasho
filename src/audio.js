// 音はすべて自作。読み込み画面のあいだに波形を作り終え、遊んでいる間は鳴らすだけにする。
const RATE = 24000, STEPS = 12;      // 足音は同時に12まで。弱い端末でも途切れないように
let ctx = null, master = null, bus = null, muffle = null, muted = false;
const buf = {};
let beepNode = null, crowd = null, air = null, live = 0;

function make(sec, fn) {
  const b = new AudioBuffer({ length: Math.ceil(sec * RATE), sampleRate: RATE, numberOfChannels: 1 });
  const a = b.getChannelData(0);
  for (let i = 0; i < a.length; i++) a[i] = fn(i / RATE, i);
  return b;
}
const noise = () => Math.random() * 2 - 1;
const sin = (f, t) => Math.sin(6.28318 * f * t);
const bell = (f, t) => (t < 0 ? 0 : (sin(f, t) + 0.35 * sin(f * 2.01, t) + 0.12 * sin(f * 4.03, t)) * Math.exp(-t * 4.2) * Math.min(1, t * 200));
const tune = (sec, notes) => make(sec, (t) => notes.reduce((s, [at, f]) => s + bell(f, t - at), 0) * 0.2);

// 靴の種類: [こもり具合, かかとの高さ(Hz), かかとの強さ, 低い音の強さ]
const SHOES = { leather: [0.3, 900, 0.35, 0.6], sneaker: [0.12, 0, 0, 0.75], heel: [0.4, 1900, 0.6, 0.25] };
const WEARS = { suit: 'leather', boss: 'leather', vest: 'leather', tee: 'sneaker', pony: 'sneaker', elder: 'sneaker', lady: 'heel', long: 'heel' };

export async function loadAudio() {
  const rest = () => new Promise((r) => setTimeout(r, 0));
  for (const [name, [soft, high, tap, low]] of Object.entries(SHOES)) {
    for (let k = 0; k < 3; k++) {
      let l = 0;
      buf[name + k] = make(0.13, (t) => {
        l += (noise() - l) * (soft + k * 0.04);
        return l * Math.exp(-t * 55) * 1.4 + (high ? sin(high * (1 + k * 0.06), t) * Math.exp(-t * 130) * tap * 0.5 : 0) + sin(140 + k * 18 - t * 450, t) * Math.exp(-t * 46) * low;
      });
    }
  }
  // 遠くのたくさんの足音。つなぎ目なく繰り返す。人数に合わせて大きくなる
  const len = 3 * RATE, mix = new Float32Array(len), keys = Object.keys(SHOES);
  for (let i = 0; i < 46; i++) {
    const s = buf[keys[i % 3] + (i % 3 ? i % 2 : 2)].getChannelData(0), at = Math.floor(((i + Math.random() * 0.8) / 46) * len), g = 0.2 + Math.random() * 0.35;
    for (let j = 0; j < s.length; j++) for (const [d, v] of [[0, 1], [1700, 0.4], [4300, 0.2]]) mix[(at + j + d) % len] += s[j] * g * v;
  }
  let lp = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < len; i++) { lp += (mix[i] - lp) * 0.2; if (k) mix[i] = lp; }
  buf.crowd = make(3, (t, i) => mix[i] * 1.5);
  await rest();
  // 駅の空気の音（低いうなりと、かすかな風）
  let w = 0, w2 = 0; const airLen = 4 * RATE, raw = new Float32Array(airLen + RATE);
  for (let i = 0; i < raw.length; i++) { w += (noise() - w) * 0.03; w2 += (w - w2) * 0.2; raw[i] = w2; }
  buf.air = make(4, (t, i) => { const k = Math.min(1, i / RATE); return (raw[i] * k + (i < RATE ? raw[airLen + i] * (1 - k) : 0)) * 0.8 + sin(100, t) * 0.012 + sin(50, t) * 0.02; });
  // 発車メロディ（自作）。路線ごとに違う
  buf.melody = tune(3.4, [[0, 392], [0.24, 587.3], [0.48, 493.9], [0.72, 740], [1.08, 659.3], [1.32, 493.9], [1.56, 440], [1.8, 587.3], [2.16, 784], [2.16, 493.9]]);
  await rest();
  buf.melodyRush = tune(3.4, [[0, 698.5], [0.16, 523.3], [0.32, 880], [0.48, 698.5], [0.72, 784], [0.88, 587.3], [1.04, 932.3], [1.2, 784], [1.44, 880], [1.6, 659.3], [1.76, 784], [1.92, 1046.5], [2.2, 880], [2.2, 698.5]]);
  buf.chime = tune(1.3, [[0, 830.6], [0.22, 622.3], [0.44, 740]]);
  await rest();
  buf.beep = make(0.36, (t) => (t < 0.13 ? (sin(1180, t) + 0.3 * sin(2360, t)) * 0.3 * Math.min(1, t * 300, (0.13 - t) * 300) : 0));
  let l1 = 0;
  buf.shut = make(0.4, (t) => { l1 += (noise() - l1) * 0.25; return l1 * Math.exp(-t * 26) * 1.6 + sin(82, t) * Math.exp(-t * 15) * 0.9; });
  let l2 = 0;
  buf.open = make(0.5, (t) => { l2 += (noise() - l2) * 0.5; return l2 * Math.min(1, t * 20) * Math.exp(-t * 8) * 0.5; });
  buf.touch = make(0.4, (t) => (sin(233, t) + sin(247, t) * 0.7) * 0.32 * Math.min(1, t * 80, (0.4 - t) * 14));
  await rest();
  buf.good = make(0.9, (t) => (bell(784, t) + bell(1174.7, t - 0.11)) * 0.32);
  buf.late = make(0.7, (t) => (bell(440, t) + bell(392, t - 0.14)) * 0.3);
  // 発車の合図（短く2回）と、声かけの笛
  buf.buzz = make(0.62, (t) => { const on = t < 0.22 || (t > 0.32 && t < 0.6); return on ? Math.sign(sin(196, t)) * 0.1 + sin(392, t) * 0.12 : 0; });
  buf.call = make(0.5, (t) => (t < 0.16 || (t > 0.22 && t < 0.48) ? sin(2250 + 60 * sin(38, t), t) * 0.2 * Math.min(1, (t % 0.22) * 90) : 0));
  buf.thanks = make(0.8, (t) => (bell(587.3, t) + bell(880, t - 0.12)) * 0.3);
  // 着いて止まる音と、あと一歩の顔の「ほわわ〜ん」
  let l4 = 0;
  buf.brake = make(2.1, (t) => { l4 += (noise() - l4) * 0.08; const k = Math.max(0, 1 - t / 2.05); return (l4 * 0.9 + sin(70 * k + 40, t) * 0.12 + sin(1500 + 60 * k, t) * 0.012) * Math.min(1, t * 6) * k ** 0.7; });
  await rest();
  let ph = 0;
  buf.miss = make(1.7, (t) => {
    const n = t < 0.28 ? 0 : t < 0.56 ? 1 : 2, at = [0, 0.28, 0.56][n], f = [311, 277, 233][n] * (n === 2 ? 1 + 0.035 * Math.sin((t - at) * 34) - 0.1 * Math.max(0, t - 0.9) : 1), u = t - at;
    ph += f / RATE; const v = Math.sin(6.28318 * ph) + 0.5 * Math.sin(12.566 * ph) + 0.33 * Math.sin(18.85 * ph);
    return v * 0.15 * Math.min(1, u * 50) * (n < 2 ? Math.exp(-u * 4) : Math.min(1, (1.7 - t) * 2));
  });
  buf.win = make(1.6, (t) => [[0, 523.3], [0.13, 659.3], [0.26, 784], [0.42, 1046.5]].reduce((s, [a, f]) => s + bell(f, t - a), 0) * 0.24);
  let l3 = 0;
  buf.go = make(2, (t) => { l3 += (noise() - l3) * 0.05; const e = Math.min(1, t * 1.5, (2 - t) * 2); return (sin(58 + t * 26, t) * 0.35 + sin(116 + t * 52, t) * 0.14 + l3 * 0.9) * e; });
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    // 音が重なっても割れないように、最後にまとめて抑える
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -14; press.ratio.value = 6; press.attack.value = 0.004; press.release.value = 0.18;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85;
    master.connect(press).connect(ctx.destination);
    // ホームの音はここを通す。車内から見る場面では、こもらせる
    muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 11000;
    bus = ctx.createGain(); bus.connect(muffle).connect(master);
  } catch { ctx = null; }
}

const running = () => ctx && ctx.state === 'running';
export function wake() { if (ctx && !running()) ctx.resume().catch(() => {}); }
export function sleep() { if (running()) ctx.suspend().catch(() => {}); }
export function mute(on) { muted = on; if (master) master.gain.setTargetAtTime(on ? 0 : 0.85, ctx.currentTime, 0.02); }

function play(name, vol = 1, { pan = 0, rate = 1, loop = false, out = master } = {}) {
  if (!running() || muted && !loop) return null;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf[name]; s.playbackRate.value = rate; s.loop = loop;
  g.gain.value = vol;
  s.connect(g);
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(out);
  } else g.connect(out);
  s.start(); s.level = g.gain;
  return s;
}
export const sfx = play;

let melody = null;
export function startMelody(line, station) { stopMelody(); melody = play(line === 'rush' ? 'melodyRush' : 'melody', 0.55, { out: bus, rate: 2 ** ([0, 2, -2, 3, 1, 5][station % 6] / 12) }); }
export function stopMelody() { try { melody?.stop(); } catch {} melody = null; }
export function beep(on) {
  if (on && !beepNode) beepNode = play('beep', 0.55, { loop: true, out: bus });
  if (!on && beepNode) { try { beepNode.stop(); } catch {} beepNode = null; }
}
// ホームの空気と、遠くの足音のかたまり。far は、遠くを走っている人数
export function platform(on, far = 0, inside = false) {
  if (!running()) return;
  if (!on) { for (const n of [crowd, air]) try { n?.stop(); } catch {} crowd = air = null; return; }
  crowd ??= play('crowd', 0, { loop: true, out: bus }); air ??= play('air', 0.5, { loop: true, out: bus });
  crowd?.level.setTargetAtTime(Math.min(0.55, far * 0.03), ctx.currentTime, 0.25);
  muffle.frequency.setTargetAtTime(inside ? 500 : 11000, ctx.currentTime, 0.06);
}
// 近くの足音は1人ずつ鳴らす。靴で音色、体で高さ、位置で左右と大きさが変わる
export function step(r, x) {
  const d = Math.max(0, r.d);
  if (d > 15 || live >= STEPS || (live > STEPS / 2 && d > 8)) return;
  const s = play((WEARS[r.look] ?? 'leather') + (r.id % 3), Math.min(1, 5 / (3 + d)) * (r.v < 2 ? 0.35 : 0.8), { out: bus, rate: 0.86 + r.seed * 0.4, pan: Math.max(-0.8, Math.min(0.8, (x - 1.6) * 0.45)) });
  if (s) { live++; s.onended = () => { live--; }; }
}
export const state = () => ({ live, crowd: crowd?.level.value, ctx: ctx?.state });
