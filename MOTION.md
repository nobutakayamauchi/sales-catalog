# AXIS の演出を試す

[AXIS の販売ページ](products/axis/sales.html)で、価格、文言、申込先を揃えたまま演出の有無を比較する。実受信の照合には非公開のデータが必要。公開リポジトリにメール、受信一覧、閲覧ログ、集計用の実データを置かない。

## 別のページに演出だけを使う

次の例を設置先に合わせて調整する。外部ライブラリ、通信、計測タグは不要。動くのは指定した要素だけ。

```html
<html lang="ja" data-sales-motion="on">
<head>
  <link rel="stylesheet" href="/assets/css/sales-motion.css">
  <script src="/assets/js/sales-motion.js" defer></script>
</head>
<body>
  <h2 data-motion="reveal">お渡しするもの</h2>
  <div data-motion="stagger">
    <article>実装仕様書</article>
    <article>見積書</article>
  </div>
  <a href="#offer" data-motion="press">販売条件を見る</a>
  <section id="offer">販売条件</section>
</body>
</html>
```

- `reveal` は見出しが画面に入ったときに一度だけ8px上がる。所要320ms。
- `stagger` は各要素が画面に入ったときに動く。2枚目は55ms、3枚目以降は110ms遅らせる。縦並びでも画面外で終わらない。
- `press` は押している間だけ98%に縮める。クリックやフォーカスを横取りしない。
- 本文を隠す初期スタイルはない。動きを減らす設定ではアンカーの滑らかなスクロールも止める。監視機能がない場合は出現効果を省く。単独利用時はCSSだけでも押下表現が働く。

## AXIS の比較

`<html data-sales-motion="off">` から始める。既存の `catalog-funnel.js` に `data-motion-trial="axis-m1"` を設定し、続けて `sales-motion.js`、`contact-hub.js` の順に defer で読み込む。他商品へ展開する場合は商品ID、URL、問い合わせフォームの商品対応、固有の試験名を合わせる。試験名は英小文字から始まる英小文字・数字・ハイフンの32文字以内。条件を変えたら別の試験名にする。

- 既存のランダム端末IDと試験名でブラウザを概ね半々に割り付ける。A は静止、B は演出あり。B で端末が動きを抑制しても B に残す。設定値は送らない。ストレージや UUID が使えなければ静止のまま集計対象外。URLで割り付けは変更できない。
- 既存の閲覧済みマーカーを使う。再読込で閲覧や照合番号を増やさない。旧版ですでに閲覧済みのセッションは途中参加させない。
- [受信側のコード](https://github.com/nobutakayamauchi/x-ads-bridge/blob/39e109d786c11c3183408a5c552c710eb6768775/funnel_service.py)に合わせて試験ページの主相談ボタンの表示を `consult_cta_view`、クリックを `consult_click` として送る。HTMLの既存フック、流入元、広告パラメーターは維持する。試験の `lp_view` と `consult_click` の各 `event_id` は `axis-m1.a.<UUIDv4>` または `axis-m1.b.<UUIDv4>`。各イベントのUUIDは別。
- AXISの相談と要望では、メール作成・コピー用本文に閲覧の照合番号 `Reference: axis-m1.<閲覧UUID>` を付ける。別商品への変更、サポート、その他は対象外。端末ID、セッションID、群をこの番号に含めない。照合番号は送信前に削除できる。入力内容や受信状況は計測先へ送らない。

## 公開前と停止時

1. `python3 scripts/validate_catalog.py` と `node scripts/test_ui_contract.cjs` を実行。配信予定版と受信側の版を確認し、テスト端末を実集計から除外する。
2. iPhone Safari で通常設定と「視差効果を減らす」を比較。縦並び、価格の即時表示、販売条件への移動、相談・要望の開閉、コピー用本文を確認。メールの下書きを開いただけでは受信に数えない。
3. 実際の受信側でイベント名、試験ID、重複排除、受信メールとの対応が確認できた最初の丸一日から期間を固定する。[Ultimate Loop](https://github.com/nobutakayamauchi/Ultimate-Loop) の `scripts/motion_trial.py` に非公開のスナップショットと照合済み受信一覧を渡す。画面上のクリックだけで採否を決めない。
4. 比較を停止する場合は試験属性を外し、ルートを `off` に戻す。旧来の計測名にも戻るため、停止後の記録は混ぜない。完全に戻すときは変更をまとめて取り消す。
