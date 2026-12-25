// 仮想端末のアプリを動かして確かめる（.github/workflows/android-check.yml から使う）
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const ID = 'jp.techgym.shasho', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1e8 });
const sh = (s) => adb('shell', s).toString().trim();
let n = 0;
// 画面を撮る。小さくしたものは記録にも書き出し、記録だけで見られるようにする
const shot = (name) => {
  const f = `shots/${++n}-${name}`;
  fs.writeFileSync(f + '.png', adb('exec-out', 'screencap', '-p'));
  console.log(`写真 ${n}-${name} ${execFileSync('convert', [f + '.png', '-resize', '300x', '-quality', '55', 'jpg:-']).toString('base64')}`);
};
const focus = () => sh('dumpsys window | grep mCurrentFocus || true');
const front = () => sh('dumpsys activity activities | grep -m1 topResumedActivity || true');

adb('install', '-r', 'shasho.apk');
sh('cmd connectivity airplane-mode enable');           // 電波なし
sh('settings put secure immersive_mode_confirmations confirmed'); // 初回だけ出る、全画面の案内を閉じておく
sh(`am start -W -n ${ID}/.MainActivity`);
await sleep(8000); shot('start');

// アプリの中の画面につなぐ
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${sh(`pidof ${ID}`)}`);
const page = (await (await fetch('http://localhost:9222/json')).json()).find((p) => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
const wait = {}, errors = []; let id = 0;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) wait[m.id]?.(m);
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? (a.preview ? JSON.stringify(a.preview.properties.map((p) => [p.name, p.value])) : a.description)).join(' '));
};
const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(expression + '\n' + JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value; };
const until = async (expression, sec = 120) => { for (const end = Date.now() + sec * 1000; Date.now() < end;) { if (await run(expression).catch(() => false)) return; await sleep(500); } throw new Error('時間切れ: ' + expression); };
const ok = (name, v) => { console.log(v ? 'OK ' : 'NG ', name, v || ''); if (!v) process.exitCode = 1; };
// 画面の部品の真ん中を、指で押すのと同じように押す
const tap = async (sel) => { const [x, y] = await run(`(()=>{const r=document.querySelector('${sel}').getBoundingClientRect(),d=devicePixelRatio;return[(r.x+r.width/2)*d,(r.y+r.height/2)*d]})()`); sh(`input tap ${Math.round(x)} ${Math.round(y + inset)}`); await sleep(1200); };

// カメラの穴をよけるため、ゲームの画面は少し下から始まる
const inset = +sh('wm size').match(/x(\d+)\s*$/)[1] - await run('innerHeight * devicePixelRatio'); console.log('上の余白', inset);
await send('Runtime.enable'); await send('Page.enable');
console.log('ブラウザ', await run('navigator.userAgent'), '電波', await run('navigator.onLine'));
await run("location.href = '/?test=1'"); await sleep(1500);
const t0 = Date.now(); await until("!!window.__game && !document.querySelector('#start').disabled"); console.log('準備', Date.now() - t0, 'ms');
console.log('アプリの機能', await run("JSON.stringify({native: window.Capacitor?.isNativePlatform?.(), plugins: Object.keys(window.Capacitor?.Plugins ?? {}), url: location.href})"));
console.log('返事', await run("Promise.race([Capacitor.Plugins.App.getInfo().then(JSON.stringify), new Promise((r) => setTimeout(r, 5000, 'なし'))])"), focus());
shot('title'); ok('タイトル', await run('document.title'));
await tap('#toHow'); ok('遊び方が開く', await run("__game.screen === 'how'")); await run("document.querySelector('#how').scrollTop = 1e5"); await sleep(300); console.log(await run('__game.screen'), focus()); shot('how'); ok('版の番号', await run("document.querySelector('#ver').textContent"));
sh('input keyevent 4'); await sleep(1000); ok('戻るボタンでタイトルへ', await run("__game.screen === 'title'"));
await until('!!__game.view.sets.rush && __game.view.people.faces.ready');
await tap('#startRush'); await until("__game.screen === 'play'", 20); await sleep(4000); shot('rush');
ok('音が動いている', (await run('__game.audio.state().ctx')) === 'running');
// 最後の駅を進めて、結果まで
await run("(()=>{__game.jump(5);const r=__game.round;for(let k=0;k<9000&&r.door!='closed';k++){r.call();if(!r.waiting&&!r.locked&&r.door=='open')r.press();r.step()}r.release();for(let i=0;i<300;i++)r.step();r.press()})()");
await until("__game.screen === 'result'", 90); await sleep(2500); shot('result');
await tap('#share'); await sleep(4000); console.log(focus()); shot('share');
const top = front(); console.log(top); ok('共有メニューが開く', /[Cc]hooser|[Rr]esolver/.test(top) && top);
sh('input keyevent 4'); await sleep(1500);
if (await run("__game.screen") === 'result') { sh('input keyevent 4'); await sleep(1000); }
ok('結果から戻る', await run("__game.screen === 'title'"));
// 別の言語
await run("(()=>{const l=document.querySelector('#lang');l.value='ar';l.onchange({target:l})})()"); await sleep(500); shot('arabic');
sh('input keyevent 4'); await sleep(2000); ok('タイトルで戻ると終わる', !front().includes(ID));
// Capacitor 自身が出す記録（ページを読み込む前の準備、共有を選ばずに閉じた）は数えない
console.log('記録', [...new Set(errors)].join(' | '));
for (let i = errors.length; i--;) if (errors[i].includes('injecting safe area CSS') || errors[i].includes('Share canceled')) errors.splice(i, 1);
ok('エラーなし', !errors.length || (console.log(errors.join('\n')), false));
ws.close();
// うまくいかなかったときは、端末側の記録も出す
if (process.exitCode) console.log(sh(`logcat -d --pid=$(pidof ${ID}) | grep -v SafeArea | tail -60`));
