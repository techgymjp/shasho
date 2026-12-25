# 駆け込み乗車お断り

走ってくる人の切れ目を読んで、誰にも触れずに電車のドアを閉める3Dゲーム。ウェブ版とAndroidアプリがある。架空の「のんびり線」か「朝ラッシュ」の6駅を回り、2022年の実験での機械の成功率75%と競う。

- 遊ぶ：https://techgymjp.github.io/shasho/ （`main` をそのまま配信。組み立て作業は不要）
- Androidアプリ（動作確認用APK）：[Releases の android-latest](https://github.com/techgymjp/shasho/releases/tag/android-latest)

| ファイル | 中身 |
|---|---|
| `src/config.js` | **調整する数値のすべて**（閉まる速さ、走る速さ、間隔、癖の大きさなど） |
| `src/sim.js` | 人の動き、ドア、当たり判定 |
| `src/view.js` | ホームと電車の表示、カメラ |
| `src/people.js` | 人の表示と、関節の動かし方（癖の見た目もここ） |
| `src/faces.js` | 「あと一歩の顔」。表情の種類と大きさ |
| `src/audio.js` | 音（すべて自作の合成音） |
| `src/i18n.js`、`src/i18n2.js`、`src/i18n3.js`、`src/i18n4.js`、`src/i18n5.js` | 20言語の文 |
| `assets/` | 形、画像、焼き込みの光（`tools/assets` で作ったもの） |
| `src/main.js` | 画面の切りかえと操作 |
| `src/ads.js` | アプリのときだけの広告（AdMob） |
| `src/native.js` | アプリのときだけの処理（戻るボタン、画像つきの共有） |
| `sw.js`、`manifest.webmanifest` | 電波がなくても遊ぶ、ホーム画面に置くための設定 |
| `android/`、`scripts/build-web.cjs` | Androidアプリ |
| `tools/bots.mjs` | 自動プレイで難しさを測る |

- 手元で動かす：`npm start` → http://localhost:8080
- 遊びながら調整する：URLの最後に `?tune=1`（言語の指定は `?lang=en` など）
- 難しさを測る：`npm run sim`（両方の路線を並べて測る）

## 路線と、弱い端末への対応

- 路線ごとの違いは `src/config.js` の `lines` にまとめてある。朝ラッシュのホームの形（`assets/rush.bin`、`rush.jpg`）は、始まったあとに裏で読み込む
- 画質は3段（0=パソコン、1=スマホ、2=弱い端末）。始まる前に30人ほどを試しに描いて選び、遊んでいる途中で遅くなったら画面の細かさを下げ、次の駅から1段軽くする。`?q=0`〜`?q=2` で固定できる
- 遠い人は、粗い形に替え、姿勢の計算も2〜3コマに1回に減らしている（`src/people.js` の `FAR` と `LAZY`）

## Androidアプリ

techgymjp/russell と同じ構成（Capacitor 8、パッケージ名 `jp.techgym.shasho`）。

- リリース画面：https://github.com/techgymjp/shasho/releases/tag/android-latest
- APK：https://github.com/techgymjp/shasho/releases/latest/download/shasho.apk

<img src="docs/apk-qr.png" width="200" alt="リリース画面のQRコード">

### 広告（アプリだけ。ウェブ版には出ない）

| 種類 | 出す場面 |
|---|---|
| バナー | タイトル、遊び方、一時停止、結果の画面の下。遊んでいる間は出さない |
| 全画面 | 遊び始める、もう一度、一時停止からの再開、タイトルへ戻る、のたび |
| 動画（見るかどうかは選べる） | 失敗した駅を、同じ条件でやり直せる（1回の挑戦で3回まで。`src/config.js` の `ads`）。回数は結果とシェア文に出す |

本番のIDは `src/ads.js` の `production` と、`android/app/src/main/res/values/strings.xml` の `admob_app_id` に入れる。確認用APKはテスト広告、Google Play 用のAABだけが本番の広告になる。本番の広告は自分でタップしない。

### ビルド

- `main` に push すると GitHub Actions が確認用APKを作り、リリースに載せる。版の番号は `package.json` の `version`
- Actions の「Android check」を手で動かすと、仮想端末にAPKを入れ、電波なしで遊べるか、共有と戻るボタンが動くかを確かめる
- Google Play 用のAABは、Secrets に `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` を登録すると、署名付きで Actions の Artifacts にできる。鍵とパスワードはリポジトリに入れない
- `src/` や `assets/` にファイルを足したら `sw.js` の一覧にも足す（`npm run check` で確かめられる）

## 3Dの素材

- ホーム、電車、看板はすべて自作で、架空のもの。`python3 tools/assets/station.py assets` で作り直せる（朝ラッシュのホームは最後に `rush` を付ける）
- 人の体、服、髪は [MakeHuman](http://www.makehumancommunity.org) の CC0（自由に使える）データから組み立てた。データは npm の `ara3d-data` 0系の `assets` を使い、ロゴやブランドの柄は消してある
  1. `python3 tools/assets/people.py <ara3d-dataのassets> <作業フォルダ>`
  2. `node tools/assets/simplify.mjs <作業フォルダ> assets`（`meshoptimizer` が要る）
  3. `python3 tools/assets/faces.py <ara3d-dataのassets> <作業フォルダ> assets`（顔の場面用の細かい頭と表情）
- 必要なPythonの部品：`numpy pillow embreex`

3Dの描画に three.js（MIT、`vendor/three-LICENSE.txt`）を使用。

ストアの掲載文と画像（20言語）は `docs/store/`。作り方と Play Console の質問への答えは `docs/store/listing.md`。

## ライセンス

著作権はテックジム株式会社に帰属します。許可なく複製・改変・再配布、ウェブサイトやアプリとして公開・販売することはできません。テックジムの受講生が学習目的で使うことは許可します（商用利用は禁止）。くわしくは [LICENSE](LICENSE) を見てください。three.js と、人物の元データ（MakeHuman、CC0）は、それぞれのライセンスのままです。
