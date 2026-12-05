# mana-chess

まなちゃん（Muse 上の自分用アシスタント）に作ってもらった、ブラウザで遊べるチェスです。
Muse の VM から消えてしまったときに備えて、バックアップとしてこのリポジトリに置いています。

**▶ 遊ぶ：** https://usagiga.github.io/mana-chess/ （GitHub Pages）

## 遊び方

- あなたは白番、まなちゃんが黒番です。
- 動かしたい駒をタップ（クリック）し、続けて移動先をタップします。動ける先は緑の点・輪で表示されます。
- ポーンが最終段に着くと、昇格先（Q / N / R / B）を選ぶボタンが出ます。

| ボタン | 動作 |
| --- | --- |
| ヒント | 3 手読みでいちばん良さそうな手を緑枠で示します |
| 1手戻す | 自分の手とまなちゃんの返し手をまとめて取り消します |
| 強さ | 「やさしい」（2 手読み＋ゆらぎ大きめ）と「ふつう」（3 手読み）を切り替えます |
| 投了 | 2 回押すと投了します |
| 最初から | 対局をリセットします（強さの設定は残ります） |

対局の状態はブラウザの `localStorage`（キー `mana-chess-state`）に保存されるので、ページを閉じても続きから指せます。

## Museで遊ぶ

このチェス盤は、Museのチャット内ウィジェットとしても使えます。
次のプロンプトを、自分のMuseへ渡してください。

```text
GitHubリポジトリ https://github.com/usagiga/mana-chess から
mana-chess.html を取得して、Museのチャット内で遊べるチェス盤として
表示してください。

- GitHub Pages用の site/shell.html や生成済み index.html ではなく、
  HTML断片である mana-chess.html を使ってください。
- 取得したファイルは workspace/chess/mana-chess.html に保存してください。
- 内容を確認し、ManaChess.perft(ManaChess.initialCore(), 3) が
  8902になることを検証してください。
- そのファイルをHTMLファイルウィジェットとしてチャットに表示し、
  返ってきたembed tokenを返信に含めてください。
- 私が白番、盤面内のエンジンが黒番です。
- 現在局面について答えるときは、記憶に頼らずウィジェットの状態を
  読み直してください。
- 駒表示は、白い丸に黒文字、黒い丸に白文字のアルファベット
  （K/Q/R/B/N/P）を維持してください。
- ウィジェット状態は、開始局面のFENと指し手列を中心にした
  軽量な形式を維持し、盤面スナップショットを大量に保存しないでください。
```

対局中に候補手や局面について相談したい場合は、そのことも
プロンプトへ付け足してください。

## 機能

- キャスリング、アンパッサン、昇格を含む合法手生成（perft で検証可能）
- チェックメイト／ステイルメイト／50 手ルール／3 回同一局面／駒不足による引き分け判定
- 棋譜（SAN）表示、取った駒の表示、直前の手とチェックのハイライト
- アルファベータ探索＋駒の価値・駒位置評価表（PST）による簡易 AI
- 依存ライブラリなし、HTML ファイル 1 つで完結

## ファイル構成

| パス | 内容 |
| --- | --- |
| `mana-chess.html` | Muse で作られたウィジェット本体（受け取ったままのバックアップ。手を加えていません） |
| `site/shell.html` | 単体ページとして表示するための外枠。Muse 側が提供していた CSS 変数（`--hatch-widget-*`）を補い、ダークモードにも対応 |
| `scripts/build-site.sh` | `shell.html` に `mana-chess.html` を埋め込み、`_site/index.html` を生成 |
| `.github/workflows/pages.yml` | ページに関係するファイルが `main` で変わったとき（または手動実行）に、テストを通してから GitHub Pages にデプロイ |
| `tests/engine.test.mjs` | エンジンのテスト（合法手の生成、終局判定、棋譜表記、AI） |
| `tests/ui.test.mjs` | 画面のテスト（Playwright で実際にクリックして確認） |
| `.github/workflows/test.yml` | PR でテストを実行。Pages のデプロイ前にも呼ばれる |

`mana-chess.html` 自体は `<html>` や `<head>` を持たない断片なので、ブラウザで直接開いても動きますが、色の変数が未定義になるため見た目が少し崩れます。手元で確認するときはビルドしたものを開いてください。

```bash
./scripts/build-site.sh
```

生成された `_site/index.html` をブラウザで開けば遊べます。

## 開発者向けメモ

スクリプトは読み込み時に `globalThis.ManaChess` としてエンジン関数を公開します。ブラウザのコンソールから動作確認できます。

```js
ManaChess.perft(ManaChess.initialCore(), 3) // => 8902
```

## テスト

テストは `mana-chess.html` を読み込むだけで、書き換えません。

エンジンのテストは Node.js 22 以降があれば、依存ライブラリなしで動きます。`mana-chess.html` の `<script>` 部分を Node の `vm` で実行し、`ManaChess` の関数を直接呼んで確かめます。

```bash
npm run test:engine
```

画面のテストは Playwright で Chromium を動かします。ページをビルドしてから、実際にクリックして確かめます。AI の応手が毎回同じになるよう、`Math.random` を固定しています。

```bash
npm ci
```

```bash
npx playwright install chromium
```

```bash
npm run test:ui
```

`npm test` で両方を続けて実行できます。
