// オフライン用の一覧（sw.js）に、必要なファイルがすべて入っているか確かめる
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const FILES = new Function(fs.readFileSync(path.join(root, 'sw.js'), 'utf8').split('self.addEventListener')[0] + 'return FILES;')();
const need = ['src', 'assets'].flatMap((d) => fs.readdirSync(path.join(root, d)).map((f) => `${d}/${f}`)).concat(fs.readdirSync(path.join(root, 'vendor')).filter((f) => f.endsWith('.js')).map((f) => 'vendor/' + f));
const bad = [...need.filter((f) => !FILES.includes(f)).map((f) => '一覧にない: ' + f), ...FILES.filter((f) => f !== './' && !fs.existsSync(path.join(root, f))).map((f) => 'ファイルがない: ' + f)];
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`sw.js の一覧はそろっています（${FILES.length}個）`);
