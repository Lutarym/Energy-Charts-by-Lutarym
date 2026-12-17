# Energy-Charts-by-Lutarym

[English](README.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · **日本語**

バージョン 2.12.0 · [変更履歴](CHANGELOG.md)

Home Assistant 用の Lovelace カスタムカードです。1枚のカードの動作を、視覚的な
設定フォームの `card_type` で選びます。ほとんどの種類は月ごとの棒グラフを描き
（本年と最大3年前まで）、いくつかは計算した比率を示し（効率、自家消費率、COP）、
3種類は数値の概要を表示します（電力概要と売電の概要は前年と並べた月ごとの棒付き、そして部屋別エネルギー）。検針期間カードは買電と売電について、契約開始時と終了時の指示数を表示します。
カードとエディターは英語・ドイツ語・フランス語・日本語の4言語に対応し、
`hass.language` に自動で従います。それ以外の言語設定では英語になります。

## グラフカードの見た目

2.12.0 から、グラフカードは検針期間カードと同じスタイルです。大文字のタイトル、
上に2つのタイル（「進行中」バッジと前年との差を示す今年、破線枠の前年）、その下に
今年を滑らかな面と線で表示します。前年は破線、今月は値ラベル付きの点です。合計
（kWh）では前年同期と比較し、下のバーで前年全体に対する今年の進み具合を示します。
緑は良い、赤は悪い方向です（使用量は少ないほど良く、蓄電池は色を付けません）。

## カードの種類

`card_type` には16種類のプリセットがあります。以下のスクリーンショットは既定の
配色によるものです。色・タイトル・エンティティはエディターで変更できます。

### autarkie：自給率

![自給率](Image/Autarkie.png)

自給率センサー（パーセント）の月平均です。Y軸は 0〜100 % に固定されます。
年間値は合計ではなく平均で、時間で重み付けされます。各月はその平均が
カバーする時間の分だけ数えられるため、始まったばかりの月が丸1か月と同じ
重みを持つことはありません。
既定のエンティティ：`sensor.autarkie`

### energy：電力使用量

![電力使用量](Image/Stromverbrauchuebersicht.png)

月間使用量（kWh、月の合計）。Y軸は自動的に調整されます。
既定のエンティティ：`sensor.stromverbrauch`

### pv：太陽光発電量

![太陽光発電量](Image/PVErtrag.png)

月間の太陽光発電量（kWh、月の合計）。任意の重ね描きが2つあります。

- `kwp`：設置容量。右側の専用 kW 目盛りに対して破線の基準線を描きます。
- `power_entity`：瞬時電力センサー（kW/W、`state_class: measurement`、たとえば
  パワーコンディショナーの交流出力）。月間ピークを各バーの上に短い線として、
  同じ右側の kW 軸上に表示します。これは発電量センサーとは**別の**エンティティ
  である必要があります。発電量センサーは積算 kWh カウンターで月間の合計のみが
  意味を持つのに対し、月間の最大値が意味を持つのは瞬時電力センサーだけだから
  です。

既定のエンティティ：`sensor.pv_ertrag`

### wallbox：EV充電器

![EV充電器](Image/Wallbox.png)

EV充電器の月間充電電力量（kWh、月の合計）。任意の重ね描き：

- `distance_entity`：オドメーターまたは走行距離センサー。右側の専用 km 目盛りに
  走行距離の折れ線を描きます（充電電力量と同じく月の合計です。走行距離には月内
  の範囲という概念がないためです）。

既定のエンティティ：`sensor.wallbox`

### wallbox_eff：EV充電の効率

![EV充電の効率](Image/WallboxLadeeffizienz.png)

系統から電力を購入せずに行われた充電の割合です。月ごとの 0〜100 % 固定の棒
グラフです。2つのエンティティが必要です。

- `entity`：EV充電器の総充電電力量（kWh）
- `grid_entity`：系統からの購入電力。**電力**（W、kW、または Home Assistant が
  扱えるその他の電力単位）でも**電力量**（kWh）でも構いません。電力の場合は
  記録された時間平均から購入 kWh に積算されます（購入のみ、売電は含みません）。

計算は1時間ごとに行います。その時間の購入電力がまず充電に充てられるので、
その時間の系統によらない分は max(0, 充電量 − 購入量) です。
月間値 = Σ 系統によらない kWh ÷ Σ 充電kWh × 100。充電中に購入電力がなければ
100 % です。購入電力の値がない時間は、系統によらない充電として数えずに
除外します。

集計行の年間値は電力量で重み付けされており、Σ 系統によらない kWh ÷ Σ 充電kWh
です。月ごとの比率の単純平均ではありません。

### eigenverbrauch：自家消費率

太陽光の発電量のうち、売電せずに自家で消費した割合です。月ごとの 0〜100 % 固定
の棒グラフです。2つのエンティティが必要です。

- `entity`：太陽光発電量（kWh）
- `feedin_entity`：系統への売電量（kWh）

月間値 =（太陽光 − 売電）÷ 太陽光 × 100。どちらも直接計測された値なので、単純な
月間比率で正確です。年間値は上と同じく電力量で重み付けされます。

### cop：ヒートポンプCOP

![ヒートポンプCOP](Image/WaermepumpeCOP.png)

消費電力あたりに得られた熱量です。軸は自動調整されます。値はパーセントではなく
数値（おおむね 2〜5）で、小数点以下2桁で表示されます。求め方は2通りあり、
`cop_source` で選びます。

**計算する**（`cop_source: calculated`、既定）：

- `entity`：消費した電力量（kWh）
- `heat_entity`：発生した熱エネルギー（kWh、たとえば HeishaMon から）

月間値 = 熱量 ÷ 電力量。意味のある値にするには実際の熱量センサーが必要です。
年間値は年間成績係数 Σ 熱量 ÷ Σ 電力量であり、12か月分の COP の平均ではあり
ません。

**ヒートポンプのCOPエンティティを使う**（`cop_source: entity`）：

- `cop_entity`：COPそのものを出力するセンサー。**必須**
- `entity`：ヒートポンプの電力量計（kWh）。任意ですが推奨します。

COPセンサーは瞬時値であり、その単純な時間平均は年間成績係数ではありません。
停止中の時間も数えられてしまうためです。電力量計を指定すると、各時間をその
消費電力量で重み付けし、月ごと・年ごとに Σ（COP × 電力量）÷ Σ 電力量 を求め
ます。1時間の中でCOPが一定なら、これは計算モードと同じ Σ 熱量 ÷ Σ 電力量 に
一致します。COPの値がない時間は除外します。電力量計がない場合はCOPセンサーの
時間平均を表示し、年間値は時間で重み付けします。停止中にセンサーが 0 を示す
場合は計算モードのほうが正確です。1時間の中ではカードは平均値しか見られない
ためです。

### wp：ヒートポンプ

![ヒートポンプ](Image/Waermepumpe.png)

ヒートポンプの月間消費電力量（kWh、月の合計）。任意の重ね描き：

- `temperature_entity`：外気温センサー。右側の専用 °C 目盛りに気温の折れ線を
  描きます（冬季は氷点下になるため、この軸には実際の最小値**と**最大値があり
  ます）。解像度は `temp_mode` で指定します。
  - `daily`（既定）：Home Assistant の履歴グラフと同じく1日1点。カード幅が
    およそ 500px を下回ると月間の最小／最大帯に、およそ 280px を下回るとさらに
    単純な月平均の折れ線に自動的に簡略化されます。いずれも同じ日次データから
    計算され、追加の問い合わせは発生しません。
  - `minmax`：常に月間の最小／最大帯と平均線。
  - `mean`：常に単純な月平均の折れ線。

既定のエンティティ：`sensor.waermepumpe`

### klima：エアコン

エアコンの月間消費電力量（kWh、月の合計）。`wp` と同じ任意の
`temperature_entity` ／ `temp_mode` の重ね描きに対応します（エアコンの使用は
暑い月に偏る傾向があるためです）。
既定のエンティティ：`sensor.klimaanlage`

### akku：蓄電池の充電状態

![蓄電池の充電状態](Image/AkkuLadezustand.png)

蓄電池の月ごとの充電状態です。Y軸は 0〜100 % に固定されます。バーは他のすべての
プリセットと同じく常に 0 から始まります（高さ＝月平均）。表示方法は `stat_mode`
で選びます。

- `mean`（既定）：単純な月平均。
- `minmax`：月間の最小／最大をひげとして重ねます（バーと同じ目盛り上の、両端に
  キャップの付いた縦線）。この表示では個別の数値ラベルは付きません。正確な
  Ø／最小／最大の値はグラフ上の集計行にあります。

既定のエンティティ：`sensor.akku_ladezustand`

### einspeisung：太陽光の売電

![太陽光の売電](Image/Netzeinspeisung.png)

系統への月間売電量（kWh、月の合計）。このプリセットには**既定のエンティティが
ありません**。推測したセンサー名が実際の設備に合うことはないため、設定されるまで
カードは「エンティティを選択してください」という短い案内を表示します。

### overview：電力概要

本年の電気代と使用量の概要です。

- 上部にこれまでの電気代と、その横に前年同期との差（パーセント、赤は高く、緑は安く）
- その下に月ごとの電気代を棒で表示し、前年を灰色で並べ、月額支払いを破線で表示
- 月額支払いを設定すると支払いの欄：月額と年額、これまでの支払済み、これまでの累計、
  その差としての不足額または過払い額
- 下部に kWh の使用量と前年同期比、前年通年の使用量

月にマウスを合わせるかタップすると、その月の両年の電気代を表示します。設定：

- `energy_entity`：電力量センサー（kWh）。**必須**
- `price_per_kwh`：kWh あたりの単価（EUR、たとえば 32 ct/kWh なら `0.32`）。
  **必須**
- `base_fee_yearly` または `base_fee_monthly`：基本料金（どちらか一方）
- `base_fee_mode`：`accrued`（既定、経過した期間で日割り）または `full`（全額）。
  上部の金額に適用されます。月ごとの棒、金額の比較、支払いの比較では基本料金を
  常に日割りで計算します。
- `monthly_payment`：電力会社に毎月支払っている金額。未設定なら破線と支払いの欄は
  表示しません。
- `billing_start_month`：請求年度が始まる月、`1` から `12`（既定は `1`、1月）。
  支払いの比較にのみ使われます。
- `previous_price_per_kwh`：金額の比較に使う前年の kWh 単価。空欄なら現在の単価。
- `previous_base_fee_yearly` または `previous_base_fee_monthly`：金額の比較に使う
  前年の基本料金。空欄なら現在の基本料金。
- `currency`：既定は `EUR`
- `previous_year_kwh`：前年値を手動で指定する任意の項目。通常は統計から自動計算
  されます（前年1月1日から12月31日）。設定するとパーセントの比較は無効になります。

**支払いの比較。** 請求年度の開始から、始まった月ごとに1回分として数えます。
1月開始なら11月25日には11回分です。累計は請求年度の開始からの使用量に現在の単価を
掛け、日割りの基本料金を足した額です。累計が支払済みを上回れば不足額を、そうでなければ
過払い額を表示します。請求年度が1月以外に始まる場合は、その開始月を表示します。

**前年との比較。** 二つのパーセントはどちらも前年の通年ではなく前年の**同じ期間**に
対して、しかも丸1日単位で比べます。1月1日から昨日までと、1月1日から1年前の同じ日付
までの比較です。今日はまだ始まったばかりで、そうしないと丸1日と比べることになります。
計器の記録が前年の途中から始まっている場合は、両方の期間をその暦日から始め、
新しい計器に実際には起きていない増加が表示されないようにします。通年と比べると結果が
暦に支配され、実際の使用量がどうであれ9月には常に大きな減少として表示されてしまいます。
金額では、前年の単価と基本料金が設定されていればそれで、なければ現在の値で前年を
計算します。その場合、金額のパーセントは kWh のパーセントに近くなります。

### overview_feedin：売電の概要

売電方向の同じ概要です。`overview` と同じ問い合わせ、同じ計算、同じ前年比較を
売電量計に適用します。費用は収入になり、売電単価に本年これまでに売電した kWh を
掛けた額で、前年同期比を表示します。棒は月ごとの売電収入、破線は月々の入金額
（これまでの売電収入 ÷ 12）です。ここでは売電が多いほど良い結果なので、増加は緑、
減少は赤で表示されます。売電収入には基本料金も月額支払いもないため、その項目は
表示しません。設定：

- `energy_entity`：売電量計（kWh）。**必須**
- `price_per_kwh`：kWhあたりの売電単価（EUR）。例：8.2 ct/kWh なら `0.082`。
  **必須**
- `previous_price_per_kwh`：収入の比較に使う前年の売電単価。空欄なら現在の単価。
- `currency`：既定は `EUR`
- `previous_year_kwh`：前年の売電量を手動で指定する任意の項目。設定すると
  パーセントの比較は無効になります。

### rooms：部屋別の電力使用量

![部屋別の電力使用量](Image/RaumEnergie.png)

棒グラフではありません。部屋ごとの年間 kWh と、住戸全体に占める割合です。設定：

- `total_entity`：全体または系統購入のメーター（任意、たとえば OBIS 1.8.0）。
  空欄にすると部屋のみの表示になります（部屋合計に対する割合、「その他」の行は
  なし）。
- `pv_entity`：太陽光発電量（任意、kWh）
- `feedin_entity`：系統への売電（任意、kWh）。`pv_entity` と `feedin_entity` を
  両方設定すると、実使用量 = 購入電力 +（太陽光発電量 − 売電）となり、
  「その他」の行と割合に太陽光の自家消費を含む実際の使用量が反映されます。
- `rooms`：最大10部屋。それぞれ自由な `name`、専用の電力量 `entity`、任意の
  現在値 `power_entity` を設定します。
- `rooms_columns`：`1`（既定）、`2`、`3`。部屋を縦に並べる代わりに横に並べ、
  部屋数が多いときもカードを小さく保ちます。1列あたりおよそ 220px を下回る
  幅のカードでは、自動的に列数が減ります。
- 一覧の下には全体の内訳バーがあります。すべての部屋を1本の帯に並べ、部屋ごとに
  色を変え、その下に色と部屋の対応を示します。総消費量の内訳がひと目で分かります。

#### 自動検出

部屋を手作業で並べる代わりに、カードが自分で見つけることもできます。
エディターで**部屋を自動的に検出**をオンにするか、`rooms_auto: true` を
設定してください。

デバイスクラスが `energy` で、state class が `total` または
`total_increasing` の計器が対象です。カードが計算に使う `change` 統計を持つ
のはこれらだけだからです。対象の計器は、Home Assistant で直接またはデバイス
経由で割り当てられた**エリアごとにまとめられ**、エリアごとに1行が描かれます。
行の名前はエリア名、kWh はそのエリアの計器の合計、現在のワット数はそれらの
電力センサーの合計です。電力センサーは、末尾の語を取り除いた残りが計器と
一致するときに組になります。たとえば `sensor.wallbox_strom_energie` は
`sensor.wallbox_strom_leistung` と組になります。

エリアが未設定の計器は対象外です。その使用量が失われるわけではありません。
`total_entity` を設定していれば「その他」の行に現れます。この行は住戸全体と
一覧の部屋との差だからです。

エリアの割り当ては、`config/area_registry/list`、
`config/device_registry/list`、`config/entity_registry/list` を通じてカード
ごとに一度読み込まれます。この3つは、同じレジストリの書き込み系コマンドと
異なり管理者権限を必要としません。読み取れない場合、カードは計器ごとに1行
という動作に戻り、エディターにその旨を表示します。

設定なしで常に除外されるもの：

- 上で指定した `total_entity`、`pv_entity`、`feedin_entity`。これらを部屋
  として数えると割合が意味をなさなくなります
- 同じ計器の期間別の派生。エンティティIDに `heute`、`today`、`monat`、
  `month`、`jahr`、`year` などの語が含まれるもので判定します。ユーティリティ
  メーターのヘルパーは同じデバイスクラスを持つため、同じ使用量を二重に
  並べてしまいます
- 売電・発電・単相の計器。エンティティIDまたは名前に `returned`、`export`、
  `einspeisung`、`production`、`erzeugung`、`ertrag`、`pv`、`solar`、
  `phase`、`l1`、`l2`、`l3` などの語が含まれるもので判定します。同じエリアの本来の
  計器と並ぶと、使用量を二重に数えたり、発電を使用量として計上したりして
  しまいます
- 積算計ではないもの、たとえば単なる瞬時値のセンサー

任意のフィルターが2つあります。

- `rooms_auto_include`：IDまたは名前にこの文字列を含むエンティティのみ。
- `rooms_auto_exclude`：除外するエンティティIDまたは文字列を、カンマ区切りで
  指定します。

エディターは入力中に該当するエンティティをIDとともに一覧表示するので、保存
する前にフィルターの効果を確認できます。自動検出が有効な間、手動の `rooms`
リストは使われません。オフにすれば、そのままの内容で戻ります。

```yaml
type: custom:energy-charts-by-lutarym
card_type: rooms
rooms_auto: true
rooms_auto_exclude: sensor.reizoko_energie
total_entity: sensor.grid_import
pv_entity: sensor.pv_ertrag
feedin_entity: sensor.pv_feedin
```

### billing：検針期間

![検針期間](Image/Abrechnungszeitraum.png)

棒グラフではありません。契約開始の検針日の指示数と、契約年が終わったらその最終日の
指示数を表示するので、開始と終了の指示数を手入力する必要はありません。その間は、
これまでの使用量、契約年の見込み料金（単価を設定した場合）、残り日数、進捗バーを表示し、終了のタイルには
実際の値が分かるまで見込みの指示数（「予測」の表示付き）を示します。

- `entity`：電力量計。長期統計のある累積 kWh 計器（買電量 OBIS 1.8.0 など）。**必須。**
- `contract_start`：契約開始時の検針日。`2026-03-01`（`01.03.2026` も可）。**必須。**
  期間は記念日の前日（この例では 2027-02-28）までです。その後は自動で次の契約年に
  切り替わるため、毎年の変更は不要です。
- `start_reading`：開始時の指示数（kWh、任意）。検針票の値などです。開始日の統計が
  Home Assistant にない場合のみ必要で、最初の契約年にだけ適用します。
- `live_entity`：現在の指示数に使うリアルタイム計器（任意）。1日2回しか読み出さない
  スマートメーターなど、メイン計器の更新が少ない場合に便利です。同じ計器の指示数
  （同じメーターの赤外線読み取りなど）である必要があり、開始値より小さい値は無視します。
- `price_ct_per_kwh`：電力量料金（1 kWh あたりのセント、任意）。
- `base_fee_yearly` または `base_fee_monthly`：年額または月額の基本料金（任意）。月額は12倍します。
  単価を設定すると、中央の数値に契約年の見込み料金（予測使用量 × 単価 + 年間基本料金、終了後は実際の料金）を
  表示し、マウスを合わせると計算式を表示します。単価がない場合は1日平均の使用量を表示します。
- `currency`：既定 `EUR`。
- `show_done_days`：契約終了後、終了した期間と終了時の指示数を表示し続ける日数
  （既定 `30`、`0` = すぐに切り替え）。

開始と終了は1時間ごとの長期統計から取得します。開始日の 0:00 と記念日の 0:00 の
指示数、つまり深夜0時より前に最後に記録された値です。1日2回しか読み出さない計器では、
前日の最後の読み出しの値で、次の読み出しまで有効な値です。

予測は季節を考慮します。契約終了までの残りの日数は前年同期間の実績（日ごとの統計）で数えるため、
12月の売電や冬のヒートポンプの使用量を年間平均から推計することはありません。前年のデータがない場合は
直近30日の1日平均を使い、それもない場合にだけ直線的に計算します。予測にマウスを合わせると方法を表示します。

```yaml
type: custom:energy-charts-by-lutarym
card_type: billing
entity: sensor.grid_import_total
live_entity: sensor.grid_meter_realtime
contract_start: 2026-03-01
price_ct_per_kwh: 32.5
base_fee_monthly: 12.50
```

### billing_feedin：検針期間（売電）

![検針期間（売電）](Image/AbrechnungszeitraumEinspeisung.png)

売電量計用の同じカードです。契約開始時と終了時の指示数、予測した終了時の指示数、
これまでの売電量、残り日数、進捗バーを表示します。設定はすべて `billing` と同じです
（ここでは `entity` が売電量計）。`price_ct_per_kwh` に売電単価を設定すると、中央の数値に
契約年の見込み売電収入（予測売電量 × 単価、終了後は実際の収入）を表示します。基本料金はありません。

```yaml
type: custom:energy-charts-by-lutarym
card_type: billing_feedin
entity: sensor.grid_export_total
contract_start: 2026-03-01
price_ct_per_kwh: 7.86
```

## HACS からのインストール

1. HACS →**⋮**→ カスタムリポジトリ
2. このリポジトリの URL を入力し、カテゴリは **Dashboard**
3. 「Energy-Charts-by-Lutarym」をインストール
4. Home Assistant を再読み込み（必要ならブラウザーのキャッシュを消去）

## 手動インストール

`dist/energy-charts-by-lutarym.js` を `config/www/` にコピーします。

```yaml
resources:
  - url: /local/energy-charts-by-lutarym.js
    type: module
```

## 使い方

**ダッシュボードを編集 → カードを追加 →「Energy-Charts-by-Lutarym」**から追加
します。視覚的な設定フォームが直接開きます。以下のすべての項目は、この
フォームから設定するのがおすすめです。インストールされているバージョンは
フォームの一番下に表示されます。

月・日・年は、ブラウザーのタイムゾーンではなく、Home Assistant が統計を
まとめるのと同じく Home Assistant で設定されたタイムゾーンに従います。数値は
Home Assistant のプロフィールの数値形式に従います。

```yaml
type: custom:energy-charts-by-lutarym
card_type: pv            # autarkie | energy | pv | wallbox | wallbox_eff | eigenverbrauch | cop | wp | klima | akku | einspeisung | overview | overview_feedin | rooms | billing | billing_feedin
years_back: 2             # 任意：0 | 1 | 2 | 3 追加で表示する過去の年数（既定：1）。棒グラフのプリセットのみ
show_values: true         # 任意：今月のラベルとほかの月の小さな数値、既定：true
show_legend: false        # 任意：グラフ内の小さな年マーカー、既定：false
y_max: null               # 任意：Y軸の上限を固定（空欄で自動）
y_headroom: 20            # 任意：自動モードで最も高いバーの上に確保する余白（%、既定：20）

# --- akku のみ ---
stat_mode: mean           # mean | minmax（バーは0のまま、最小／最大をひげで表示、専用の軸なし）

# --- pv のみ ---
kwp: 14.4                 # 設置容量：右側のkW目盛りに対する破線の基準線
power_entity: sensor.xyz  # 瞬時電力センサー：月間ピークを各バーに線で表示

# --- wp / klima のみ ---
temperature_entity: sensor.aussentemperatur # 外気温：気温の折れ線
temp_mode: daily          # daily | minmax | mean（既定：daily）
color_temp: "#0ea5e9"    # 気温の折れ線の色（既定：スカイブルー）

# --- wallbox のみ ---
distance_entity: sensor.auto_odometer # オドメーター／走行距離センサー：走行距離の折れ線
color_distance: "#84cc16" # 走行距離の折れ線の色（既定：ライムグリーン）

# --- wallbox_eff のみ ---
grid_entity: sensor.grid_power   # 必須：系統からの購入電力（電力 W/kW または電力量 kWh）

# --- eigenverbrauch のみ ---
feedin_entity: sensor.pv_feedin  # 必須：系統への売電（kWh）

# --- cop のみ ---
heat_entity: sensor.heat_produced # 必須：発生した熱エネルギー（kWh）
# またはヒートポンプのCOPをそのまま使う：
# cop_source: entity              # calculated（既定）| entity
# cop_entity: sensor.wp_cop       # cop_source: entity のとき必須

# --- overview のみ ---
energy_entity: sensor.stromverbrauch # 必須
price_per_kwh: 0.32       # 必須（kWhあたりのユーロ）
base_fee_yearly: 120      # または base_fee_monthly: 10
base_fee_mode: accrued    # accrued（日割り）| full
monthly_payment: 175      # 任意：電力会社への月額支払い
billing_start_month: 3    # 任意：請求年度の開始月（1 から 12）
previous_price_per_kwh: 0.30   # 任意：前年の単価
previous_base_fee_monthly: 10  # 任意：前年の基本料金
currency: EUR
previous_year_kwh: 4200   # 任意の手動入力

# --- overview_feedin のみ ---
energy_entity: sensor.einspeisung # 必須：売電量計（kWh）
price_per_kwh: 0.082      # 必須（売電単価、kWhあたりのユーロ）
previous_price_per_kwh: 0.08   # 任意：前年の売電単価
currency: EUR
previous_year_kwh: 3900   # 任意の手動入力

# --- rooms のみ ---
total_entity: sensor.grid_import  # 任意
rooms_columns: 2                  # 任意：1 | 2 | 3
pv_entity: sensor.pv_ertrag       # 任意
# feedin_entity: sensor.pv_feedin # 任意（rooms の項を参照）
rooms:
  - name: リビング
    entity: sensor.room_living
    power_entity: sensor.room_living_power  # 任意
  - name: 書斎
    entity: sensor.room_office

# --- 外観（すべての種類） ---
color: "#f59e0b"         # 本年のメインカラー
color_prev: "#888888"    # 直前の前年の色
color_text: "#1c1c1c"    # 文字と数値の色（既定：テーマに従う）
color_dim: "#f59e0b55"   # 本年の線の下の面の色
appearance: auto          # auto | light | dark
title: "任意のタイトル"    # 任意：プリセットのタイトルを上書きします
title_font_size: 14       # 任意、既定 14px
label_font_size: 10       # 任意、既定：自動
```

月にマウスを重ねるかタップすると、表示中の各年の正確な値を示す小さなツールチップが表示されます
（akku の最小／最大表示では Ø と最小／最大の範囲。pv プリセットのピーク電力の
線にも値が表示されます）。

### プリセット一覧

| card_type | 既定のエンティティ | タイトル | 色 | 追加で必要なエンティティ |
|---|---|---|---|---|
| autarkie | sensor.autarkie | 自給率 | `#22c55e` | *(なし)* |
| energy | sensor.stromverbrauch | 電力使用量 | `#facc15` | *(なし)* |
| pv | sensor.pv_ertrag | 太陽光発電量 | `#f59e0b` | *(なし)* |
| wallbox | sensor.wallbox | EV充電器 | `#3b82f6` | *(なし)* |
| wallbox_eff | *(なし)* | EV充電の効率 | `#6366f1` | `grid_entity` |
| eigenverbrauch | *(なし)* | 自家消費率 | `#84cc16` | `feedin_entity` |
| cop | *(なし)* | ヒートポンプCOP | `#d946ef` | `heat_entity` または `cop_entity` |
| wp | sensor.waermepumpe | ヒートポンプ | `#ef4444` | *(なし)* |
| klima | sensor.klimaanlage | エアコン | `#06b6d4` | *(なし)* |
| akku | sensor.akku_ladezustand | 蓄電池の充電状態 | `#8b5cf6` | *(なし)* |
| einspeisung | *(なし)* | 太陽光の売電 | `#ec4899` | *(なし)* |
| overview | *(なし)* | 電力概要 | `#0ea5e9` | `energy_entity`、`price_per_kwh` |
| overview_feedin | *(なし)* | 売電の概要 | `#ec4899` | `energy_entity`、`price_per_kwh` |
| rooms | *(なし)* | 部屋別の電力使用量 | `#10b981` | `rooms` のリスト |
| billing | *(なし)* | 検針期間 | `#f97316` | `contract_start` |
| billing_feedin | *(なし)* | 検針期間（売電） | `#ec4899` | `contract_start` |

既定のエンティティは例示です。エディターでご自身のエンティティIDを入力して
ください。*(なし)* のプリセットには既定値がまったくないため、設定されるまで
「エンティティを選択してください」という短い案内が表示されます。

## 読み込みとキャッシュ

カードは最後に読み込んだ値を、メモリーとブラウザーの localStorage に保持します。
ダッシュボードの編集中やエディターのプレビューなどでカードが作り直されたときは、
新たに問い合わせずにすぐ値を表示します。ページを再読み込みしたときは直前の値を
すぐに表示し、新しい値をバックグラウンドで取得します。複数のカードの同じ統計問い合わせは
1回だけ行い、全年の月ごとの値は1回の問い合わせで取得します。保存するのは計算済みの
値だけで、最長7日間です。棒グラフのカードをダブルクリックすると、すぐに再読み込みします。

## ライセンス

私的利用。
