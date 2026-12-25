// Google Play 用のスクリーンショットを、実際のゲーム画面から20言語で撮る
//   使い方: リポジトリで python3 -m http.server 8080 を動かしてから
//           node scripts/store/shots.cjs <出力先> ja,en,... [撮る場面の番号,...]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [, , OUT, LANGS, ONLY] = process.argv;
// 路線・駅・乱数の種・進めるコマ数。同じ値なら、いつも同じ場面になる
const SCENES = [
  { line: 'easy', i: 2, seed: 3, n: 1255, press: 62 },   // ドアが閉まりかけ、後ろに人だかり
  { line: 'easy', i: 2, seed: 12, n: 1641 },             // かばんを抱えた人が走ってくる
  { line: 'rush', i: 4, seed: 66, n: 1481 },             // 朝ラッシュ
  { line: 'easy', i: 3, seed: 12, n: 953 },              // ベビーカーの人を待つ
];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 390, height: 629 }, deviceScaleFactor: 1000 / 390, hasTouch: true, isMobile: true });
  const p = await c.newPage(); p.on('pageerror', (e) => { console.log('ERR', e.stack.slice(0, 500)); process.exitCode = 1; });
  await p.goto('http://localhost:8080/?test=1&q=0&lang=ja'); await p.waitForSelector('#start:not([disabled])', { timeout: 60000 });
  await p.waitForFunction(() => __game.view.sets.rush && __game.view.people.faces.ready, null, { timeout: 60000 });
  const want = (n) => !ONLY || ONLY.split(',').includes(String(n));
  for (const lang of LANGS.split(',')) {
    const dir = path.join(OUT, lang); fs.mkdirSync(dir, { recursive: true });
    await p.evaluate((id) => { const l = document.querySelector('#lang'); l.value = id === 'zh-TW' ? 'zh-Hant' : id; l.onchange({ target: l }); }, lang);
    const shot = async (n) => { await p.screenshot({ path: path.join(dir, n + '.png') }); console.log(lang, n); };
    const start = (line) => p.evaluate((id) => document.querySelector(id).onclick(), line === 'rush' ? '#startRush' : '#start');
    for (const [k, s] of SCENES.entries()) {
      if (!want(k + 1)) continue;
      await start(s.line);
      await p.evaluate((s) => {
        const real = Math.random; Math.random = () => (s.seed + 0.5) / 2 ** 32; __game.results.length = 0; __game.jump(s.i); Math.random = real;
        const r = __game.round; for (let i = 0; i < s.n; i++) r.step();
        if (s.press) { r.press(); for (let i = 0; i < s.press; i++) r.step(); }
        r.step = () => {};                                // ここで時間を止める
        for (const id of ['#tip', '#toast', '#stop']) document.querySelector(id).classList.remove('on');
      }, s);
      await p.waitForTimeout(500); await shot(k + 1);
    }
    if (!want(5) && !want(6)) continue;
    // 最後の駅で発車させて、あと一歩の顔と、結果の画面へ
    await p.evaluate(() => { window.__r = Math.random; let k = 1; Math.random = () => (k *= 0.99); });   // 驚いた顔が最後の駅に来る並び
    await start('easy');
    await p.evaluate(() => {
      __game.results.length = 0; Math.random = () => 1.5 / 2 ** 32; __game.jump(5); Math.random = window.__r; __game.results[2].ok = false;
      const r = __game.round; r.step = r.constructor.prototype.step;
      for (let k = 0; k < 1320; k++) { r.call(); r.step(); }
      r.press(); while (r.door !== 'closed') r.step();
      r.release(); for (let i = 0; i < 300; i++) r.step(); r.press();
    });
    await p.waitForFunction(() => __game.faces.length, null, { timeout: 30000 }); if (want(5)) await shot(5);
    await p.waitForFunction(() => { if (__game.screen === 'result') return true; document.querySelector('#stage').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, bubbles: true })); dispatchEvent(new PointerEvent('pointerup', { pointerId: 9 })); return false; }, null, { timeout: 30000, polling: 200 });
    await p.waitForTimeout(1200); if (want(6)) await shot(6);
  }
  await b.close();
})();
