# Aurora Rhythm

このブランチは [Simpludify の時刻 API](docs/simpludify.md) を試す開発版です。通常版は [main](https://github.com/oz-coden/Aurora-Rhythm/tree/main) にあります。

曲の節目で空の色が変わり、演奏に合わせて光の波・雨・花が重なるリズムゲーム。Simpludify と TypeScript で動きます。PC のキーボードで演奏でき、音源に合わせてノーツと演出を編集できます。

## 遊ぶ

ビルド済みの `index.html` をブラウザで開きます。アプリとデモ曲は 1 ファイルに収まっており、起動後のネットワーク接続は不要です。デモ曲「Afterglow」は Sound で生成した 26 秒のオリジナル音源です。

1. 「お手本」で曲を聴き、左右のひし形が白い線に重なる位置を確認します。
2. 「Space のみ」で8個の節目を演奏します。両端のひし形は Space、左 Shift、右 Shift のどれか1回で反応します。
3. 「6鍵 ＋ Space」では中央に S・D・F・J・K・L が加わります。幅のあるノーツは範囲内のどれか1鍵、帯の付いたノーツは長押しです。
4. Esc で中断できます。手動演奏で失点があれば、結果画面から苦手な区間を弾き直せます。

## 譜面を作る

「曲を開く」で音源を選び、BPM を入力します。音源と `.arc` を一緒に選べば編集を再開できます。譜面だけを開くと現在の音源を使います。ファイルは端末内で処理されます。

- 「譜面を編集」で波形から区間を選び、グリッドをクリックするとノーツが追加されます。時刻を直接入力することもできます。長押しは長さと離鍵判定、幅広ノーツは幅を指定します。
- 既存のノーツを選んで「更新」または「削除」を押します。「試聴」で音を確認し、「ここから試奏」で同じ区間を演奏できます。Esc で編集に戻ります。
- Space のノーツを置くと同時に演出が作られます。「完了」から「演出を編集」に移り、波形の印を選んで色、動き、強さを変えます。
- タブを閉じる前に「.arc 保存」または「保存」で書き出します。音源は別に保管してください。自動保存はありません。

## 開発

Node.js 24 と npm を使います。ルートの `index.html` はビルド用テンプレートです。未公開の API を使うため、別のディレクトリに検証対象の SDK を用意します。以下はこのリポジトリのルートから実行する例です。

```sh
git clone --no-checkout https://github.com/oz-coden/Simpludify.git ../Simpludify-clock-test
git -C ../Simpludify-clock-test checkout --detach fa0d618e5a29eed5200d3900ba949ce6c34e4057
npm --prefix ../Simpludify-clock-test ci
npm --prefix ../Simpludify-clock-test run pack:packages
```

続いて SDK のローカル配布物を取り込みます。`sdk:preview` は通常版の依存関係の記録を維持し、作業ディレクトリ内のインストールだけを差し替えます。`npm ci` の後には毎回実行してください。

```sh
npm ci
npm run sdk:preview -- ../Simpludify-clock-test/test-results/packages
npm run check
npm test
npm run build
```

生成された `dist/index.html` を直接開きます。ブラウザテストでは同じファイルを Chromium で実行します。

```sh
npx playwright install chromium --only-shell
npm run test:browser
```

既存の Chromium を使う場合は環境変数 `CHROMIUM_BIN` に実行ファイルを指定します。テストでは音源の再生、手動入力、試奏、編集の保存・再読込、従来のテスト譜面、外部通信の有無を確認します。

## 構成

| パス | 内容 |
| --- | --- |
| [src](src) | 演奏、描画、譜面編集、音声再生 |
| [assets](assets) | デモ音源、譜面、波形 |
| [docs/game.md](docs/game.md) | 操作・判定・譜面仕様と互換範囲 |
| [docs/simpludify.md](docs/simpludify.md) | エンジンとゲームの分担、時刻の換算と検証範囲 |
| [legacy/unity](legacy/unity) | Unity 6000.3.9f1 版のプロジェクト。Unity Hub ではこのディレクトリを開きます |

使用ライブラリの表示はゲーム内の設定から確認できます。`@pixi/colord` のライセンスは [Simpludify の third-party ディレクトリ](https://github.com/oz-coden/Simpludify/blob/ef7e25ee7384874b57643718ea5c6e0fb8cc7c73/third-party/colord/LICENSE.md) にある表示を使用しています。
