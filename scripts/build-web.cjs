// アプリに載せるファイルだけを www/ に集める
//   ADMOB_MODE=production … 本番の広告（Google Play 用）。書かなければテスト広告
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'style.css', 'icon.svg', 'src', 'assets', 'vendor']) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
// ウェブ版だけの部分（検索や共有のための情報、オフライン対応）を取り除く
const page = path.join(out, 'index.html'), html = fs.readFileSync(page, 'utf8').replace(/<!-- web-only -->[\s\S]*?<!-- \/web-only -->\n?/g, '');
if (/web-only|manifest|serviceWorker/.test(html)) throw new Error('ウェブ版だけの部分が残っています');
fs.writeFileSync(page, html);
const version = `v${process.env.VERSION_NAME || require('../package.json').version} (build ${process.env.VERSION_CODE || 'dev'})`;
fs.writeFileSync(path.join(out, 'src/build-info.js'), `export const APP_VERSION = '${version}';\n`);
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
fs.writeFileSync(path.join(out, 'src/ads-config.js'), `export const AD_MODE = '${mode}';\n`);
console.log(`www/ を作りました（広告: ${mode}、版: ${version}）`);
