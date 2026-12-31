# ゴルフ

五ホールの結果で次の進路が決まる、ひとり用の3Dゴルフ人生シミュレーション。10歳から65歳まで6つの時期、19の舞台、12の結末。

## 動かす

`index.html` をサーバー経由で開く（例: `cd golf && python3 -m http.server 8000`）。ビルドは不要。Three.js とフォントは CDN から読み込む。

## ファイル

- `js/course.js` コースの自動生成（地形、グリーンの傾斜、バンカー、池、木、風）
- `js/physics.js` 弾道・着地・転がり。クラブの初速、打ち出し角、スピン量もここ
- `js/career.js` 人生の分岐、文章、賞金、進路の基準スコア
- `js/scene.js` 3Dの画面（カメラ、光、旗、ボール、着せ替え）
- `js/nature.js` 空・山・芝・木・水
- `js/golfer.js` ゴルファーの骨組みとスイングの形、クラブ
- `js/golfer-data.js`、`img/` 下の道具で作った人体データと画像
- `js/main.js` 進行、操作、記録（localStorage のみ）
- `tools/build_golfer.py` 人体データから、5つの年代の体・服・髪・帽子・握った手を作る
- `tools/bake_sky.c`、`tools/build_nature.py` 雲と山の計算、葉・樹皮・芝の画像の加工
- `tools/balance.js` 自動プレイで難易度を測る: `node tools/balance.js 10 慣れた人`

## 弾道の前提

抗力と揚力の係数は、TrackMan の PGA ツアー平均（ドライバー 275Y、7番 172Y、PW 136Y）と同じ打ち出し条件で、同じ飛距離になるように合わせた。着地後の転がりと、プレーヤー自身の飛距離（ドライバー約 233Y）は推定値。

## 練習場とタイミング補正

タイトルの「練習場」では、同じ物理で何球でも打て、クラブ別の平均が出る。端末によって画面や指の反応が遅れるので、メニューの補正（0〜150ミリ秒、初期値30）でずれを合わせられる。

## 素材の出典

- 人体・服・髪・肌: [MakeHuman](http://www.makehumancommunity.org/) のアセット（CC0）
- 葉（オーク、トネリコ、マツ）・樹皮・芝の写真: [ez-tree](https://github.com/dgreenheck/ez-tree)（MIT License, Copyright (c) 2024 Daniel Greenheck。全文は `img/LICENSE-ez-tree.txt`）
- 雲、山、桜の花、冬の枝、帽子、クラブ、木の形、スイングの形は自作
