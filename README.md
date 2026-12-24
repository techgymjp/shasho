# 駆け込み乗車お断り

走ってくる人の切れ目を読んで、誰にも触れずに電車のドアを閉める3Dゲーム（段階1の試作）。

公開先：https://techgymjp.github.io/shasho/ （`main` をそのまま配信。組み立て作業は不要）

| ファイル | 中身 |
|---|---|
| `src/config.js` | **調整する数値のすべて**（閉まる速さ、走る速さ、間隔、癖の大きさなど） |
| `src/sim.js` | 人の動き、ドア、当たり判定 |
| `src/view.js` | 3Dの見た目 |
| `src/audio.js` | 音（すべて自作の合成音） |
| `src/i18n.js` | 20言語の文 |
| `src/main.js` | 画面の切りかえと操作 |
| `tools/bots.mjs` | 自動プレイで難しさを測る |

- 手元で動かす：`npm start` → http://localhost:8080
- 遊びながら調整する：URLの最後に `?tune=1`（言語の指定は `?lang=en` など）
- 難しさを測る：`npm run sim`

3Dの描画に three.js（MIT、`vendor/three-LICENSE.txt`）を使用。
