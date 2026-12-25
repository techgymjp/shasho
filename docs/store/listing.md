# Google Play に載せる文章と画像（20言語）

パッケージ名：`jp.techgym.shasho`　分類：ゲーム（アーケード）　プライバシーポリシー：[日本語](https://techgym.jp/privacy-policy/)・[英語](https://techgym.jp/privacy-policy-en/)

日本語の題名の商標は、J-PlatPat で該当なし（2026年12月、藤永さんが確認）。英語などほかの言語の題名は未確認です。

登録と申請は techgymjp/play-publisher の Actions で行います（そちらの README を参照）。

| 場所 | 内容 |
| --- | --- |
| `text/<言語>.json` | 元の原稿：アプリ名・簡単な説明・詳しい説明・画像の見出し |
| `listings/listings.json` | 登録に使う掲載文（元の原稿からまとめたもの。詳しい説明は各言語3,000〜4,000字） |
| `listings/<言語コード>.txt` | 同じ掲載文の、読んで確かめる用 |
| `release-notes.json` | リリースノート |
| `play/<言語コード>/screenshots/` | スクリーンショット 6枚（1080×1920） |
| `play/<言語コード>/feature-graphic.png` | フィーチャー グラフィック（1024×500） |
| `play/icon-512.png` | アイコン（512×512） |
| `feature-bg.jpg` | フィーチャー グラフィックの背景 |

## 画像を作り直す

`python3 -m http.server 8080` を動かし、次を実行します。画面は実際のゲームを撮ったものです。

1. `node scripts/store/shots.cjs <一時フォルダ> ja,en,…`
2. `node scripts/store/compose.cjs <一時フォルダ> ja,en,…`
3. 背景だけ撮り直すときは `node scripts/store/bg.cjs`（2 の前に）

文字を正しく出すため、`apt-get install fonts-noto-core fonts-noto-cjk` が要ります。

## Play Console の質問への答え

- 広告：含む　アプリ内購入：なし　アプリのアクセス権：制限なし（ログイン不要）
- 広告 ID：使用する（目的は「広告またはマーケティング」と「アナリティクス」）。申告しないと AAB のアップロードでエラーになる
- データセーフティ：アプリ自体は個人情報を集めない（言語と音の入り切りは端末の中だけに保存）。AdMob が、広告 ID・アプリの操作などを広告とアナリティクスの目的で収集・共有する。通信は暗号化。最終的な答えは、その時点の Google の AdMob 向け案内に合わせる
- ターゲットユーザー：13 歳以上
- 権限：インターネット（広告）、広告 ID
- コンテンツのレーティング：暴力・性的表現・賭け事なし。人がドアに触れるとドアがすぐ開き直すだけで、はさまれて痛がる、引きずられる、線路に落ちる場面はない

## アプリを作るときに入れるもの

- アプリ名（日本語）：駆け込み乗車お断り：電車のドアを閉める車掌ゲーム
- アプリ名（英語）：Doors Closing: Train Conductor
- ホーム画面の名前：駆け込み乗車お断り ／ Doors Closing!（ほか18言語は `android/app/src/main/res/values-*/strings.xml`）
- デフォルトの言語：日本語　アプリかゲームか：ゲーム　料金：無料

## 広告の ID を入れる場所

1. アプリ ID（`~` が入るほう）：`android/app/src/main/res/values/strings.xml` の `admob_app_id`
2. 広告ユニット ID 3つ（`/` が入るほう）：`src/ads.js` の `production`

ID が空の種類は、リリース用のビルドでも出ません。
