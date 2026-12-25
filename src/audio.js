// 音はすべて自作。読み込み画面のあいだに波形を作り終え、遊んでいる間は鳴らすだけにする。
const RATE = 24000;
let ctx = null, master = null;
const buf = {};
let beepNode = null;

function make(sec, fn) {
  const b = new AudioBuffer({ length: Math.ceil(sec * RATE), sampleRate: RATE, numberOfChannels: 1 });
  const a = b.getChannelData(0);
  for (let i = 0; i < a.length; i++) a[i] = fn(i / RATE, i);
  return b;
}
const noise = () => Math.random() * 2 - 1;
const sin = (f, t) => Math.sin(6.28318 * f * t);
const bell = (f, t) => (t < 0 ? 0 : (sin(f, t) + 0.35 * sin(f * 2.01, t) + 0.12 * sin(f * 4.03, t)) * Math.exp(-t * 4.2) * Math.min(1, t * 200));

export async function loadAudio() {
  const rest = () => new Promise((r) => setTimeout(r, 0));
  for (let k = 0; k < 4; k++) {
    let low = 0;
    buf['step' + k] = make(0.11, (t) => {
      low += (noise() - low) * (0.22 + k * 0.05);
      return low * Math.exp(-t * 60) * 1.5 + sin(150 + k * 22 - t * 500, t) * Math.exp(-t * 48) * 0.7;
    });
  }
  // 発車メロディ（自作）
  const notes = [[0, 392], [0.24, 587.3], [0.48, 493.9], [0.72, 740], [1.08, 659.3], [1.32, 493.9], [1.56, 440], [1.8, 587.3], [2.16, 784], [2.16, 493.9]];
  buf.melody = make(3.4, (t) => notes.reduce((s, [at, f]) => s + bell(f, t - at), 0) * 0.2);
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
  let ph = 0;
  buf.miss = make(1.7, (t) => {
    const n = t < 0.28 ? 0 : t < 0.56 ? 1 : 2, at = [0, 0.28, 0.56][n], f = [311, 277, 233][n] * (n === 2 ? 1 + 0.035 * Math.sin((t - at) * 34) - 0.1 * Math.max(0, t - 0.9) : 1), u = t - at;
    ph += f / RATE; const w = Math.sin(6.28318 * ph) + 0.5 * Math.sin(12.566 * ph) + 0.33 * Math.sin(18.85 * ph);
    return w * 0.15 * Math.min(1, u * 50) * (n < 2 ? Math.exp(-u * 4) : Math.min(1, (1.7 - t) * 2));
  });
  buf.win = make(1.6, (t) => [[0, 523.3], [0.13, 659.3], [0.26, 784], [0.42, 1046.5]].reduce((s, [a, f]) => s + bell(f, t - a), 0) * 0.24);
  let l3 = 0;
  buf.go = make(2, (t) => { l3 += (noise() - l3) * 0.05; const e = Math.min(1, t * 1.5, (2 - t) * 2); return (sin(58 + t * 26, t) * 0.35 + sin(116 + t * 52, t) * 0.14 + l3 * 0.9) * e; });
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}

export function wake() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }
export function sleep() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }

function play(name, vol = 1, { pan = 0, rate = 1, loop = false } = {}) {
  if (!ctx || ctx.state !== 'running') return null;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf[name]; s.playbackRate.value = rate; s.loop = loop;
  g.gain.value = vol;
  s.connect(g);
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(master);
  } else g.connect(master);
  s.start();
  return s;
}
export const sfx = play;

let melody = null;
export function startMelody() { stopMelody(); melody = play('melody', 0.55); }
export function stopMelody() { try { melody?.stop(); } catch {} melody = null; }
export function beep(on) {
  if (on && !beepNode) beepNode = play('beep', 0.55, { loop: true });
  if (!on && beepNode) { try { beepNode.stop(); } catch {} beepNode = null; }
}
// 足音は1人ずつ高さを変え、遠いほど小さくする
export function step(r, x) {
  const vol = Math.min(1, 5.5 / (3.5 + Math.max(0, r.d))) * (r.v < 2 ? 0.35 : 0.8);
  play('step' + (r.id % 4), vol, { rate: 0.8 + r.seed * 0.65, pan: Math.max(-0.8, Math.min(0.8, (x - 1.6) * 0.45)) });
}
