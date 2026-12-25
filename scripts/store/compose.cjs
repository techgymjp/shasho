// 撮った画面に見出し（docs/store/text/<言語>.json の headlines）を付けて、docs/store/play/<言語コード>/ に書き出す
//   使い方: node scripts/store/compose.cjs <撮影の出力先> ja,en,...
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [, , RAW, LANGS] = process.argv, root = path.join(__dirname, '../..'), STORE = path.join(root, 'docs/store/play');
const LOC = { ja: 'ja-JP', en: 'en-US', es: 'es-ES', pt: 'pt-BR', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', ko: 'ko-KR', 'zh-TW': 'zh-TW', id: 'id', ru: 'ru-RU', vi: 'vi', tr: 'tr-TR', th: 'th', ar: 'ar', hi: 'hi-IN', bn: 'bn-BD', ur: 'ur', sw: 'sw', ta: 'ta-IN' };
const FONT = (l) => `'Noto Sans',${{ ko: "'Noto Sans CJK KR',", 'zh-TW': "'Noto Sans CJK TC',", ar: "'Noto Sans Arabic',", ur: "'Noto Sans Arabic',", th: "'Noto Sans Thai',", hi: "'Noto Sans Devanagari',", bn: "'Noto Sans Bengali',", ta: "'Noto Sans Tamil'," }[l] || ''}'Noto Sans CJK JP',sans-serif`;
const img = (f) => `data:image/${f.endsWith('jpg') ? 'jpeg' : 'png'};base64,${fs.readFileSync(f).toString('base64')}`;
// 「75 %」や「 ?」の前で行が分かれないようにする
const esc = (s) => s.replace(/ (?=[?!:;%»])/g, '\u00a0').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const NAMES = ['close', 'sprint', 'rush', 'wait', 'face', 'result'];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } }), f = await b.newPage({ viewport: { width: 1024, height: 500 } });
  // 文字が枠に入るまで小さくする
  const fit = (page) => page.evaluate(async () => { await document.fonts.ready; for (const e of document.querySelectorAll('[data-fit]')) { let s = parseFloat(getComputedStyle(e).fontSize); while ((e.scrollWidth > e.clientWidth || e.offsetHeight > +e.dataset.fit) && s > 14) e.style.fontSize = (s -= 2) + 'px'; } });
  for (const lang of LANGS.split(',')) {
    const T = JSON.parse(fs.readFileSync(path.join(root, 'docs/store/text', lang + '.json'), 'utf8')), out = path.join(STORE, LOC[lang]), rtl = lang === 'ar' || lang === 'ur';
    fs.rmSync(path.join(out, 'screenshots'), { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'screenshots'), { recursive: true });
    const html = (w, h, body) => `<!DOCTYPE html><html lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}"><style>*{box-sizing:border-box;margin:0}body{width:${w}px;height:${h}px;overflow:hidden;position:relative;font-family:${FONT(lang)};color:#fff}</style>${body}`;
    for (let i = 0; i < NAMES.length; i++) {
      await p.setContent(html(1080, 1920, `<body style="background:#f0563f">
        <div style="position:absolute;inset:20px 50px auto;height:270px;display:flex;align-items:center;justify-content:center"><div data-fit="262" style="width:980px;text-align:center;font-weight:900;font-size:96px;line-height:1.28;text-wrap:balance;word-break:${lang === 'ko' ? 'keep-all' : 'auto-phrase'};text-shadow:0 5px 0 #2a2024">${esc(T.headlines[i])}</div></div>
        <img src="${img(path.join(RAW, lang, i + 1 + '.png'))}" style="position:absolute;left:40px;top:307px;width:1000px;height:1613px;border-radius:36px 36px 0 0;box-shadow:0 0 0 10px #2a2024"></body>`));
      await fit(p); await p.screenshot({ path: path.join(out, 'screenshots', `${i + 1}-${NAMES[i]}.jpg`), type: 'jpeg', quality: 90 });
    }
    // フィーチャーグラフィック：大事な文字は中央寄りに置く
    const title = T.listing.title, k = title.search(/[:：]/), main = k > 0 ? title.slice(0, k) : title;
    await f.setContent(html(1024, 500, `<body><img src="${img(path.join(root, 'docs/store/feature-bg.jpg'))}" style="position:absolute;inset:0;width:1024px;height:500px;object-fit:cover;${rtl ? 'transform:scaleX(-1)' : ''}">
      <div style="position:absolute;inset:0;background:linear-gradient(${rtl ? 270 : 90}deg,#2a2024f2 0,#2a2024cc 46%,#2a202400 76%)"></div>
      <div style="position:absolute;top:0;bottom:0;inset-inline-start:70px;width:540px;display:flex;flex-direction:column;justify-content:center;gap:18px">
      <img src="${img(path.join(STORE, 'icon-512.png'))}" style="width:104px;border-radius:24px;box-shadow:0 6px 18px #0009">
      <div data-fit="190" style="width:540px;font-weight:900;font-size:76px;line-height:1.25;text-wrap:balance;word-break:keep-all;text-shadow:0 5px 0 #2a2024">${esc(main)}</div>
      <div data-fit="92" style="width:540px;font-weight:700;font-size:32px;line-height:1.4;color:#ffc928;text-wrap:balance;word-break:${lang === 'ko' ? 'keep-all' : 'auto-phrase'};text-shadow:0 2px 6px #0009">${esc(T.tagline)}</div></div></body>`));
    await fit(f); await f.screenshot({ path: path.join(out, 'feature-graphic.png') }); console.log(lang, 'できました');
  }
  await b.close();
})();
