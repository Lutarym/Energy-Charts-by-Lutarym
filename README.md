# Energy Charts by Lutarym

**English** · [Deutsch](README.de.md) · [Français](README.fr.md) · [日本語](README.ja.md)

Version 2.17.1 · [Changelog](CHANGELOG.md)

Lovelace Custom Card for Home Assistant. A single card whose behaviour is
chosen via `card_type` in a visual configuration form. Most types draw
monthly charts (current year vs. the previous year); a few draw a
computed ratio (efficiency, self-consumption, COP), one shows the energy
per room; the billing period cards show the meter reading at contract start and end,
for consumption and for feed-in. The card and its editor speak four languages, English, German,
French and Japanese, following `hass.language` automatically; any other
language setting falls back to English.

## Look of the chart cards

Since 2.12 the chart cards use the style of the billing period card: an
uppercase title, one compact line with the yearly value of every displayed
year (the current year in bold with its difference to the previous year,
green when better, red when worse; for consumption less is better, the
battery shows no colour) and below it the year as a smooth area with a line.
Previous years are dashed lines; the current month is marked with a dot.
There are no numbers inside the chart: values are read from the axes or the
tooltip. For sums
(kWh) the difference is measured against the same period of the previous
year. Only months with data in both years count, and the difference only
appears from 3 such full months on. If the previous year is incomplete, its
months stand next to it, e.g. "2025 (Nov–Dec)". The y-axis ends just above
the highest value (5 % headroom, `y_headroom`), so the curve fills the
height. The top of the scale shows the highest value of the data, with grid
lines at round values below. A right-hand axis (°C, kWp, kW, km) has its own
tight range and its own labels, also with the highest value at the top; it
sits to the right of December. All chart cards keep the same narrow right
margin, so the month scale is identical on every card of the same width.

All card types have the same size: 5 rows in the sections dashboard (312 px)
and the same height in the masonry dashboard. If you resize a card in the
sections dashboard, its row count applies. No card scrolls.

## Card types

There are 14 `card_type` presets. Each screenshot below shows the preset
with its default styling; every colour, title and entity can be overridden
in the editor.

### autarkie: Self-Sufficiency

![Self-Sufficiency](Image/Autarkie.png)

Monthly average of a self-sufficiency percentage sensor. Y-axis fixed
from 0 to 100 %. Summary value is the yearly average (not a sum), weighted by time:
each month counts with the time its average covers, so a month that has
only just begun does not weigh as much as a full one.
Default entity: `sensor.autarkie`.

### energy: Power Consumption

![Power Consumption](Image/Stromverbrauchuebersicht.png)

Monthly consumption in kWh (monthly sum). Auto-scaled Y-axis.
Default entity: `sensor.stromverbrauch`.

### pv: PV Yield

![PV Yield](Image/PVErtrag.png)

Monthly PV yield in kWh (monthly sum). Two optional overlays:

- `kwp`: installed capacity. Draws a dashed reference line against its own
  right-hand kW scale.
- `power_entity`: an instantaneous power sensor (kW/W, `state_class:
  measurement`, e.g. the inverter's AC power). Shows the monthly peak as a
  short tick on top of each bar, on the same right-hand kW axis. This must
  be a **separate** entity from the yield sensor: the yield sensor is a
  cumulative kWh counter (only a monthly `sum` is meaningful), while only an
  instantaneous power sensor has a meaningful monthly `max`.

Default entity: `sensor.pv_ertrag`.

### wallbox: Wallbox

![Wallbox](Image/Wallbox.png)

Monthly wallbox charging energy in kWh (monthly sum). Optional overlay:

- `distance_entity`: an odometer or trip sensor. Draws a km-driven line on
  its own right-hand km scale (a monthly sum, like the charging energy
  itself, since distance driven has no meaningful sub-monthly range).

Default entity: `sensor.wallbox`.

### wallbox_eff: Wallbox Charging Efficiency

![Wallbox Charging Efficiency](Image/WallboxLadeeffizienz.png)

Share of wallbox charging that happened while no grid power was drawn.
Bar chart per month, fixed from 0 to 100 %. Requires two entities:

- `entity`: total wallbox charging energy (kWh).
- `grid_entity`: grid draw, given as **power** (W, kW or any other power
  unit Home Assistant knows) or **energy** (kWh). Power is integrated from
  the recorded hourly means into import kWh (import only).

Calculated hour by hour: the grid import of an hour covers the charging
first, so the grid-free part of that hour is max(0, charged − grid import).
Monthly value = Σ grid-free kWh ÷ Σ charged kWh × 100. No grid draw while
charging means 100 %. Hours without a grid value are left out instead of
counting as grid-free.

### eigenverbrauch: Self-Consumption

Share of PV generation used at home instead of exported. Fixed 0 to 100 % bar
chart per month. Requires two entities:

- `entity`: PV yield (kWh).
- `feedin_entity`: grid feed-in / export (kWh).

Monthly value = (PV − feed-in) ÷ PV × 100. Both values are directly
metered, so a plain monthly ratio is exact.

### cop: Heat Pump COP

![Heat Pump COP](Image/WaermepumpeCOP.png)

Heat produced per unit of electricity. Auto-scaled axis; the value is a
number (typically about 2 to 5), not a percentage, shown with 2 decimals. There are
two ways to get it, chosen with `cop_source`.

**Calculated** (`cop_source: calculated`, the default):

- `entity`: electrical energy consumed (kWh).
- `heat_entity`: thermal energy produced (kWh, e.g. from HeishaMon).

Monthly value = heat ÷ electricity. Needs a real thermal-energy sensor to
be meaningful. The yearly value is the seasonal performance factor
Σ heat ÷ Σ electricity, not the average of the twelve monthly COPs.

**From a COP entity of the heat pump** (`cop_source: entity`):

- `cop_entity`: a sensor that reports the COP itself. **Required.**
- `entity`: electricity meter of the heat pump (kWh). Optional, but
  recommended.

A COP sensor is a momentary value, and its plain time average is not the
seasonal performance factor, because standstill counts as well. With the
electricity meter set, every hour is weighted by the electricity used:
Σ (COP × electricity) ÷ Σ electricity, per month and per year. If the COP
is constant within an hour, that is exactly Σ heat ÷ Σ electricity, the
same figure as the calculated mode. Hours without a COP value are left
out. Without the electricity meter the card shows the time average of the
COP sensor, weighted by time over the year. If the sensor reads 0 while
the heat pump stands still, the calculated mode is the more accurate one:
within an hour the card only sees the average.

### wp: Heat Pump

![Heat Pump](Image/Waermepumpe.png)

Monthly heat-pump energy in kWh (monthly sum). Optional overlay:

- `temperature_entity`: an outdoor-temperature sensor. Draws a temperature
  line on its own right-hand °C scale (this axis has a real min **and** max,
  since winter months go negative). Resolution via `temp_mode`:
  - `minmax` (default): a monthly min/max band plus a mean line.
  - `daily`: one point per calendar day, matching Home Assistant's own
    history graph. Auto-simplifies to the monthly min/max band below ~500px
    card width, then to a plain monthly average line below ~280px, computed
    from the same daily data with no extra request.
  - `mean`: a plain monthly average line, always.

Default entity: `sensor.waermepumpe`.

### klima: Air Conditioning

Monthly air-conditioning energy in kWh (monthly sum). Supports the same
optional `temperature_entity` / `temp_mode` overlay as `wp` (more AC use
tends to track hotter months).
Default entity: `sensor.klimaanlage`.

### akku: Battery State of Charge

![Battery State of Charge](Image/AkkuLadezustand.png)

Monthly battery state of charge. Y-axis fixed from 0 to 100 %. The bar is always
anchored at 0 (height = monthly mean, like every other preset). `stat_mode`
selects the display:

- `mean` (default): plain monthly average.
- `minmax`: the monthly min/max is overlaid as a whisker (a vertical line
  with caps, on the same scale as the bar). No separate number label in
  this mode; the exact Ø/min/max figures are in the summary line above the
  chart.

Default entity: `sensor.akku_ladezustand`.

### einspeisung: Grid Feed-in

![Grid Feed-in](Image/Netzeinspeisung.png)

Monthly grid feed-in / export in kWh (monthly sum). This preset has **no
default entity**: a guessed sensor name would never match a real setup, so
the card shows a short "select an entity" hint until one is configured.

### rooms: Room Energy Consumption

![Room Energy Consumption](Image/RaumEnergie.png)

Not a bar chart. An isometric floor plan in 3D: each room is a block whose
height shows its yearly kWh, with a soft glow on the floor. The blocks rise
when the values load, and the biggest consumer stands at the back so it hides
nothing. To the right is the ranking with kWh; "Other" (house total minus the
rooms) is only listed there. If not all rooms fit the height, the list turns
to the next page every 5 seconds; the dots below show the page and can be
tapped, and it pauses while the pointer is over the card. Hovering a block or a row highlights the room and
shows kWh, share and, if set, the live power. The line under the title shows
the year's total, grid import and PV self-use. Configuration:

- `total_entity`: total energy / grid-import meter (optional, e.g. OBIS
  1.8.0). Leave empty for a rooms-only view (share of the rooms' sum, no
  "Other" row).
- `pv_entity`: PV yield (optional, kWh).
- `feedin_entity`: grid feed-in (optional, kWh). With `pv_entity` and
  `feedin_entity` both set, real consumption = grid import + (PV yield −
  feed-in), so the "Other" row and the shares reflect true usage including
  PV self-consumption.
- `rooms`: up to 10 rooms, each with a freely chosen `name`, its own energy
  `entity`, and an optional live `power_entity`.
- Rooms get fixed colours in order of consumption. With up to 6 entries the
  ranking also shows the live power.

#### Automatic detection

Instead of listing rooms by hand, the card can find them itself. Switch on
**Detect rooms automatically** in the editor, or set `rooms_auto: true`.

A meter qualifies when it has device class `energy` and a state class of
`total` or `total_increasing`. Only those carry the `change` statistic the
card computes with. The qualifying meters are then **grouped by the area**
they are assigned to in Home Assistant, either directly or through their
device, and one row is drawn per area: the row name is the area name, its
kWh is the sum of that area's meters, and the live watt value is the sum of
their power sensors. A power sensor is matched to a meter when both entity
IDs share the same stem after the trailing word is removed, so
`sensor.wallbox_strom_energie` pairs up with
`sensor.wallbox_strom_leistung`.

Meters without an area are left out. Their consumption is not lost: with a
`total_entity` set, it shows up in the "Other" row, which is the difference
between the house total and the listed rooms.

The area assignment is read once per card through
`config/area_registry/list`, `config/device_registry/list` and
`config/entity_registry/list`. These three are not admin-only, unlike the
create and update commands of the same registries. If they cannot be read,
the card falls back to one row per meter and says so in the editor.

Always excluded, without configuration:

- the `total_entity`, `pv_entity` and `feedin_entity` set above; counting
  them as rooms would make the percentage shares meaningless
- period variants of the same meter, recognised by a word such as
  `today`, `heute`, `daily`, `month`, `monat`, `year` or `jahr` in the
  entity ID. Utility meter helpers carry the same device class and would
  otherwise list the same consumption twice
- meters for feed-in, generation or a single phase, recognised by a word
  such as `returned`, `export`, `einspeisung`, `production`, `erzeugung`,
  `ertrag`, `pv`, `solar`, `phase`, `l1`, `l2` or `l3` in the entity ID or name.
  Next to the actual meter in the same area they would count its
  consumption twice or book generation as consumption
- anything that is not a counter, e.g. a plain measurement sensor

Two optional filters:

- `rooms_auto_include`: only entities whose ID or name contains this text.
- `rooms_auto_exclude`: comma-separated entity IDs or text fragments to
  leave out.

The editor lists every match with its entity ID while you type, so you can
see what a filter does before saving. With automatic detection on, the
manual `rooms` list is ignored; switching it off brings the list back
unchanged.

```yaml
type: custom:energy-charts-by-lutarym
card_type: rooms
rooms_auto: true
rooms_auto_exclude: sensor.kuehlschrank_energie
total_entity: sensor.grid_import
pv_entity: sensor.pv_ertrag
feedin_entity: sensor.pv_feedin
```

### billing: Billing Period

![Billing Period](Image/Abrechnungszeitraum.png)

No bar chart. Shows the meter reading on the reading date at the start of
your contract and, once the contract year is over, the reading on its last
day, so start and end reading appear without any manual work. In between
the card shows the consumption so far, the expected cost of the contract
year (with a price set), the remaining days and a progress bar; the end tile shows the
projected end reading (marked "forecast") until the real one is known.

- `entity`: the electricity meter, a cumulative kWh meter with long-term
  statistics (for example the grid import meter, OBIS 1.8.0). **Required.**
- `contract_start`: reading date at the start of the contract,
  `2026-03-01` (also `01.03.2026`). **Required.** The period runs to the
  day before the anniversary (here 28.02.2027). Afterwards the card moves on
  to the next contract year by itself, so nothing needs to change each year.
- `start_reading`: optional start reading in kWh, for example from the
  reading slip. Only needed if Home Assistant has no statistics for the start
  date; applies to the first contract year only.
- `live_entity`: optional real-time meter for the current reading. Useful
  when the main meter reports rarely, for example a smart meter gateway read
  twice a day. It must show the same meter reading (for example an IR reader
  on the same meter); a value below the start reading is ignored.
- `price_ct_per_kwh`: optional energy price in cents per kWh.
- `base_fee_yearly` or `base_fee_monthly`: optional base price per year or
  per month; a monthly value is multiplied by 12. With a price set, the
  middle figure shows the expected cost of the contract year, forecast
  consumption × energy price + yearly base price (after the end: the actual
  cost). Hovering over it shows the calculation. Without a price it shows the
  average consumption per day.
- `currency`: default `EUR`.
- The card always shows the current period. The **Archive** button at the
  top right lists the completed periods, newest first, with start and end
  reading and the consumption (feed-in), three per page. On the anniversary
  the finished period moves there by itself. Before the contract start the
  archive continues with the same anniversaries as long as the statistics
  have a reading (at most ten years). Tap the button again to go back.

Start and end come from the hourly long-term statistics: the reading at
00:00 of the start date and at 00:00 of the anniversary, which is the last
recorded value before midnight. With a meter that is read only twice a day,
that is the last readout of the previous day, the value that stays valid
until the next readout.

The forecast is seasonal: the remaining days until the contract end are
counted as in the same period of the previous year (daily statistics), so
feed-in in December or heat-pump consumption in winter is not extrapolated
from the yearly average. Without previous-year data the card uses the daily
average of the last 30 days, and only without that a linear extrapolation.
Hovering over the forecast shows which method was used.

```yaml
type: custom:energy-charts-by-lutarym
card_type: billing
entity: sensor.grid_import_total
live_entity: sensor.grid_meter_realtime
contract_start: 2026-03-01
price_ct_per_kwh: 32.5
base_fee_monthly: 12.50
```

### billing_feedin: Billing Period Feed-in

![Billing Period Feed-in](Image/AbrechnungszeitraumEinspeisung.png)

The same card for the feed-in meter: reading at contract start and end, the
forecast end reading, feed-in so far, remaining days and progress bar. All
options work as for `billing` (`entity` is the feed-in meter here). With
`price_ct_per_kwh` set to the feed-in tariff, the middle figure shows the
expected feed-in revenue of the contract year, forecast feed-in × tariff
(after the end: the actual revenue); there is no base price.

```yaml
type: custom:energy-charts-by-lutarym
card_type: billing_feedin
entity: sensor.grid_export_total
contract_start: 2026-03-01
price_ct_per_kwh: 7.86
```

## Installation via HACS

1. HACS → **⋮** → Custom repositories
2. Enter this repository's URL, category **Dashboard**
3. Install "Energy Charts by Lutarym"
4. Reload Home Assistant (clear browser cache if needed)

## Manual installation

Copy `dist/energy-charts-by-lutarym.js` to `config/www/`:

```yaml
resources:
  - url: /local/energy-charts-by-lutarym.js
    type: module
```

## Usage

Add via **Edit Dashboard → Add Card → "Energy Charts by Lutarym"**. This
opens the visual configuration form directly, which is the recommended way
to configure every option below. The installed version is shown at the
bottom of the form.

Months, days and years follow the time zone set in Home Assistant, the
same way Home Assistant groups its statistics, not the time zone of the
browser. Numbers follow the number format in your Home Assistant profile.

```yaml
type: custom:energy-charts-by-lutarym
card_type: pv            # autarkie | energy | pv | wallbox | wallbox_eff | eigenverbrauch | cop | wp | klima | akku | einspeisung | rooms | billing | billing_feedin
show_legend: false        # optional: small year swatches inside the chart, default: false
y_max: null               # optional: fixed top value for the Y-axis (leave empty for automatic)
y_headroom: 5             # optional: extra % space above the highest value in automatic mode (default: 5)

# --- akku only ---
stat_mode: mean           # mean | minmax (bar stays at 0, min/max as a whisker, no separate axis)

# --- pv only ---
kwp: 14.4                 # installed capacity: dashed reference line vs. a right-hand kW scale
power_entity: sensor.xyz  # instantaneous power sensor: monthly peak as a tick per bar

# --- wp / klima only ---
temperature_entity: sensor.aussentemperatur # outdoor temp: temperature line
temp_mode: minmax         # minmax | daily | mean (default: minmax)
color_temp: "#0ea5e9"    # temperature line color (default: sky blue)

# --- wallbox only ---
distance_entity: sensor.auto_odometer # odometer/trip sensor: km-driven line
color_distance: "#84cc16" # distance line color (default: lime green)

# --- wallbox_eff only ---
grid_entity: sensor.grid_power   # required: grid draw (power W/kW or energy kWh)

# --- eigenverbrauch only ---
feedin_entity: sensor.pv_feedin  # required: grid feed-in (kWh)

# --- cop only ---
heat_entity: sensor.heat_produced # required: thermal energy produced (kWh)
# or take the COP from the heat pump itself:
# cop_source: entity              # calculated (default) | entity
# cop_entity: sensor.wp_cop       # required with cop_source: entity

# --- rooms only ---
total_entity: sensor.grid_import  # optional
pv_entity: sensor.pv_ertrag       # optional
# feedin_entity: sensor.pv_feedin # optional (see rooms section)
rooms:
  - name: Living Room
    entity: sensor.room_living
    power_entity: sensor.room_living_power  # optional
  - name: Office
    entity: sensor.room_office

# --- appearance (all types) ---
color: "#f59e0b"         # main color for the current year
color_prev: "#888888"    # color for the immediate previous year
color_text: "#1c1c1c"    # text/value color (default: follows theme)
color_dim: "#f59e0b55"   # fill of the area under the current-year line
appearance: auto          # auto | light | dark
title: "My title"         # optional: overrides the preset title
title_font_size: 14       # optional, default 14px
label_font_size: 10       # optional, default: automatic
```

Hovering or tapping a month shows a small tooltip with the month and the
exact value of every displayed year (Ø with min/max range in the akku min/max mode; peak-power
ticks on the pv preset show their own value too).

### Presets overview

| card_type | Default entity | Title | Color | Extra required entity |
|---|---|---|---|---|
| autarkie | sensor.autarkie | Self-Sufficiency | `#22c55e` | *(none)* |
| energy | sensor.stromverbrauch | Power Consumption | `#facc15` | *(none)* |
| pv | sensor.pv_ertrag | PV Yield | `#f59e0b` | *(none)* |
| wallbox | sensor.wallbox | Wallbox | `#3b82f6` | *(none)* |
| wallbox_eff | *(none)* | Wallbox Charging Efficiency | `#6366f1` | `grid_entity` |
| eigenverbrauch | *(none)* | Self-Consumption | `#84cc16` | `feedin_entity` |
| cop | *(none)* | Heat Pump COP | `#d946ef` | `heat_entity` or `cop_entity` |
| wp | sensor.waermepumpe | Heat Pump | `#ef4444` | *(none)* |
| klima | sensor.klimaanlage | Air Conditioning | `#06b6d4` | *(none)* |
| akku | sensor.akku_ladezustand | Battery State of Charge | `#8b5cf6` | *(none)* |
| einspeisung | *(none)* | Grid Feed-in | `#ec4899` | *(none)* |
| rooms | *(none)* | Room Energy Consumption | `#10b981` | `rooms` list |
| billing | *(none)* | Billing Period | `#f97316` | `contract_start` |
| billing_feedin | *(none)* | Billing Period Feed-in | `#ec4899` | `contract_start` |

The default entities are placeholders; enter your actual entity ID in the
editor. Presets marked *(none)* have no default at all and show a short
"select an entity" hint until configured.

## Loading and cache

The card keeps the values it loaded last, in memory and in the browser's
localStorage. When a card is rebuilt, for example while editing the
dashboard or in the editor preview, it shows the values at once without a
new query. After reloading the page the last values appear straight away
and fresh ones are fetched in the background. Identical statistics queries
of several cards run only once, and the monthly values of all years come in
one query. Only finished values are stored, for at most seven days. A double
click on a bar card reloads it immediately.

## License

Private / personal use.
