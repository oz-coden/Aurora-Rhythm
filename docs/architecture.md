# Aurora Rhythm の構成

[main.ts](../src/main.ts) がブラウザ上でゲームを組み立て、曲の選択、編集、演奏の切り替えを調整する。[build.mjs](../build.mjs) は収録曲と譜面、スタイル、ゲームコードを一つの HTML にまとめる。持ち込みファイルの処理と記録の保存は端末内で完結する。

## モジュールの依存方向

矢印は実行時に左のモジュールが右を直接読み込むことを示す。拡張子と一部の依存先は省略した。

```mermaid
flowchart TD
  M[main] --> C[play-scene]
  M --> S[session]
  M --> V[play-stage]
  M --> U[play-view]
  C --> I[play-input]
  I --> R[rules]
  S --> R
  S --> P[performance]
  P --> R
  R --> L[slides]
  V --> B[board]
  V --> H[hud]
  V --> K[sky]
  B --> R
  B --> N[appearance]
  N --> L
  H --> T[results]
  U --> A[play-status]
  A --> T
  T --> P
```

[play-scene.ts](../src/play-scene.ts) は現在のセッションをコールバックで取得し、描画面や音声再生器を引数で受け取る。例えば入力処理はセッションの `input` を呼ぶが、`session.ts` への参照は型だけで済む。関数の呼び出し方向と import の方向が異なる箇所がある。

[appearance.ts](../src/appearance.ts) がノーツの見た目と設定値の検証を扱う。描画時にだけ色や形を適用し、判定データと譜面の内容を保つ。[results.ts](../src/results.ts) が配置ごとの判定を集計し、[result-details.ts](../src/result-details.ts) が練習へのリンクとスコア推移を描画する。

## 選曲から演奏終了まで

```mermaid
flowchart TD
  Select[選曲・譜面検証] --> Layout[難易度・鍵数・ミラー設定を適用]
  Layout --> Part[全曲または区間を選択]
  Part --> Prepare[演奏セッションを作り再生を予約]
  Prepare --> Input[入力時刻を曲中の位置に換算]
  Input --> Judge[入力を反映して判定を進める]
  Judge --> End{終端に到達}
  End -->|継続| Draw[レーン・光・得点を描画]
  Draw --> Input
  End -->|手動の通し演奏| Save[成績とリプレイを記録]
  End -->|反復練習| Part
  End -->|その他| Done[結果表示または編集へ戻る]
```

- [setlist.ts](../src/setlist.ts) が選曲画面を制御し、[track-files.ts](../src/track-files.ts) が音源と譜面を準備する。音源にはファイルかライブラリの保存済み音源を指定できる。どちらも指定せず譜面だけを開く場合は現在の音源を再利用する。
- [performance.ts](../src/performance.ts) が難易度・鍵数に合わせてノーツを選び、ミラーを適用する。[session.ts](../src/session.ts) が区間と演奏種別を管理し、[rules.ts](../src/rules.ts) が入力を判定する。お手本とリプレイでは入力列をあらかじめ渡す。
- [transport.ts](../src/transport.ts) が入力時刻を曲中のミリ秒へ換算する。セッションは再生速度に合わせて入力補正を適用する。[判定ライン](../src/judgment-line.ts) の高さは描画とタッチ範囲に使う。詳細は [Simpludify との分担](simpludify.md) を参照。
- [play-stage.ts](../src/play-stage.ts) はフレームごとに判定結果を読み、盤面と背景、得点を描く。[play-view.ts](../src/play-view.ts) は画面の切り替え時にボタンや案内を更新する。[play-status.ts](../src/play-status.ts) は表示条件と練習候補を DOM に触れずに計算する。
- 通し演奏の完了時に [replays.ts](../src/replays.ts) が記録を更新する。練習や中断は自己ベストを更新しない。曲の切り替えや中断でセッションが変わった場合、古い非同期の再生開始通知は破棄する。

## 編集と保存

```mermaid
flowchart TD
  M[main] --> E[editor]
  M --> D[document]
  M --> S[setlist]
  M --> R[replays]
  E --> EA[editor-audio]
  E --> CG[chart-grid]
  CG --> A
  EA --> AA[audio-analysis]
  EA --> W[waveform]
  E --> LE[live-entry]
  LE --> RE[recording]
  RE --> A[arrangement]
  E --> A
  A --> C[chart]
  S --> F[track-files]
  S --> O[song-audio]
  M --> O
  O --> X[sharing]
  X --> C
  S --> W[draft-save]
  W --> C
  F --> C
  D --> C
  D --> P[performance]
  D --> H["@simpludify/runtime"]
  R --> P
  R --> DB[storage]
  S --> DB
  S --> LI[library]
  LI --> DB
```

[chart-grid.ts](../src/chart-grid.ts) は縦方向の時間と横方向のレーンを入力座標に対応付ける。移動・連続配置・連続削除の途中はプレビューだけを更新し、指を離した時点で1回の編集として確定する。

[editor-audio.ts](../src/editor-audio.ts) が再生と同じデコード済み音源を参照し、音源別補正を加えた区間を [波形の抽出](../src/waveform.ts) と [テンポの推定](../src/audio-analysis.ts) に使う。どちらも端末内で完結する。ノーツの一括整列は [arrangement.ts](../src/arrangement.ts) が実行し、全体を検証してから1回の編集として履歴に記録する。

[live-entry.ts](../src/live-entry.ts) は再生時計で入力イベントを譜面時刻に変換し、[recording.ts](../src/recording.ts) が押下・解放を集約する。停止後のグリッド変更は毎回元の入力から計算する。「譜面に追加」までは編集履歴と下書きを変更しない。

この図も直接の import を示す。編集の確定はエディタから渡されるコールバックを通じて行う。[ChartDocument](../src/document.ts) が基本配置、VERY HARD、背景、テンポの履歴を管理する。光の編集は配置ごとの履歴に含める。編集と試奏には選択中の配置を渡し、保存時には全配置を含む譜面を使う。

| データ | 保存先 | 主な扱い |
| --- | --- | --- |
| 配布する譜面 | `.arc` | 音源本体を含まない。新規作成時は音源ファイル名をメタデータに記録する |
| 下書き | IndexedDB | 曲の識別子と譜面を保存。復元直後の編集は新しい下書きを作る |
| マイライブラリ | IndexedDB | 音源を内容ごとに保存し、複数の譜面から参照する |
| 成績・リプレイ | IndexedDB | 音源、演奏対象の配置、難易度、鍵数などから記録を識別する |
| 音量・補正・キー設定など | localStorage | [play-preferences.ts](../src/play-preferences.ts) と [controls.ts](../src/controls.ts) で設定する |
| 実績 | IndexedDB・localStorage | 通し演奏の集計、個別の達成フラグ、自作譜面の識別子を参照する |
| 移行用バックアップ | JSON | 設定、演奏記録、実績と自作譜面の識別子を含む。音源、譜面、下書きは別途保管する |

[実績の判定](../src/award-catalog.ts) は、譜面ごとの通算記録、獲得フラグと収録譜面の識別子から一覧を作る。[ゲーム内の実績画面](../src/award-panel.ts) は手動演奏の開始前と記録の保存後を比較し、新規獲得分だけを通知する。プレイ中に毎フレーム判定する処理はない。

[ビルド](../build.mjs) は同じ判定処理を本体と Play 向けの `aurora-index.js` に出力する。HTML 内に後者の SHA-256 を記録し、Play のビルドで配布物の組み合わせを確認する。実績一覧の読み込みにゲーム本体や音源は必要ない。

IndexedDB の `audio` は音源のハッシュをキーとし、`charts` は音源と譜面の組み合わせを識別する。`charts` の `song` インデックスで参照を数え、最後の譜面と音源を同じトランザクションで削除する。お気に入りは譜面 ID をキーにした `favorites` に保存し、譜面と同時に削除する。検索と並べ替えでは一覧用の索引だけを使い、譜面本文と音源を読み込まない。曲名や作者の変更はライブラリでは別の版になるが、演奏記録の識別子には影響しない。

[sharing.ts](../src/sharing.ts) が共有項目の選択と音源の照合を行い、[song-audio.ts](../src/song-audio.ts) が書き出し、照合結果の表示、音源別補正の保存を受け持つ。補正値は音源の SHA-256 をキーに localStorage に保存する。収録曲のハッシュはビルド時に計算する。

[下書き保存](../src/draft-save.ts) では、古い書き込みの完了通知が新しい編集に「保存済み」と表示されないよう、更新番号を照合する。保存処理そのものは [storage.ts](../src/storage.ts) から受け取る。

## 変更時の確認

`main.ts` には現在の曲、選択中の難易度、編集中の光、セッションの切り替えが集まる。難易度を変更したときは、編集対象の配置、演奏ノーツ、記録の識別子が同じ選択を指すことを確認する。描画だけを変更する場合は判定器を進めず、確定した状態を読む。

リポジトリのルートで依存関係を再集計できる。

```sh
npm ci
node scripts/dependencies.mjs
node --test tests/architecture.test.mjs
```

一覧は `src` 内の相対 import を集計する。変換後に残る依存と、型などのためにだけ書かれた依存を分け、同じ組み合わせは一度だけ数える。外部パッケージ、DOM の ID、コールバック、保存形式を介した結び付きは含まない。テストでは実行時の循環と、判定・譜面処理などの中核から外側のモジュールへの依存を検査する。
