// 自動プレイで「癖が読めるほど勝てるか」を確かめる。 npm run sim
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { CONFIG as BASE, forLine } from '../src/config.js';
import { Round, DT, rng } from '../src/sim.js';

const CONFIG = forLine(BASE, workerData?.line ?? 'easy');
const REACT = 0.18; // 見てから指が動くまで
const bodyT = (r) => CONFIG.door.bodyDepth / Math.max(r.v, 1);

function eta(r, reads, cfg) {
  if (r.state === 'in' || r.state === 'stay') return null;
  if (reads && r.tell > 0.35) {
    if (r.type === 'quit') return null;
    if (r.type === 'sprint') {
      const wait = Math.max(0, cfg.sprint.tellTime - r.tt);
      const left = r.d - r.v * wait;
      return wait + left / (r.v0 * cfg.sprint.speedUp) + (r.acted ? 0 : 0.1);
    }
  }
  return r.v < 0.3 ? null : r.d / r.v;
}
// これから a〜b 秒後のあいだ、戸口に誰も居ないか
const clear = (R, a, b, reads) => R.runners.every((r) => {
  const e = eta(r, reads, R.cfg);
  return e === null || e + bodyT(r) < a || e - bodyT(r) > b;
});

const bots = {
  'でたらめに押す': (R, s) => { if (s.at === undefined) s.at = 3 + s.rand() * 8; if (R.t > s.at) { R.press(); if (R.door === 'closed') return; if (R.contacts > s.c) { s.c = R.contacts; s.at = R.t + 1 + s.rand() * 3; } } },
  '前の人が通ったらすぐ押す': (R, s) => {
    if (R.door === 'closed') { R.press(); return; }
    if (R.boarded > (s.b ?? 0)) { s.b = R.boarded; s.go = R.t + REACT; }
    if (s.go && R.t > s.go && R.door === 'open') { R.press(); s.go = 0; }
  },
  '今の速さだけで読む': (R, s) => plan(R, s, false, false),
  '癖も読む': (R, s) => plan(R, s, true, false),
  '癖も読み、危なければ離す': (R, s) => plan(R, s, true, true),
  '癖は読むが、ホームを見ない': (R, s) => { if (R.door === 'closed') return void ((s.c2 ??= R.t + REACT) < R.t && R.press()); plan(R, s, true, true, false); },
};
function plan(R, s, reads, bail, care = true) {
  if (care && R.pair) { if (R.t > 4) R.call(); }
  if (R.door === 'closed') {
    if (!R.tooNear) { s.see ??= R.t; if (R.t > s.see + 0.25) R.press(); }
    return;
  }
  if (care && R.waiting) return;
  const c = R.cfg.door.closeTime, need = c * (1 - R.cfg.door.bodyWidth / R.cfg.door.width);
  if (R.door === 'open') {
    if (!s.go && clear(R, need + REACT - 0.05, c + REACT + 0.05, reads)) s.go = R.t + REACT + (s.rand() - 0.5) * 0.12;
    if (s.go && R.t >= s.go) { R.press(); s.go = 0; }
  } else if (bail && R.door === 'closing') {
    const left = (1 - R.close) * c;
    if (!clear(R, Math.max(0.1, left - (c - need)), left, reads)) R.release();
  }
}

const N = 300;
function measure(bot) {
  let peak = 0;
  const byGame = Array(N).fill(0), rate = [], tot = { face: 0, ok: 0, hit: 0, t: 0, onTime: 0, stop: 0, ref: 0, pt: 0 };
  for (let i = 0; i < CONFIG.rounds; i++) {
    let ok = 0;
    for (let g = 0; g < N; g++) {
      const R = new Round(CONFIG, i, 1000 * g + i), s = { c: 0, rand: rng(g * 7 + i) };
      while (!R.done && R.t < 60) { peak = Math.max(peak, R.runners.length); if (!R.locked) bot(R, s); R.step(DT); }
      ok += R.success; byGame[g] += R.success; tot.face += R.done === 'depart' && !!R.almost; tot.stop += R.done === 'stopped'; tot.ref += R.done === 'refused'; tot.pt += R.points; tot.hit += R.contacts > 0; tot.t += R.t; tot.onTime += R.success && R.delay < 1;
    }
    rate.push(Math.round((100 * ok) / N)); tot.ok += ok;
  }
  const M = N * CONFIG.rounds, p = (x) => Math.round((100 * x) / M);
  // 6駅のうち5駅以上（75%より上）成功した割合
  let win = 0; for (const n of byGame) win += (100 * n) / CONFIG.rounds > CONFIG.machine;
  return `  機械に勝つ ${Math.round((100 * win) / N)}%  あと一歩の顔 ${p(tot.face)}%  成功率 ${p(tot.ok)}%  定時 ${p(tot.onTime)}%  接触あり ${p(tot.hit)}%  合図で失敗 ${p(tot.stop)}%  待たず ${p(tot.ref)}%  最多 ${peak}人  得点 ${Math.round(tot.pt / N)}  1回 ${(tot.t / M).toFixed(1)}秒  回ごと ${rate.join(' ')}`;
}
if (isMainThread) {
  for (const line of Object.keys(BASE.lines)) for (const name of Object.keys(bots)) {
    new Worker(new URL(import.meta.url), { workerData: { name, line } }).on('message', (m) => console.log(`[${line}] ${name}\n${m}`));
  }
} else parentPort.postMessage(measure(bots[workerData.name]));
