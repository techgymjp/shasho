import { tuned, TUNABLES } from './config.js';
import { Round, DT } from './sim.js';
import { View } from './view.js';
import * as audio from './audio.js';
import { LANGS, RTL, strings, pickLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('shasho.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('shasho.' + k, JSON.stringify(v)); } catch {} },
};
const light = matchMedia('(pointer:coarse)').matches;
const params = new URLSearchParams(location.search);

let t = {}, cfg = tuned(), view = null, ready = false;
let screen = 'title', round = null, index = 0, results = [], ended = 0, demo = null;
let toastTimer = 0, loaded = 0;

// ---- 言語
function setLang(id) {
  t = strings(id);
  document.documentElement.lang = id;
  document.documentElement.dir = RTL.includes(id) ? 'rtl' : 'ltr';
  document.title = t.title.replace('\u200b', '');
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t[e.dataset.t]; });
  $('lang').value = id;
  $('call').textContent = t.call;
  $('lang').setAttribute('aria-label', t.lang);
  $('start').textContent = ready ? t.start : `${t.loading} ${loaded}%`;
  $('share').textContent = t.share;
}
$('lang').append(...LANGS.map((l) => new Option(l.name, l.id)));
$('lang').onchange = (e) => { store.set('lang', e.target.value); setLang(e.target.value); };
setLang(pickLang(store.get('lang')));

function show(s) { screen = s; stage.dataset.screen = s; }

// ---- 1回分の流れ
function newGame() {
  audio.wake();
  results = []; index = 0;
  show('play');
  nextRound();
}
function nextRound() {
  round = new Round(cfg, index, (Math.random() * 2 ** 32) >>> 0);
  ended = 0;
  view.phase.clear(); view.shift = 0;
  audio.beep(false);
  audio.startMelody();
  const n = index + 1, f = cfg.flow;
  tip(n === 1 ? t.release : n === f.sprintFrom ? t.sprint : n === f.quitFrom ? t.quit : n === cfg.assist.rounds[0] ? t.assist : n === cfg.pair.rounds[0] ? t.pair : '');
  toast('');
  $('pips').innerHTML = Array.from({ length: cfg.rounds }, (_, i) => `<i class="${i < index ? (results[i].ok ? 'ok' : 'ng') : i === index ? 'now' : ''}"></i>`).join('');
}
function tip(s) { $('tip').textContent = s; $('tip').classList.toggle('on', !!s); }
function toast(s, sub = '', bad = false, ms = 0) {
  clearTimeout(toastTimer);
  const e = $('toast');
  e.className = '';
  if (!s) return;
  e.children[0].textContent = s; e.children[1].textContent = sub;
  void e.offsetWidth;
  e.className = bad ? 'on bad' : 'on';
  if (ms) toastTimer = setTimeout(() => { e.className = ''; }, ms);
}

function handle(ev) {
  if (ev.type === 'closing') { audio.beep(true); toast(''); tip(''); }
  if (ev.type === 'reopen') { audio.beep(false); audio.sfx('open', 0.7); toast(t.reopened, '', true, 1100); }
  if (ev.type === 'contact') {
    lastHit = ev.who;
    audio.beep(false); audio.sfx('touch', 0.8); audio.sfx('open', 0.6);
    toast(t.touched, ev.who === 'sprint' ? t.why : t.body, true, 1900);
  }
  if (ev.type === 'closed') {
    audio.beep(false); audio.sfx('shut', 0.9);
    if (index < 2) tip(t.clear);
  }
  if (ev.type === 'call') audio.sfx('call', 0.5);
  if (ev.type === 'waited') { audio.sfx('thanks', 0.6); toast(t.waited, `+${cfg.score.waited}`, false, 1300); }
  if (ev.type === 'depart' || ev.type === 'stopped' || ev.type === 'refused') {
    const late = Math.floor(round.delay), ok = round.success;
    results.push({ ok, late, touch: round.contacts, waited: round.waited, score: round.points });
    ended = 0.001; hold = ok ? 1.9 : 3;
    tip('');
    if (ev.type !== 'refused') audio.sfx('buzz', 0.6);
    if (ev.type === 'depart') {
      // 失敗したときは、何が原因だったかを必ず出す
      toast(late ? t.late.replace('{n}', late) : t.onTime, ok ? '' : round.contacts ? (lastHit === 'sprint' ? t.why : t.body) : t.tooLate, !ok);
      setTimeout(() => audio.sfx(late ? 'late' : 'good', 0.7), 500);
      setTimeout(() => audio.sfx('go', 0.5), 750);
    } else {
      toast(ev.type === 'stopped' ? t.stopped : t.next, ev.type === 'stopped' ? t.near : t.refused, true);
      setTimeout(() => audio.sfx('late', 0.7), 500);
    }
  }
}

function finish() {
  const n = Math.round((100 * results.filter((r) => r.ok).length) / results.length);
  $('rate').textContent = n + '%';
  $('marks').innerHTML = results.map((r) => `<i class="${r.ok ? 'ok' : 'ng'}"></i>`).join('');
  $('rDelay').textContent = results.reduce((s, r) => s + r.late, 0) + ({ ja: '秒', 'zh-Hant': '秒', ko: '초' }[document.documentElement.lang] ?? 's');
  $('rScore').textContent = results.reduce((s, r) => s + r.score, 0);
  $('rWait').textContent = results.reduce((s, r) => s + r.waited, 0);
  $('rTouch').textContent = results.reduce((s, r) => s + r.touch, 0);
  $('share').dataset.n = n;
  toast('');
  show('result');
}

// ---- 入力。画面のどこを押してもよい
let pointer = null, hold = 1.9, lastHit = '';
const callOut = () => { if (screen === 'play') round.call(); };
$('call').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); audio.wake(); callOut(); });
stage.addEventListener('pointerdown', (e) => {
  if (screen !== 'play' || pointer !== null) return;
  e.preventDefault();
  pointer = e.pointerId;
  audio.wake();
  round.press();
});
const up = (e) => { if (e.pointerId === pointer) { pointer = null; round?.release(); } };
addEventListener('pointerup', up);
addEventListener('pointercancel', up);
addEventListener('keydown', (e) => { if (e.code === 'Space' && screen === 'play') { e.preventDefault(); if (!e.repeat) round.press(); } });
addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat) callOut(); });
addEventListener('keyup', (e) => { if (e.code === 'Space' && screen === 'play') { e.preventDefault(); round?.release(); } });
stage.addEventListener('contextmenu', (e) => e.preventDefault());

$('start').onclick = newGame;
$('again').onclick = newGame;
$('home').onclick = () => show('title');
$('toHow').onclick = () => { show('how'); $('how').scrollTop = 0; };
$('backHow').onclick = () => show('title');
$('share').onclick = async () => {
  const text = `${document.title}\n${t.shareText.replace('{n}', $('share').dataset.n)}\n${results.map((r) => (r.ok ? '🟩' : '⬛')).join('')}`;
  const url = location.origin + location.pathname;
  if (navigator.share) {
    try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); } catch {
    const a = document.createElement('textarea');
    a.value = `${text}\n${url}`; document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
  }
  $('share').textContent = t.copied;
  setTimeout(() => { $('share').textContent = t.share; }, 1600);
};

// ---- 画面の数字。変わったときだけ書き換える
const seen = {};
const put = (k, v, fn) => { if (seen[k] !== v) { seen[k] = v; fn(v); } };
function hud() {
  const late = round.delay;
  put('late', late > 0, (v) => $('clock').classList.toggle('late', v));
  put('time', late > 0 ? '+' + Math.floor(late) : String(Math.ceil(cfg.time.onTime - round.t + round.frozen)), (v) => { $('time').textContent = v; });
  put('pause', !!round.waiting && round.door !== 'closed' && round.t > round.waiting.spawn, (v) => $('clock').classList.toggle('pause', v));
  put('call', !!round.pair && !round.done && !round.locked, (v) => { $('call').hidden = !v; });
  put('signal', round.door === 'closed' && !round.done, (v) => $('pad').classList.toggle('signal', v));
  put('lock', round.locked, (v) => $('pad').classList.toggle('lock', v));
  put('text', round.locked ? t.wait : round.door === 'closing' ? t.letgo : round.done ? '' : round.door === 'closed' ? t.signal : t.hold, (v) => { $('padText').textContent = v; $('padText').hidden = !v; });
  put('close', Math.round(round.close * 100), (v) => {
    const x = 82 * (1 - v / 100);
    $('left').style.transform = `translateX(${-x}%)`; $('right').style.transform = `translateX(${x}%)`;
  });
}

// ---- 毎コマ
let last = 0, acc = 0, slow = 0, frames = 0, skip = false;
const newDemo = () => { demo = new Round(cfg, 6, 11); view.phase.clear(); view.shift = 0; };
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  if (screen === 'how' || screen === 'result') { last = now; return; }
  // 題名の画面は半分のコマ数で十分
  if (screen === 'title') { skip = !skip; if (skip) return; }
  last = now;
  const dt = Math.min(0.05, raw);
  if (screen === 'play' && raw < 0.2) {
    frames++; slow += raw;
    if (frames === 45) { if (slow / frames > 0.021) view.slower(); frames = slow = 0; }
  }
  acc += dt;
  if (screen === 'title') {
    if (!demo || demo.t > 40) newDemo();
    while (acc >= DT) { demo.step(DT); acc -= DT; }
    demo.events.length = 0;
    view.draw(demo, dt, null, cfg.look.tell);
    return;
  }
  while (acc >= DT) {
    round.step(DT); acc -= DT;
    while (round.events.length) handle(round.events.shift());
  }
  if (ended) {
    ended += dt;
    if (round.done === 'depart') view.shift = 0.5 * 1.1 * Math.max(0, ended - 0.7) ** 2 * (ended < 2 ? 1 : 0) || view.shift;
    if (ended > hold) {
      if (++index >= cfg.rounds) { demo = null; finish(); return; }
      nextRound();
    }
  }
  view.draw(round, dt, audio.step, cfg.look.tell);
  hud();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { audio.sleep(); round?.release(); } else { last = performance.now(); audio.wake(); }
});

// ---- 調整パネル（?tune=1 のときだけ）
if (params.has('tune')) {
  const f = $('tune'), val = store.get('tune') ?? {};
  cfg = tuned(val);
  f.hidden = false;
  f.innerHTML = TUNABLES.map((k) => `<label>${k.label}<input id="t-${k.id}" type="range" min="${k.min}" max="${k.max}" step="${k.step}" value="${val[k.id] ?? 1}"><output>${val[k.id] ?? 1}</output></label>`).join('');
  f.oninput = (e) => {
    val[e.target.id.slice(2)] = +e.target.value;
    e.target.nextElementSibling.textContent = e.target.value;
    store.set('tune', val); cfg = tuned(val);
  };
  new MutationObserver(() => { f.hidden = stage.dataset.screen !== 'title'; }).observe(stage, { attributes: true });
  $('title').style.paddingBottom = '210px';
}

// ---- 準備。音と3Dの用意が全部できてから「はじめる」を押せるようにする
(async () => {
  view = new View($('view'), light);
  const fit = () => view.size(stage.clientWidth, stage.clientHeight);
  fit();
  new ResizeObserver(fit).observe(stage);
  const progress = (k) => { loaded = Math.round(k * 95); $('start').textContent = `${t.loading} ${loaded}%`; };
  progress(0);
  try { await Promise.all([view.load(progress), audio.loadAudio()]); } catch (e) {
    console.error(e);
    $('start').textContent = '↻'; $('start').disabled = false; $('start').onclick = () => location.reload();
    return;
  }
  newDemo();
  for (let i = 0; i < 3; i++) view.draw(demo, 0.016, null);
  ready = true;
  $('start').disabled = false;
  $('start').textContent = t.start;
  last = performance.now();
  requestAnimationFrame(frame);
})();
if (params.has('test')) window.__game = { get round() { return round; }, get view() { return view; }, get screen() { return screen; }, get results() { return results; }, jump(i) { while (results.length < i) results.push({ ok: true, late: 0, touch: 0, waited: 0, score: 100 }); index = i; nextRound(); } };
