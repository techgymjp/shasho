import { tuned, forLine, TUNABLES } from './config.js';
import { Round, DT } from './sim.js';
import { View } from './view.js';
import * as audio from './audio.js';
import { LOOK_NAMES } from './faces.js';
import { isApp, onBack, onLeave, exitApp, shareApp } from './native.js';
import { ads } from './ads.js';
import { APP_VERSION } from './build-info.js';
import { LANGS, RTL, strings, pickLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('shasho.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('shasho.' + k, JSON.stringify(v)); } catch {} },
};
// 人に教えるURL。アプリの中でも、ウェブ版のものを出す
const HOME = isApp || !location.host ? 'https://techgymjp.github.io/shasho/' : location.origin + location.pathname;
const light = matchMedia('(pointer:coarse)').matches;
const params = new URLSearchParams(location.search);

let base = tuned(), line = 'easy';
let t = {}, cfg = forLine(base, line), view = null, ready = false;
let screen = 'title', round = null, index = 0, results = [], ended = 0, demo = null;
let toastTimer = 0, loaded = 0, faces = [], order = [], shot = null, ride = 0;
let count = 0, redos = 0, offerT = 0, busy = false;

const startText = () => { $('start').textContent = ready ? t.line : `${t.loading} ${loaded}%`; $('startRush').textContent = t.rush; };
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
  startText();
  $('sound').setAttribute('aria-label', t.sound);
  $('share').textContent = t.share;
  $('pauseBtn').setAttribute('aria-label', t.paused);
  $('privacy').href = `https://techgym.jp/privacy-policy${id === 'ja' ? '' : '-en'}/`;
}
$('lang').append(...LANGS.map((l) => new Option(l.name, l.id)));
$('lang').onchange = (e) => { store.set('lang', e.target.value); setLang(e.target.value); };
setLang(pickLang(store.get('lang')));

function show(s) { if (s !== 'play') { audio.platform(false); audio.beep(false); } screen = s; stage.dataset.screen = s; ads.banner(['title', 'how', 'pause', 'result'].includes(s)); }
// アプリでは、画面の切りかえのときに全画面広告をはさむ。ウェブ版では何もせず続ける
async function afterAd(fn) {
  if (!isApp) return fn();
  if (busy) return;
  busy = true;
  try { await ads.interstitial(); } finally { busy = false; }
  fn();
}
// ---- 一時停止
function pause() {
  if (screen !== 'play' || busy) return;
  round.release(); pointer = null; count = 0; $('count').textContent = '';
  screen = 'pause'; stage.dataset.screen = 'pause'; audio.sleep(); ads.banner(true);
}
// 3つ数えてから続ける
function resume() { screen = 'play'; stage.dataset.screen = 'play'; ads.banner(false); count = 3; last = performance.now(); }
function toTitle() { audio.stopMelody(); audio.wake(); stage.classList.remove('shot'); view.act = null; shot = null; $('veil').classList.remove('on'); toast(''); tip(''); $('stop').classList.remove('on'); demo = null; show('title'); }

// ---- 1回分の流れ
async function newGame(id = line) {
  audio.wake();
  if (id === 'rush' && !view.sets.rush) {
    // まだ裏で読み込んでいるときは、終わるまで待つ
    const b = $('startRush'); b.disabled = true; b.textContent = t.loading;
    try { await view.loadRush(); } catch (e) { console.warn(e); return; } finally { b.disabled = false; startText(); }
    if (screen === 'play') return;
  }
  line = id; cfg = forLine(base, id); view.setLine(id);
  results = []; index = 0; faces = [];
  // 同じ顔が続かないように、表情を並べ替えておく
  order = LOOK_NAMES.map((n) => [Math.random(), n]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  redos = 0;
  show('play');
  nextRound();
}
function nextRound(seed = (Math.random() * 2 ** 32) >>> 0) {
  round = new Round(cfg, index, seed); round.seed = seed;
  ended = ride = 0; shot = null; $('veil').classList.remove('on');
  view.act = null; view.setStation(index);
  stage.classList.remove('shot');
  view.phase.clear();
  audio.beep(false);
  audio.sfx('brake', 0.5);
  opened = false;
  const late = results.reduce((s, r) => s + r.late, 0);
  $('total').textContent = `Σ +${late}`; $('total').classList.toggle('on', late > 0);
  $('stop').children[0].textContent = `${line === 'rush' ? t.rush : t.line}  ${index + 1} / ${cfg.rounds}`; $('stop').children[1].textContent = t[(line === 'rush' ? 'ru' : 'st') + index];
  $('stop').classList.add('on');
  const n = index + 1, f = cfg.flow;
  tip(line === 'rush' ? (n === 1 ? t.rushTip : '') : n === 1 ? t.release : n === f.sprintFrom ? t.sprint : n === f.quitFrom ? t.quit : n === cfg.assist.rounds[0] ? t.assist : n === cfg.pair.rounds[0] ? t.pair : '');
  toast('');
  $('pips').innerHTML = Array.from({ length: cfg.rounds }, (_, i) => `<i class="${i < index ? (results[i].ok ? 'ok' : 'ng') : i === index ? 'now' : ''}"></i>`).join('');
}
function tip(s) { $('tip').textContent = s; $('tip').classList.toggle('on', !!s); }
function toast(s, sub = '', bad = false, ms = 0) {
  clearTimeout(toastTimer);
  const e = $('toast');
  e.className = ''; stage.classList.toggle('toasting', !!s);
  if (!s) return;
  e.children[0].textContent = s; e.children[1].textContent = sub;
  void e.offsetWidth;
  e.className = bad ? 'on bad' : 'on';
  if (ms) toastTimer = setTimeout(() => { e.className = ''; stage.classList.remove('toasting'); }, ms);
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
    if (index < 2 && line === 'easy') tip(t.clear);
  }
  if (ev.type === 'call') audio.sfx('call', 0.5);
  if (ev.type === 'waited') { audio.sfx('thanks', 0.6); toast(t.waited, `+${cfg.score.waited}`, false, 1300); }
  if (ev.type === 'depart' || ev.type === 'stopped' || ev.type === 'refused') {
    const late = Math.floor(round.delay), ok = round.success;
    results.push({ ok, late, touch: round.contacts, waited: round.waited, score: round.points });
    ended = 0.001; hold = ev.type === 'depart' ? Infinity : 3; $('stop').classList.remove('on');
    tip('');
    if (ev.type !== 'refused') audio.sfx('buzz', 0.6);
    if (ev.type === 'depart') {
      // 失敗したときは、何が原因だったかを必ず出す
      toast(late ? t.late.replace('{n}', late) : t.onTime, ok ? '' : round.contacts ? (lastHit === 'sprint' ? t.why : t.body) : t.tooLate, !ok);
      setTimeout(() => audio.sfx(late ? 'late' : 'good', 0.7), 500);
    } else {
      toast(ev.type === 'stopped' ? t.stopped : t.next, ev.type === 'stopped' ? t.near : t.refused, true);
      setTimeout(() => audio.sfx('late', 0.7), 500);
    }
  }
}

// ---- あと一歩の顔。発車したあと、窓ごしに映す
function startShot() {
  const { r, sec } = round.almost, name = order[index % order.length], s = Math.max(0.1, sec).toFixed(1);
  shot = { name, sec: +s, snapped: false };
  view.act = { r, name, t: 0 };
  stage.classList.add('shot');
  $('line').children[0].textContent = t[name]; $('line').children[1].textContent = t.almost.replace('{n}', s);
  $('line').style.animationName = 'none'; void $('line').offsetWidth; $('line').style.animationName = '';
  setTimeout(() => audio.sfx('miss', 0.6), 350);
}
// 電車が動きだす。あとは hold まで走って、次の駅へ
function leave() {
  ride = ended; hold = ended + cfg.depart.show;
  if (shot) { stage.classList.remove('shot'); view.act = null; shot = null; }
  audio.sfx('go', 0.6);
}
function drawFace(c, from) { const x = c.getContext('2d'); c.width = c.height = from.width; x.drawImage(from, 0, 0); }

let win = false;
function finish() {
  const n = Math.round((100 * results.filter((r) => r.ok).length) / results.length);
  win = n > cfg.machine;
  $('verdict').textContent = win ? t.win : t.lose;
  $('result').classList.toggle('lost', !win);
  $('rate').textContent = n + '%'; $('itRate').textContent = cfg.machine + '%';
  $('barMe').style.width = $('barIt').style.width = '0';
  requestAnimationFrame(() => requestAnimationFrame(() => { $('barMe').style.width = n + '%'; $('barIt').style.width = cfg.machine + '%'; }));
  // いちばん惜しかった人を大きく、ほかの人を小さく並べる
  faces.sort((a, b) => a.sec - b.sec);
  $('best').classList.toggle('none', !faces.length);
  if (faces.length) {
    drawFace($('photo'), faces[0].pic);
    $('quote').children[0].textContent = t[faces[0].name]; $('quote').children[1].textContent = t.almost.replace('{n}', faces[0].sec.toFixed(1));
  }
  $('faces').replaceChildren(...faces.slice(1).map((f) => f.pic));
  setTimeout(() => audio.sfx(win ? 'win' : 'late', 0.7), 250);
  $('marks').innerHTML = results.map((r) => `<i class="${r.ok ? 'ok' : 'ng'}"></i>`).join('');
  $('rDelay').textContent = results.reduce((s, r) => s + r.late, 0) + ({ ja: '秒', 'zh-Hant': '秒', ko: '초' }[document.documentElement.lang] ?? 's');
  $('rScore').textContent = results.reduce((s, r) => s + r.score, 0);
  $('rWait').textContent = results.reduce((s, r) => s + r.waited, 0);
  $('rTouch').textContent = results.reduce((s, r) => s + r.touch, 0);
  $('share').dataset.n = n; $('redos').textContent = redos ? t.redos.replace('{n}', redos) : '';
  // 押した瞬間に渡せるよう、画像は先に作っておく
  photo = null; if (faces.length) card().then((b) => { photo = b; });
  toast(''); stage.classList.remove('shot'); view.act = null; view.shutter = 0;
  $('veil').classList.remove('on');
  show('result'); $('result').scrollTop = 0;
}

// ---- 入力。画面のどこを押してもよい
// 顔をひととおり見たあとは押すと発車し、走っている間は押すと次の駅へ進める
const skipShot = () => {
  if (ride && ended > ride + 0.5) { hold = 0; return true; }
  if (shot?.snapped) { leave(); return true; }
  return false;
};
let opened = true, pointer = null, hold = 1.9, lastHit = '';
const callOut = () => { if (screen === 'play') round.call(); };
$('call').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); audio.wake(); callOut(); });
stage.addEventListener('pointerdown', (e) => {
  if (screen !== 'play' || pointer !== null) return;
  e.preventDefault();
  if (count > 0) return;
  if (skipShot()) return;
  pointer = e.pointerId;
  audio.wake();
  round.press();
});
const up = (e) => { if (e.pointerId === pointer) { pointer = null; round?.release(); } };
addEventListener('pointerup', up);
addEventListener('pointercancel', up);
addEventListener('keydown', (e) => { if (e.code === 'Space' && screen === 'play') { e.preventDefault(); if (!e.repeat && count <= 0 && !skipShot()) round.press(); } });
addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat) callOut(); });
addEventListener('keyup', (e) => { if (e.code === 'Space' && screen === 'play') { e.preventDefault(); round?.release(); } });
stage.addEventListener('contextmenu', (e) => e.preventDefault());

$('start').onclick = () => { audio.wake(); afterAd(() => newGame('easy')); };
$('startRush').onclick = () => { audio.wake(); afterAd(() => newGame('rush')); };
$('again').onclick = () => { audio.wake(); afterAd(() => newGame()); };
$('pauseBtn').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); pause(); });
$('resume').onclick = () => afterAd(resume);
$('quitGame').onclick = () => afterAd(toTitle);
addEventListener('keydown', (e) => { if (e.code === 'Escape' && !e.repeat) { if (screen === 'pause') $('resume').click(); else pause(); } });
// ---- 失敗した駅のやり直し（アプリだけ）。広告を最後まで見たら、同じ人たちがもう一度来る
const canRedo = () => isApp && !results.at(-1).ok && redos < cfg.ads.redos && ads.rewardReady;
function offer() {
  offerT = cfg.ads.offer; $('redo').textContent = t.redoAd.replace('{n}', cfg.ads.redos - redos);
  $('redoBar').style.animation = 'none'; void $('redoBar').offsetWidth; $('redoBar').style.animation = `drain ${offerT}s linear forwards`;
  show('offer');
}
function goOn() { if (++index >= cfg.rounds) { demo = null; finish(); return; } show('play'); nextRound(); }
$('redo').onclick = async () => {
  if (busy) return;
  busy = true; const ok = await ads.rewarded(); busy = false;
  if (!ok) { goOn(); return; }
  redos++; results.pop(); faces = faces.filter((f) => f.index !== index);
  show('play'); nextRound(round.seed);
};
$('giveUp').onclick = () => { if (!busy) goOn(); };
const setSound = (on) => { audio.mute(!on); store.set('mute', !on); $('sound').setAttribute('aria-pressed', on); };
$('sound').onclick = () => { audio.wake(); setSound($('sound').getAttribute('aria-pressed') !== 'true'); };
setSound(!store.get('mute'));
$('home').onclick = () => afterAd(toTitle);
$('toHow').onclick = () => { show('how'); $('how').scrollTop = 0; };
$('backHow').onclick = () => afterAd(() => show('title'));
// アプリの戻るボタン。遊んでいる間は一時停止、タイトルと結果では終わる
onBack(() => {
  if (busy || ads.showing) return;
  if (screen === 'title' || screen === 'result') exitApp(); else if (screen === 'play') pause(); else $({ how: 'backHow', pause: 'resume', offer: 'giveUp' }[screen]).click();
});
onLeave(() => { if (!ads.showing) pause(); });
if (isApp) { ads.banner(true); ads.started.then(() => { $('adSet').hidden = !ads.needPrivacy; }); $('adSet').onclick = ads.privacy; }
$('ver').textContent = APP_VERSION;
// 結果を1枚の画像にする
async function card() {
  const c = document.createElement('canvas'), x = c.getContext('2d'), W = 1080, H = 1350, F = getComputedStyle(document.body).fontFamily;
  c.width = W; c.height = H;
  const text = (s, y, size, color, max = W - 100) => { do x.font = `900 ${size}px ${F}`; while (x.measureText(s).width > max && (size -= 2) > 12); x.fillStyle = color; x.fillText(s, W / 2, y); };
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = document.documentElement.dir;
  x.fillStyle = '#f6efe0'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#f0563f'; x.fillRect(0, 0, W, 150); x.fillStyle = '#2a2024'; x.fillRect(0, 150, W, 12);
  text(`${document.title}  ${line === 'rush' ? t.rush : t.line}`, 78, 64, '#fff');
  const S = 800, X = (W - S) / 2, Y = 200;
  x.fillStyle = '#2a2024'; x.beginPath(); x.roundRect(X - 12, Y - 12, S + 24, S + 24, 40); x.fill();
  x.save(); x.beginPath(); x.roundRect(X, Y, S, S, 30); x.clip(); x.drawImage(faces[0].pic, X, Y, S, S); x.restore();
  const q = t[faces[0].name]; x.font = `900 52px ${F}`; const w = Math.min(S - 40, x.measureText(q).width + 80);
  x.fillStyle = '#f6efe0'; x.beginPath(); x.roundRect((W - w) / 2, Y + S - 50, w, 92, 28); x.fill(); text(q, Y + S - 3, 52, '#2a2024', w - 40);
  text(win ? t.win : t.lose, 1115, 72, win ? '#f0563f' : '#2a2024');
  text(`${t.you} ${$('share').dataset.n}%  /  ${t.machine} ${cfg.machine}%${redos ? `  /  ${t.redos.replace('{n}', redos)}` : ''}`, 1205, 42, '#2a2024');
  text(HOME.replace(/^https?:\/\//, ''), 1280, 34, '#6b5f58');
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
}
let photo = null;
$('share').onclick = async () => {
  const text = `${document.title} ${line === 'rush' ? t.rush : t.line}\n${win ? t.win : t.lose} ${t.you} ${$('share').dataset.n}% / ${t.machine} ${cfg.machine}%\n${results.map((r) => (r.ok ? '🟩' : '⬛')).join('')}${redos ? `\n${t.redos.replace('{n}', redos)}` : ''}`;
  const url = HOME;
  if (await shareApp(text, url, photo)) return;
  if (navigator.share) {
    const files = photo ? [new File([photo], 'shasho.jpg', { type: 'image/jpeg' })] : null;
    try { await navigator.share(files && navigator.canShare?.({ files }) ? { files, text: `${text}\n${url}` } : { text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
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
  put('time', late > 0 ? '+' + Math.floor(late) : String(Math.min(cfg.time.onTime, Math.ceil(cfg.time.onTime - round.t + round.frozen))), (v) => { $('time').textContent = v; });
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
let beat = 0, last = 0, acc = 0, slow = 0, frames = 0, skip = false;
const newDemo = () => { cfg = forLine(base, 'easy'); view.setLine('easy'); demo = new Round(cfg, 4, 11); while (demo.t < 0) demo.step(DT); view.phase.clear(); view.shift = view.shutter = 0; view.setStation(3); };
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  if (screen === 'offer' && !busy && raw > 0) { offerT -= Math.min(0.1, raw); if (offerT <= 0) { last = now; goOn(); return; } }
  if (screen === 'how' || screen === 'result' || screen === 'pause' || screen === 'offer') { last = now; return; }
  // 題名の画面は半分のコマ数で十分
  if (screen === 'title') { skip = !skip; if (skip) return; }
  last = now;
  const dt = Math.min(0.05, raw);
  if (screen === 'play' && raw < 0.2) {
    frames++; slow += raw;
    if (frames === 45) {
      const ms = (1000 * slow) / frames;
      // ちょうど毎秒30コマなら、端末の省電力の上限とみなして画質は下げない
      if (ms > 21 && !(ms > 32.3 && ms < 34.4)) view.slower();
      frames = slow = 0;
    }
  }
  if (screen === 'play' && count > 0) {
    count -= dt; $('count').textContent = count > 0 ? Math.ceil(count) : '';
    if (count <= 0) audio.wake();
    view.draw(round, 0, null, cfg.look.tell);
    return;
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
  // 着くところ：ゆっくり止まって、ドアが開く
  if (!round.done) {
    const k = Math.min(1, Math.max(0, -round.t - 0.5) / (cfg.time.arrive - 0.5));
    view.shift = -2.6 * k * k; view.shutter = Math.min(1, Math.max(0, (-round.t - 0.05) / 0.4));
    if (!opened && round.t > -0.45) { opened = true; audio.sfx('open', 0.8); audio.sfx('chime', 0.45); $('stop').classList.remove('on'); }
    if (round.t >= 0 && !round.sang) { round.sang = true; audio.startMelody(line, index); }
  }
  if (ended) {
    ended += dt;
    if (round.done === 'depart') {
      if (!ride) {
        if (!shot && ended > 0.35 && round.almost && view.people.faces.ready) startShot();
        if (ended > (shot ? cfg.almost.show + 0.35 : cfg.depart.wait)) leave();
      }
      view.shift = ride ? cfg.depart.pull * (ended - ride) ** 2 : 0;
      if (ride && ended > hold - 0.3) $('veil').classList.add('on');
    }
    if (ended > hold) {
      if (canRedo()) { offer(); return; }
      goOn(); if (screen !== 'play') return;
    }
  }
  if (++beat % 6 === 0) audio.platform(true, round.runners.reduce((n, r) => n + (r.d > 7 && r.d < 32 && r.v > 1), 0), !!shot);
  view.draw(round, dt, shot ? null : audio.step, cfg.look.tell);
  if (shot && !shot.snapped && view.act?.t > 1.75) { shot.snapped = true; faces.push({ ...shot, index, pic: view.snap() }); }
  hud();
}
document.addEventListener('visibilitychange', () => {
  if (ads.showing) return;
  if (document.hidden) { pause(); audio.sleep(); } else { last = performance.now(); if (screen !== 'pause') audio.wake(); }
});

// ---- 調整パネル（?tune=1 のときだけ）
if (params.has('tune')) {
  const f = $('tune'), val = store.get('tune') ?? {};
  base = tuned(val); cfg = forLine(base, line);
  f.hidden = false;
  f.innerHTML = TUNABLES.map((k) => `<label>${k.label}<input id="t-${k.id}" type="range" min="${k.min}" max="${k.max}" step="${k.step}" value="${val[k.id] ?? 1}"><output>${val[k.id] ?? 1}</output></label>`).join('');
  f.oninput = (e) => {
    val[e.target.id.slice(2)] = +e.target.value;
    e.target.nextElementSibling.textContent = e.target.value;
    store.set('tune', val); base = tuned(val); cfg = forLine(base, line);
  };
  new MutationObserver(() => { f.hidden = stage.dataset.screen !== 'title'; }).observe(stage, { attributes: true });
  $('title').style.paddingBottom = '210px';
}

// ---- 準備。音と3Dの用意が全部できてから「はじめる」を押せるようにする
(async () => {
  const q = params.get('q'), mem = navigator.deviceMemory ?? 8;
  try { view = new View($('view'), light, q !== null ? +q : mem <= 2 ? 2 : light ? 1 : 0); } catch (e) { console.error(e); $('start').textContent = '✕ WebGL'; return; }
  // 止まっている画面では、大きさが変わったときに描き直す
  const fit = () => { view.size(stage.clientWidth, stage.clientHeight); if (screen === 'pause' || screen === 'offer') view.draw(round, 0, null, cfg.look.tell); };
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
  if (q === null) { const crowd = new Round(forLine(base, 'rush'), 2, 5); while (crowd.t < 1) crowd.step(DT); view.bench(crowd); view.phase.clear(); } else for (let i = 0; i < 3; i++) view.draw(demo, 0.016, null);
  view.loadFaces().catch((e) => console.warn(e)).then(() => view.loadRush()).catch((e) => console.warn(e));
  ready = true; startText(); $('startRush').disabled = false;
  $('start').disabled = false;
  last = performance.now();
  requestAnimationFrame(frame);
})();
if (params.has('test')) window.__game = { get round() { return round; }, get demo() { return demo; }, get view() { return view; }, get screen() { return screen; }, get audio() { return audio; }, get line() { return line; }, get results() { return results; }, get faces() { return faces; }, get redos() { return redos; }, card, jump(i) { while (results.length < i) results.push({ ok: true, late: 0, touch: 0, waited: 0, score: 100 }); index = i; nextRound(); } };
