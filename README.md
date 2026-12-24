# 駆け込み乗車お断り

走ってくる人の切れ目を読んで、誰にも触れずに電車のドアを閉める3Dゲーム（段階2までの試作）。

公開先：https://techgymjp.github.io/shasho/ （`main` をそのまま配信。組み立て作業は不要）

| ファイル | 中身 |
|---|---|
| `src/config.js` | **調整する数値のすべて**（閉まる速さ、走る速さ、間隔、癖の大きさなど） |
| `src/sim.js` | 人の動き、ドア、当たり判定 |
| `src/view.js` | ホームと電車の表示、カメラ |
| `src/people.js` | 人の表示と、関節の動かし方（癖の見た目もここ） |
| `src/audio.js` | 音（すべて自作の合成音） |
| `src/i18n.js`、`src/i18n2.js` | 20言語の文 |
| `assets/` | 形、画像、焼き込みの光（`tools/assets` で作ったもの） |
| `src/main.js` | 画面の切りかえと操作 |
| `tools/bots.mjs` | 自動プレイで難しさを測る |

- 手元で動かす：`npm start` → http://localhost:8080
- 遊びながら調整する：URLの最後に `?tune=1`（言語の指定は `?lang=en` など）
- 難しさを測る：`npm run sim`

## 3Dの素材

- ホーム、電車、看板はすべて自作で、架空のもの。`python3 tools/assets/station.py assets` で作り直せる
- 人の体、服、髪は [MakeHuman](http://www.makehumancommunity.org) の CC0（自由に使える）データから組み立てた。データは npm の `ara3d-data` 0系の `assets` を使い、ロゴやブランドの柄は消してある
  1. `python3 tools/assets/people.py <ara3d-dataのassets> <作業フォルダ>`
  2. `node tools/assets/simplify.mjs <作業フォルダ> assets`（`meshoptimizer` が要る）
- 必要なPythonの部品：`numpy pillow embreex`

3Dの描画に three.js（MIT、`vendor/three-LICENSE.txt`）を使用。
