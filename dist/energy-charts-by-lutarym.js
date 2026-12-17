/**
 * energy-charts-by-lutarym.js
 * Lovelace Custom Card — combined monthly charts (area/line since 2.12.0)
 * Covers: self-sufficiency, power consumption, PV yield, wallbox, heat pump, air conditioning,
 * battery, feed-in, self-consumption, charging efficiency, COP, electricity overview, rooms,
 * billing period (meter reading at contract start and end)
 * Current year + previous year(s) as comparison bars
 *
 * YAML:
 *   type: custom:energy-charts-by-lutarym
 *   card_type: energy      # autarkie | energy | pv | wallbox | wallbox_eff | eigenverbrauch | cop |
 *                          # wp | klima | akku | einspeisung | overview | overview_feedin | rooms | billing |
 *                          # billing_feedin
 *   contract_start: 2026-03-01 # only for "billing": reading date at contract start. The card moves
 *                          # on to the next contract year by itself; the period ends the day before the
 *                          # anniversary. entity = meter reading (kWh), live_entity = optional real-time
 *                          # meter for the current reading, start_reading = optional manual start value,
 *                          # price_ct_per_kwh + base_fee_yearly = expected cost of the contract year.
 *   entity: sensor.xyz     # optional, overrides the preset default
 *   grid_entity: sensor.xyz # required for "wallbox_eff": the grid draw. May be a POWER sensor (W/kW) or an
 *                          # ENERGY sensor (kWh). Power is integrated from its recorded hourly means into
 *                          # monthly import kWh (import only). Monthly efficiency = (1 − grid ÷ entity) × 100
 *                          # on a fixed 0-100 % axis; no grid draw ⇒ 100 %. entity = total charging kWh.
 *                          # No template, no extra sensor — the card converts and computes itself.
 *   title: My Title        # optional, overrides the preset default
 *   color: "#00b4d8"       # optional, overrides the preset default (current year)
 *   color_prev: "#888888"  # optional, overrides the preset default (previous year)
 *   color_text: "#1c1c1c"  # optional, text/value color (default: follows theme)
 *   color_dim: "#00b4d855" # optional, fill color of the area under the current-year line
 *   appearance: auto       # optional: auto | light | dark
 *   title_font_size: 14    # optional, title font size in px (default: 14)
 *   label_font_size: 10    # optional, chart label font size in px (default: automatic)
 *   years_back: 1           # optional: 0 | 1 | 2 | 3 — additional previous years, 0 = current year only (default: 1)
 *   show_values: true       # optional — value label of the current month and small values at the other months, default: true
 *   stat_mode: mean         # optional, only for presets with a range option (currently "akku"): mean | minmax
 *                            # "minmax" keeps the bar itself anchored at 0 (height = monthly mean, same as
 *                            # every other card type) and overlays the monthly min/max as a whisker (a
 *                            # vertical line with caps) on the same scale — same axis, no number label.
 *   kwp: 14.4               # optional, only for "pv": installed capacity — dashed reference line on a right-hand kW axis
 *   power_entity: sensor.xyz # optional, only for "pv": instantaneous power sensor (kW/W) — shows the monthly
 *                             # peak (max) as a short tick on top of each bar, on the same right-hand kW axis
 *                             # as kwp. Needs a *separate* entity from the energy sensor above, since power
 *                             # (instantaneous) and energy (cumulative) are different measurements — HA only
 *                             # computes meaningful min/mean/max statistics for the former.
 *   temperature_entity: sensor.aussentemperatur # optional, only for "wp"/"klima": outdoor temperature sensor —
 *                             # draws a connected line (current year only) on its own right-hand °C axis (which,
 *                             # unlike kW, has a real negative-capable min/max range).
 *   temp_mode: daily         # optional, only with temperature_entity set: daily | minmax | mean
 *                             # "daily" is one point per calendar day; auto-degrades to "minmax" (monthly
 *                             # min/max band + mean line) below ~500px card width, then to "mean" (plain
 *                             # monthly average line) below ~280px — no re-fetch needed, computed client-side
 *                             # from the same daily data. "minmax"/"mean" can also be set explicitly.
 *   color_temp: "#0ea5e9"   # optional, temperature line color (default: sky blue)
 *   cop_source: calculated  # optional, only for "cop": calculated (heat ÷ electricity, default) | entity
 *   cop_entity: sensor.xyz  # only with cop_source: entity — a sensor that reports the COP itself. The
 *                           # electricity meter (entity) is then optional and weights each hour.
 *   distance_entity: sensor.auto_odometer # optional, only for "wallbox": odometer/trip sensor — draws a
 *                             # connected line (current year only) for km driven per month, on its own
 *                             # right-hand km axis. Monthly sum (like the wallbox energy sensor itself),
 *                             # not mean/min/max — distance driven doesn't have a meaningful sub-monthly range.
 *   color_distance: "#84cc16" # optional, distance line color (default: lime green)
 *
 * Added via the UI ("Add Card" → "Energy-Charts-by-Lutarym"); the card type
 * plus optional overrides can be chosen conveniently in the visual editor.
 */

const CARD_VERSION = "2.12.0";

// ── Simple i18n helper (falls back to English) ─────────────────────────

const I18N = {
  en: {
    editorCardType: 'Card type',
    editorVersion: 'Version {version}',
    rmTotalLabel: 'Total consumption {year}',
    rmRoomsSumLabel: 'Rooms total {year}',
    rmGridLabel: 'Grid import',
    rmPvUsedLabel: 'PV self-used',
    rmOtherLabel: 'Other',
    rmWsError: 'WebSocket error: {msg}',
    rmEditorTotalEntity: 'Total energy entity (optional)',
    rmEditorTotalHint: 'Grid import meter (e.g. OBIS 1.8.0). Leave empty for rooms-only (share of rooms sum, no "Other").',
    rmEditorPvEntity: 'PV yield entity (optional, kWh)',
    rmEditorFeedinEntity: 'Grid feed-in entity (optional, kWh)',
    rmEditorPvHint: 'With both set, real consumption = grid import + (PV yield − feed-in), so "Other" and shares reflect true usage incl. PV.',
    rmRoomsSectionLabel: 'Rooms ({count}/10)',
    rmRoomsHint: 'Up to 10 rooms, each with a freely chosen label and its own energy entity.',
    rmRoomHeaderLabel: 'Room {n}',
    rmRemoveLabel: 'Remove',
    rmNameLabel: 'Name',
    rmNamePlaceholder: 'e.g. Living Room',
    rmEntityLabel: 'Room electricity meter (kWh)',
    rmPowerEntityLabel: 'Live power entity (optional)',
    rmAddRoomLabel: '+ Add room',
    rmAutoLabel: 'Detect rooms automatically',
    rmAutoHint: 'Groups every sensor with device class "energy" that is a real meter by the area it is assigned to in Home Assistant, and replaces the list below. Meters without an area are left out; their consumption shows up in the "Other" row.',
    rmAutoIncludeLabel: 'Only entities containing',
    rmAutoIncludeHint: 'Optional filter on entity ID or name. Leave empty for all.',
    rmAutoExcludeLabel: 'Exclude',
    rmAutoExcludeHint: 'Comma-separated entity IDs or text fragments. The total, PV and feed-in entities above are always excluded, as are daily/monthly/yearly variants of the same meter and meters for feed-in, generation or a single phase, so nothing is counted twice.',
    rmAutoFound: '{count} entities found',
    rmAutoNone: 'No matching entities found.',
    rmAutoListHidden: 'The manual list is inactive while automatic detection is on.',
    rmAutoMeters: '{count} meters',
    rmAutoNoAreas: 'Areas could not be read, so every meter is its own row.',
    rmColumnsLabel: 'Columns',
    rmColumnsHint: 'Lays the rooms out side by side. Narrow cards automatically fall back to fewer columns.',
    rmColumns1: '1 column',
    rmColumns2: '2 columns',
    rmColumns3: '3 columns',
    ovNoStatsYet: 'No statistics data available yet.',
    ovWsError: 'WebSocket error: {msg}',
    ovLoadingData: 'Loading data',
    ovCostLabel: 'Electricity cost {year} so far',
    ovConsumptionLabel: 'Consumption {year}',
    ofRevenueLabel: 'Feed-in revenue {year} so far',
    ofFeedinLabel: 'Feed-in {year}',
    ofPartialYearNote: 'Sensor not present since Jan 1st, feed-in since installation.',
    editorFeedinMeter: 'Feed-in meter (kWh, required)',
    editorFeedinPrice: 'Feed-in tariff per kWh in EUR (required)',
    editorFeedinPriceHint: 'e.g. 0.082 for 8.2 ct/kWh (EUR per kWh).',
    ovPartialYearNote: 'Sensor not present since Jan 1st, consumption since installation.',
    ovPreviousYearLabel: 'Previous year {year} (full)',
    peakLabel: 'Peak',
    ovVsPrevPeriod: 'vs. same period last year',
    ovLegendPayment: 'Payment {amount}',
    ofLegendMonthly: 'Monthly payment {amount}',
    ovPaymentHead: 'Payment {amount} per month',
    ovPaymentYear: '{amount} per year',
    ovBillingFrom: 'Billing year from {month}',
    ovPaidOne: 'Paid (1 month)',
    ovPaidMany: 'Paid ({n} months)',
    ovAccrued: 'Accrued',
    ovBalanceDue: 'Due so far',
    ovBalanceCredit: 'Credit so far',
    editorMonthlyPayment: 'Monthly payment to supplier (optional)',
    editorMonthlyPaymentHint: 'What you pay your electricity supplier each month. The card works out the yearly amount and compares what you paid with what has accrued.',
    phMonthlyPayment: 'e.g. 175',
    editorBillingStart: 'Billing year starts in',
    editorBillingStartHint: 'Payments are counted from the start of this month. Only affects the payment comparison.',
    editorPrevPrice: 'Previous year price per kWh (optional)',
    editorPrevPriceHint: 'For the cost comparison with last year. Empty means the current price.',
    editorPrevBaseFeeYearly: 'Previous year base fee, yearly',
    editorPrevBaseFeeMonthly: 'Previous year base fee, monthly (alternative)',
    editorPrevFeedinPrice: 'Previous year feed-in tariff per kWh (optional)',
    editorPrevFeedinPriceHint: 'For the revenue comparison with last year. Empty means the current tariff.',
    editorEnergyEntity: 'Electricity meter (kWh, required)',
    editorPrice: 'Price per kWh in EUR (required)',
    editorPriceHint: 'e.g. 0.32 for 32 ct/kWh (EUR per kWh).',
    editorBaseFeeYearly: 'Yearly base fee',
    phBaseFeeYearly: 'e.g. 150',
    phBaseFeeMonthly: 'e.g. 12.50',
    editorBaseFeeMonthly: 'Monthly base fee (alternative)',
    editorBaseFeeMode: 'Base fee mode',
    ovModeAccrued: 'Prorated by day',
    ovModeFull: 'Full yearly fee',
    editorCurrency: 'Currency',
    editorPreviousYear: 'Manual previous-year value (kWh)',
    editorPreviousYearHint: 'Auto-calculated from statistics (previous Jan 1 to Dec 31). Leave empty for automatic; a manual value disables the same-period comparison.',
    editorEntity: 'Entity',
    editorEntityHint: 'Optional. Default for "{preset}": {entity}',
    editorEntityRequiredHint: 'Required. No default entity, please select one for your setup',
    editorTitle: 'Title',
    editorTitleHint: 'Optional. Default: {title}',
    editorTitleFontSize: 'Title font size',
    editorTitleFontSizeHint: 'Default: 14px',
    editorLabelFontSize: 'Label font size',
    editorLabelFontSizeHint: 'Month, axis and value labels. Default: automatic',
    editorYearsBack: 'Years back',
    editorYearsBackHint: 'How many past years to show in addition to the current year',
    yearsBack0: 'Current year only (no comparison)',
    yearsBack1: '1 year back (2 years total)',
    yearsBack2: '2 years back (3 years total)',
    yearsBack3: '3 years back (4 years total)',
    editorShowValues: 'Show values in chart',
    editorShowValuesHint: 'Label of the current month and small values at the other months',
    editorShowLegend: 'Legend inside chart',
    editorShowLegendHint: 'Small year swatches in the chart. Off by default, the summary line above already shows them',
    editorYMax: 'Axis maximum',
    editorYMaxHint: 'Fixed top value for the Y-axis. Leave empty for automatic',
    editorYHeadroom: 'Headroom',
    editorYHeadroomHint: 'Extra space above the highest bar (automatic mode). Default: 20%',
    editorStatMode: 'Display',
    editorStatModeHint: 'How each month is summarized',
    statModeMean: 'Average',
    statModeMinMax: 'Min/max range',
    editorKwp: 'Installed capacity (kWp)',
    editorKwpHint: 'Optional. Draws a reference line with its own scale on the right',
    editorPowerEntity: 'Power entity (kW)',
    editorPowerEntityHint: 'Optional. Instantaneous power sensor, shows the monthly peak as a marker on each bar',
    editorTemperatureEntity: 'Outdoor temperature entity',
    editorTemperatureEntityHint: 'Optional. Shows a line for the outdoor temperature',
    editorTempMode: 'Temperature display',
    editorTempModeHint: 'Daily auto-simplifies to a min/max band, then to a plain average, on narrow cards',
    tempModeDaily: 'Daily',
    tempModeMinMax: 'Monthly min/max range',
    tempModeMean: 'Monthly average',
    editorDistanceEntity: 'Distance driven entity',
    editorDistanceEntityHint: 'Optional. Odometer or trip sensor, shows a line for km driven per month',
    editorGridEntity: 'Grid entity (power W/kW or energy kWh)',
    editorGridEntityHint: 'Required. Grid draw; power is integrated to kWh per hour. Efficiency = grid-free share of the charging, worked out hour by hour.',
    editorFeedinEntity: 'Grid feed-in entity (kWh)',
    editorFeedinEntityHint: 'Required. PV energy exported to the grid. Self-consumption = (PV − feed-in) ÷ PV × 100',
    editorHeatEntity: 'Heat produced entity (kWh)',
    editorHeatEntityHint: 'Required. Thermal energy produced. COP = heat ÷ electricity',
    editorCopSource: 'COP source',
    copSourceCalc: 'Calculate from heat and electricity',
    copSourceEntity: 'COP entity of the heat pump',
    editorCopEntity: 'COP entity',
    editorCopEntityHint: 'Required. A sensor that reports the COP itself, e.g. from the heat pump.',
    editorCopElecHint: 'Optional. Weights each hour of the COP by the electricity used, so standstill does not distort the average. Without it the plain time average applies.',
    sectionColors: 'Colors',
    colorCurrentYear: 'Current year',
    colorCurrentYearHint: 'Default for "{preset}": {color}',
    colorPreviousYears: 'Previous year(s)',
    colorPreviousYearsHint: 'Default: {color}',
    colorTextValues: 'Text / values',
    colorTextValuesHint: 'Default: follows dashboard theme',
    colorDimLabel: 'Muted color',
    colorDimHint: 'Area under the line of the current year. Default: main color fading out',
    editorAppearance: 'Appearance',
    editorAppearanceHint: 'Automatic follows the dashboard theme; light/dark forces fixed colors for this card only',
    appearanceAuto: 'Automatic (dashboard theme)',
    appearanceLight: 'Force light',
    appearanceDark: 'Force dark',
    resetLabel: 'Reset',
    autoLabel: 'Automatic',
    loading: 'Loading data…',
    notConfigured: 'Select an entity in the card editor to get started.',
    blStart: 'Start',
    blEnd: 'End',
    blRead: 'read',
    blManual: 'manual',
    blForecast: 'forecast',
    blPending: 'pending',
    blConsumedSoFar: 'Consumption so far',
    blConsumed: 'Consumption',
    blProjected: 'Projection',
    blRemaining: 'Remaining',
    blCostExpected: 'Expected cost',
    blFcPrev: 'Forecast: the remaining days as in the same period of the previous year',
    blFcRecent: 'Forecast: the remaining days at the average of the last 30 days',
    blFcLinear: 'Forecast: extrapolated linearly (no previous-year data yet)',
    blFeedinSoFar: 'Feed-in so far',
    blFeedin: 'Feed-in',
    blRevenueExpected: 'Expected revenue',
    blRevenue: 'Revenue',
    blRevenueTip: '{kwh} kWh × {price} ct/kWh',
    editorBlFeedinPrice: 'Feed-in tariff (optional)',
    editorBlFeedinPriceHint: 'Tariff per kWh in cents. The card then shows the expected feed-in revenue of the contract year (forecast feed-in × tariff).',
    blCost: 'Cost',
    blCostTip: '{kwh} kWh × {price} ct/kWh + {fee} base price',
    editorBlPrice: 'Energy price (optional)',
    editorBlPriceHint: 'Price per kWh in cents. Together with the yearly base price the card shows the expected cost of the contract year (forecast consumption × price + base price).',
    editorBlBaseFeeHint: 'Enter yearly or monthly; monthly is multiplied by 12.',
    blDays: 'days',
    blPerDay: 'Ø per day',
    blLength: 'Period',
    blProgress: '{pct} % of the contract year',
    blPeriod: 'Contract year {from} – {to}',
    blCurrent: 'Current reading {time} · {value}',
    blDone: 'Period completed · next one running since {date}',
    blNotStarted: 'Contract starts on {date}',
    blNoStart: 'Enter the contract start (reading date) in the card editor.',
    blNoStartData: 'No statistics for the start date. Enter the start reading in the card editor.',
    blApproxHint: 'Start value is the first recorded reading after the start date.',
    editorContractStart: 'Contract start (reading date)',
    editorContractStartHint: 'Day of the meter reading at the start of your contract. Each year the card moves on to the next contract year by itself; a period ends on the day before the anniversary, and its end reading is taken automatically.',
    editorStartReading: 'Start reading (optional)',
    editorStartReadingHint: 'Only needed if Home Assistant has no statistics for the start date, e.g. the value from your reading slip. Applies to the first contract year only.',
    editorLiveEntity: 'Real-time meter (optional)',
    editorLiveEntityHint: 'Used for the current reading when the main meter reports rarely (e.g. a smart meter gateway read twice a day). It must show the same meter reading, e.g. an IR reader on the same meter.',
    editorShowDoneDays: 'Keep completed period',
    editorShowDoneDaysHint: 'Days after the contract end during which the card still shows the completed period with its end reading. 0 = switch at once.',
    unitDays: 'days',
    editorBlColor: 'Accent color',
    editorBlColorHint: 'Badges, consumption and progress bar. Default: {color}',
    notConfiguredRatio: 'Also select "{field}" in the card editor to get started.',
    error: 'Error: {msg}',
    unknownError: 'Unknown error',
    chSum: 'Total {y}',
    chAvg: 'Ø {y}',
    chLive: 'running',
    chPrev: 'prev. year',
    chVsPeriod: 'vs. last year',
    chVsPeriodTip: 'Compared with the same period of the previous year',
    chVsYear: 'vs. {y}',
    chFullYear: 'full year',
    chCompare: '{y} · compared with {p}',
    chYear: 'Year {y}',
    chOfPrev: '{pct} % of {y}',
    chPts: 'pts',
    chRange: 'Min {min} · Max {max}',
    unitKwp: 'kWp',
  },
  de: {
    editorCardType: 'Kartentyp',
    editorVersion: 'Version {version}',
    rmTotalLabel: 'Gesamtverbrauch {year}',
    rmRoomsSumLabel: 'Summe Räume {year}',
    rmGridLabel: 'Netzbezug',
    rmPvUsedLabel: 'PV-Eigenverbrauch',
    rmOtherLabel: 'Sonstige',
    rmWsError: 'WebSocket-Fehler: {msg}',
    rmEditorTotalEntity: 'Gesamt-Energie-Entity (optional)',
    rmEditorTotalHint: 'Netzbezugs-Zähler (z. B. OBIS 1.8.0). Leer lassen = nur Räume (Anteil an Raum-Summe, kein "Sonstiges").',
    rmEditorPvEntity: 'PV-Ertrag-Entity (optional, kWh)',
    rmEditorFeedinEntity: 'Netz-Einspeisung-Entity (optional, kWh)',
    rmEditorPvHint: 'Beide gesetzt: echter Verbrauch = Netzbezug + (PV-Ertrag − Einspeisung). "Sonstiges" und Anteile berücksichtigen dann auch den PV-Eigenverbrauch.',
    rmRoomsSectionLabel: 'Räume ({count}/10)',
    rmRoomsHint: 'Bis zu 10 Räume, jeweils mit frei wählbarer Beschriftung und zugehöriger Energie-Entity.',
    rmRoomHeaderLabel: 'Raum {n}',
    rmRemoveLabel: 'Entfernen',
    rmNameLabel: 'Name',
    rmNamePlaceholder: 'z.B. Wohnzimmer',
    rmEntityLabel: 'Stromzähler des Raums (kWh)',
    rmPowerEntityLabel: 'Live-Leistung-Entity (optional)',
    rmAddRoomLabel: '+ Raum hinzufügen',
    rmAutoLabel: 'Räume automatisch erkennen',
    rmAutoHint: 'Gruppiert jeden Sensor mit Geräteklasse "energy", der ein echter Zähler ist, nach dem Bereich, dem er in Home Assistant zugeordnet ist, und ersetzt damit die Liste unten. Zähler ohne Bereich bleiben außen vor; ihr Verbrauch erscheint in der Zeile "Sonstige".',
    rmAutoIncludeLabel: 'Nur Entities, die enthalten',
    rmAutoIncludeHint: 'Optionaler Filter auf Entity-ID oder Name. Leer lassen für alle.',
    rmAutoExcludeLabel: 'Ausschließen',
    rmAutoExcludeHint: 'Kommagetrennte Entity-IDs oder Textteile. Die Gesamt-, PV- und Einspeise-Entity oben sind immer ausgeschlossen, ebenso Tages-, Monats- und Jahresvarianten desselben Zählers sowie Zähler für Einspeisung, Erzeugung oder eine einzelne Phase, damit nichts doppelt zählt.',
    rmAutoFound: '{count} Entities gefunden',
    rmAutoNone: 'Keine passenden Entities gefunden.',
    rmAutoListHidden: 'Die manuelle Liste ist inaktiv, solange die automatische Erkennung an ist.',
    rmAutoMeters: '{count} Zähler',
    rmAutoNoAreas: 'Die Bereiche waren nicht lesbar, deshalb ist jeder Zähler eine eigene Zeile.',
    rmColumnsLabel: 'Spalten',
    rmColumnsHint: 'Ordnet die Räume nebeneinander an. Schmale Karten fallen automatisch auf weniger Spalten zurück.',
    rmColumns1: '1 Spalte',
    rmColumns2: '2 Spalten',
    rmColumns3: '3 Spalten',
    ovNoStatsYet: 'Noch keine Statistikdaten vorhanden.',
    ovWsError: 'WebSocket-Fehler: {msg}',
    ovLoadingData: 'Lade Daten',
    ovCostLabel: 'Stromkosten {year} bisher',
    ovConsumptionLabel: 'Verbrauch {year}',
    ofRevenueLabel: 'Einspeisevergütung {year} bisher',
    ofFeedinLabel: 'Einspeisung {year}',
    ofPartialYearNote: 'Sensor nicht seit 1.1. vorhanden, Einspeisung ab Einbau.',
    editorFeedinMeter: 'Einspeisezähler (kWh, Pflicht)',
    editorFeedinPrice: 'Vergütung pro kWh in EUR (Pflicht)',
    editorFeedinPriceHint: 'z. B. 0.082 für 8,2 ct/kWh (Euro pro kWh).',
    ovPartialYearNote: 'Sensor nicht seit 1.1. vorhanden, Verbrauch ab Einbau.',
    ovPreviousYearLabel: 'Vorjahr {year} (gesamt)',
    peakLabel: 'Spitze',
    ovVsPrevPeriod: 'ggü. Vorjahreszeitraum',
    ovLegendPayment: 'Abschlag {amount}',
    ofLegendMonthly: 'Monatliche Einzahlung {amount}',
    ovPaymentHead: 'Abschlag {amount} im Monat',
    ovPaymentYear: '{amount} im Jahr',
    ovBillingFrom: 'Abrechnungsjahr ab {month}',
    ovPaidOne: 'Bezahlt (1 Monat)',
    ovPaidMany: 'Bezahlt ({n} Monate)',
    ovAccrued: 'Aufgelaufen',
    ovBalanceDue: 'Nachzahlung bisher',
    ovBalanceCredit: 'Guthaben bisher',
    editorMonthlyPayment: 'Abschlag pro Monat (optional)',
    editorMonthlyPaymentHint: 'Was du monatlich an deinen Stromanbieter zahlst. Die Karte rechnet daraus den Jahresbetrag und vergleicht Bezahlt mit Aufgelaufen.',
    phMonthlyPayment: 'z. B. 175',
    editorBillingStart: 'Beginn des Abrechnungsjahres',
    editorBillingStartHint: 'Ab diesem Monat werden die Abschläge gezählt. Gilt nur für den Abschlag-Vergleich.',
    editorPrevPrice: 'Preis Vorjahr pro kWh (optional)',
    editorPrevPriceHint: 'Für den Kostenvergleich mit dem Vorjahr. Leer heißt: aktueller Preis.',
    editorPrevBaseFeeYearly: 'Grundgebühr Vorjahr jährlich',
    editorPrevBaseFeeMonthly: 'Grundgebühr Vorjahr monatlich (Alternative)',
    editorPrevFeedinPrice: 'Vergütung Vorjahr pro kWh (optional)',
    editorPrevFeedinPriceHint: 'Für den Vergleich der Einnahmen mit dem Vorjahr. Leer heißt: aktuelle Vergütung.',
    editorEnergyEntity: 'Stromverbrauch-Zähler (kWh, Pflicht)',
    editorPrice: 'Preis pro kWh in EUR (Pflicht)',
    editorPriceHint: 'z. B. 0.32 für 32 ct/kWh (Euro pro kWh).',
    editorBaseFeeYearly: 'Grundgebühr jährlich',
    phBaseFeeYearly: 'z. B. 150',
    phBaseFeeMonthly: 'z. B. 12,50',
    editorBaseFeeMonthly: 'Grundgebühr monatlich (Alternative)',
    editorBaseFeeMode: 'Grundgebühr-Modus',
    ovModeAccrued: 'Tagesanteilig',
    ovModeFull: 'Volle Jahresgebühr',
    editorCurrency: 'Währung',
    editorPreviousYear: 'Manueller Vorjahreswert (kWh)',
    editorPreviousYearHint: 'Wird automatisch aus der Statistik berechnet (1.1. bis 31.12. Vorjahr). Leer lassen für automatisch; ein manueller Wert deaktiviert den Zeitraumvergleich.',
    editorEntity: 'Entity',
    editorEntityHint: 'Optional. Standard für "{preset}": {entity}',
    editorEntityRequiredHint: 'Erforderlich. Keine Standard-Entity, bitte eine für deine Anlage auswählen',
    editorTitle: 'Titel',
    editorTitleHint: 'Optional. Standard: {title}',
    editorTitleFontSize: 'Schriftgröße Titel',
    editorTitleFontSizeHint: 'Standard: 14px',
    editorLabelFontSize: 'Schriftgröße Beschriftung',
    editorLabelFontSizeHint: 'Monats-, Achsen- und Wertebeschriftung. Standard: automatisch',
    editorYearsBack: 'Jahre zurück',
    editorYearsBackHint: 'Wie viele vergangene Jahre zusätzlich zum aktuellen Jahr angezeigt werden',
    yearsBack0: 'Nur aktuelles Jahr (kein Vergleich)',
    yearsBack1: '1 Jahr zurück (2 Jahre gesamt)',
    yearsBack2: '2 Jahre zurück (3 Jahre gesamt)',
    yearsBack3: '3 Jahre zurück (4 Jahre gesamt)',
    editorShowValues: 'Zahlenwerte im Diagramm anzeigen',
    editorShowValuesHint: 'Label am laufenden Monat und kleine Werte an den übrigen Monaten',
    editorShowLegend: 'Legende im Diagramm',
    editorShowLegendHint: 'Kleine Jahres-Marker im Diagramm. Standard aus, die Summenzeile oben zeigt sie bereits',
    editorYMax: 'Achsen-Maximum',
    editorYMaxHint: 'Fester oberer Wert der Y-Achse. Leer lassen für automatisch',
    editorYHeadroom: 'Kopffreiheit',
    editorYHeadroomHint: 'Zusätzlicher Platz über dem höchsten Balken (Automatik-Modus). Standard: 20%',
    editorStatMode: 'Darstellung',
    editorStatModeHint: 'Wie jeder Monat zusammengefasst wird',
    statModeMean: 'Durchschnitt',
    statModeMinMax: 'Min/Max-Bereich',
    editorKwp: 'Installierte Leistung (kWp)',
    editorKwpHint: 'Optional. Zeichnet eine Referenzlinie mit eigener Skala rechts',
    editorPowerEntity: 'Leistungs-Entity (kW)',
    editorPowerEntityHint: 'Optional. Momentanleistungs-Sensor, zeigt die monatliche Spitze als Markierung auf jedem Balken',
    editorTemperatureEntity: 'Außentemperatur-Entity',
    editorTemperatureEntityHint: 'Optional. Zeigt eine Linie für die Außentemperatur',
    editorTempMode: 'Temperatur-Darstellung',
    editorTempModeHint: 'Täglich vereinfacht sich bei schmalen Karten automatisch zu Min/Max, dann zum reinen Durchschnitt',
    tempModeDaily: 'Täglich',
    tempModeMinMax: 'Monatlicher Min/Max-Bereich',
    tempModeMean: 'Monatlicher Durchschnitt',
    editorDistanceEntity: 'Kilometer-Entity',
    editorDistanceEntityHint: 'Optional. Kilometerstand- oder Fahrten-Sensor, zeigt eine Linie für gefahrene km pro Monat',
    editorGridEntity: 'Netz-Entity (Leistung W/kW oder Energie kWh)',
    editorGridEntityHint: 'Pflicht. Netzbezug; Leistung wird stundenweise zu kWh integriert. Effizienz = netzfreier Anteil der Ladung, Stunde für Stunde gerechnet.',
    editorFeedinEntity: 'Netz-Einspeisung-Entity (kWh)',
    editorFeedinEntityHint: 'Erforderlich. Ins Netz eingespeiste PV-Energie. Eigenverbrauch = (PV − Einspeisung) ÷ PV × 100',
    editorHeatEntity: 'Wärmemengen-Entity (kWh)',
    editorHeatEntityHint: 'Erforderlich. Erzeugte thermische Energie. COP = Wärme ÷ Strom',
    editorCopSource: 'COP-Quelle',
    copSourceCalc: 'Berechnen aus Wärme und Strom',
    copSourceEntity: 'COP-Entität der Wärmepumpe',
    editorCopEntity: 'COP-Entität',
    editorCopEntityHint: 'Pflicht. Ein Sensor, der den COP selbst liefert, etwa von der Wärmepumpe.',
    editorCopElecHint: 'Optional. Gewichtet jede Stunde des COP mit dem Stromverbrauch, damit Stillstand den Durchschnitt nicht verfälscht. Ohne Zähler gilt der einfache Zeitdurchschnitt.',
    sectionColors: 'Farben',
    colorCurrentYear: 'Aktuelles Jahr',
    colorCurrentYearHint: 'Standard für "{preset}": {color}',
    colorPreviousYears: 'Vorjahr(e)',
    colorPreviousYearsHint: 'Standard: {color}',
    colorTextValues: 'Text / Werte',
    colorTextValuesHint: 'Standard: folgt Dashboard-Theme',
    colorDimLabel: 'Schwächerer Farbton',
    colorDimHint: 'Fläche unter der Linie des laufenden Jahres. Standard: Hauptfarbe, nach unten auslaufend',
    editorAppearance: 'Darstellung',
    editorAppearanceHint: 'Automatisch folgt dem Dashboard-Theme; Hell/Dunkel erzwingt feste Farben nur für diese Karte',
    appearanceAuto: 'Automatisch (Dashboard-Theme)',
    appearanceLight: 'Hell erzwingen',
    appearanceDark: 'Dunkel erzwingen',
    resetLabel: 'Zurücksetzen',
    autoLabel: 'Automatisch',
    loading: 'Lade Daten…',
    notConfigured: 'Wähle im Karten-Editor eine Entity aus, um zu starten.',
    blStart: 'Beginn',
    blEnd: 'Ende',
    blRead: 'abgelesen',
    blManual: 'manuell',
    blForecast: 'Prognose',
    blPending: 'ausstehend',
    blConsumedSoFar: 'Verbrauch bisher',
    blConsumed: 'Verbrauch',
    blProjected: 'Hochrechnung',
    blCostExpected: 'Erwartete Kosten',
    blFcPrev: 'Prognose: Resttage wie im gleichen Zeitraum des Vorjahres',
    blFcRecent: 'Prognose: Resttage mit dem Schnitt der letzten 30 Tage',
    blFcLinear: 'Prognose: linear hochgerechnet (noch keine Vorjahresdaten)',
    blFeedinSoFar: 'Einspeisung bisher',
    blFeedin: 'Einspeisung',
    blRevenueExpected: 'Erwartete Vergütung',
    blRevenue: 'Vergütung',
    blRevenueTip: '{kwh} kWh × {price} ct/kWh',
    editorBlFeedinPrice: 'Einspeisevergütung (optional)',
    editorBlFeedinPriceHint: 'Vergütung pro kWh in Cent. Die Karte zeigt dann die erwartete Einspeisevergütung des Vertragsjahres (prognostizierte Einspeisung × Vergütung).',
    blCost: 'Kosten',
    blCostTip: '{kwh} kWh × {price} ct/kWh + {fee} Grundpreis',
    editorBlPrice: 'Arbeitspreis (optional)',
    editorBlPriceHint: 'Preis pro kWh in Cent. Zusammen mit dem Grundpreis zeigt die Karte die zu erwartenden Kosten des Vertragsjahres (prognostizierter Verbrauch × Arbeitspreis + Grundpreis).',
    editorBlBaseFeeHint: 'Jährlich oder monatlich eintragen; monatlich wird mal 12 gerechnet.',
    blRemaining: 'Restlaufzeit',
    blDays: 'Tage',
    blPerDay: 'Ø pro Tag',
    blLength: 'Zeitraum',
    blProgress: '{pct} % des Vertragsjahres',
    blPeriod: 'Vertragsjahr {from} – {to}',
    blCurrent: 'Aktueller Stand {time} · {value}',
    blDone: 'Zeitraum abgeschlossen · neuer läuft seit {date}',
    blNotStarted: 'Vertrag beginnt am {date}',
    blNoStart: 'Trage im Karten-Editor den Vertragsbeginn (Ablesedatum) ein.',
    blNoStartData: 'Für den Vertragsbeginn gibt es keine Statistik. Trage den Zählerstand Beginn im Karten-Editor ein.',
    blApproxHint: 'Startwert ist der erste aufgezeichnete Stand nach dem Vertragsbeginn.',
    editorContractStart: 'Vertragsbeginn (Ablesedatum)',
    editorContractStartHint: 'Tag der Zählerablesung zum Vertragsbeginn. Die Karte springt jedes Jahr von selbst ins nächste Vertragsjahr; ein Zeitraum endet am Tag vor dem Jahrestag, sein Endstand wird automatisch übernommen.',
    editorStartReading: 'Zählerstand Beginn (optional)',
    editorStartReadingHint: 'Nur nötig, wenn Home Assistant für den Vertragsbeginn keine Statistik hat, z. B. der Wert vom Ablesebeleg. Gilt nur für das erste Vertragsjahr.',
    editorLiveEntity: 'Echtzeitzähler (optional)',
    editorLiveEntityHint: 'Liefert den aktuellen Stand, wenn der Hauptzähler nur selten neue Werte meldet (z. B. iMSys mit zwei Auslesungen am Tag). Muss denselben Zählerstand zeigen, etwa ein IR-Lesekopf am selben Zähler.',
    editorShowDoneDays: 'Abgeschlossenen Zeitraum zeigen',
    editorShowDoneDaysHint: 'Tage nach Vertragsende, in denen die Karte noch den abgeschlossenen Zeitraum mit seinem Endstand zeigt. 0 = sofort umschalten.',
    unitDays: 'Tage',
    editorBlColor: 'Akzentfarbe',
    editorBlColorHint: 'Markierungen, Verbrauch und Fortschrittsbalken. Standard: {color}',
    notConfiguredRatio: 'Wähle im Karten-Editor zusätzlich "{field}" aus, um zu starten.',
    error: 'Fehler: {msg}',
    unknownError: 'Unbekannter Fehler',
    chSum: 'Summe {y}',
    chAvg: 'Ø {y}',
    chLive: 'laufend',
    chPrev: 'Vorjahr',
    chVsPeriod: 'zum Vorjahr',
    chVsPeriodTip: 'Verglichen mit dem gleichen Zeitraum des Vorjahres',
    chVsYear: 'zu {y}',
    chFullYear: 'ganzes Jahr',
    chCompare: '{y} · Vergleich mit {p}',
    chYear: 'Jahr {y}',
    chOfPrev: '{pct} % von {y}',
    chPts: 'Pkt.',
    chRange: 'Min {min} · Max {max}',
    unitKwp: 'kWp',
  },
  fr: {
    editorCardType: 'Type de carte',
    editorVersion: 'Version {version}',
    rmTotalLabel: 'Consommation totale {year}',
    rmRoomsSumLabel: 'Total des pièces {year}',
    rmGridLabel: 'Soutirage réseau',
    rmPvUsedLabel: 'PV autoconsommé',
    rmOtherLabel: 'Autres',
    rmWsError: 'Erreur WebSocket : {msg}',
    rmEditorTotalEntity: 'Entité énergie totale (facultatif)',
    rmEditorTotalHint: 'Compteur de soutirage réseau (p. ex. OBIS 1.8.0). Laisser vide pour n\'afficher que les pièces (part du total des pièces, sans « Autres »).',
    rmEditorPvEntity: 'Entité production PV (facultatif, kWh)',
    rmEditorFeedinEntity: 'Entité injection réseau (facultatif, kWh)',
    rmEditorPvHint: 'Les deux renseignées : consommation réelle = soutirage + (production PV − injection). « Autres » et les parts tiennent alors compte de l\'autoconsommation PV.',
    rmRoomsSectionLabel: 'Pièces ({count}/10)',
    rmRoomsHint: 'Jusqu\'à 10 pièces, chacune avec un libellé libre et sa propre entité d\'énergie.',
    rmRoomHeaderLabel: 'Pièce {n}',
    rmRemoveLabel: 'Supprimer',
    rmNameLabel: 'Nom',
    rmNamePlaceholder: 'p. ex. Salon',
    rmEntityLabel: 'Compteur électrique de la pièce (kWh)',
    rmPowerEntityLabel: 'Entité puissance instantanée (facultatif)',
    rmAddRoomLabel: '+ Ajouter une pièce',
    rmAutoLabel: 'Détecter les pièces automatiquement',
    rmAutoHint: 'Regroupe chaque capteur de classe « energy » qui est un vrai compteur selon la zone à laquelle il est rattaché dans Home Assistant, et remplace la liste ci-dessous. Les compteurs sans zone sont écartés ; leur consommation apparaît dans la ligne « Autres ».',
    rmAutoIncludeLabel: 'Seulement les entités contenant',
    rmAutoIncludeHint: 'Filtre facultatif sur l\'identifiant ou le nom de l\'entité. Laisser vide pour toutes.',
    rmAutoExcludeLabel: 'Exclure',
    rmAutoExcludeHint: 'Identifiants d\'entité ou fragments de texte séparés par des virgules. Les entités total, PV et injection ci-dessus sont toujours exclues, ainsi que les variantes journalières, mensuelles et annuelles du même compteur et les compteurs d\'injection, de production ou d\'une seule phase, pour que rien ne soit compté deux fois.',
    rmAutoFound: '{count} entités trouvées',
    rmAutoNone: 'Aucune entité correspondante trouvée.',
    rmAutoListHidden: 'La liste manuelle est inactive tant que la détection automatique est active.',
    rmAutoMeters: '{count} compteurs',
    rmAutoNoAreas: 'Les zones n\'ont pas pu être lues, chaque compteur forme donc sa propre ligne.',
    rmColumnsLabel: 'Colonnes',
    rmColumnsHint: 'Dispose les pièces côte à côte. Les cartes étroites reviennent automatiquement à moins de colonnes.',
    rmColumns1: '1 colonne',
    rmColumns2: '2 colonnes',
    rmColumns3: '3 colonnes',
    ovNoStatsYet: 'Aucune donnée statistique disponible pour le moment.',
    ovWsError: 'Erreur WebSocket : {msg}',
    ovLoadingData: 'Chargement des données',
    ovCostLabel: 'Coût de l\'électricité {year} à ce jour',
    ovConsumptionLabel: 'Consommation {year}',
    ofRevenueLabel: 'Rémunération de l\'injection {year} à ce jour',
    ofFeedinLabel: 'Injection {year}',
    ofPartialYearNote: 'Capteur absent depuis le 1er janvier, injection depuis l\'installation.',
    editorFeedinMeter: 'Compteur d\'injection (kWh, requis)',
    editorFeedinPrice: 'Tarif de rachat du kWh en EUR (requis)',
    editorFeedinPriceHint: 'p. ex. 0.082 pour 8,2 ct/kWh (euros par kWh).',
    ovPartialYearNote: 'Capteur absent depuis le 1er janvier, consommation depuis l\'installation.',
    ovPreviousYearLabel: 'Année précédente {year} (total)',
    peakLabel: 'Pointe',
    ovVsPrevPeriod: 'vs. même période N-1',
    ovLegendPayment: 'Mensualité {amount}',
    ofLegendMonthly: 'Versement mensuel {amount}',
    ovPaymentHead: 'Mensualité de {amount}',
    ovPaymentYear: '{amount} par an',
    ovBillingFrom: 'Année de facturation depuis {month}',
    ovPaidOne: 'Payé (1 mois)',
    ovPaidMany: 'Payé ({n} mois)',
    ovAccrued: 'Coût cumulé',
    ovBalanceDue: 'Reste à payer',
    ovBalanceCredit: 'Trop-perçu',
    editorMonthlyPayment: 'Mensualité au fournisseur (facultatif)',
    editorMonthlyPaymentHint: 'Ce que vous payez chaque mois à votre fournisseur. La carte en déduit le montant annuel et compare le montant payé au coût cumulé.',
    phMonthlyPayment: 'p. ex. 175',
    editorBillingStart: 'Début de l\'année de facturation',
    editorBillingStartHint: 'Les mensualités sont comptées à partir de ce mois. Ne concerne que la comparaison des mensualités.',
    editorPrevPrice: 'Prix de l\'année précédente par kWh (facultatif)',
    editorPrevPriceHint: 'Pour comparer les coûts avec l\'année précédente. Vide : prix actuel.',
    editorPrevBaseFeeYearly: 'Abonnement de l\'année précédente, annuel',
    editorPrevBaseFeeMonthly: 'Abonnement de l\'année précédente, mensuel (alternative)',
    editorPrevFeedinPrice: 'Tarif de rachat de l\'année précédente par kWh (facultatif)',
    editorPrevFeedinPriceHint: 'Pour comparer les recettes avec l\'année précédente. Vide : tarif actuel.',
    editorEnergyEntity: 'Compteur électrique (kWh, requis)',
    editorPrice: 'Prix du kWh en EUR (requis)',
    editorPriceHint: 'p. ex. 0.32 pour 32 ct/kWh (euros par kWh).',
    editorBaseFeeYearly: 'Abonnement annuel',
    phBaseFeeYearly: 'p. ex. 150',
    phBaseFeeMonthly: 'p. ex. 12,50',
    editorBaseFeeMonthly: 'Abonnement mensuel (alternative)',
    editorBaseFeeMode: 'Mode de l\'abonnement',
    ovModeAccrued: 'Au prorata des jours',
    ovModeFull: 'Montant annuel complet',
    editorCurrency: 'Devise',
    editorPreviousYear: 'Valeur manuelle année précédente (kWh)',
    editorPreviousYearHint: 'Calculée automatiquement à partir des statistiques (1er janvier au 31 décembre précédent). Laisser vide pour le calcul automatique ; une valeur manuelle désactive la comparaison sur la même période.',
    editorEntity: 'Entité',
    editorEntityHint: 'Facultatif. Valeur par défaut pour « {preset} » : {entity}',
    editorEntityRequiredHint: 'Requis. Aucune entité par défaut, choisissez celle de votre installation',
    editorTitle: 'Titre',
    editorTitleHint: 'Facultatif. Par défaut : {title}',
    editorTitleFontSize: 'Taille du titre',
    editorTitleFontSizeHint: 'Par défaut : 14px',
    editorLabelFontSize: 'Taille des libellés',
    editorLabelFontSizeHint: 'Libellés des mois, des axes et des valeurs. Par défaut : automatique',
    editorYearsBack: 'Années précédentes',
    editorYearsBackHint: 'Nombre d\'années passées affichées en plus de l\'année en cours',
    yearsBack0: 'Année en cours uniquement (sans comparaison)',
    yearsBack1: '1 année précédente (2 années au total)',
    yearsBack2: '2 années précédentes (3 années au total)',
    yearsBack3: '3 années précédentes (4 années au total)',
    editorShowValues: 'Afficher les valeurs dans le graphique',
    editorShowValuesHint: 'Étiquette du mois en cours et petites valeurs aux autres mois',
    editorShowLegend: 'Légende dans le graphique',
    editorShowLegendHint: 'Petits repères d\'année dans le graphique. Désactivé par défaut, la ligne de synthèse au-dessus les affiche déjà',
    editorYMax: 'Maximum de l\'axe',
    editorYMaxHint: 'Valeur haute fixe de l\'axe Y. Laisser vide pour automatique',
    editorYHeadroom: 'Marge haute',
    editorYHeadroomHint: 'Espace supplémentaire au-dessus de la barre la plus haute (mode automatique). Par défaut : 20%',
    editorStatMode: 'Affichage',
    editorStatModeHint: 'Comment chaque mois est résumé',
    statModeMean: 'Moyenne',
    statModeMinMax: 'Plage min/max',
    editorKwp: 'Puissance installée (kWc)',
    editorKwpHint: 'Facultatif. Trace une ligne de référence avec sa propre échelle à droite',
    editorPowerEntity: 'Entité puissance (kW)',
    editorPowerEntityHint: 'Facultatif. Capteur de puissance instantanée, affiche la pointe mensuelle sous forme de repère sur chaque barre',
    editorTemperatureEntity: 'Entité température extérieure',
    editorTemperatureEntityHint: 'Facultatif. Affiche une courbe de la température extérieure',
    editorTempMode: 'Affichage de la température',
    editorTempModeHint: 'Le mode quotidien se simplifie automatiquement en plage min/max, puis en simple moyenne, sur les cartes étroites',
    tempModeDaily: 'Quotidien',
    tempModeMinMax: 'Plage min/max mensuelle',
    tempModeMean: 'Moyenne mensuelle',
    editorDistanceEntity: 'Entité kilométrage',
    editorDistanceEntityHint: 'Facultatif. Compteur kilométrique ou capteur de trajet, affiche une courbe des km parcourus par mois',
    editorGridEntity: 'Entité réseau (puissance W/kW ou énergie kWh)',
    editorGridEntityHint: 'Requis. Soutirage réseau ; la puissance est intégrée en kWh par heure. Efficacité = part de la charge sans réseau, calculée heure par heure.',
    editorFeedinEntity: 'Entité injection réseau (kWh)',
    editorFeedinEntityHint: 'Requis. Énergie PV injectée sur le réseau. Autoconsommation = (PV − injection) ÷ PV × 100',
    editorHeatEntity: 'Entité énergie thermique produite (kWh)',
    editorHeatEntityHint: 'Requis. Énergie thermique produite. COP = chaleur ÷ électricité',
    editorCopSource: 'Source du COP',
    copSourceCalc: 'Calculer à partir de la chaleur et de l\'électricité',
    copSourceEntity: 'Entité COP de la pompe à chaleur',
    editorCopEntity: 'Entité COP',
    editorCopEntityHint: 'Requis. Un capteur qui fournit lui-même le COP, par exemple celui de la pompe à chaleur.',
    editorCopElecHint: 'Facultatif. Pondère chaque heure du COP par l\'électricité consommée, pour que l\'arrêt ne fausse pas la moyenne. Sans compteur, c\'est la simple moyenne dans le temps.',
    sectionColors: 'Couleurs',
    colorCurrentYear: 'Année en cours',
    colorCurrentYearHint: 'Par défaut pour « {preset} » : {color}',
    colorPreviousYears: 'Année(s) précédente(s)',
    colorPreviousYearsHint: 'Par défaut : {color}',
    colorTextValues: 'Texte / valeurs',
    colorTextValuesHint: 'Par défaut : suit le thème du tableau de bord',
    colorDimLabel: 'Couleur atténuée',
    colorDimHint: 'Surface sous la ligne de l\'année en cours. Par défaut : couleur principale en dégradé',
    editorAppearance: 'Apparence',
    editorAppearanceHint: 'Automatique suit le thème du tableau de bord ; clair/sombre impose des couleurs fixes pour cette carte uniquement',
    appearanceAuto: 'Automatique (thème du tableau de bord)',
    appearanceLight: 'Forcer le clair',
    appearanceDark: 'Forcer le sombre',
    resetLabel: 'Réinitialiser',
    autoLabel: 'Automatique',
    loading: 'Chargement des données…',
    notConfigured: 'Sélectionnez une entité dans l\'éditeur de carte pour commencer.',
    blStart: 'Début',
    blEnd: 'Fin',
    blRead: 'relevé',
    blManual: 'manuel',
    blForecast: 'prévision',
    blPending: 'en attente',
    blConsumedSoFar: 'Consommation à ce jour',
    blConsumed: 'Consommation',
    blProjected: 'Projection',
    blRemaining: 'Reste',
    blCostExpected: 'Coût prévu',
    blFcPrev: 'Prévision : jours restants comme sur la même période de l\'année précédente',
    blFcRecent: 'Prévision : jours restants à la moyenne des 30 derniers jours',
    blFcLinear: 'Prévision : extrapolation linéaire (pas encore de données de l\'année précédente)',
    blFeedinSoFar: 'Injection à ce jour',
    blFeedin: 'Injection',
    blRevenueExpected: 'Recette prévue',
    blRevenue: 'Recette',
    blRevenueTip: '{kwh} kWh × {price} ct/kWh',
    editorBlFeedinPrice: 'Tarif de rachat (facultatif)',
    editorBlFeedinPriceHint: 'Tarif par kWh en centimes. La carte affiche alors la recette d\'injection prévue de l\'année contractuelle (injection prévue × tarif).',
    blCost: 'Coût',
    blCostTip: '{kwh} kWh × {price} ct/kWh + {fee} abonnement',
    editorBlPrice: 'Prix de l\'énergie (facultatif)',
    editorBlPriceHint: 'Prix par kWh en centimes. Avec l\'abonnement annuel, la carte affiche le coût prévu de l\'année contractuelle (consommation prévue × prix + abonnement).',
    editorBlBaseFeeHint: 'Saisir par an ou par mois ; le mensuel est multiplié par 12.',
    blDays: 'jours',
    blPerDay: 'Ø par jour',
    blLength: 'Période',
    blProgress: '{pct} % de l\'année contractuelle',
    blPeriod: 'Année contractuelle {from} – {to}',
    blCurrent: 'Index actuel {time} · {value}',
    blDone: 'Période terminée · la suivante court depuis le {date}',
    blNotStarted: 'Le contrat commence le {date}',
    blNoStart: 'Indiquez le début du contrat (date de relevé) dans l\'éditeur de carte.',
    blNoStartData: 'Aucune statistique pour la date de début. Indiquez l\'index de début dans l\'éditeur de carte.',
    blApproxHint: 'La valeur de début est le premier index enregistré après la date de début.',
    editorContractStart: 'Début du contrat (date de relevé)',
    editorContractStartHint: 'Jour du relevé du compteur au début du contrat. Chaque année, la carte passe seule à l\'année contractuelle suivante ; une période se termine la veille de l\'anniversaire et son index de fin est repris automatiquement.',
    editorStartReading: 'Index de début (facultatif)',
    editorStartReadingHint: 'Seulement si Home Assistant n\'a pas de statistiques pour la date de début, par exemple la valeur de votre relevé. Vaut uniquement pour la première année contractuelle.',
    editorLiveEntity: 'Compteur temps réel (facultatif)',
    editorLiveEntityHint: 'Fournit l\'index actuel quand le compteur principal transmet rarement (par exemple un compteur communicant relevé deux fois par jour). Il doit afficher le même index, par exemple une tête de lecture IR sur le même compteur.',
    editorShowDoneDays: 'Garder la période terminée',
    editorShowDoneDaysHint: 'Jours après la fin du contrat pendant lesquels la carte affiche encore la période terminée avec son index de fin. 0 = basculer aussitôt.',
    unitDays: 'jours',
    editorBlColor: 'Couleur d\'accent',
    editorBlColorHint: 'Pastilles, consommation et barre de progression. Par défaut : {color}',
    notConfiguredRatio: 'Sélectionnez également « {field} » dans l\'éditeur de carte pour commencer.',
    error: 'Erreur : {msg}',
    unknownError: 'Erreur inconnue',
    chSum: 'Total {y}',
    chAvg: 'Ø {y}',
    chLive: 'en cours',
    chPrev: 'année préc.',
    chVsPeriod: 'vs. l\'an dernier',
    chVsPeriodTip: 'Comparé à la même période de l\'année précédente',
    chVsYear: 'vs. {y}',
    chFullYear: 'année complète',
    chCompare: '{y} · comparé à {p}',
    chYear: 'Année {y}',
    chOfPrev: '{pct} % de {y}',
    chPts: 'pts',
    chRange: 'Min {min} · Max {max}',
    unitKwp: 'kWc',
  },
  ja: {
    editorCardType: 'カードの種類',
    editorVersion: 'バージョン {version}',
    rmTotalLabel: '{year}年の総使用量',
    rmRoomsSumLabel: '{year}年の部屋合計',
    rmGridLabel: '系統からの購入電力',
    rmPvUsedLabel: '太陽光の自家消費',
    rmOtherLabel: 'その他',
    rmWsError: 'WebSocketエラー：{msg}',
    rmEditorTotalEntity: '全体の電力量エンティティ（任意）',
    rmEditorTotalHint: '系統購入電力のメーター（例：OBIS 1.8.0）。空欄の場合は部屋のみを表示します（部屋合計に対する割合、「その他」なし）。',
    rmEditorPvEntity: '太陽光発電量エンティティ（任意、kWh）',
    rmEditorFeedinEntity: '系統への売電エンティティ（任意、kWh）',
    rmEditorPvHint: '両方を設定すると、実使用量 = 購入電力 +（太陽光発電量 − 売電）となり、「その他」と割合に自家消費分が反映されます。',
    rmRoomsSectionLabel: '部屋（{count}/10）',
    rmRoomsHint: '最大10部屋。それぞれ自由な名前と専用の電力量エンティティを設定できます。',
    rmRoomHeaderLabel: '部屋 {n}',
    rmRemoveLabel: '削除',
    rmNameLabel: '名前',
    rmNamePlaceholder: '例：リビング',
    rmEntityLabel: '部屋の電力量計（kWh）',
    rmPowerEntityLabel: '現在の消費電力エンティティ（任意）',
    rmAddRoomLabel: '＋ 部屋を追加',
    rmAutoLabel: '部屋を自動的に検出',
    rmAutoHint: 'デバイスクラスが「energy」で実際の積算計であるセンサーを、Home Assistant で割り当てられたエリアごとにまとめ、下のリストを置き換えます。エリアが未設定の計器は対象外で、その使用量は「その他」の行に含まれます。',
    rmAutoIncludeLabel: '次を含むエンティティのみ',
    rmAutoIncludeHint: 'エンティティIDまたは名前に対する任意のフィルターです。空欄ですべてが対象になります。',
    rmAutoExcludeLabel: '除外',
    rmAutoExcludeHint: 'エンティティIDまたは文字列をカンマ区切りで指定します。上の全体・太陽光・売電のエンティティ、同じ計器の日次・月次・年次の派生、および売電・発電・単相の計器は、二重に数えないよう常に除外されます。',
    rmAutoFound: '{count} 件のエンティティが見つかりました',
    rmAutoNone: '該当するエンティティが見つかりません。',
    rmAutoListHidden: '自動検出が有効な間、手動のリストは使われません。',
    rmAutoMeters: '計器 {count} 台',
    rmAutoNoAreas: 'エリアを読み取れなかったため、各計器がそれぞれ1行になります。',
    rmColumnsLabel: '列数',
    rmColumnsHint: '部屋を横に並べます。幅の狭いカードでは自動的に列数が減ります。',
    rmColumns1: '1列',
    rmColumns2: '2列',
    rmColumns3: '3列',
    ovNoStatsYet: '統計データがまだありません。',
    ovWsError: 'WebSocketエラー：{msg}',
    ovLoadingData: 'データを読み込み中',
    ovCostLabel: '{year}年のこれまでの電気代',
    ovConsumptionLabel: '{year}年の使用量',
    ofRevenueLabel: '{year}年のこれまでの売電収入',
    ofFeedinLabel: '{year}年の売電量',
    ofPartialYearNote: '1月1日からのセンサーデータがないため、設置以降の売電量です。',
    editorFeedinMeter: '売電量計（kWh、必須）',
    editorFeedinPrice: 'kWhあたりの売電単価（EUR、必須）',
    editorFeedinPriceHint: '例：8.2 ct/kWh なら 0.082（kWhあたりのユーロ）。',
    ovPartialYearNote: '1月1日からのセンサーデータがないため、設置以降の使用量です。',
    ovPreviousYearLabel: '前年 {year}（通年）',
    peakLabel: 'ピーク',
    ovVsPrevPeriod: '前年同期比',
    ovLegendPayment: '月額 {amount}',
    ofLegendMonthly: '月々の入金額 {amount}',
    ovPaymentHead: '月額 {amount}',
    ovPaymentYear: '年額 {amount}',
    ovBillingFrom: '請求年度 {month}から',
    ovPaidOne: '支払済み（1か月）',
    ovPaidMany: '支払済み（{n}か月）',
    ovAccrued: '累計',
    ovBalanceDue: '不足額（現時点）',
    ovBalanceCredit: '過払い額（現時点）',
    editorMonthlyPayment: '電力会社への月額支払い（任意）',
    editorMonthlyPaymentHint: '毎月電力会社に支払っている金額です。カードが年額を計算し、支払済みと累計を比較します。',
    phMonthlyPayment: '例：175',
    editorBillingStart: '請求年度の開始月',
    editorBillingStartHint: 'この月から支払回数を数えます。月額支払いの比較にのみ使われます。',
    editorPrevPrice: '前年の1kWhあたりの単価（任意）',
    editorPrevPriceHint: '前年との費用比較に使います。空欄の場合は現在の単価です。',
    editorPrevBaseFeeYearly: '前年の基本料金（年額）',
    editorPrevBaseFeeMonthly: '前年の基本料金（月額、代替）',
    editorPrevFeedinPrice: '前年の1kWhあたりの売電単価（任意）',
    editorPrevFeedinPriceHint: '前年との売電収入の比較に使います。空欄の場合は現在の単価です。',
    editorEnergyEntity: '電力量計（kWh、必須）',
    editorPrice: 'kWhあたりの単価（EUR、必須）',
    editorPriceHint: '例：32 ct/kWh なら 0.32（kWhあたりのユーロ）。',
    editorBaseFeeYearly: '基本料金（年額）',
    phBaseFeeYearly: '例：150',
    phBaseFeeMonthly: '例：12.50',
    editorBaseFeeMonthly: '基本料金（月額、いずれか一方）',
    editorBaseFeeMode: '基本料金の計算方法',
    ovModeAccrued: '日割り計算',
    ovModeFull: '年額をそのまま',
    editorCurrency: '通貨',
    editorPreviousYear: '前年値の手動入力（kWh）',
    editorPreviousYearHint: '通常は統計から自動計算します（前年1月1日から12月31日）。空欄で自動。手動で入力すると同時期との比較は無効になります。',
    editorEntity: 'エンティティ',
    editorEntityHint: '任意。「{preset}」の既定値：{entity}',
    editorEntityRequiredHint: '必須。既定のエンティティはありません。ご自身の設備のものを選択してください',
    editorTitle: 'タイトル',
    editorTitleHint: '任意。既定値：{title}',
    editorTitleFontSize: 'タイトルの文字サイズ',
    editorTitleFontSizeHint: '既定値：14px',
    editorLabelFontSize: 'ラベルの文字サイズ',
    editorLabelFontSizeHint: '月・軸・数値のラベル。既定値は自動',
    editorYearsBack: 'さかのぼる年数',
    editorYearsBackHint: '本年に加えて表示する過去の年数',
    yearsBack0: '本年のみ（比較なし）',
    yearsBack1: '1年前まで（計2年）',
    yearsBack2: '2年前まで（計3年）',
    yearsBack3: '3年前まで（計4年）',
    editorShowValues: 'グラフに数値を表示',
    editorShowValuesHint: '今月のラベルと、ほかの月の小さな数値',
    editorShowLegend: 'グラフ内に凡例',
    editorShowLegendHint: 'グラフ内の小さな年マーカー。既定はオフで、上の集計行にすでに表示されています',
    editorYMax: '軸の最大値',
    editorYMaxHint: 'Y軸の上限を固定します。空欄で自動',
    editorYHeadroom: '上の余白',
    editorYHeadroomHint: '最も高いバーの上に確保する余白（自動モード）。既定値：20%',
    editorStatMode: '表示方法',
    editorStatModeHint: '各月をどのようにまとめるか',
    statModeMean: '平均',
    statModeMinMax: '最小／最大の範囲',
    editorKwp: '設置容量（kWp）',
    editorKwpHint: '任意。右側に専用の目盛り付きの基準線を描きます',
    editorPowerEntity: '電力エンティティ（kW）',
    editorPowerEntityHint: '任意。瞬時電力センサー。月間ピークを各バーの目印として表示します',
    editorTemperatureEntity: '外気温エンティティ',
    editorTemperatureEntityHint: '任意。外気温の折れ線を表示します',
    editorTempMode: '気温の表示',
    editorTempModeHint: '「日ごと」は幅の狭いカードでは自動的に最小／最大、さらに単純平均へ簡略化されます',
    tempModeDaily: '日ごと',
    tempModeMinMax: '月間の最小／最大',
    tempModeMean: '月間平均',
    editorDistanceEntity: '走行距離エンティティ',
    editorDistanceEntityHint: '任意。オドメーターまたは走行距離センサー。月ごとの走行距離を折れ線で表示します',
    editorGridEntity: '系統エンティティ（電力 W/kW または電力量 kWh）',
    editorGridEntityHint: '必須。系統からの購入電力。電力は1時間ごとに kWh に積算されます。効率 = 充電のうち系統によらない割合を1時間ごとに計算したもの。',
    editorFeedinEntity: '系統への売電エンティティ（kWh）',
    editorFeedinEntityHint: '必須。系統に売電した太陽光の電力量。自家消費率 =（太陽光 − 売電）÷ 太陽光 × 100',
    editorHeatEntity: '発生熱量エンティティ（kWh）',
    editorHeatEntityHint: '必須。発生した熱エネルギー。COP = 熱量 ÷ 電力量',
    editorCopSource: 'COPの取得方法',
    copSourceCalc: '熱量と電力量から計算',
    copSourceEntity: 'ヒートポンプのCOPエンティティ',
    editorCopEntity: 'COPエンティティ',
    editorCopEntityHint: '必須。COPそのものを出力するセンサー（たとえばヒートポンプのもの）。',
    editorCopElecHint: '任意。COPを1時間ごとに消費電力量で重み付けし、停止中の時間が平均をゆがめないようにします。指定しない場合は単純な時間平均です。',
    sectionColors: '色',
    colorCurrentYear: '本年',
    colorCurrentYearHint: '「{preset}」の既定値：{color}',
    colorPreviousYears: '前年以前',
    colorPreviousYearsHint: '既定値：{color}',
    colorTextValues: '文字／数値',
    colorTextValuesHint: '既定ではダッシュボードのテーマに従います',
    colorDimLabel: '控えめな色',
    colorDimHint: '本年の線の下の面。既定ではメインカラーのグラデーション',
    editorAppearance: '外観',
    editorAppearanceHint: '「自動」はダッシュボードのテーマに従います。ライト／ダークはこのカードだけ色を固定します',
    appearanceAuto: '自動（ダッシュボードのテーマ）',
    appearanceLight: 'ライトに固定',
    appearanceDark: 'ダークに固定',
    resetLabel: 'リセット',
    autoLabel: '自動',
    loading: 'データを読み込み中…',
    notConfigured: 'カードエディターでエンティティを選択してください。',
    blStart: '開始',
    blEnd: '終了',
    blRead: '検針済み',
    blManual: '手入力',
    blForecast: '予測',
    blPending: '未確定',
    blConsumedSoFar: 'これまでの使用量',
    blConsumed: '使用量',
    blProjected: '見込み',
    blCostExpected: '見込み料金',
    blFcPrev: '予測：残りの日数を前年同期間の実績で計算',
    blFcRecent: '予測：残りの日数を直近30日の平均で計算',
    blFcLinear: '予測：直線的に計算（前年のデータなし）',
    blFeedinSoFar: 'これまでの売電量',
    blFeedin: '売電量',
    blRevenueExpected: '見込み売電収入',
    blRevenue: '売電収入',
    blRevenueTip: '{kwh} kWh × {price} ct/kWh',
    editorBlFeedinPrice: '売電単価（任意）',
    editorBlFeedinPriceHint: '1 kWh あたりの単価（セント）。契約年の見込み売電収入（予測売電量 × 単価）を表示します。',
    blCost: '料金',
    blCostTip: '{kwh} kWh × {price} ct/kWh + 基本料金 {fee}',
    editorBlPrice: '電力量料金（任意）',
    editorBlPriceHint: '1 kWh あたりの単価（セント）。年間の基本料金と合わせて、契約年の見込み料金（予測使用量 × 単価 + 基本料金）を表示します。',
    editorBlBaseFeeHint: '年額または月額で入力。月額は12倍します。',
    blRemaining: '残り',
    blDays: '日',
    blPerDay: '1日平均',
    blLength: '期間',
    blProgress: '契約年の{pct} %',
    blPeriod: '契約年 {from}～{to}',
    blCurrent: '現在の指示数 {time}・{value}',
    blDone: '期間終了・{date}から次の期間',
    blNotStarted: '契約開始日 {date}',
    blNoStart: 'カードエディターで契約開始日（検針日）を入力してください。',
    blNoStartData: '開始日の統計がありません。カードエディターで開始時の指示数を入力してください。',
    blApproxHint: '開始値は開始日以降に最初に記録された指示数です。',
    editorContractStart: '契約開始日（検針日）',
    editorContractStartHint: '契約開始時に検針した日。カードは毎年自動で次の契約年に切り替わります。期間は記念日の前日に終わり、終了時の指示数は自動で取得します。',
    editorStartReading: '開始時の指示数（任意）',
    editorStartReadingHint: '開始日の統計が Home Assistant にない場合のみ必要です（検針票の値など）。最初の契約年にだけ適用します。',
    editorLiveEntity: 'リアルタイム計器（任意）',
    editorLiveEntityHint: 'メイン計器の更新が少ない場合（1日2回読み出すスマートメーターなど）に現在の指示数として使います。同じ計器の指示数（同じメーターの赤外線読み取りなど）である必要があります。',
    editorShowDoneDays: '終了した期間を表示',
    editorShowDoneDaysHint: '契約終了後、終了した期間と終了時の指示数を表示し続ける日数。0 = すぐに切り替え。',
    unitDays: '日',
    editorBlColor: 'アクセントカラー',
    editorBlColorHint: 'ラベル、使用量、進捗バー。既定：{color}',
    notConfiguredRatio: 'カードエディターで「{field}」も選択してください。',
    error: 'エラー：{msg}',
    unknownError: '不明なエラー',
    chSum: '{y}年 合計',
    chAvg: '{y}年 平均',
    chLive: '進行中',
    chPrev: '前年',
    chVsPeriod: '前年比',
    chVsPeriodTip: '前年の同じ期間との比較',
    chVsYear: '{y}年比',
    chFullYear: '通年',
    chCompare: '{y}年 · {p}年と比較',
    chYear: '{y}年',
    chOfPrev: '{y}年の{pct} %',
    chPts: 'pt',
    chRange: '最小 {min} · 最大 {max}',
    unitKwp: 'kWp',
  },
};

// Preset display names/titles per language — kept separate from PRESETS
// (below) so the preset data itself stays language-independent.
const PRESET_I18N = {
  en: {
    autarkie: { label: 'Self-Sufficiency', title: 'Self-Sufficiency', entityDesc: 'Self-sufficiency sensor (%)' },
    energy:   { label: 'Power Consumption', title: 'Power Consumption', entityDesc: 'Power consumption meter (kWh)' },
    pv:       { label: 'PV Yield', title: 'PV Yield', entityDesc: 'PV yield meter (kWh)' },
    wallbox:  { label: 'Wallbox', title: 'Wallbox', entityDesc: 'Wallbox charging energy meter (kWh)' },
    wallbox_eff: { label: 'Wallbox Charging Efficiency', title: 'Wallbox Charging Efficiency', entityDesc: 'Wallbox charging energy meter (kWh)' },
    eigenverbrauch: { label: 'Self-Consumption', title: 'Self-Consumption', entityDesc: 'PV yield meter (kWh)' },
    cop: { label: 'Heat Pump COP', title: 'Heat Pump COP', entityDesc: 'Heat pump electricity meter (kWh)' },
    wp:       { label: 'Heat Pump', title: 'Heat Pump', entityDesc: 'Heat pump electricity meter (kWh)' },
    klima:    { label: 'Air Conditioning', title: 'Air Conditioning', entityDesc: 'Air conditioning electricity meter (kWh)' },
    akku:     { label: 'Battery State of Charge', title: 'Battery State of Charge', entityDesc: 'Battery charge sensor (%)' },
    einspeisung: { label: 'Grid Feed-in', title: 'Grid Feed-in', entityDesc: 'Grid feed-in meter (kWh)' },
    overview: { label: 'Electricity Overview', title: 'Electricity Overview' },
    overview_feedin: { label: 'Feed-in Overview', title: 'Feed-in Overview' },
    rooms: { label: 'Room Energy', title: 'Room Energy Consumption' },
    billing: { label: 'Billing Period', title: 'Billing Period', entityDesc: 'Electricity meter (reading in kWh)' },
    billing_feedin: { label: 'Billing Period Feed-in', title: 'Billing Period Feed-in', entityDesc: 'Feed-in meter (reading in kWh)' },
  },
  de: {
    autarkie: { label: 'Autarkie', title: 'Autarkie', entityDesc: 'Autarkiegrad-Sensor (%)' },
    energy:   { label: 'Stromverbrauch', title: 'Stromverbrauch', entityDesc: 'Stromverbrauch-Zähler (kWh)' },
    pv:       { label: 'PV Ertrag', title: 'PV Ertrag', entityDesc: 'PV-Ertrag-Zähler (kWh)' },
    wallbox:  { label: 'Wallbox', title: 'Wallbox', entityDesc: 'Wallbox-Ladeenergie-Zähler (kWh)' },
    wallbox_eff: { label: 'Wallbox Ladeeffizienz', title: 'Wallbox Ladeeffizienz', entityDesc: 'Wallbox-Ladeenergie-Zähler (kWh)' },
    eigenverbrauch: { label: 'Eigenverbrauchsquote', title: 'Eigenverbrauchsquote', entityDesc: 'PV-Ertrag-Zähler (kWh)' },
    cop: { label: 'Wärmepumpe COP', title: 'Wärmepumpe COP', entityDesc: 'Stromzähler Wärmepumpe (kWh)' },
    wp:       { label: 'Wärmepumpe', title: 'Wärmepumpe', entityDesc: 'Stromzähler Wärmepumpe (kWh)' },
    klima:    { label: 'Klimaanlage', title: 'Klimaanlage', entityDesc: 'Stromzähler Klimaanlage (kWh)' },
    akku:     { label: 'Akku-Ladezustand', title: 'Akku-Ladezustand', entityDesc: 'Akku-Ladezustand-Sensor (%)' },
    einspeisung: { label: 'Netzeinspeisung', title: 'PV Netz-Einspeisung', entityDesc: 'Netzeinspeisung-Zähler (kWh)' },
    overview: { label: 'Stromübersicht', title: 'Stromübersicht' },
    overview_feedin: { label: 'Einspeiseübersicht', title: 'Einspeiseübersicht' },
    rooms: { label: 'Raum-Energie', title: 'Stromverbrauch Räume' },
    billing: { label: 'Abrechnungszeitraum', title: 'Abrechnungszeitraum', entityDesc: 'Stromzähler (Zählerstand in kWh)' },
    billing_feedin: { label: 'Abrechnungszeitraum Einspeisung', title: 'Abrechnungszeitraum Einspeisung', entityDesc: 'Einspeisezähler (Zählerstand in kWh)' },
  },
  fr: {
    autarkie: { label: 'Autonomie', title: 'Autonomie', entityDesc: 'Capteur de taux d\'autonomie (%)' },
    energy:   { label: 'Consommation électrique', title: 'Consommation électrique', entityDesc: 'Compteur de consommation (kWh)' },
    pv:       { label: 'Production PV', title: 'Production PV', entityDesc: 'Compteur de production PV (kWh)' },
    wallbox:  { label: 'Borne de recharge', title: 'Borne de recharge', entityDesc: 'Compteur d\'énergie de la borne (kWh)' },
    wallbox_eff: { label: 'Efficacité de charge', title: 'Efficacité de charge', entityDesc: 'Compteur d\'énergie de la borne (kWh)' },
    eigenverbrauch: { label: 'Autoconsommation', title: 'Autoconsommation', entityDesc: 'Compteur de production PV (kWh)' },
    cop: { label: 'COP pompe à chaleur', title: 'COP pompe à chaleur', entityDesc: 'Compteur électrique de la pompe à chaleur (kWh)' },
    wp:       { label: 'Pompe à chaleur', title: 'Pompe à chaleur', entityDesc: 'Compteur électrique de la pompe à chaleur (kWh)' },
    klima:    { label: 'Climatisation', title: 'Climatisation', entityDesc: 'Compteur électrique de la climatisation (kWh)' },
    akku:     { label: 'État de charge batterie', title: 'État de charge batterie', entityDesc: 'Capteur d\'état de charge (%)' },
    einspeisung: { label: 'Injection réseau', title: 'Injection réseau PV', entityDesc: 'Compteur d\'injection réseau (kWh)' },
    overview: { label: 'Aperçu électricité', title: 'Aperçu électricité' },
    overview_feedin: { label: 'Aperçu injection', title: 'Aperçu injection' },
    rooms: { label: 'Énergie par pièce', title: 'Consommation par pièce' },
    billing: { label: 'Période de facturation', title: 'Période de facturation', entityDesc: 'Compteur électrique (index en kWh)' },
    billing_feedin: { label: 'Période de facturation injection', title: 'Période de facturation injection', entityDesc: 'Compteur d\'injection (index en kWh)' },
  },
  ja: {
    autarkie: { label: '自給率', title: '自給率', entityDesc: '自給率センサー（%）' },
    energy:   { label: '電力使用量', title: '電力使用量', entityDesc: '電力量計（kWh）' },
    pv:       { label: '太陽光発電量', title: '太陽光発電量', entityDesc: '太陽光発電量計（kWh）' },
    wallbox:  { label: 'EV充電器', title: 'EV充電器', entityDesc: 'EV充電の電力量計（kWh）' },
    wallbox_eff: { label: 'EV充電の効率', title: 'EV充電の効率', entityDesc: 'EV充電の電力量計（kWh）' },
    eigenverbrauch: { label: '自家消費率', title: '自家消費率', entityDesc: '太陽光発電量計（kWh）' },
    cop: { label: 'ヒートポンプCOP', title: 'ヒートポンプCOP', entityDesc: 'ヒートポンプの電力量計（kWh）' },
    wp:       { label: 'ヒートポンプ', title: 'ヒートポンプ', entityDesc: 'ヒートポンプの電力量計（kWh）' },
    klima:    { label: 'エアコン', title: 'エアコン', entityDesc: 'エアコンの電力量計（kWh）' },
    akku:     { label: '蓄電池の充電状態', title: '蓄電池の充電状態', entityDesc: '充電状態センサー（%）' },
    einspeisung: { label: '系統への売電', title: '太陽光の売電', entityDesc: '売電量計（kWh）' },
    overview: { label: '電力概要', title: '電力概要' },
    overview_feedin: { label: '売電の概要', title: '売電の概要' },
    rooms: { label: '部屋別エネルギー', title: '部屋別の電力使用量' },
    billing: { label: '検針期間', title: '検針期間', entityDesc: '電力量計（指示数 kWh）' },
    billing_feedin: { label: '検針期間（売電）', title: '検針期間（売電）', entityDesc: '売電量計（指示数 kWh）' },
  },
};

const MONTHS_ABBR = {
  en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
  de: ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'],
  fr: ['Janv','Févr','Mars','Avr','Mai','Juin','Juil','Août','Sept','Oct','Nov','Déc'],
  ja: ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'],
};
// Schmalste Stufe. Japanisch hat keine sinnvollen Anfangsbuchstaben,
// dort steht die Monatszahl.
const MONTHS_INITIAL = {
  en: ['J','F','M','A','M','J','J','A','S','O','N','D'],
  de: ['J','F','M','A','M','J','J','A','S','O','N','D'],
  fr: ['J','F','M','A','M','J','J','A','S','O','N','D'],
  ja: ['1','2','3','4','5','6','7','8','9','10','11','12'],
};

// Unterstuetzte Oberflaechensprachen. Jede andere Spracheinstellung von
// Home Assistant faellt auf Englisch zurueck.
const LANGS = ['en', 'de', 'fr', 'ja'];

function lutarymLang(hass) {
  const raw = (hass && hass.language) || (typeof navigator !== 'undefined' ? navigator.language : 'en') || 'en';
  // Regionsanhaenge abschneiden: 'de-CH', 'fr_BE', 'ja-JP' zaehlen mit.
  const code = String(raw).toLowerCase().split(/[-_]/)[0];
  return LANGS.includes(code) ? code : 'en';
}

function t(hass, key, vars) {
  const dict = I18N[lutarymLang(hass)] || I18N.en;
  let str = dict[key] ?? I18N.en[key] ?? key;
  // split/join statt replace: replace mit String-Muster ersetzt nur das
  // erste Vorkommen, und im Japanischen steht {year} teils mehrfach.
  if (vars) Object.keys(vars).forEach(k => { str = str.split(`{${k}}`).join(vars[k]); });
  return str;
}

// ── Farb- und Textsicherheit ──────────────────────────────────────────
// Konfigurationswerte landen direkt in <style>-Bloecken und SVG-Attributen.
// Ohne Pruefung zerlegt ein Wert wie 'red; } body { display:none' das
// Stylesheet der Karte, und ein Titel mit "<" oder "&" das Markup.

// Bringt einen Farbwert auf eine Form, an die sich ein Alpha-Suffix haengen
// laesst: #rgb / #rgba werden auf #rrggbb / #rrggbbaa verdoppelt. Alles
// andere (benannte Farben, rgb(), var()) gibt null zurueck.
function lutarymNormHex(c) {
  if (typeof c !== 'string') return null;
  const s = c.trim();
  let m = /^#([0-9a-f]{3,4})$/i.exec(s);
  if (m) return '#' + m[1].split('').map(ch => ch + ch).join('');
  if (/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s;
  return null;
}

// Haengt ein Alpha-Suffix an. Bei Farben ohne Hex-Form (z. B. "red") bleibt
// der Wert unveraendert - "red55" waere ungueltig und der Balken unsichtbar.
function lutarymWithAlpha(color, alphaHex) {
  if (!alphaHex) return color;
  const h = lutarymNormHex(color);
  if (!h) return color;
  return h.length === 9 ? h : h + alphaHex;
}

// Laesst nur Formen durch, die in CSS und SVG gefahrlos einsetzbar sind.
// Schrift auf einer Akzentflaeche: dunkel auf hellen Farben (Gelb,
// Limette), sonst weiss.
function lutarymOnColor(c) {
  const h = lutarymNormHex(c);
  if (!h) return '#fff';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 0.68 ? '#1c1c1c' : '#fff';
}

function lutarymSafeColor(c, fallback) {
  if (typeof c !== 'string') return fallback;
  const s = c.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
  if (/^[a-z]+$/i.test(s)) return s;                       // benannte Farbe
  if (/^rgba?\([0-9.,%\s/]+\)$/i.test(s)) return s;
  if (/^hsla?\([0-9.,%\sdegra/]+\)$/i.test(s)) return s;
  if (/^var\(--[a-z0-9_-]+\s*(,\s*[^;{}()]*)?\)$/i.test(s)) return s;
  return fallback;
}

// Escaping fuer Text, der per Template-String ins Markup geschrieben wird.
function lutarymEsc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Zahl aus der Konfiguration. Nimmt auch "0,32" an: wer YAML von Hand
// schreibt, tippt in Deutschland gern das Komma, und Number("0,32") waere
// NaN - beim Strompreis hiesse das stillschweigend 0 EUR.
function lutarymNum(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const n = Number(String(v).trim().replace(/\s+/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

// ── Zahlenformat ──────────────────────────────────────────────────────
// Wie Home Assistant selbst: hass.locale.number_format bestimmt Tausender-
// und Dezimaltrennzeichen. Die Zuordnung entspricht numberFormatToLocale im
// HA-Frontend (src/common/number/format_number.ts).
const lutarymNfCache = new Map();
function lutarymNumLocale(hass) {
  const loc = hass && hass.locale;
  switch (loc && loc.number_format) {
    case 'comma_decimal': return ['en-US', 'en'];
    case 'decimal_comma': return ['de', 'es', 'it'];
    case 'space_comma':   return ['fr', 'sv', 'cs'];
    case 'quote_decimal': return ['de-CH'];
    case 'system':        return undefined;
    case 'none':          return null;
    default:              return (loc && loc.language) || (hass && hass.language) || undefined;
  }
}
function lutarymFmt(hass, v, minD = 0, maxD = minD) {
  const n = Number(v);
  if (v == null || !Number.isFinite(n)) return '–';
  const locale = lutarymNumLocale(hass);
  if (locale === null) {
    // number_format "none": ohne Gruppierung, Punkt als Dezimalzeichen
    let s = n.toFixed(maxD);
    if (maxD > minD && s.includes('.')) {
      s = s.replace(/0+$/, '');
      const dec = s.split('.')[1] || '';
      if (dec.length < minD) s += '0'.repeat(minD - dec.length);
      if (s.endsWith('.')) s = s.slice(0, -1);
    }
    return s;
  }
  const key = JSON.stringify([locale, minD, maxD]);
  let f = lutarymNfCache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, { minimumFractionDigits: minD, maximumFractionDigits: maxD });
    } catch (e) {
      f = new Intl.NumberFormat(undefined, { minimumFractionDigits: minD, maximumFractionDigits: maxD });
    }
    lutarymNfCache.set(key, f);
  }
  return f.format(n);
}

// ── Zeitzone ──────────────────────────────────────────────────────────
// Home Assistant fasst Tage und Monate in SEINER Zeitzone zusammen
// (hass.config.time_zone), nicht in der des Browsers: ein Monatseintrag
// beginnt um Mitternacht Serverzeit am Ersten (recorder/statistics.py,
// reduce_month_ts_factory). Wertet die Karte das in Browserzeit aus und
// liegt der Browser westlich des Servers, faellt der 1. Februar 00:00
// Serverzeit noch auf den 31. Januar - jeder Monat rutscht um einen nach
// vorn, der Januar faellt aus dem Jahr. Deshalb rechnet die Karte alle
// Grenzen in der Serverzeitzone.
function lutarymServerTz(hass) {
  const tz = hass && hass.config && hass.config.time_zone;
  return (typeof tz === 'string' && tz) ? tz : null;
}

// Wanduhrzeit eines Zeitpunkts in tz. Ohne (gueltige) Zeitzone gilt die
// des Browsers, wie bisher.
const lutarymDtfCache = new Map();
function lutarymWall(ms, tz) {
  let f = null;
  if (tz) {
    f = lutarymDtfCache.get(tz);
    if (f === undefined) {
      try {
        f = new Intl.DateTimeFormat('en-US', {
          timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric',
          day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
        });
      } catch (e) {
        f = null;
      }
      lutarymDtfCache.set(tz, f);
    }
  }
  if (!f) {
    const d = new Date(ms);
    return { y: d.getFullYear(), mo: d.getMonth(), d: d.getDate(),
             h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds() };
  }
  const p = {};
  for (const part of f.formatToParts(new Date(ms))) p[part.type] = part.value;
  // % 24: manche Engines liefern Mitternacht als "24"
  return { y: +p.year, mo: +p.month - 1, d: +p.day, h: (+p.hour) % 24, mi: +p.minute, s: +p.second };
}

// Zeitpunkt (ms) einer Wanduhrzeit in tz, etwa 1. Januar 00:00 in
// Europe/Berlin. Ueberlaeufe sind erlaubt (Monat 12 = Januar des
// Folgejahres). Mehrfach nachgefuehrt, damit Tage mit Zeitumstellung
// stimmen.
function lutarymTzOk(tz) {
  if (!tz) return false;
  if (!lutarymDtfCache.has(tz)) lutarymWall(0, tz);   // legt den Formatierer an
  return !!lutarymDtfCache.get(tz);
}
function lutarymAt(tz, y, mo, d = 1, h = 0) {
  if (!lutarymTzOk(tz)) return new Date(y, mo, d, h).getTime();
  const want = Date.UTC(y, mo, d, h);
  let t = want;
  for (let i = 0; i < 4; i++) {
    const w = lutarymWall(t, tz);
    const diff = Date.UTC(w.y, w.mo, w.d, w.h, w.mi, w.s) - want;
    if (!diff) break;
    t -= diff;
  }
  return t;
}

// Die dreizehn Monatsgrenzen eines Jahres in Serverzeit:
// [1. Jan, 1. Feb, ..., 1. Jan Folgejahr]. Gepuffert, weil sie bei jedem
// Rendern gebraucht werden.
const lutarymBoundsCache = new Map();
function lutarymMonthBounds(tz, year) {
  const key = `${tz || ''}|${year}`;
  let b = lutarymBoundsCache.get(key);
  if (!b) {
    b = [];
    for (let m = 0; m <= 12; m++) b.push(lutarymAt(tz, year, m, 1));
    if (lutarymBoundsCache.size > 64) lutarymBoundsCache.clear();
    lutarymBoundsCache.set(key, b);
  }
  return b;
}

// Monat 0-11 eines Zeitpunkts innerhalb der Grenzen, sonst -1.
function lutarymMonthOf(bounds, ms) {
  if (!(ms >= bounds[0] && ms < bounds[12])) return -1;
  let m = 0;
  while (ms >= bounds[m + 1]) m++;
  return m;
}

// Beginn eines Statistikeintrags in ms. Aktuelle Kerne liefern Epoch-
// Millisekunden (websocket_api.py), aeltere eine ISO-Zeichenkette.
function lutarymRowMs(row) {
  const v = row && row.start;
  return typeof v === 'number' ? v : Date.parse(v);
}

// Ladeeffizienz: netzfreie Wallbox-Energie je Monat aus Stundenwerten.
// Grundregel je Stunde: netzfrei_h = max(0, wallbox_h - netzbezug_h).
//
// Manche Netzzaehler melden nur selten neue Werte, etwa ein intelligentes
// Messsystem (iMSys), das zweimal am Tag ausgelesen wird. Dann steht der
// ganze Bezug von zwoelf Stunden in der einen Stunde der Auslesung, alle
// anderen Stunden zeigen 0 - auch die, in denen das Auto aus dem Netz
// geladen hat. Stuendlich gerechnet galt solches Laden als netzfrei, im
// Dezember standen so 94 % statt eines einstelligen Werts.
// In Monaten mit einem solchen Zaehler wird deshalb je Ableseintervall
// gerechnet: die Stunden bis einschliesslich der naechsten Stunde mit
// Bezug bilden ein Intervall, darin gilt
//   netzfrei = max(0, Sigma wallbox - Sigma netzbezug),
// verteilt auf die Stunden nach ihrem Wallbox-Anteil. Feiner geht es mit
// den Daten nicht. Stunden nach der letzten Auslesung sind noch offen:
// ihr Netzbezug ist unbekannt, sie fallen heraus wie Stunden ohne
// Netzwert.
// Erkennung je Monat: an Tagen mit Bezug zeigt ein solcher Zaehler nur in
// sehr wenigen Stunden Bezug (Median <= LUT_GRID_COARSE_HOURS). Ein
// stuendlich messender Zaehler hat Bezug in fast jeder Stunde, ausser
// wenn PV oder Akku decken - und dann aendert die Intervallrechnung am
// Ergebnis wenig.
const LUT_GRID_COARSE_HOURS = 3;
function lutarymCoarseMonths(bounds, tz, gridHours) {
  const perDay = new Map();                 // "m|Tag" -> Stunden mit Bezug
  for (const [ms, g] of gridHours) {
    if (!(g > 0)) continue;
    const m = lutarymMonthOf(bounds, ms);
    if (m < 0) continue;
    const key = m + '|' + lutarymWall(ms, tz).d;
    perDay.set(key, (perDay.get(key) || 0) + 1);
  }
  const lists = Array.from({ length: 12 }, () => []);
  for (const [key, n] of perDay) lists[+key.split('|')[0]].push(n);
  return lists.map(l => {
    if (l.length < 3) return false;
    l.sort((a, c) => a - c);
    return l[Math.floor((l.length - 1) / 2)] <= LUT_GRID_COARSE_HOURS;
  });
}
function lutarymMarginalShare(bounds, tz, wbHours, gridHours) {
  const coarse = lutarymCoarseMonths(bounds, tz, gridHours);
  const free  = new Array(12).fill(0);
  const total = new Array(12).fill(0);
  const hours = [...new Set([...wbHours.keys(), ...gridHours.keys()])].sort((a, c) => a - c);
  let seg = [], segW = 0, segG = 0;
  const close = () => {
    const ratio = segW > 0 ? Math.max(0, segW - segG) / segW : 0;
    for (const [m, wb] of seg) { free[m] += wb * ratio; total[m] += wb; }
    seg = []; segW = 0; segG = 0;
  };
  for (const ms of hours) {
    const m = lutarymMonthOf(bounds, ms);
    if (m < 0) continue;
    const g = gridHours.get(ms);
    if (g === undefined) continue;          // kein Netzwert: unbekannt
    const wb = wbHours.get(ms);
    const w = wb > 0 ? wb : 0;
    const gi = Math.max(0, g);
    if (!coarse[m]) {
      if (seg.length) close();
      if (w > 0) { free[m] += Math.max(0, w - gi); total[m] += w; }
      continue;
    }
    if (w > 0) { seg.push([m, w]); segW += w; }
    segG += gi;
    if (gi > 0) close();                    // Auslesung: Intervall zu Ende
  }
  // offenes Intervall nach der letzten Auslesung bleibt draussen
  return { free, total };
}

// ── Zwischenspeicher ──────────────────────────────────────────────────
// Zwei Stufen, beide nur fuer schnelleres Anzeigen. Gerechnet wird immer
// mit frischen Daten, sobald sie da sind.
//
// 1. Gleiche Statistikabfragen laufen nur einmal. Zeigen zwei Karten
//    dieselbe Entity (etwa PV-Ertrag und Eigenverbrauch), geht nur eine
//    Abfrage an Home Assistant, und ihre Antwort gilt 60 s lang auch fuer
//    jede weitere Karte. Die Antwort wird von niemandem veraendert, sie
//    darf deshalb geteilt werden.
const LUT_WS_TTL = 60 * 1000;
const lutarymWsCache = new Map();          // Abfrage als JSON -> { t, p }
function lutarymCallWS(hass, msg) {
  const key = JSON.stringify(msg);
  const now = Date.now();
  const hit = lutarymWsCache.get(key);
  if (hit && now - hit.t < LUT_WS_TTL) return hit.p;
  const p = Promise.resolve(hass.callWS(msg));
  const entry = { t: now, p };
  lutarymWsCache.set(key, entry);
  // Ein Fehler bleibt nicht liegen: die naechste Karte fragt neu.
  p.catch(() => { if (lutarymWsCache.get(key) === entry) lutarymWsCache.delete(key); });
  if (lutarymWsCache.size > 200) {
    for (const [k, v] of lutarymWsCache) if (now - v.t >= LUT_WS_TTL) lutarymWsCache.delete(k);
  }
  return p;
}

// 2. Die fertig gerechneten Werte jeder Karte. Im Speicher fuer die ganze
//    Sitzung: eine neu erzeugte Karte (Bearbeiten-Modus, Editor-Vorschau,
//    Ansichtswechsel) zeigt sie sofort, ohne neue Abfrage. Zusaetzlich im
//    localStorage des Browsers: nach dem Neuladen der Seite erscheinen die
//    letzten Werte gleich, die frischen werden im Hintergrund geholt.
//    Der Schluessel enthaelt alles, wovon die Werte abhaengen, dazu
//    Zeitzone, Jahr und Kartenversion.
const LUT_STORE_NS = 'lutarym-ecbl:';
const LUT_STORE_PREFIX = `${LUT_STORE_NS}${CARD_VERSION}:`;
const LUT_STORE_MAX_AGE = 7 * 24 * 3600 * 1000;
const LUT_STORE_MAX_ENTRIES = 60;
const lutarymMem = new Map();              // Schluessel -> { t, v, stale }
let lutarymStoreSwept = false;
function lutarymStore() {
  try { return (typeof window !== 'undefined' && window.localStorage) || null; } catch (e) { return null; }
}
function lutarymHash(str) {                // FNV-1a, nur fuer kurze Speicherschluessel
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
// Einmal je Seitenaufruf: Eintraege anderer Kartenversionen und alte
// Eintraege entfernen, die Zahl begrenzen.
function lutarymStoreSweep(st) {
  if (lutarymStoreSwept) return;
  lutarymStoreSwept = true;
  try {
    const mine = [];
    for (let i = st.length - 1; i >= 0; i--) {
      const k = st.key(i);
      if (!k || !k.startsWith(LUT_STORE_NS)) continue;
      if (!k.startsWith(LUT_STORE_PREFIX)) { st.removeItem(k); continue; }
      let t = 0;
      try { t = JSON.parse(st.getItem(k)).t || 0; } catch (e) { t = 0; }
      if (!(Date.now() - t < LUT_STORE_MAX_AGE)) { st.removeItem(k); continue; }
      mine.push([k, t]);
    }
    mine.sort((a, b) => b[1] - a[1]).slice(LUT_STORE_MAX_ENTRIES).forEach(([k]) => st.removeItem(k));
  } catch (e) { /* Speicher nicht nutzbar: dann eben ohne */ }
}
// Liefert { t, v, stale } oder null. stale: aus dem localStorage, also aus
// einem frueheren Seitenaufruf - anzeigen ja, aber frisch nachladen.
function lutarymCacheGet(key) {
  const m = lutarymMem.get(key);
  if (m) return m;
  const st = lutarymStore();
  if (!st) return null;
  lutarymStoreSweep(st);
  try {
    const raw = st.getItem(LUT_STORE_PREFIX + lutarymHash(key));
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || o.k !== key || !(Date.now() - o.t < LUT_STORE_MAX_AGE)) return null;
    const e = { t: o.t, v: o.v, stale: true };
    lutarymMem.set(key, e);
    return e;
  } catch (e) {
    return null;
  }
}
function lutarymCacheSet(key, v) {
  const e = { t: Date.now(), v, stale: false };
  lutarymMem.set(key, e);
  const st = lutarymStore();
  if (!st) return;
  lutarymStoreSweep(st);
  try {
    st.setItem(LUT_STORE_PREFIX + lutarymHash(key), JSON.stringify({ k: key, t: e.t, v }));
  } catch (err) { /* voll oder gesperrt: bleibt nur im Speicher */ }
}

// Leistungseinheiten, die Home Assistant umrechnen kann
// (util/unit_conversion.py, PowerConverter.VALID_UNITS).
const LUT_POWER_UNITS = new Set(['mW', 'W', 'kW', 'MW', 'GW', 'TW', 'BTU/h']);

// ── Automatische Raumerkennung (rooms-Preset) ─────────────────────────
// Jeder Sensor mit device_class 'energy' und einer Zaehler-state_class
// kommt in Frage. Gruppiert wird nach dem Bereich aus der Entity- und
// Geraete-Registry (lutarymLoadAreas). Die Wortlisten dienen nur dazu, aus
// Energie- und Leistungssensor denselben Namensstamm zu gewinnen, damit
// die beiden gepaart werden koennen, und um Zaehler auszusortieren, die
// keinen Verbrauch messen.
const LUT_ENERGY_TAIL = ['energie','energy','verbrauch','consumption','kwh','wh',
                         'total','gesamt','zaehler','zahler','counter','meter'];
const LUT_POWER_TAIL  = ['leistung','power','watt','w','aktuell','current',
                         'momentan','now','istwert'];
// Zeitraum-Varianten desselben Zaehlers (Utility Meter, Statistik-Helfer).
// Sie tragen dieselbe device_class und wuerden denselben Verbrauch ein
// zweites Mal in die Liste bringen.
const LUT_PERIOD_WORDS = ['heute','today','gestern','yesterday','taeglich','daily',
                          'woche','week','weekly','monat','month','monthly',
                          'jahr','year','yearly','quartal','quarter','stunde',
                          'hour','hourly','letzte','last','vorjahr','vormonat',
                          'vorwoche','bisher'];
// Zaehler, die keinen Verbrauch messen, oder nur einen Teil davon:
// Einspeisung, Erzeugung (auch Waermemengen einer Waermepumpe) und
// Einzelphasen. Steht so ein Zaehler im selben Bereich wie der eigentliche
// Verbrauchszaehler, wuerde er dessen Wert verdoppeln oder Erzeugung als
// Verbrauch buchen. Verglichen wird wortweise, nicht als Teilstring:
// "solarium" ist kein "solar".
const LUT_NOT_CONSUMPTION = ['returned','return','export','exported','einspeisung',
                             'eingespeist','rueckspeisung','rückspeisung','feedin',
                             'production','produced','generation','generated',
                             'erzeugung','erzeugt','ertrag','yield','pv','solar',
                             'phase','l1','l2','l3'];

// Zeilenzahl aus der Kartenkonfiguration. grid_options ist die aktuelle
// Form, layout_options die aeltere; 'auto' und alles Unbrauchbare ergibt
// null, dann gilt die Hoehe aus der Kartenbreite.
function lutarymGridRows(config) {
  const raw = config?.grid_options?.rows ?? config?.layout_options?.grid_rows;
  const n = Number(raw);
  return (Number.isFinite(n) && n > 0) ? Math.min(100, Math.round(n)) : null;
}

// Schneidet die bekannten Endungen ab, damit
// sensor.wallbox_strom_energie und sensor.wallbox_strom_leistung
// beide auf den Stamm "wallbox_strom" fallen.
function lutarymStem(entityId, tail) {
  const parts = entityId.slice(entityId.indexOf('.') + 1).split('_');
  while (parts.length > 1 && tail.includes(parts[parts.length - 1])) parts.pop();
  return parts.join('_');
}

// Anzeigename aus dem friendly_name, ohne die Endung des Energiesensors.
function lutarymRoomName(friendly, fallbackId) {
  const words = String(friendly || fallbackId || '').trim().split(/\s+/);
  while (words.length > 1 && LUT_ENERGY_TAIL.includes(words[words.length - 1].toLowerCase())) {
    words.pop();
  }
  return words.join(' ') || fallbackId || '';
}

// Baut entity_id -> {id, name} des zugeordneten Bereichs. Eine Entity
// haengt entweder direkt an einem Bereich oder ueber ihr Geraet.
// Aktuelle Home-Assistant-Versionen haben die Registries schon im
// hass-Objekt (hass.entities, hass.devices, hass.areas, siehe types.ts im
// Frontend); dann braucht es keine einzige Abfrage. Sonst holen die drei
// list-Kommandos sie nach. Die brauchen keine Adminrechte (anders als
// create/update/delete). Das Ergebnis teilen sich alle Karten fuer zehn
// Minuten, die Entity-Registry kann gross sein.
function lutarymAreasFromHass(hass) {
  const ents = hass && hass.entities, devs = hass && hass.devices, areas = hass && hass.areas;
  if (!ents || !devs || !areas || typeof ents !== 'object' || typeof areas !== 'object') return null;
  const map = new Map();
  for (const id in ents) {
    const e = ents[id];
    const aid = e.area_id || (e.device_id ? devs[e.device_id]?.area_id : null);
    if (!aid) continue;
    const nm = areas[aid]?.name;
    if (nm) map.set(id, { id: aid, name: nm });
  }
  return map;
}
let lutarymAreasShared = null;             // { t, p }
async function lutarymLoadAreas(hass) {
  const direct = lutarymAreasFromHass(hass);
  if (direct) return direct;
  const now = Date.now();
  if (lutarymAreasShared && now - lutarymAreasShared.t < 10 * 60 * 1000) return lutarymAreasShared.p;
  const p = (async () => {
    const [areas, devices, entities] = await Promise.all([
      hass.callWS({ type: 'config/area_registry/list' }),
      hass.callWS({ type: 'config/device_registry/list' }),
      hass.callWS({ type: 'config/entity_registry/list' }),
    ]);
    const areaName = new Map((areas || []).map(a => [a.area_id, a.name]));
    const devArea  = new Map((devices || []).map(d => [d.id, d.area_id]));
    const map = new Map();
    for (const e of entities || []) {
      const aid = e.area_id ?? (e.device_id ? devArea.get(e.device_id) : null);
      if (!aid) continue;
      const nm = areaName.get(aid);
      if (nm) map.set(e.entity_id, { id: aid, name: nm });
    }
    return map;
  })();
  const entry = { t: now, p };
  lutarymAreasShared = entry;
  p.catch(() => { if (lutarymAreasShared === entry) lutarymAreasShared = null; });
  return p;
}

// Findet die in Frage kommenden Zaehler und gruppiert sie nach dem
// Bereich, dem sie in Home Assistant zugeordnet sind. areaOf bildet
// entity_id auf {id, name} ab; fehlt die Zuordnung, bleibt der Zaehler
// aussen vor - sein Verbrauch steckt dann in der Zeile "Sonstige", die
// ohnehin die Differenz zum Gesamtzaehler ist.
function lutarymDetectRooms(hass, opts) {
  const states = hass && hass.states;
  if (!states) return [];
  const o = opts || {};
  const areaOf = o.areaOf || null;
  const inc = String(o.include || '').trim().toLowerCase();
  const exTerms = String(o.exclude || '').split(',')
    .map(x => x.trim().toLowerCase()).filter(Boolean);
  const skipPeriods = o.skipPeriods !== false;

  // Leistungssensoren einmal nach Stamm indizieren.
  const powerByStem = new Map();
  for (const id in states) {
    if (id.slice(0, 7) !== 'sensor.') continue;
    const a = states[id].attributes;
    if (!a || a.device_class !== 'power') continue;
    const st = lutarymStem(id, LUT_POWER_TAIL);
    if (!powerByStem.has(st)) powerByStem.set(st, id);
  }

  const found = [];
  for (const id in states) {
    if (id.slice(0, 7) !== 'sensor.') continue;
    const a = states[id].attributes;
    if (!a || a.device_class !== 'energy') continue;
    // Nur echte Zaehler: die Karte rechnet mit der 'change'-Statistik,
    // die es nur fuer total / total_increasing gibt.
    if (a.state_class !== 'total' && a.state_class !== 'total_increasing') continue;
    const objId = id.slice(7);
    const lowId = id.toLowerCase();
    const name  = String(a.friendly_name || objId);
    const lowNm = name.toLowerCase();
    if (exTerms.some(x => lowId.includes(x) || lowNm.includes(x))) continue;
    if (inc && !lowId.includes(inc) && !lowNm.includes(inc)) continue;
    const idWords = objId.toLowerCase().split('_');
    if (skipPeriods && idWords.some(w => LUT_PERIOD_WORDS.includes(w))) continue;
    const nameWords = lowNm.split(/[^a-z0-9äöüß]+/);
    if (idWords.some(w => LUT_NOT_CONSUMPTION.includes(w))
        || nameWords.some(w => LUT_NOT_CONSUMPTION.includes(w))) continue;
    found.push({
      label: lutarymRoomName(name, objId),
      entity: id,
      power_entity: powerByStem.get(lutarymStem(id, LUT_ENERGY_TAIL)) || '',
    });
  }

  // Ohne Bereichszuordnung bleibt nur die flache Liste: jeder Zaehler ist
  // dann seine eigene Zeile. Das gilt aber erst, wenn das Laden der
  // Registry endgueltig gescheitert ist. Solange es noch laeuft, wird
  // nichts zurueckgegeben - sonst zeigte die Karte fuer einen Moment
  // Sensornamen und sprungartig danach die Bereiche.
  if (!areaOf) {
    if (!o.flatFallback) return [];
    found.sort((a, b) => a.label.localeCompare(b.label));
    return found.map(f => ({
      name: f.label, entities: [f.entity],
      power_entities: f.power_entity ? [f.power_entity] : [],
    }));
  }

  const byArea = new Map();
  for (const f of found) {
    const area = areaOf.get(f.entity);
    if (!area) continue;  // keinem Bereich zugeordnet
    let g = byArea.get(area.id);
    if (!g) { g = { name: area.name, entities: [], power_entities: [] }; byArea.set(area.id, g); }
    g.entities.push(f.entity);
    if (f.power_entity) g.power_entities.push(f.power_entity);
  }
  const groups = [...byArea.values()];
  groups.sort((a, b) => a.name.localeCompare(b.name));
  return groups;
}

// Runder Achsenschritt (1, 2, 2,5 oder 5 mal einer Zehnerpotenz), der
// mindestens x gross ist.
function lutarymNiceStep(x) {
  if (!(x > 0)) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(x)));
  for (const n of [1, 2, 2.5, 5, 10]) if (n * mag >= x * (1 - 1e-9)) return n * mag;
  return 10 * mag;
}

// Hinweisfenster der Diagramme, von Balken und Uebersicht geteilt.
const LUT_TOOLTIP_CSS = `
        .lut-tt { cursor: pointer; }
        .lut-tooltip {
          position: fixed;
          left: 0;
          top: 0;
          pointer-events: none;
          z-index: 9999;
          background: var(--card-background-color, #1c1c1c);
          color: var(--primary-text-color);
          border: 1px solid var(--divider-color, #444);
          border-radius: 6px;
          padding: 4px 8px;
          font-size: 12px;
          white-space: nowrap;
          opacity: 0;
          transform: translate(-50%, calc(-100% - 10px));
          transition: opacity 0.1s ease;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
        }
        .lut-tooltip.visible { opacity: 1; }
`;

function presetInfo(hass, cardType) {
  const dict = PRESET_I18N[lutarymLang(hass)] || PRESET_I18N.en;
  return dict[cardType] ?? PRESET_I18N.en[cardType];
}

// ── Presets for the different card types (language-independent data) ───────

const PRESETS = {
  autarkie: {
    entity:     'sensor.autarkie',
    color:      '#22c55e',
    colorPrev:  '#888888',
    unit:       '%',
    statType:   'mean',      // 'mean' = monthly average value (recorder mean)
    fixedMax:   100,         // Y-axis fixed 0-100%
    aggregate:  'avg',       // summary value: average instead of sum
    valueSuffix: '%',
  },
  energy: {
    lowerIsBetter: true, // weniger Verbrauch = gruene Abweichung
    entity:     'sensor.stromverbrauch',
    color:      '#facc15',
    colorPrev:  '#888888',
    unit:       'kWh',
    statType:   'change',
    fixedMax:   null,
    aggregate:  'sum',
    valueSuffix: '',
  },
  pv: {
    entity:     'sensor.pv_ertrag',
    color:      '#f59e0b',
    colorPrev:  '#888888',
    unit:       'kWh',
    statType:   'change',
    fixedMax:   null,
    aggregate:  'sum',
    valueSuffix: '',
    supportsCapacityLine: true, // this preset offers the optional "installed capacity (kWp)" reference line
    supportsPeakPower: true,    // this preset offers the optional monthly peak-power marker (needs a power entity)
  },
  wallbox: {
    lowerIsBetter: true, // weniger Verbrauch = gruene Abweichung
    entity:     'sensor.wallbox',
    color:      '#3b82f6',
    colorPrev:  '#888888',
    unit:       'kWh',
    statType:   'change',
    fixedMax:   null,
    aggregate:  'sum',
    valueSuffix: '',
    supportsDistanceLine: true, // this preset offers the optional "km driven" line overlay
  },
  // Charging efficiency: share of the wallbox charging that happened while NO
  // grid was drawn. Separate preset from "wallbox" (which stays a plain kWh
  // preset). Rendered as a fixed 0-100 % bar chart per month.
  //   entity       = total wallbox charging energy (kWh)
  //   grid_entity  = grid draw: POWER (W/kW) or ENERGY (kWh). Power is
  //                  integrated from recorded hourly means to monthly import
  //                  kWh (import only). See _fetchImportEnergyYear.
  // Monthly value = (1 − grid_import_kWh / total_kWh) * 100, clamped 0-100.
  // No grid draw ⇒ 100 %. All conversion happens in the card; no template.
  wallbox_eff: {
    entity:     '',
    color:      '#6366f1',
    colorPrev:  '#888888',
    unit:       '%',
    statType:   'change',
    fixedMax:   100,
    aggregate:  'avg',            // summary = average of the monthly shares (like autarkie)
    valueSuffix: '%',
    isRatio:    true,             // value = (1 − grid_import / entity) * 100 per month
    ratioMode:  'marginal_hourly',
    secondKey:  'grid_entity',
  },
  // Self-consumption rate: how much of the PV generation was used at home
  // instead of exported. entity = PV yield (kWh), feedin_entity = grid feed-in
  // (kWh). Monthly = (PV − feedin) / PV · 100. Both are directly metered, so a
  // plain monthly ratio is exact — no per-hour split needed.
  eigenverbrauch: {
    entity:     '',
    color:      '#84cc16',
    colorPrev:  '#888888',
    unit:       '%',
    statType:   'change',
    fixedMax:   100,
    aggregate:  'avg',
    valueSuffix: '%',
    isRatio:    true,
    ratioMode:  'complement_monthly',
    secondKey:  'feedin_entity',
  },
  // Heat pump COP: heat produced per unit of electricity. entity = electrical
  // energy consumed (kWh), heat_entity = thermal energy produced (kWh, e.g.
  // from Heishamon). Monthly = heat / electricity (a number ~2–5, NOT a %).
  // Auto-scaled axis; needs a real thermal-energy sensor to be meaningful.
  cop: {
    entity:     '',
    color:      '#d946ef',
    colorPrev:  '#888888',
    unit:       '',
    statType:   'change',
    aggregate:  'avg',
    valueSuffix: '',
    decimals:   2,
    isRatio:    true,
    ratioMode:  'quotient_monthly',
    secondKey:  'heat_entity',
  },
  wp: {
    lowerIsBetter: true, // weniger Verbrauch = gruene Abweichung
    entity:     'sensor.waermepumpe',
    color:      '#ef4444',
    colorPrev:  '#888888',
    unit:       'kWh',
    statType:   'change',
    fixedMax:   null,
    aggregate:  'sum',
    valueSuffix: '',
    supportsTemperatureLine: true, // this preset offers the optional outdoor-temperature line overlay
  },
  klima: {
    lowerIsBetter: true, // weniger Verbrauch = gruene Abweichung
    entity:     'sensor.klimaanlage',
    color:      '#06b6d4',
    colorPrev:  '#888888',
    unit:       'kWh',
    statType:   'change',
    fixedMax:   null,
    aggregate:  'sum',
    valueSuffix: '',
    supportsTemperatureLine: true, // same mechanism as wp — more AC use tends to track hotter months
  },
  akku: {
    entity:     'sensor.akku_ladezustand',
    color:      '#8b5cf6',
    colorPrev:  '#888888',
    unit:       '%',
    statType:   'mean',      // default display mode ('mean'); 'minmax' selectable in the editor
    fixedMax:   100,         // Y-axis fixed 0-100%
    aggregate:  'avg',
    valueSuffix: '%',
    neutralDelta: true,      // Ladezustand: weder mehr noch weniger ist besser
    supportsRange: true,     // this preset offers the "Display: Average / Min/max range" dropdown
  },
  einspeisung: {
    entity:     '',          // no default — publicly shared card, must not assume anyone's entity naming
    color:      '#ec4899',
    colorPrev:  '#888888',
    unit:       'kWh',
    statType:   'change',
    fixedMax:   null,
    aggregate:  'sum',
    valueSuffix: '',
  },
  // Not a bar preset: a text/number cost + consumption summary (ported from
  // the standalone lutarym-electricity-overview-card). Rendered via its own
  // path; the `mode` marker makes every bar-specific code path skip it.
  overview: {
    mode: 'overview',
    entity: '',
    color: '#0ea5e9',
  },
  // Dieselbe Uebersicht fuer die Einspeiserichtung: gleiche Abfrage, gleiche
  // Rechnung und gleicher Vorjahresvergleich. Aus Kosten werden Einnahmen,
  // und mehr kWh sind hier das bessere Ergebnis. Eine Grundgebuehr gibt es
  // bei der Einspeiseverguetung nicht.
  overview_feedin: {
    mode: 'overview',
    direction: 'feedin',
    entity: '',
    color: '#ec4899',
  },
  // Not a bar preset: per-room yearly kWh with % share of the house total,
  // ported from lutarym-room-energy-card. Own render + editor path.
  rooms: {
    mode: 'rooms',
    entity: '',
    color: '#10b981',
  },
  // Kein Balkendiagramm: Zaehlerstand am Ablesedatum des Vertragsbeginns und
  // am letzten Vertragstag, dazwischen Verbrauch, Hochrechnung und
  // Restlaufzeit. Eigener Abruf- und Zeichenweg.
  billing: {
    mode: 'billing',
    entity: '',
    color: '#f97316',
  },
  // Dieselbe Karte fuer den Einspeisezaehler: Staende zu Vertragsbeginn und
  // -ende, Einspeisung bisher und die erwartete Verguetung statt Kosten.
  // Eine Grundgebuehr gibt es bei der Einspeiseverguetung nicht.
  billing_feedin: {
    mode: 'billing',
    direction: 'feedin',
    entity: '',
    color: '#ec4899',
  },
};

const CARD_TYPE_KEYS = Object.keys(PRESETS);

// Abrufabstaende: Balken stuendlich, Uebersicht und Raeume viertel-
// stuendlich, nach einem Fehler eine Minute.
const LUT_BAR_REFRESH = 60 * 60 * 1000;
const LUT_OV_REFRESH  = 15 * 60 * 1000;
const LUT_RETRY       = 60 * 1000;
// Vorjahresbalken der Uebersicht, wie colorPrev der Balkenkarten.
const LUT_OV_PREV_COLOR = '#888888';

// ── Abrechnungszeitraum ───────────────────────────────────────────────
// Vertragsbeginn aus der Konfiguration: "2026-03-01" (Editor), "01.03.2026"
// (von Hand) oder ein Date, zu dem der YAML-Parser des Frontends ein
// unquotiertes Datum macht. Ergebnis { y, mo (0-11), d } oder null.
function lutarymParseDate(v) {
  if (v instanceof Date && !isNaN(v)) return { y: v.getUTCFullYear(), mo: v.getUTCMonth(), d: v.getUTCDate() };
  if (typeof v !== 'string') return null;
  const s = v.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return lutarymDateOk(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (m) return lutarymDateOk(+m[3], +m[2] - 1, +m[1]);
  return null;
}
function lutarymDateOk(y, mo, d) {
  const t = new Date(Date.UTC(y, mo, d));
  return (t.getUTCFullYear() === y && t.getUTCMonth() === mo && t.getUTCDate() === d) ? { y, mo, d } : null;
}

// Der Abrechnungszeitraum, der jetzt laeuft: [Beginn, Ende) in Serverzeit,
// Ende = Jahrestag 00:00, der letzte Vertragstag ist also der Vortag. Vor
// dem ersten Vertragsbeginn gilt der erste Zeitraum.
function lutarymBillingPeriod(tz, start, nowMs) {
  let k = lutarymWall(nowMs, tz).y - start.y;
  if (k < 0) k = 0;
  while (k > 0 && lutarymAt(tz, start.y + k, start.mo, start.d) > nowMs) k--;
  while (lutarymAt(tz, start.y + k + 1, start.mo, start.d) <= nowMs) k++;
  return { k, s: lutarymAt(tz, start.y + k, start.mo, start.d), e: lutarymAt(tz, start.y + k + 1, start.mo, start.d) };
}

// Umrechnungsfaktor einer Energieeinheit auf kWh, sonst null.
function lutarymKwhFactor(unit) {
  return { Wh: 0.001, kWh: 1, MWh: 1000, GWh: 1e6 }[String(unit || 'kWh').trim()] ?? null;
}

// ── Main card ───────────────────────────────────────────────────────────

class EnergyChartsByLutarym extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._seriesYears = [];   // years, oldest first, last = current year
    this._seriesData  = [];   // per year: Array[12] of monthly values
    this._peakPowerData = []; // per year: Array[12] of monthly max power (kW), only when a power entity is configured
    // Outdoor temperature — shape depends on temp_mode:
    //  - 'daily': Array of {month, day, value} for the current year only
    //  - 'mean' | 'minmax': per year, Array[12] of {mean, min, max} (°C)
    this._temperatureDaily   = [];
    this._temperatureMonthly = [];
    this._distanceData = []; // per year: Array[12] of monthly km driven, only when a distance entity is configured
    // Verhaeltnis-Presets: pro Jahr {num, den} ueber ALLE Monate. Der
    // Jahreswert ist damit energiegewichtet (Sigma Zaehler / Sigma Nenner)
    // statt ein ungewichtetes Mittel der Monatsquoten - ein Monat mit
    // 10 kWh darf nicht so schwer wiegen wie einer mit 900 kWh.
    this._ratioTotals = [];
    this._loading   = true;
    this._error     = null;
    this._lastFetch = 0;
    this._width     = 0;
    this._height    = 0;
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────

  connectedCallback() {
    this._ro = new ResizeObserver(entries => {
      let changed = false;
      for (const entry of entries) {
        const w = entry.contentRect.width;
        // NUR die Breite. Die Hoehe wird bewusst nicht beobachtet.
        //
        // Frueher bestimmte die gemessene Hoehe die Diagrammhoehe. Das ist
        // eine Rueckkopplung: die Karte baut sich neu auf, wird dabei
        // hoeher, der Beobachter meldet die neue Hoehe, die Karte wird
        // wieder hoeher. Solange ein Rahmen seine Hoehe selbst vom Inhalt
        // nimmt - so in jeder Vorschau - endet das nie, die Karte waechst
        // bei jedem Bild. Jetzt kommt die Hoehe aus der Konfiguration
        // (grid_options.rows) und sonst aus der Breite, siehe
        // _effectiveChartHeight. Zieht jemand die Karte im Dashboard
        // groesser, schreibt Home Assistant das in die Konfiguration und
        // setConfig baut neu auf - dafuer braucht es den Beobachter nicht.
        if (Math.abs(w - this._width) > 4) {
          this._width = w;
          changed = true;
        }
      }
      if (!changed || this._roFrame) return;
      // Ein Rebuild pro Frame, sonst waeren es beim Ziehen am Kartenrand
      // dutzende je Sekunde (mit temp_mode 'daily' je ueber hundert
      // SVG-Knoten samt Listenern).
      this._roFrame = requestAnimationFrame(() => {
        this._roFrame = 0;
        this._render();
      });
    });
    this._ro.observe(this);
  }

  disconnectedCallback() {
    this._ro?.disconnect();
    if (this._roFrame) { cancelAnimationFrame(this._roFrame); this._roFrame = 0; }
    // Laufende Abrufe werden hier bewusst NICHT verworfen. Eine Karte kann
    // aus der Seite genommen und wieder eingesetzt werden. Wurde der Abruf
    // dabei verworfen, blieb die Karte danach bis zu einer Stunde bei
    // "Lade Daten", weil _lastFetch schon gesetzt war. In eine abgehaengte
    // Karte zu zeichnen schadet nicht.
  }

  // ── HA hooks ──────────────────────────────────────────────────────────

  setConfig(config) {
    const cardType = CARD_TYPE_KEYS.includes(config.card_type) ? config.card_type : 'energy';
    const preset = PRESETS[cardType];

    // Overview mode: a completely separate config + render path. Store the
    // overview-specific fields and skip all bar-chart wiring below.
    if (preset.mode === 'overview') {
      this._isOverview = true;
      this._isRooms = false;
      this._isBilling = false;
      this._preset = preset;
      const feedin = preset.direction === 'feedin';
      const entity = config.energy_entity || config.entity || '';
      const manualPrev = lutarymNum(config.previous_year_kwh);
      // Neu abgefragt wird nur bei anderer Entity, anderem Typ oder anderem
      // manuellen Vorjahreswert. Preise, Abschlag und Abrechnungsbeginn
      // rechnet die Karte beim Zeichnen aus den Tageswerten. Sonst loeste
      // jeder Tastendruck im Editor eine Abfrage ueber zwei Jahre aus.
      const changed = !this._config
        || this._config.card_type !== cardType
        || this._config.energy_entity !== entity
        || this._config.previous_year_kwh !== manualPrev;
      const startMonth = Math.round(lutarymNum(config.billing_start_month) ?? 1);
      this._config = {
        card_type: cardType,
        direction: feedin ? 'feedin' : 'consumption',
        energy_entity: entity,
        entity, // so notConfigured checks pass
        // Zahlen einmal hier einlesen (auch "0,32"), danach sind es Zahlen
        // oder null.
        price_per_kwh: lutarymNum(config.price_per_kwh),
        previous_price_per_kwh: lutarymNum(config.previous_price_per_kwh),
        base_fee_yearly: feedin ? null : lutarymNum(config.base_fee_yearly),
        base_fee_monthly: feedin ? null : lutarymNum(config.base_fee_monthly),
        previous_base_fee_yearly: feedin ? null : lutarymNum(config.previous_base_fee_yearly),
        previous_base_fee_monthly: feedin ? null : lutarymNum(config.previous_base_fee_monthly),
        base_fee_mode: config.base_fee_mode === 'full' ? 'full' : 'accrued',
        // Abschlag an den Stromanbieter. Nur in Bezugsrichtung.
        monthly_payment: feedin ? null : lutarymNum(config.monthly_payment),
        billing_start_month: (startMonth >= 1 && startMonth <= 12) ? startMonth : 1,
        currency: config.currency || 'EUR',
        previous_year_kwh: manualPrev,
        // Ohne eigenen Titel entscheidet die Sprache erst beim Zeichnen.
        // Beim ersten setConfig ist hass noch nicht gesetzt, der Standard-
        // titel kaeme sonst in der Browsersprache statt in der von HA.
        title: config.title,
        titleFontSize: lutarymNum(config.title_font_size) || 14,
        appearance: config.appearance ?? 'auto',
      };
      if (changed) { this._overviewData = null; this._dataKey = null; this._lastFetch = 0; }
      if (changed && this._hass && this._config.energy_entity) this._fetchOverview();
      this._render();
      return;
    }
    this._isOverview = false;

    // Abrechnungszeitraum: Zaehlerstand Beginn und Ende des Vertragsjahres.
    if (preset.mode === 'billing') {
      this._isBilling = true;
      this._isRooms = false;
      this._preset = preset;
      const entity = config.entity || '';
      const start = lutarymParseDate(config.contract_start);
      const startKey = start ? `${start.y}-${start.mo + 1}-${start.d}` : '';
      const manualStart = lutarymNum(config.start_reading);
      const doneDays = lutarymNum(config.show_done_days);
      const changed = !this._config
        || this._config.card_type !== cardType
        || this._config.entity !== entity
        || this._config.startKey !== startKey
        || this._config.manualStart !== manualStart
        || this._config.doneDays !== (doneDays == null ? 30 : Math.max(0, Math.round(doneDays)));
      this._config = {
        card_type: cardType,
        entity,
        liveEntity: config.live_entity || '',
        contractStart: start,
        startKey,
        manualStart,
        doneDays: doneDays == null ? 30 : Math.max(0, Math.round(doneDays)),
        // Kosten: Arbeitspreis in ct/kWh, Grundpreis in Waehrung pro Jahr.
        priceCt: lutarymNum(config.price_ct_per_kwh),
        // Grundpreis jaehrlich oder monatlich; monatlich wird aufs Jahr
        // hochgerechnet. Sind beide gesetzt, gilt der jaehrliche.
        feedin: preset.direction === 'feedin',
        baseFeeYearly: preset.direction === 'feedin' ? null : lutarymNum(config.base_fee_yearly)
          ?? (lutarymNum(config.base_fee_monthly) != null ? lutarymNum(config.base_fee_monthly) * 12 : null),
        currency: config.currency || 'EUR',
        title: config.title, // Standardtitel erst beim Zeichnen, in der Sprache von HA
        titleFontSize: lutarymNum(config.title_font_size) || 14,
        appearance: config.appearance ?? 'auto',
        color: lutarymSafeColor(config.color, preset.color),
      };
      if (changed) { this._billingData = null; this._dataKey = null; this._lastFetch = 0; }
      if (changed && this._hass && entity && start) this._fetchBilling();
      this._render();
      return;
    }
    this._isBilling = false;

    // Rooms mode: per-room yearly kWh with share of total. Own render/editor.
    if (preset.mode === 'rooms') {
      this._isRooms = true;
      this._preset = preset;
      const roomsIn = Array.isArray(config.rooms) ? config.rooms.slice(0, 10) : [];
      const roomsAuto = config.rooms_auto === true;
      const autoInclude = config.rooms_auto_include || '';
      const autoExclude = config.rooms_auto_exclude || '';
      const pvEntity = config.pv_entity || '';
      const feedinEntity = config.feedin_entity || '';
      // Bei aktiver Automatik haengt die Raumliste nicht an der Konfiguration,
      // sondern an den Filtern - die gehoeren deshalb in die Signatur.
      const roomsSig = roomsAuto
        ? `auto|${autoInclude}|${autoExclude}`
        : JSON.stringify(roomsIn.map(r => r.entity));
      const changed = !this._config
        || this._config.card_type !== cardType
        || this._config.total_entity !== (config.total_entity || '')
        || this._config.pvEntity !== pvEntity
        || this._config.feedinEntity !== feedinEntity
        || this._config.roomsAuto !== roomsAuto
        || this._roomsSig !== roomsSig;
      this._roomsSig = roomsSig;
      if (changed) this._autoSig = null; // Erkennung neu durchlaufen lassen
      this._config = {
        card_type: cardType,
        total_entity: config.total_entity || '',
        pvEntity,
        feedinEntity,
        roomsAuto,
        autoInclude,
        autoExclude,
        // Nebeneinander statt untereinander. Bei 1 bleibt das bisherige
        // einzeilige Layout, ab 2 rutscht der Balken unter den Namen.
        roomsColumns: Math.min(3, Math.max(1, Math.round(lutarymNum(config.rooms_columns) || 1))),
        entity: config.total_entity || (roomsIn.length || roomsAuto ? '__rooms__' : ''), // notConfigured check
        rooms: roomsIn.map(r => ({ name: r.name || '', entity: r.entity || '', power_entity: r.power_entity || '' })),
        title: config.title, // Standardtitel erst beim Zeichnen, in der Sprache von HA
        titleFontSize: lutarymNum(config.title_font_size) || 14,
        appearance: config.appearance ?? 'auto',
        color: lutarymSafeColor(config.color, preset.color),
      };
      if (changed) { this._roomsData = null; this._dataKey = null; this._lastFetch = 0; }
      // roomsAuto muss hier mit rein: die Bereiche sind noch nicht geladen,
      // _effectiveRooms() ist also leer, und ohne Gesamtzaehler kaeme der
      // Abruf sonst nie zustande. _fetchRooms holt die Bereiche selbst.
      if (changed && this._hass
          && (this._config.total_entity || this._config.roomsAuto || this._effectiveRooms().length)) this._fetchRooms();
      this._render();
      return;
    }
    this._isRooms = false;

    const newEntity = config.entity ?? preset.entity;
    // Ohne Pruefung ergab years_back: 'abc' NaN und damit gar kein Jahr,
    // 1.5 eine Jahresschleife mit Bruchzahlen.
    const rawYearsBack = lutarymNum(config.years_back);
    const newYearsBack = Math.min(3, Math.max(0, Math.round(rawYearsBack ?? 1)));
    // 'minmax' only applies for presets that opt in (supportsRange); otherwise always 'mean'.
    const newStatMode = (preset.supportsRange && config.stat_mode === 'minmax') ? 'minmax' : 'mean';
    // No default here either — this is a second, distinct entity (instantaneous power,
    // not the cumulative energy entity above), only meaningful for supportsPeakPower presets.
    const newPowerEntity = (preset.supportsPeakPower && config.power_entity) ? config.power_entity : '';
    // Same reasoning for the outdoor-temperature line — a separate entity, only
    // meaningful for supportsTemperatureLine presets.
    const newTemperatureEntity = (preset.supportsTemperatureLine && config.temperature_entity) ? config.temperature_entity : '';
    const TEMP_MODES = ['daily', 'minmax', 'mean'];
    const newTempMode = TEMP_MODES.includes(config.temp_mode) ? config.temp_mode : 'daily';
    // Distance driven — a cumulative counter like the energy sensor itself,
    // so it's fetched the same way ('change'/sum per month), only meaningful
    // for supportsDistanceLine presets.
    const newDistanceEntity = (preset.supportsDistanceLine && config.distance_entity) ? config.distance_entity : '';
    // COP: aus Waerme und Strom berechnen (Standard) oder die COP-Entitaet
    // der Waermepumpe verwenden. Im zweiten Fall bleibt die Waermeseite
    // aussen vor, und der Stromzaehler ist nur noch optional.
    const copMode = (preset.ratioMode === 'quotient_monthly' && config.cop_source === 'entity')
      ? 'entity' : 'calculated';
    const newCopEntity = copMode === 'entity' ? (config.cop_entity || '') : '';
    // Zweite Entity der Verhaeltnis-Presets (Netz, Einspeisung, Waerme).
    const newGridfreeEntity = (copMode !== 'entity' && preset.isRatio && preset.secondKey && config[preset.secondKey])
      ? config[preset.secondKey] : '';
    const entityOrTypeChanged =
      !this._config ||
      this._config.card_type !== cardType ||
      this._config.entity !== newEntity ||
      this._config.powerEntity !== newPowerEntity ||
      this._config.temperatureEntity !== newTemperatureEntity ||
      this._config.tempMode !== newTempMode ||
      this._config.distanceEntity !== newDistanceEntity ||
      this._config.gridEntity !== newGridfreeEntity ||
      this._config.heatEntity2 !== (config.heat_entity2 || '') ||
      this._config.copMode !== copMode ||
      this._config.copEntity !== newCopEntity ||
      this._config.yearsBack !== newYearsBack ||
      this._config.statMode !== newStatMode;

    this._config = {
      card_type:  cardType,
      entity:     newEntity,
      // Vom Sections-Dashboard vorgegebene Zeilenzahl. Daraus, und nur
      // daraus, ergibt sich eine von der Breitenvorgabe abweichende
      // Diagrammhoehe. Home Assistant schreibt den Wert in die
      // Konfiguration, sobald jemand die Karte groesser zieht.
      gridRows:   lutarymGridRows(config),
      powerEntity: newPowerEntity, // optional second entity (instantaneous power) for the peak-power markers
      temperatureEntity: newTemperatureEntity, // optional second entity (outdoor temp) for the temperature line
      tempMode:   newTempMode, // 'daily' | 'minmax' | 'mean' — how the temperature line is aggregated
      distanceEntity: newDistanceEntity, // optional second entity (km driven) for the distance line
      gridEntity: newGridfreeEntity, // grid entity (energy kWh or power W) for wallbox_eff
      gridImportNegative: config.grid_import_negative === true, // some meters sign import negative
      heatEntity2: config.heat_entity2 || '', // optional 2nd thermal source for COP (heating + DHW)
      copMode,                  // 'calculated' | 'entity'
      copEntity: newCopEntity,  // COP-Sensor der Waermepumpe (nur bei copMode 'entity')
      title:      config.title, // Standardtitel erst beim Zeichnen, in der Sprache von HA
      // Farbwerte einmal hier pruefen, danach sind sie ueberall im Markup
      // gefahrlos. Ein ungueltiger Wert faellt auf den Preset-Standard
      // zurueck, statt CSS-Regel oder SVG-Attribut zu zerlegen.
      color:      lutarymSafeColor(config.color, preset.color),
      colorPrev:  lutarymSafeColor(config.color_prev, preset.colorPrev),
      colorText:  config.color_text ? lutarymSafeColor(config.color_text, null) : null, // null = folgt dem Theme
      colorDim:   config.color_dim  ? lutarymSafeColor(config.color_dim, null)  : null, // null = automatisch abgeleitet
      colorTemp:  lutarymSafeColor(config.color_temp, '#0ea5e9'),
      colorDistance: lutarymSafeColor(config.color_distance, '#84cc16'),
      appearance: config.appearance ?? 'auto', // 'auto' | 'light' | 'dark'
      titleFontSize: lutarymNum(config.title_font_size) || 14,
      labelFontSize: lutarymNum(config.label_font_size) || null, // null = automatic (responsive)
      yearsBack:  newYearsBack, // 0-3, how many years in addition to the current year are shown
      statMode:   newStatMode,  // 'mean' | 'minmax' — only meaningful for presets with supportsRange
      // Installed capacity reference line — only meaningful for presets with supportsCapacityLine.
      // No default: never assume a value for a card shared publicly. Purely a display constant,
      // doesn't affect data fetching.
      kwp: (preset.supportsCapacityLine && lutarymNum(config.kwp) > 0) ? lutarymNum(config.kwp) : null,
      // Whether to show the number above each bar — applies to every card
      // type, purely a rendering choice, default on. Doesn't affect the
      // axis scale or the summary line above the chart.
      showValues: config.show_values !== false,
      // In-chart year legend (small swatches top-right). Redundant with the
      // summary line above the chart, so off by default; opt in explicitly.
      showLegend: config.show_legend === true,
      // Y-axis scaling controls (bar/left axis only; fixed-max presets like
      // autarkie/akku 0-100% are unaffected). yMax: a hard top value — when
      // set, the axis is exactly this, no nice-rounding. yHeadroom: percent of
      // extra space above the highest bar in automatic mode (default 20).
      // Number('abc') ergibt NaN; ohne Pruefung faellt die Achsenrechnung
      // dann komplett aus (jede Balkenhoehe wird NaN). lutarymNum gibt dann
      // null zurueck.
      yMax: lutarymNum(config.y_max),
      yHeadroom: lutarymNum(config.y_headroom) != null ? Math.max(0, lutarymNum(config.y_headroom)) : null,
    };
    this._preset = preset;

    if (entityOrTypeChanged) {
      // Only reload data on type/entity/years change (not on every
      // keystroke in the editor's title/color fields — avoids preview flicker).
      this._lastFetch = 0;
      this._dataKey = null;
      this._seriesYears = [];
      this._seriesData  = [];
      this._ratioTotals = [];
      const ready = this._dataReady();
      this._loading = ready;
      if (this._hass && ready) this._fetchData();
    }

    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._isBilling) {
      const c = this._config || {};
      if (c.entity && c.contractStart && Date.now() - this._lastFetch > LUT_OV_REFRESH) {
        this._fetchBilling();
      } else {
        // Nur neu zeichnen, wenn sich ein Zaehlerstand bewegt hat. set hass
        // kommt bei jeder Zustandsaenderung in Home Assistant.
        const sig = [c.entity, c.liveEntity].map(e => {
          const st = e && hass?.states?.[e];
          return st ? `${st.state}|${st.last_changed}` : '';
        }).join('/');
        if (sig !== this._billingSig) { this._billingSig = sig; this._render(); }
      }
      return;
    }
    if (this._isOverview) {
      if (this._config?.energy_entity && Date.now() - this._lastFetch > LUT_OV_REFRESH) {
        this._fetchOverview();
      }
      return;
    }
    if (this._isRooms) {
      if ((this._config?.total_entity || this._config?.roomsAuto || this._effectiveRooms().length)
          && Date.now() - this._lastFetch > LUT_OV_REFRESH) {
        this._fetchRooms();
      } else if (this._roomsData) {
        // Live-Watt aktualisieren, ohne die Statistik erneut zu holen.
        // set hass laeuft bei JEDER Zustandsaenderung in Home Assistant, in
        // groesseren Installationen mehrmals pro Sekunde. Ohne den Vergleich
        // unten wuerde die Karte alle 1,5 s ihr komplettes Shadow-DOM neu
        // aufbauen, auch wenn sich keine der konfigurierten Leistungs-
        // Entities geruehrt hat.
        const sig = (this._roomsData.rooms || this._effectiveRooms())
          .map(r => (r.power_entities || [])
            .map(pe => hass?.states?.[pe]?.state ?? '').join(','))
          .join('|');
        if (sig !== this._roomsWattSig) {
          this._roomsWattSig = sig;
          this._render();
        }
      }
      return;
    }
    if (this._config && this._dataReady() && Date.now() - this._lastFetch > LUT_BAR_REFRESH) {
      this._fetchData();
    }
  }

  static getConfigElement() {
    return document.createElement('energy-charts-by-lutarym-editor');
  }

  static getStubConfig() {
    return { card_type: 'energy' };
  }

  // ── Data fetching ────────────────────────────────────────────────────

  // True if the current preset+config combination should fetch/render the
  // "min/max range per month" view instead of a single value per month.
  _isRangeMode() {
    return !!(this._preset?.supportsRange && this._config?.statMode === 'minmax');
  }

  // Was fehlt noch, bevor die Karte abrufen kann? Liefert den Hinweistext
  // oder null. Die COP-Entitaet braucht keinen Stromzaehler, alle anderen
  // Balken-Presets ihre Haupt-Entity und die Verhaeltnis-Presets zusaetzlich
  // ihre zweite Entity.
  _missingText(hass) {
    const c = this._config || {};
    const p = this._preset || {};
    if (c.copMode === 'entity') {
      return c.copEntity ? null : t(hass, 'notConfiguredRatio', { field: t(hass, 'editorCopEntity') });
    }
    if (!c.entity) return t(hass, 'notConfigured');
    if (p.isRatio && !c.gridEntity) {
      const key = { grid_entity: 'editorGridEntity', feedin_entity: 'editorFeedinEntity',
                    heat_entity: 'editorHeatEntity' }[p.secondKey];
      return t(hass, 'notConfiguredRatio', { field: key ? t(hass, key) : t(hass, 'editorEntity') });
    }
    return null;
  }

  _dataReady() {
    return !!this._config && !this._missingText(this._hass);
  }

  // ── Statistikabruf ────────────────────────────────────────────────────
  // Alle Abrufe laufen ueber recorder/statistics_during_period. Belegt am
  // Home-Assistant-Quellcode (recorder/websocket_api.py, statistics.py):
  //   - start_time wird je period in der SERVER-Zeitzone auf den Beginn des
  //     Tages bzw. Monats zurueckgesetzt.
  //   - end_time wird bei 'month' auf das Ende des Monats verschoben, in den
  //     es faellt, bei 'day' auf das Ende des Tages. Danach gilt
  //     start < end_time, also exklusiv.
  //   - 'change' des ersten Eintrags rechnet gegen die letzte Summe VOR dem
  //     ausgerichteten Start, ein Januar ist also vollstaendig.
  //   - start/end kommen als Epoch-Millisekunden zurueck.
  //   - Ohne units rechnet HA in die aktuelle Zustandseinheit um, mit units
  //     in die angeforderte Einheit der Einheitenklasse.

  // Abruf fuer ein oder mehrere Kalenderjahre in Serverzeit: vom 1. Januar
  // des ersten bis zum letzten Augenblick des letzten Jahres. end_time ist
  // nicht der 1. Januar des Folgejahres: diesen verschiebt HA bei period
  // 'month' auf den 1. Februar, mitgeliefert kaeme dann der Januar des
  // Folgejahres. Mehrere Jahre in einem Abruf liefern dieselben Werte wie
  // einzelne Jahresabrufe ('change' des ersten Eintrags rechnet gegen die
  // letzte Summe davor, jeder weitere gegen den Vormonat), sparen aber je
  // Jahr eine Rundreise zu Home Assistant.
  _statsRequestYears(ids, years, period, types, units) {
    const tz = lutarymServerTz(this._hass);
    const first = lutarymMonthBounds(tz, years[0]);
    const last  = lutarymMonthBounds(tz, years[years.length - 1]);
    const req = {
      type:          'recorder/statistics_during_period',
      start_time:    new Date(first[0]).toISOString(),
      end_time:      new Date(last[12] - 1).toISOString(),
      statistic_ids: Array.isArray(ids) ? ids : [ids],
      period,
      types,
    };
    if (units) req.units = units;
    return req;
  }
  _statsRequest(ids, year, period, types, units) {
    return this._statsRequestYears(ids, [year], period, types, units);
  }

  // Monatswerte einer Entity fuer alle Jahre in einem Abruf, je Jahr ein
  // Feld mit zwoelf Werten.
  async _monthlyYears(entity, years, types, units, pick) {
    const res = await lutarymCallWS(this._hass, this._statsRequestYears(entity, years, 'month', types, units));
    return years.map(y => this._byMonth(res?.[entity], y, pick));
  }

  // Ordnet Monatseintraege den Monaten 0-11 des Jahres zu, nach ihrem
  // Beginn in Serverzeit. Eintraege ausserhalb des Jahres fallen weg.
  _byMonth(rows, year, pick) {
    const b = lutarymMonthBounds(lutarymServerTz(this._hass), year);
    const out = new Array(12).fill(null);
    for (const r of rows || []) {
      const m = lutarymMonthOf(b, lutarymRowMs(r));
      if (m >= 0) out[m] = pick(r);
    }
    return out;
  }

  // Hauptreihe (oder eine zweite Zaehler-Entity) fuer alle Jahre.
  async _fetchMain(years, entity = this._config.entity) {
    const rangeMode = this._isRangeMode();
    const statType  = this._preset.statType; // 'mean' or 'change'
    const types     = rangeMode ? ['mean', 'min', 'max'] : [statType];
    const units     = (!rangeMode && statType === 'change') ? { energy: 'kWh' } : null;
    return this._monthlyYears(entity, years, types, units, entry => {
      if (rangeMode) {
        if (entry.min == null && entry.max == null && entry.mean == null) return null;
        return { mean: entry.mean ?? null, min: entry.min ?? null, max: entry.max ?? null };
      }
      return entry[statType] ?? null;
    });
  }

  // Liefert eine Entity Leistung (W, kW, ...) statt Energie (kWh)? Dann wird
  // sie aus den Stundenmitteln integriert statt ueber 'change' gelesen.
  // Frueher galten nur "w" und "kw"; ein Sensor in MW oder BTU/h lief als
  // Energiezaehler durch, bekam keine Werte, und die Ladeeffizienz stand
  // dann auf 100 %.
  _entityIsPower(entity) {
    const a = this._hass?.states?.[entity]?.attributes;
    if (!a) return false;
    if (a.device_class === 'power') return true;
    return LUT_POWER_UNITS.has(String(a.unit_of_measurement || '').trim());
  }

  // Energie (kWh) je Stunde als Map(Stundenbeginn ms -> kWh).
  //   kind 'energy': 'change' eines Zaehlers, exakt.
  //   kind 'power':  Stundenmittel in kW (HA rechnet um, gleich welche
  //                  Einheit der Sensor hat) mal eine Stunde.
  // Stunden ohne Statistik fehlen in der Map - fehlend heisst unbekannt,
  // nicht null.
  //   kind 'mean':   Stundenmittel ohne Umrechnung (etwa ein COP-Sensor).
  async _fetchHourly(entity, year, kind, importOnly = false) {
    const req = kind === 'power' ? this._statsRequest(entity, year, 'hour', ['mean'], { power: 'kW' })
      : kind === 'mean' ? this._statsRequest(entity, year, 'hour', ['mean'])
      : this._statsRequest(entity, year, 'hour', ['change'], { energy: 'kWh' });
    const res = await lutarymCallWS(this._hass, req);
    const b = lutarymMonthBounds(lutarymServerTz(this._hass), year);
    const sign = importOnly && this._config.gridImportNegative ? -1 : 1;
    const map = new Map();
    for (const r of res?.[entity] ?? []) {
      const v = Number(kind === 'energy' ? r.change : r.mean);
      if (!Number.isFinite(v)) continue;
      const ms = lutarymRowMs(r);
      if (lutarymMonthOf(b, ms) < 0) continue;
      map.set(ms, kind === 'power' && importOnly ? Math.max(0, v * sign) : v);
    }
    return map;
  }

  // Monatsenergie (kWh) einer Entity, die Leistung oder Energie liefern
  // kann, je Jahr ein Feld mit zwoelf Werten. Leistung: Stundenmittel
  // integriert und je Monat summiert. Energie: 'change' je Monat. Fuer den
  // COP, wo Waermeseite und Stromseite beides sein koennen.
  async _fetchMonthlyEnergyYears(entity, years) {
    if (!this._entityIsPower(entity)) return this._fetchMain(years, entity);
    const tz = lutarymServerTz(this._hass);
    return Promise.all(years.map(async year => {
      const hours = await this._fetchHourly(entity, year, 'power');
      const b = lutarymMonthBounds(tz, year);
      const months = new Array(12).fill(null);
      for (const [ms, kwh] of hours) {
        const m = lutarymMonthOf(b, ms);
        months[m] = (months[m] ?? 0) + Math.max(0, kwh);
      }
      return months;
    }));
  }

  // Monatliche Spitzenleistung. Eigene Abfrage, weil Leistung eine andere
  // Messgroesse ist als die Energie der Haupt-Entity.
  _fetchPeakPowerYears(years) {
    return this._monthlyYears(this._config.powerEntity, years, ['max'], { power: 'kW' }, e => e.max ?? null);
  }

  // Gefahrene Kilometer je Monat - ein Zaehler wie der Energiesensor, also
  // 'change'. Die HA-Einheitenklasse heisst "distance" (nicht "length"):
  // mit falschem Schluessel bliebe ein Meilenzaehler unkonvertiert.
  _fetchDistanceYears(years) {
    return this._monthlyYears(this._config.distanceEntity, years, ['change'], { distance: 'km' }, e => e.change ?? null);
  }

  // Aussentemperatur je Monat: Mittel, Minimum und Maximum in einem Abruf.
  _fetchTemperatureMonthlyYears(years) {
    return this._monthlyYears(this._config.temperatureEntity, years, ['mean', 'min', 'max'], { temperature: '°C' },
      e => ({ mean: e.mean ?? null, min: e.min ?? null, max: e.max ?? null }));
  }

  // Tagesmittel der Aussentemperatur, nur laufendes Jahr. Tag und Monat
  // in Serverzeit, wie HA die Tage bildet.
  async _fetchTemperatureDaily(year) {
    const entity = this._config.temperatureEntity;
    const tz = lutarymServerTz(this._hass);
    const result = await lutarymCallWS(this._hass,
      this._statsRequest(entity, year, 'day', ['mean'], { temperature: '°C' }));
    const out = [];
    for (const s of result?.[entity] ?? []) {
      if (s.mean == null) continue;
      const w = lutarymWall(lutarymRowMs(s), tz);
      if (w.y !== year) continue;
      out.push({ month: w.mo, day: w.d, value: s.mean });
    }
    return out;
  }

  // Leitet Monatswerte {mean, min, max} aus den Tageswerten ab - fuer den
  // Fall, dass 'daily' auf einer schmalen Karte auf eine groebere Ansicht
  // zurueckfaellt. So braucht es keinen zweiten Abruf.
  static monthlyFromDaily(daily) {
    const byMonth = Array.from({ length: 12 }, () => []);
    (daily || []).forEach(p => { if (p.value != null) byMonth[p.month].push(p.value); });
    return byMonth.map(vals => {
      if (!vals.length) return null;
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      return { mean, min: Math.min(...vals), max: Math.max(...vals) };
    });
  }

  // ── Overview: Jahresverbrauch ──
  // Grundlage ist 'change' je Tag. Das braucht keinen Zaehlerstand vor dem
  // Abfragefenster und ist gegen Zaehlerwechsel unempfindlich. Gespeichert
  // werden auch die Tageswerte selbst: Monatsbalken, Abschlag-Vergleich und
  // Euro-Vergleich rechnet _ovModel daraus beim Zeichnen.

  // Wovon die Tageswerte abhaengen: Entity, manueller Vorjahreswert,
  // Zeitzone und Jahr.
  _ovKey() {
    const tz = lutarymServerTz(this._hass);
    const year = lutarymWall(Date.now(), tz).y;
    return 'ov|' + JSON.stringify([this._config.energy_entity, this._config.previous_year_kwh, tz, year]);
  }

  async _fetchOverview(force = false) {
    if (!this._hass || !this._config?.energy_entity) return;
    const key = this._ovKey();
    if (!force) {
      const hit = lutarymCacheGet(key);
      if (hit && this._dataKey !== key) {
        this._overviewData = hit.v;
        this._dataKey = key;
        this._render();
      }
      if (hit && !hit.stale && Date.now() - hit.t < LUT_OV_REFRESH) { this._lastFetch = hit.t; return; }
    }
    // Laufnummer: ein neuer Abruf ueberholt einen laufenden. Frueher wurde
    // der neue uebersprungen, solange der alte lief. Wechselte man im Editor
    // die Entity, blieb so bis zu 15 Minuten die Antwort fuer die ALTE
    // Entity stehen.
    const run = (this._ovRun = (this._ovRun || 0) + 1);
    this._lastFetch = Date.now();

    const entity = this._config.energy_entity;
    const tz     = lutarymServerTz(this._hass);
    const nowMs  = Date.now();
    const today  = lutarymWall(nowMs, tz);
    const year   = today.y;
    const jan1Prev   = lutarymAt(tz, year - 1, 0, 1);
    const jan1Cur    = lutarymAt(tz, year, 0, 1);
    const todayStart = lutarymAt(tz, year, today.mo, today.d);
    const todayPrev  = lutarymAt(tz, year - 1, today.mo, today.d);
    const manualPrev = this._config.previous_year_kwh;

    try {
      const result = await lutarymCallWS(this._hass, {
        type:          'recorder/statistics_during_period',
        start_time:    new Date(jan1Prev).toISOString(),
        end_time:      new Date(nowMs).toISOString(),
        statistic_ids: [entity],
        period:        'day',
        types:         ['change'],
        units:         { energy: 'kWh' }, // sonst rechnet ein Wh-/MWh-Zaehler die Kosten um Faktor 1000 falsch
      });
      const days = [];
      let current = 0, previous = 0, hasCur = false, hasPrev = false;
      let firstCur = null, firstPrev = null;
      for (const p of result?.[entity] ?? []) {
        const v = Number(p.change);
        if (!Number.isFinite(v) || v < 0) continue; // negativer Sprung = Zaehlerreset
        const ms = lutarymRowMs(p);
        if (ms >= jan1Cur) {
          current += v; hasCur = true;
          if (firstCur === null || ms < firstCur) firstCur = ms;
        } else if (ms >= jan1Prev) {
          previous += v; hasPrev = true;
          if (firstPrev === null || ms < firstPrev) firstPrev = ms;
        } else continue;
        days.push([ms, v]);
      }

      let data;
      if (!hasCur && !hasPrev) {
        data = { error: t(this._hass, 'ovNoStatsYet') };
      } else {
        // Vergleich mit dem gleichen Zeitraum des Vorjahres, und zwar ueber
        // volle Tage: 1. Januar bis gestern gegen 1. Januar bis zum selben
        // Kalendertag des Vorjahres. Der heutige Tag ist erst angebrochen
        // und stuende sonst gegen einen vollen Vorjahrestag.
        // Beginnen die Daten im Vorjahr erst spaeter (neuer Zaehler),
        // starten beide Zeitraeume an diesem Kalendertag - sonst stuende ein
        // volles laufendes Jahr gegen ein angebrochenes Vorjahr, und der
        // Vergleich zeigte einen Mehrverbrauch, den es nicht gibt.
        let cmpStartCur = jan1Cur, cmpStartPrev = jan1Prev;
        if (firstPrev !== null && firstPrev > jan1Prev) {
          const f = lutarymWall(firstPrev, tz);
          cmpStartPrev = lutarymAt(tz, year - 1, f.mo, f.d);
          cmpStartCur  = lutarymAt(tz, year, f.mo, f.d);
        }
        let currentCmp = 0, previousCmp = 0;
        for (const [ms, v] of days) {
          if (ms >= cmpStartCur && ms < todayStart) currentCmp += v;
          else if (ms >= cmpStartPrev && ms < todayPrev) previousCmp += v;
        }
        const hasCmp = hasPrev && cmpStartCur < todayStart && manualPrev == null;

        // "Sensor erst unterjaehrig vorhanden": kein Vorjahr und das
        // laufende Jahr beginnt nicht im Januar (Serverzeit).
        const partialYear = !hasPrev && firstCur !== null && lutarymWall(firstCur, tz).mo > 0;
        data = {
          year,
          at: nowMs,                 // Stand der Daten, Bezugszeit aller Anteile
          current,
          // Anzeigewert "Vorjahr": volles Vorjahr, bzw. die manuelle Vorgabe.
          previous: manualPrev ?? (hasPrev ? previous : null),
          // Vergleichswerte. Zu einer manuellen Jahresvorgabe gibt es keinen
          // Zeitraum - dann entfaellt der Prozentvergleich.
          currentCmp:  hasCmp ? currentCmp : null,
          previousYtd: hasCmp ? previousCmp : null,
          // Grenzen der beiden Vergleichszeitraeume, fuer die anteilige
          // Grundgebuehr im Euro-Vergleich.
          cmp: hasCmp ? [cmpStartCur, todayStart, cmpStartPrev, todayPrev] : null,
          partialYear,
          days,
        };
        lutarymCacheSet(key, data);
      }
      if (run !== this._ovRun) return;
      this._overviewData = data;
      this._dataKey = data.error ? null : key;
    } catch (e) {
      if (run !== this._ovRun) return;
      // Bald erneut versuchen, etwa wenn der Recorder nach einem Neustart
      // von Home Assistant noch nicht bereit ist. Frueher stand die
      // Fehlermeldung dann eine Viertelstunde.
      this._lastFetch = Date.now() - LUT_OV_REFRESH + LUT_RETRY;
      // Werte, die schon zu sehen sind, bleiben stehen.
      if (this._dataKey !== key) {
        this._overviewData = { error: t(this._hass, 'ovWsError', { msg: e?.message ?? String(e) }) };
      }
    } finally {
      if (run === this._ovRun) this._render();
    }
  }

  // ── Abrechnungszeitraum ──
  // Zaehlerstand zum Zeitpunkt T aus der Langzeitstatistik. Der Stundeneintrag
  // VOR T traegt in 'state' den letzten Stand dieser Stunde, also den Stand um
  // T. Ein iMSys meldet nur zweimal am Tag; dann ist das der Stand der
  // letzten Auslesung vor T, und genau der gilt bis zur naechsten. Gibt es vor
  // T nichts (Zaehler erst spaeter aufgezeichnet), nimmt die Karte den ersten
  // Stand danach und markiert ihn als ungefaehr.
  async _readingAt(entity, T) {
    const H = 3600 * 1000;
    const res = await lutarymCallWS(this._hass, {
      type:          'recorder/statistics_during_period',
      start_time:    new Date(T - 72 * H).toISOString(),
      end_time:      new Date(T + 72 * H).toISOString(),
      statistic_ids: [entity],
      period:        'hour',
      types:         ['state'],
      units:         { energy: 'kWh' },
    });
    let before = null, after = null;
    for (const r of res?.[entity] ?? []) {
      const v = Number(r.state);
      if (r.state == null || !Number.isFinite(v)) continue;
      const ms = lutarymRowMs(r);
      if (ms < T) { if (!before || ms > before.ms) before = { ms, v }; }
      else if (!after || ms < after.ms) after = { ms, v };
    }
    if (before) return { v: before.v, approx: false };
    if (after) return { v: after.v, approx: true };
    return null;
  }

  // Welcher Zeitraum wird gezeigt? Der laufende, oder - in den ersten
  // doneDays Tagen danach - noch der gerade abgeschlossene mit Endstand.
  _billingWindow() {
    const c = this._config;
    const tz = lutarymServerTz(this._hass);
    const now = Date.now();
    const p = lutarymBillingPeriod(tz, c.contractStart, now);
    if (p.k > 0 && c.doneDays > 0 && now < p.s + c.doneDays * 86400000) {
      const prev = { k: p.k - 1, s: lutarymAt(tz, c.contractStart.y + p.k - 1, c.contractStart.mo, c.contractStart.d), e: p.s };
      return { ...prev, done: true, nextStart: p.s };
    }
    return { ...p, done: now >= p.e, notStarted: now < p.s };
  }

  async _fetchBilling(force = false) {
    const c = this._config;
    if (!this._hass || !c?.entity || !c.contractStart) return;
    const w = this._billingWindow();
    const tz = lutarymServerTz(this._hass);
    const useManual = w.k === 0 && c.manualStart != null;
    const today = lutarymWall(Date.now(), tz);
    const key = 'bl|' + JSON.stringify([c.entity, c.startKey, useManual ? c.manualStart : null, tz, w.s, w.done,
      `${today.y}-${today.mo}-${today.d}`]);
    if (!force) {
      const hit = lutarymCacheGet(key);
      if (hit && this._dataKey !== key) {
        this._billingData = hit.v;
        this._dataKey = key;
        this._render();
      }
      if (hit && !hit.stale && Date.now() - hit.t < LUT_OV_REFRESH) { this._lastFetch = hit.t; return; }
    }
    const run = (this._blRun = (this._blRun || 0) + 1);
    this._lastFetch = Date.now();
    try {
      const [start, end, rest] = await Promise.all([
        useManual ? { v: c.manualStart, manual: true }
          : (w.notStarted ? null : this._readingAt(c.entity, w.s)),
        w.done ? this._readingAt(c.entity, w.e) : null,
        (w.done || w.notStarted) ? null : this._billingRestModel(c.entity, w).catch(() => null),
      ]);
      const data = { s: w.s, e: w.e, start, end, rest };
      lutarymCacheSet(key, data);
      if (run !== this._blRun) return;
      this._billingData = data;
      this._dataKey = key;
    } catch (e) {
      if (run !== this._blRun) return;
      this._lastFetch = Date.now() - LUT_OV_REFRESH + LUT_RETRY;
      if (this._dataKey !== key) {
        this._billingData = { error: t(this._hass, 'ovWsError', { msg: e?.message ?? String(e) }) };
      }
    } finally {
      if (run === this._blRun) this._render();
    }
  }

  // Wie viel kommt bis Vertragsende noch dazu? Linear hochgerechnet waere
  // es bei PV-Einspeisung im Dezember viel zu viel (der Sommer steckt im
  // Schnitt), beim Bezug mit Waermepumpe zu wenig. Deshalb saisonal:
  //  1. 'prev': die Tageswerte desselben Zeitraums im Vorjahr, von heute
  //     bis zum Vertragsende ein Jahr frueher (das ist genau der aktuelle
  //     Vertragsbeginn). Heute zaehlt nur mit dem noch offenen Tagesanteil.
  //  2. 'recent': fehlt das Vorjahr, der Tagesschnitt der letzten 30 Tage.
  //  3. sonst null - dann rechnet die Karte wie bisher linear.
  async _billingRestModel(entity, w) {
    const tz = lutarymServerTz(this._hass);
    const D = 86400000;
    const now = Date.now();
    const td = lutarymWall(now, tz);
    const todayStart = lutarymAt(tz, td.y, td.mo, td.d);
    const prevFrom = lutarymAt(tz, td.y - 1, td.mo, td.d);
    const prevTo = w.s;                       // Vertragsende minus ein Jahr
    const recentFrom = lutarymAt(tz, td.y, td.mo, td.d - 30);
    const from = Math.min(prevFrom, recentFrom);
    const res = await lutarymCallWS(this._hass, {
      type:          'recorder/statistics_during_period',
      start_time:    new Date(from).toISOString(),
      end_time:      new Date(todayStart - 1).toISOString(),
      statistic_ids: [entity],
      period:        'day',
      types:         ['change'],
      units:         { energy: 'kWh' },
    });
    let prevAfter = 0, prevToday = null, prevDays = 0, recentSum = 0, recentDays = 0;
    const prevTomorrow = lutarymAt(tz, td.y - 1, td.mo, td.d + 1);
    for (const r of res?.[entity] ?? []) {
      const v = Number(r.change);
      if (r.change == null || !Number.isFinite(v) || v < 0) continue;   // Luecke oder Zaehlerreset
      const ms = lutarymRowMs(r);
      if (ms >= prevFrom && ms < prevTo) {
        prevDays++;
        if (ms < prevTomorrow) prevToday = v; else prevAfter += v;
      }
      if (ms >= recentFrom && ms < todayStart) { recentSum += v; recentDays++; }
    }
    const needDays = Math.max(1, Math.round((prevTo - prevFrom) / D));
    if (prevTo > prevFrom && prevDays >= Math.max(1, Math.floor(needDays * 0.8))) {
      // Fehlende einzelne Tage mit dem Schnitt der vorhandenen auffuellen.
      const scale = needDays / prevDays;
      return { method: 'prev', after: prevAfter * scale, today: prevToday ?? (prevAfter / Math.max(1, prevDays - 1)), day: todayStart };
    }
    if (recentDays >= 7) return { method: 'recent', perDay: recentSum / recentDays };
    return null;
  }

  // Aktueller Zaehlerstand in kWh aus dem Zustand: zuerst der Echtzeitzaehler,
  // sonst der Hauptzaehler. Ein Wert unter dem Startstand gehoert nicht zu
  // diesem Zaehler und wird verworfen.
  _billingCurrent(minValue) {
    const hass = this._hass;
    const c = this._config;
    for (const id of [c.liveEntity, c.entity]) {
      const st = id && hass?.states?.[id];
      if (!st) continue;
      const f = lutarymKwhFactor(st.attributes?.unit_of_measurement);
      const v = Number(st.state);
      if (f == null || !Number.isFinite(v)) continue;
      const kwh = v * f;
      if (minValue != null && kwh < minValue - 0.001) continue;
      const ts = Date.parse(st.last_changed || st.last_updated || '');
      return { v: kwh, at: Number.isFinite(ts) ? ts : null };
    }
    return null;
  }

  // ── Rooms: Jahres-kWh je Raum und Gesamt ──
  // Alle Zaehler in EINEM Aufruf. Bei nach Bereichen gruppierten Raeumen
  // kommen leicht zwanzig Zaehler zusammen; einzeln abgefragt waeren das
  // ebenso viele Rundreisen.
  async _roomsYearKwhBatch(ids) {
    const list = [...new Set(ids.filter(Boolean))];
    const out = new Map();
    if (!list.length) return out;
    const tz = lutarymServerTz(this._hass);
    const year = lutarymWall(Date.now(), tz).y;
    const b = lutarymMonthBounds(tz, year);
    const result = await lutarymCallWS(this._hass,
      this._statsRequest(list, year, 'month', ['change'], { energy: 'kWh' }));
    for (const id of list) {
      const pts = (result?.[id] ?? []).filter(p => lutarymMonthOf(b, lutarymRowMs(p)) >= 0);
      if (!pts.length) { out.set(id, null); continue; }
      // 0 kWh ist ein Messwert, kein "keine Daten": ein Raum ohne Verbrauch
      // zeigt 0 statt eines Strichs.
      out.set(id, pts.reduce((a, p) =>
        a + (typeof p.change === 'number' && p.change >= 0 ? p.change : 0), 0));
    }
    return out;
  }

  // Bereichszuordnung, siehe lutarymLoadAreas: aus dem hass-Objekt oder
  // ueber die Registry-Abfragen, fuer alle Karten geteilt.
  async _loadAreas() {
    if (this._areaOf) return this._areaOf;
    try {
      this._areaOf = await lutarymLoadAreas(this._hass);
      return this._areaOf;
    } catch (e) {
      // Aeltere Kerne oder eingeschraenkte Rechte: ohne Bereiche faellt die
      // Erkennung auf eine Zeile je Zaehler zurueck.
      console.warn('[energy-charts-by-lutarym] Bereichsregistry nicht lesbar', e);
      this._areaOf = null;
      this._areaFailed = true;
      return null;
    }
  }

  // Gewuenschte Spaltenzahl, begrenzt durch die verfuegbare Breite. Unter
  // etwa 220px je Spalte wird die Zeile unleserlich, deshalb faellt die
  // Karte auf schmalen Dashboards von selbst auf weniger Spalten zurueck -
  // dieselbe Abstufung wie bei der Temperaturlinie.
  _roomColumns() {
    const want = this._config?.roomsColumns || 1;
    if (want <= 1) return 1;
    const px = this._width || 0;
    if (!px) return want;                 // Breite noch unbekannt
    return Math.max(1, Math.min(want, Math.floor(px / 220)));
  }

  // Die tatsaechlich anzuzeigenden Raeume. Bei aktiver Automatik ersetzt
  // die Erkennung die konfigurierte Liste; das Ergebnis wird gepuffert und
  // nur neu ermittelt, wenn sich Filter, Referenz-Entities oder die Zahl
  // der bekannten Entities aendern.
  _effectiveRooms() {
    const cfg = this._config;
    // Manuell gepflegte Raeume haben je eine Entity; intern arbeitet alles
    // mit Listen, damit ein Bereich mehrere Zaehler buendeln kann.
    if (!cfg?.roomsAuto) {
      return (cfg?.rooms || []).map(r => ({
        name: r.name,
        entities: r.entity ? [r.entity] : [],
        power_entities: r.power_entity ? [r.power_entity] : [],
      }));
    }
    if (!this._hass?.states) return [];
    const sig = [cfg.autoInclude, cfg.autoExclude, cfg.total_entity,
                 cfg.pvEntity, cfg.feedinEntity,
                 this._areaOf ? this._areaOf.size : (this._areaFailed ? 'x' : '-'),
                 Object.keys(this._hass.states).length].join('|');
    if (this._autoSig !== sig) {
      this._autoSig = sig;
      this._autoRooms = lutarymDetectRooms(this._hass, {
        include: cfg.autoInclude,
        // Die Karte wertet Gesamt-, PV- und Einspeisezaehler bereits an
        // anderer Stelle aus. Als Raum gezaehlt wuerden sie die Anteile
        // unbrauchbar machen.
        exclude: [cfg.autoExclude, cfg.total_entity, cfg.pvEntity, cfg.feedinEntity]
          .filter(Boolean).join(','),
        areaOf: this._areaOf,
        flatFallback: this._areaFailed === true,
      });
    }
    return this._autoRooms || [];
  }

  // Wovon die Raumwerte abhaengen. Nur aus der Konfiguration, damit der
  // Zwischenspeicher schon greift, bevor die Bereiche geladen sind.
  _rmKey() {
    const c = this._config;
    const tz = lutarymServerTz(this._hass);
    const year = lutarymWall(Date.now(), tz).y;
    return 'rm|' + JSON.stringify([c.total_entity, c.pvEntity, c.feedinEntity, c.roomsAuto,
      c.autoInclude, c.autoExclude, c.roomsAuto ? null : c.rooms.map(r => [r.name, r.entity, r.power_entity]), tz, year]);
  }

  async _fetchRooms(force = false) {
    if (!this._hass || !this._config) return;
    // Laufnummer wie bei der Uebersicht: ein neuer Abruf ueberholt einen
    // laufenden, statt uebersprungen zu werden.
    const run = (this._rmRun = (this._rmRun || 0) + 1);
    this._lastFetch = Date.now();
    const key = this._rmKey();
    const needAreas = () => this._config.roomsAuto && !this._areaOf && !this._areaFailed;
    if (!force) {
      const hit = lutarymCacheGet(key);
      if (hit && this._dataKey !== key) {
        this._roomsData = hit.v;
        this._dataKey = key;
        this._render();
      }
      if (hit && !hit.stale && Date.now() - hit.t < LUT_OV_REFRESH) {
        this._lastFetch = hit.t;
        // Bereiche trotzdem nachladen: sie braucht die Hoehenschaetzung.
        if (needAreas()) this._loadAreas().then(() => { this._autoSig = null; });
        return;
      }
    }
    // Bereichszuordnung muss vor der Erkennung stehen, sonst gruppiert der
    // erste Durchlauf noch nicht.
    if (needAreas()) {
      await this._loadAreas();
      this._autoSig = null;
      if (run !== this._rmRun) return;
    }
    if (!this._config.total_entity && !this._effectiveRooms().length) { this._render(); return; }
    const roomList = this._effectiveRooms();
    try {
      const wantPv = !!(this._config.total_entity && this._config.pvEntity && this._config.feedinEntity);
      // Referenzzaehler und saemtliche Raumzaehler in einem Aufruf.
      const refs = [this._config.total_entity,
                    wantPv ? this._config.pvEntity : '',
                    wantPv ? this._config.feedinEntity : ''].filter(Boolean);
      const kwh = await this._roomsYearKwhBatch(
        [...refs, ...roomList.flatMap(r => r.entities)]);
      const grid = this._config.total_entity ? (kwh.get(this._config.total_entity) ?? null) : null;
      const pv   = wantPv ? (kwh.get(this._config.pvEntity) ?? null) : null;
      const feed = wantPv ? (kwh.get(this._config.feedinEntity) ?? null) : null;
      // Ein Raum kann mehrere Zaehler buendeln; null heisst "keine Daten",
      // deshalb wird erst summiert, wenn wenigstens einer Werte liefert.
      const roomKwh = roomList.map(r => {
        let sum = null;
        for (const id of r.entities) {
          const v = kwh.get(id);
          if (v != null) sum = (sum ?? 0) + v;
        }
        return sum;
      });
      // True house consumption = grid import + PV self-consumed (PV − feed-in).
      let totalKwh = grid;
      let pvSelf = null;
      if (wantPv && grid !== null && pv !== null && feed !== null) {
        pvSelf = Math.max(0, pv - feed);
        totalKwh = Math.max(0, grid + pvSelf);
      }
      const data = {
        total: totalKwh,
        hasTotal: !!this._config.total_entity,
        grid: wantPv ? grid : null,
        pvSelf,
        // name und power_entity mitfuehren: die Zuordnung ueber den Index
        // brach, sobald im Editor waehrend des laufenden Abrufs ein Raum
        // eingefuegt oder entfernt wurde.
        rooms: roomList.map((r, i) => ({
          name: r.name, power_entities: r.power_entities, kwh: roomKwh[i],
        })),
      };
      lutarymCacheSet(key, data);
      if (run !== this._rmRun) return;
      this._roomsData = data;
      this._dataKey = key;
    } catch (e) {
      if (run !== this._rmRun) return;
      this._lastFetch = Date.now() - LUT_OV_REFRESH + LUT_RETRY;
      if (this._dataKey !== key) {
        this._roomsData = { error: t(this._hass, 'rmWsError', { msg: e?.message ?? String(e) }) };
      }
    } finally {
      if (run === this._rmRun) this._render();
    }
  }

  _ovFmt(v, minD, maxD) {
    return lutarymFmt(this._hass, v, minD, maxD ?? minD);
  }

  // Wovon die Balkenwerte abhaengen.
  _barKey() {
    const c = this._config;
    const tz = lutarymServerTz(this._hass);
    const year = lutarymWall(Date.now(), tz).y;
    return 'bar|' + JSON.stringify([c.card_type, c.entity, c.gridEntity, c.gridImportNegative,
      c.heatEntity2, c.copMode, c.copEntity, c.powerEntity, c.temperatureEntity, c.tempMode,
      c.distanceEntity, c.yearsBack, c.statMode, tz, year]);
  }

  _applyBarData(v) {
    this._seriesYears   = v.years || [];
    this._seriesData    = v.series || [];
    this._ratioTotals   = v.totals || [];
    this._peakPowerData = v.peak || [];
    this._distanceData  = v.dist || [];
    this._temperatureDaily   = v.tempDaily || [];
    this._temperatureMonthly = v.tempMonthly || [];
  }

  async _fetchData(force = false) {
    if (!this._hass || !this._config) return;
    const key = this._barKey();
    if (!force) {
      const hit = lutarymCacheGet(key);
      if (hit && this._dataKey !== key) {
        this._applyBarData(hit.v);
        this._dataKey = key;
        this._loading = false;
        this._error = null;
        this._render();
      }
      if (hit && !hit.stale && Date.now() - hit.t < LUT_BAR_REFRESH) { this._lastFetch = hit.t; return; }
    }
    // Sofort stempeln: sonst sieht das gleich folgende hass-Update noch
    // _lastFetch === 0 und startet denselben Abruf ein zweites Mal.
    this._lastFetch = Date.now();
    // Laufnummer gegen Wettlaeufe: wechselt der Nutzer im Editor schnell
    // Typ oder Entity, laufen mehrere Abrufe parallel und der zuerst
    // gestartete koennte zuletzt antworten. Deshalb wird erst ganz am Ende,
    // nach der letzten Pruefung, irgendetwas an der Karte gesetzt.
    const runId = (this._fetchRun = (this._fetchRun || 0) + 1);
    // Stehen schon Werte fuer genau diese Einstellung da (aus dem
    // Zwischenspeicher), bleiben sie sichtbar, bis die frischen kommen.
    const showing = this._dataKey === key;
    if (!showing) {
      this._loading = true;
      this._error   = null;
      this._render();
    }

    const cfg    = this._config;
    const preset = this._preset;
    const currentYear = lutarymWall(Date.now(), lutarymServerTz(this._hass)).y;
    // aeltestes Jahr zuerst, laufendes Jahr zuletzt - die Balken stehen von
    // links (alt) nach rechts (neu).
    const years = [];
    for (let y = currentYear - cfg.yearsBack; y <= currentYear; y++) years.push(y);

    const wantPeak = !!(preset.supportsPeakPower && cfg.powerEntity);
    const wantDist = !!(preset.supportsDistanceLine && cfg.distanceEntity);
    const wantTemp = !!(preset.supportsTemperatureLine && cfg.temperatureEntity);
    try {
      // Alles parallel: Hauptreihe und die optionalen Linien haengen nicht
      // voneinander ab.
      const [main, peak, dist, temp] = await Promise.all([
        this._fetchSeries(years),
        wantPeak ? this._fetchPeakPowerYears(years) : [],
        wantDist ? this._fetchDistanceYears(years) : [],
        !wantTemp ? null
          : cfg.tempMode === 'daily'
            // Tageswerte nur fuers laufende Jahr - fuer jedes Vergleichsjahr
            // dazu waere nur Unruhe ueber den Balken, die den Jahres-
            // vergleich ohnehin leisten.
            ? this._fetchTemperatureDaily(currentYear)
            : this._fetchTemperatureMonthlyYears(years),
      ]);
      const v = {
        years, series: main.series, totals: main.totals, peak, dist,
        tempDaily:   (wantTemp && cfg.tempMode === 'daily') ? temp : [],
        tempMonthly: (wantTemp && cfg.tempMode !== 'daily') ? temp : [],
      };
      lutarymCacheSet(key, v);
      if (runId !== this._fetchRun) return; // ueberholt - nicht anzeigen
      this._applyBarData(v);
      this._dataKey = key;
      this._error = null;
    } catch (err) {
      if (runId !== this._fetchRun) return;
      console.error('[energy-charts-by-lutarym]', err);
      // Bald erneut versuchen statt erst in einer Stunde, etwa wenn der
      // Recorder nach einem Neustart noch nicht bereit ist.
      this._lastFetch = Date.now() - LUT_BAR_REFRESH + LUT_RETRY;
      if (!showing) this._error = err?.message ?? t(this._hass, 'unknownError');
    }
    this._loading = false;
    this._render();
  }

  // Monatsreihen aller Jahre, bei den Verhaeltnis-Presets samt den
  // Jahressummen von Zaehler und Nenner (fuer den gewichteten Jahreswert).
  async _fetchSeries(years) {
    const cfg = this._config;
    const preset = this._preset;
    if (cfg.copMode === 'entity') return this._fetchCopFromEntity(years);
    const ratioMode = preset.isRatio && cfg.gridEntity ? preset.ratioMode : null;

    if (ratioMode === 'marginal_hourly') {
      // Ladeeffizienz (wallbox_eff): netzfreier Anteil des Ladens, je STUNDE
      // gerechnet. Der Netzbezug einer Stunde deckt zuerst die Wallbox:
      //   netzfrei_h = max(0, wallbox_h - netzbezug_h)
      //   Monat %    = Sigma netzfrei_h / Sigma wallbox_h * 100
      // Ist der Netzsensor ein Leistungssensor, wird sein Stundenmittel in
      // Bezugsenergie umgerechnet.
      // Stunden ohne Netzwert fallen heraus. Frueher zaehlten sie als
      // Netzbezug 0, also als vollstaendig netzfrei: jede Luecke im
      // Netzsensor hob die Ladeeffizienz an.
      // Selten ausgelesene Netzzaehler (iMSys): siehe lutarymMarginalShare.
      const gridKind = this._entityIsPower(cfg.gridEntity) ? 'power' : 'energy';
      const totals = [];
      const series = await Promise.all(years.map(async (y, yi) => {
        const [wbHours, gridHours] = await Promise.all([
          this._fetchHourly(cfg.entity, y, 'energy'),
          this._fetchHourly(cfg.gridEntity, y, gridKind, true),
        ]);
        const tz = lutarymServerTz(this._hass);
        const b = lutarymMonthBounds(tz, y);
        const { free, total } = lutarymMarginalShare(b, tz, wbHours, gridHours);
        const freeYear  = free.reduce((s, v) => s + v, 0);
        const totalYear = total.reduce((s, v) => s + v, 0);
        totals[yi] = { num: freeYear, den: totalYear };
        return total.map((tot, m) => tot > 0 ? Math.min(100, (free[m] / tot) * 100) : null);
      }));
      return { series, totals };
    }

    if (ratioMode === 'quotient_monthly') {
      // COP/JAZ: erzeugte Waerme / verbrauchter Strom je Monat. Die Waerme
      // kann aus einer ODER zwei Quellen kommen (Heizung + Warmwasser),
      // damit sie zum Stromzaehler der ganzen Waermepumpe passt.
      const heatEntities = [cfg.gridEntity];
      if (cfg.heatEntity2) heatEntities.push(cfg.heatEntity2);
      // je Entity ein Abruf ueber alle Jahre; heatParts[Entity][Jahr]
      const [elec, heatParts] = await Promise.all([
        this._fetchMonthlyEnergyYears(cfg.entity, years),
        Promise.all(heatEntities.map(e => this._fetchMonthlyEnergyYears(e, years))),
      ]);
      const totals = [];
      const series = years.map((_, yi) => {
        let heatYear = 0, elecYear = 0;
        const months = new Array(12).fill(null).map((_, m) => {
          const e = elec[yi]?.[m];
          let h = null;
          for (const part of heatParts) {
            const v = part?.[yi]?.[m];
            if (v != null) h = (h ?? 0) + v;
          }
          if (e == null || e <= 0 || h == null || h <= 0) return null;
          heatYear += h;
          elecYear += e;
          return h / e;
        });
        // Jahreswert ist die Jahresarbeitszahl Sigma Waerme / Sigma Strom,
        // nicht der Durchschnitt der zwoelf Monats-COPs.
        totals[yi] = { num: heatYear, den: elecYear };
        return months;
      });
      return { series, totals };
    }

    if (ratioMode === 'complement_monthly') {
      // Eigenverbrauch: (PV - Einspeisung) / PV * 100, beides gemessene
      // Energie, monatlich. Beide Abrufe parallel, frueher nacheinander.
      const [base, other] = await Promise.all([
        this._fetchMain(years),
        this._fetchMain(years, cfg.gridEntity),
      ]);
      const totals = [];
      const series = base.map((denYear, yi) => {
        let pvYear = 0, selfYear = 0;
        const months = denYear.map((den, m) => {
          const o = other[yi]?.[m];
          if (den == null || den <= 0 || o == null) return null;
          const used = Math.max(0, Math.min(den, den - o));
          pvYear   += den;
          selfYear += used;
          return (used / den) * 100;
        });
        totals[yi] = { num: selfYear, den: pvYear };
        return months;
      });
      return { series, totals };
    }
    const base = await this._fetchMain(years);
    return { series: base, totals: years.map(() => null) };
  }

  // COP aus einer Entitaet der Waermepumpe.
  // Ein COP-Sensor ist ein Augenblickswert. Sein einfacher Zeitdurchschnitt
  // ist nicht die Jahresarbeitszahl, denn Stillstand zaehlt mit: zeigt der
  // Sensor dann 0, drueckt jede Stunde Stillstand den Monat nach unten,
  // haelt er den letzten Wert, zaehlt eine laufende Stunde mit hohem
  // Verbrauch nicht mehr als eine Stunde Stillstand.
  // Ist der Stromzaehler der Waermepumpe gesetzt, zaehlt deshalb jede
  // Stunde mit ihrem Stromverbrauch:
  //   COP_Monat = Sigma (COP_h * Strom_h) / Sigma Strom_h
  // Ist der COP innerhalb der Stunde gleich, ist das genau
  // Sigma Waerme / Sigma Strom, also dieselbe Groesse wie im Rechenmodus.
  // Stunden ohne COP-Wert fallen heraus. Ohne Stromzaehler bleibt der
  // Zeitdurchschnitt, wie HA ihn bildet, im Jahr zeitgewichtet.
  async _fetchCopFromEntity(years) {
    const cfg = this._config;
    const tz = lutarymServerTz(this._hass);
    if (cfg.entity) {
      const elecKind = this._entityIsPower(cfg.entity) ? 'power' : 'energy';
      const totals = [];
      const series = await Promise.all(years.map(async (y, yi) => {
        const [cop, elec] = await Promise.all([
          this._fetchHourly(cfg.copEntity, y, 'mean'),
          this._fetchHourly(cfg.entity, y, elecKind),
        ]);
        const b = lutarymMonthBounds(tz, y);
        const num = new Array(12).fill(0);
        const den = new Array(12).fill(0);
        let numYear = 0, denYear = 0;
        for (const [ms, e] of elec) {
          if (!(e > 0)) continue;
          const c = cop.get(ms);
          if (c === undefined) continue;
          const m = lutarymMonthOf(b, ms);
          num[m] += c * e;
          den[m] += e;
          numYear += c * e;
          denYear += e;
        }
        totals[yi] = { num: numYear, den: denYear };
        return num.map((n, m) => den[m] > 0 ? n / den[m] : null);
      }));
      return { series, totals };
    }
    const series = await this._monthlyYears(cfg.copEntity, years, ['mean'], null, e => e.mean ?? null);
    const now = Date.now();
    const totals = series.map((months, yi) => {
      const b = lutarymMonthBounds(tz, years[yi]);
      let num = 0, den = 0;
      months.forEach((v, m) => {
        if (v == null) return;
        const w = Math.max(0, Math.min(b[m + 1], now) - b[m]);
        num += v * w;
        den += w;
      });
      return { num, den };
    });
    return { series, totals };
  }

  // ── Helpers ───────────────────────────────────────────────────────

  _niceMax(val) {
    if (val <= 0) return 100;
    const mag = Math.pow(10, Math.floor(Math.log10(val)));
    for (const n of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
      if (n * mag >= val) return n * mag;
    }
    return 10 * mag;
  }

  // Like _niceMax, but for axes that need an explicit min too (e.g. outdoor
  // temperature, which regularly goes negative in winter) — pads a little
  // and rounds both ends to the nearest 5.
  _niceRange(minVal, maxVal) {
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 20];
    const span = Math.max(maxVal - minVal, 2);
    const pad  = Math.max(span * 0.15, 2);
    let lo = Math.floor((minVal - pad) / 5) * 5;
    let hi = Math.ceil((maxVal + pad) / 5) * 5;
    if (lo === hi) { lo -= 5; hi += 5; }
    return [lo, hi];
  }

  _layoutParams(px) {
    let lp;
    if (px < 280) {
      lp = { H: 160, pad: { top: 18, right: 6, bottom: 24, left: 34 },
             monthStyle: 'initial', barRatio: 0.7 };
    } else if (px < 420) {
      lp = { H: 185, pad: { top: 22, right: 8, bottom: 28, left: 42 },
             monthStyle: 'abbr', barRatio: 0.72 };
    } else if (px < 560) {
      lp = { H: 210, pad: { top: 24, right: 10, bottom: 30, left: 48 },
             monthStyle: 'abbr', barRatio: 0.74 };
    } else {
      lp = { H: 230, pad: { top: 28, right: 14, bottom: 34, left: 54 },
             monthStyle: 'abbr', barRatio: 0.76 };
    }
    return lp;
  }

  // Continuous scaling of the label font size based on the actual card
  // width AND height (instead of fixed steps) — text grows/shrinks
  // smoothly as the card is resized. A manually set label font size
  // (label_font_size) still overrides this fixed value.
  _labelFontSizes(px, H, defaultH) {
    if (this._config.labelFontSize) {
      const f = this._config.labelFontSize;
      return { fMonth: f, fAxis: f, fVal: f };
    }

    const widthScale  = px / 400;
    const heightScale = H / defaultH;
    const scale = Math.min(Math.max(Math.sqrt(widthScale * heightScale), 0.6), 2.2);

    const fMonth = Math.round(9 * scale);
    const fAxis  = Math.round(9 * scale);
    const fVal   = px < 240 ? 0 : Math.round(8 * scale);

    return { fMonth, fAxis, fVal };
  }

  // Height of title + summary row + chart padding — everything except the
  // actual chart. Needed to know how much of the total available card
  // height remains for the chart itself.
  _nonChartOverhead(px) {
    const titleFontSize = this._config.titleFontSize || 14;
    // Titel, Untertitel, Kacheln (mit Min/Max-Zeile im Bereichsmodus),
    // Diagrammabstand und gegebenenfalls der Jahresbalken.
    const headerH = 16 + titleFontSize * 1.3;
    const subH = 3 + 17;
    const nYears = this._seriesYears?.length || ((this._config.yearsBack ?? 1) + 1);
    const tilesH = 12 + (nYears > 1 ? 79 : 61) + (this._isRangeMode() ? 16 : 0) + 6;
    const chartPad = 4 + 10;
    const yearBarH = this._hasYearBar(px) ? 8 + 6 + 15 + 14 : 0;
    return headerH + subH + tilesH + chartPad + yearBarH;
  }

  // Hoehe der Diagrammflaeche.
  //
  // Zwei Quellen, beide fest: die Zeilenzahl aus der Konfiguration, wenn
  // im Sections-Dashboard eine vorgegeben ist, sonst die Vorgabe aus der
  // Kartenbreite. Die tatsaechlich gemessene Hoehe der Karte geht hier
  // NICHT ein - daraus zu rechnen hiesse, die eigene Ausgabe wieder als
  // Eingabe zu nehmen, und genau daran wuchs die Karte in Vorschauen
  // endlos. Zieht jemand die Karte groesser, aendert Home Assistant
  // grid_options.rows, und das kommt hier unten an.
  _effectiveChartHeight(defaultH, px) {
    const rows = this._config?.gridRows;
    if (!rows) return defaultH;
    // So rechnet das Sections-Raster selbst:
    // rows * (Zeilenhoehe + Zeilenabstand) - Zeilenabstand,
    // mit 56px und 8px als Vorgabe von Home Assistant.
    const slot = rows * (56 + 8) - 8;
    const available = slot - this._nonChartOverhead(px);
    const MIN_CHART_H = 100;
    return Math.max(MIN_CHART_H, Math.round(available));
  }

  // Color for a given year series: the last series (current year) uses
  // "color", the second-to-last (immediate previous year) uses "colorPrev"
  // unchanged, further-back years use increasingly transparent variants of
  // colorPrev so they stand out clearly from the previous year.
  _seriesColor(index, total) {
    const isCurrent = index === total - 1;
    if (isCurrent) return this._config.color;
    const distance = total - 1 - index; // 1 = immediate previous year, 2/3 = further back
    const FADE = { 1: '', 2: 'aa', 3: '77' };
    // Ueber lutarymWithAlpha, weil ein blosses Anhaengen nur bei sechs-
    // stelligem Hex funktioniert: aus "#888" wuerde "#888aa" und aus "grey"
    // "greyaa" - beides ungueltig, der Balken bliebe unsichtbar.
    return lutarymWithAlpha(this._config.colorPrev, FADE[distance] ?? '77');
  }

  // Blends a hex color with white to produce a pale preview/fallback
  // variant (e.g. for the "muted color" preview swatch in the editor,
  // since <input type="color"> can't represent transparency).
  static blendWithWhite(hex, alpha) {
    // Kurzform (#abc) zuerst ausschreiben, sonst liefert substring(4,6) ''
    // und parseInt daraus NaN - das Feld zeigte dann '#ff0fNaN'.
    const norm = lutarymNormHex(hex);
    if (!norm) return '#cccccc'; // benannte Farbe / rgb(): kein Hex ableitbar
    const h = norm.slice(1);
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    const mix = c => Math.round(c * alpha + 255 * (1 - alpha));
    return '#' + [mix(r), mix(g), mix(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  // ── SVG chart ─────────────────────────────────────────────────────────

  // Alle Zahlen der Uebersicht aus den Tageswerten. Bezugszeit ist der
  // Stand der Daten (data.at), nicht "jetzt": auch Werte aus dem
  // Zwischenspeicher passen so in sich zusammen.
  _ovModel() {
    const cfg = this._config;
    const d   = this._overviewData;
    const tz  = lutarymServerTz(this._hass);
    const feedin = cfg.direction === 'feedin';
    const year = d.year;
    const bC = lutarymMonthBounds(tz, year);
    const bP = lutarymMonthBounds(tz, year - 1);
    const at = Math.min(Math.max(d.at ?? Date.now(), bC[0]), bC[12] - 1);
    const lenC = bC[12] - bC[0];
    const lenP = bP[12] - bP[0];

    const price = cfg.price_per_kwh ?? 0;
    const prevPrice = cfg.previous_price_per_kwh ?? price;
    // Grundgebuehr je Jahr; jaehrlich geht vor monatlich. Fuers Vorjahr
    // gilt die eigene Angabe, sonst die aktuelle.
    const feeY = feedin ? 0
      : (cfg.base_fee_yearly ?? (cfg.base_fee_monthly != null ? cfg.base_fee_monthly * 12 : 0));
    const prevFeeY = feedin ? 0
      : (cfg.previous_base_fee_yearly
         ?? (cfg.previous_base_fee_monthly != null ? cfg.previous_base_fee_monthly * 12 : feeY));

    const energy = d.current * price;
    const fee = cfg.base_fee_mode === 'full' ? feeY : feeY * ((at - bC[0]) / lenC);
    const total = energy + fee;

    // Euro-Vergleich mit dem gleichen Zeitraum des Vorjahres: Energie mit
    // dem Preis des jeweiligen Jahres, Grundgebuehr anteilig fuer genau
    // diesen Zeitraum.
    let costPct = null;
    if (d.cmp && d.currentCmp != null && d.previousYtd != null) {
      const [sC, eC, sP, eP] = d.cmp;
      const cur  = d.currentCmp * price + feeY * ((eC - sC) / lenC);
      const prev = d.previousYtd * prevPrice + prevFeeY * ((eP - sP) / lenP);
      if (prev > 0) costPct = (cur - prev) / prev * 100;
    }
    const kwhPct = (d.currentCmp != null && d.previousYtd > 0)
      ? (d.currentCmp - d.previousYtd) / d.previousYtd * 100 : null;

    // Monatswerte in Euro. Monate ohne Tageswerte bleiben leer, statt nur
    // die Grundgebuehr als Balken zu zeigen.
    const kC = new Array(12).fill(null), kP = new Array(12).fill(null);
    for (const [ms, v] of d.days || []) {
      let m = lutarymMonthOf(bC, ms);
      if (m >= 0) { if (ms <= at) kC[m] = (kC[m] ?? 0) + v; continue; }
      m = lutarymMonthOf(bP, ms);
      if (m >= 0) kP[m] = (kP[m] ?? 0) + v;
    }
    const curMonth = lutarymMonthOf(bC, at);
    const monthCur = kC.map((k, m) => (k == null || m > curMonth) ? null
      : k * price + feeY * ((Math.min(bC[m + 1], at) - bC[m]) / lenC));
    const monthPrev = kP.map((k, m) => k == null ? null
      : k * prevPrice + prevFeeY * ((bP[m + 1] - bP[m]) / lenP));

    // Abschlag: bezahlt gegen aufgelaufen im Abrechnungsjahr. Gezaehlt wird
    // je angefangenem Monat ab dem Abrechnungsbeginn. Aufgelaufen ist die
    // Energie seit Abrechnungsbeginn zum aktuellen Preis plus die anteilige
    // Grundgebuehr.
    let pay = null;
    const amount = cfg.monthly_payment;
    if (!feedin && amount > 0) {
      const w = lutarymWall(at, tz);
      const m0 = (cfg.billing_start_month || 1) - 1;
      const y0 = w.mo >= m0 ? w.y : w.y - 1;
      const start = lutarymAt(tz, y0, m0, 1);
      const end = lutarymAt(tz, y0 + 1, m0, 1);
      const months = (w.y - y0) * 12 + (w.mo - m0) + 1;
      let kwh = 0;
      for (const [ms, v] of d.days || []) if (ms >= start && ms <= at) kwh += v;
      const accrued = kwh * price + feeY * ((at - start) / (end - start));
      const paid = months * amount;
      pay = { amount, perYear: amount * 12, months, paid, accrued, saldo: paid - accrued, start, m0 };
    }
    // Bezugslinie im Diagramm: der Abschlag, bei der Einspeisung die
    // monatliche Einzahlung (Verguetung bisher geteilt durch 12).
    const ref = feedin ? (total / 12) : (amount > 0 ? amount : null);
    return { feedin, year, at, total, energy, fee, costPct, kwhPct, monthCur, monthPrev, curMonth, ref, pay };
  }

  // Monatsbalken: Vorjahr grau links, laufendes Jahr in der Kartenfarbe
  // rechts, die Bezugslinie gestrichelt. Je Monat eine unsichtbare Flaeche
  // mit Hinweis.
  _ovChart(M, accent) {
    const hass = this._hass;
    const lang = lutarymLang(hass);
    const cur = M.monthCur, prev = M.monthPrev;
    const W = Math.max(220, Math.round((this._width || 420) - 38));
    const H = 156, T = 8, B = 20, R = 2;
    const vals = [...cur, ...prev].filter(v => v != null && v > 0);
    if (M.ref != null && M.ref > 0) vals.push(M.ref);
    const maxV = vals.length ? Math.max(...vals) : 1;
    const step = lutarymNiceStep(maxV / 3);
    const top = Math.max(step, Math.ceil(maxV / step - 1e-9) * step);
    const dec = step >= 1 ? 0 : (step >= 0.1 ? 1 : 2);
    const ticks = [];
    for (let i = 0; i * step <= top + step / 2; i++) ticks.push(i * step);
    const labels = ticks.map(v => lutarymFmt(hass, v, dec, dec));
    const L = Math.max(24, Math.max(...labels.map(l => l.length)) * 6 + 10);
    const pw = W - L - R, ph = H - T - B, band = pw / 12;
    const y = v => T + ph - (Math.max(0, v) / top) * ph;
    const names = W < 340 ? MONTHS_INITIAL[lang] : MONTHS_ABBR[lang];
    const full = MONTHS_ABBR[lang];
    const hasPrev = prev.some(v => v != null);
    const bw = Math.max(3, Math.min(9, band * 0.31)), gap = 2;
    const r = Math.min(3, bw / 2);
    const bar = (x, v, fill, extra = '') => {
      const h = Math.max(1.5, y(0) - y(v));
      const yt = y(0) - h, yb = y(0);
      const rr = Math.min(r, h);
      return `<path d="M${x.toFixed(1)},${yb.toFixed(1)}V${(yt + rr).toFixed(1)}Q${x.toFixed(1)},${yt.toFixed(1)} ${(x + rr).toFixed(1)},${yt.toFixed(1)}H${(x + bw - rr).toFixed(1)}Q${(x + bw).toFixed(1)},${yt.toFixed(1)} ${(x + bw).toFixed(1)},${(yt + rr).toFixed(1)}V${yb.toFixed(1)}Z" fill="${fill}"${extra}/>`;
    };
    const money = v => `${lutarymFmt(hass, v, 2, 2)} ${lutarymEsc(this._config.currency || 'EUR')}`;
    let s = '';
    ticks.forEach((v, i) => {
      const yy = y(v).toFixed(1);
      s += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="var(--divider-color, rgba(128,128,128,.25))" stroke-width="1"${v === 0 ? '' : ' stroke-opacity=".6"'}/>`;
      s += `<text x="${L - 7}" y="${(+yy + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--secondary-text-color)">${labels[i]}</text>`;
    });
    let hits = '';
    for (let m = 0; m < 12; m++) {
      const cx = L + band * m + band / 2;
      if (prev[m] != null && prev[m] > 0) s += bar(cx - gap / 2 - bw, prev[m], LUT_OV_PREV_COLOR);
      if (cur[m] != null && cur[m] > 0) {
        const x = hasPrev ? cx + gap / 2 : cx - bw / 2;
        s += bar(x, cur[m], accent, m === M.curMonth ? ' fill-opacity=".6"' : '');
      }
      s += `<text x="${cx.toFixed(1)}" y="${H - 5}" text-anchor="middle" font-size="10" fill="var(--secondary-text-color)">${names[m]}</text>`;
      const parts = [];
      if (cur[m] != null) parts.push(`${full[m]} ${M.year}: ${money(cur[m])}`);
      if (prev[m] != null) parts.push(`${full[m]} ${M.year - 1}: ${money(prev[m])}`);
      if (parts.length) {
        hits += `<rect class="lut-tt" data-tooltip="${EnergyChartsByLutarym.escAttr(parts.join(', '))}" x="${(L + band * m).toFixed(1)}" y="${T}" width="${band.toFixed(1)}" height="${ph.toFixed(1)}" fill="transparent"/>`;
      }
    }
    if (M.ref != null && M.ref > 0) {
      const yr = y(M.ref).toFixed(1);
      s += `<line x1="${L}" x2="${W - R}" y1="${yr}" y2="${yr}" stroke="var(--primary-text-color)" stroke-opacity=".7" stroke-width="1.5" stroke-dasharray="5 4"/>`;
    }
    return { svg: `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;height:auto" role="img" aria-label="${lutarymEsc(presetInfo(hass, this._config.card_type).title)}">${s}${hits}</svg>`, hasPrev };
  }

  _renderOverview() {
    const hass = this._hass;
    const cfg  = this._config;
    const data = this._overviewData;
    // Freitextfelder werden per Template-String ins Markup geschrieben -
    // ohne Escaping zerlegt ein "&" oder "<" im Titel die Karte.
    const currency = lutarymEsc(cfg.currency || 'EUR');
    const feedin = cfg.direction === 'feedin';
    const titleText = lutarymEsc(cfg.title ?? presetInfo(hass, cfg.card_type).title);
    const accent = this._preset?.color || '#0ea5e9';
    const NB = ' ';
    const money = v => `${this._ovFmt(v, 2)}${NB}${currency}`;
    const kwh = v => `${this._ovFmt(v, 0, 1)}${NB}kWh`;
    // Pfeil, Betrag und Bewertung: mehr Kosten oder weniger Einnahmen sind
    // ungünstig (rot), das Gegenteil günstig (grün).
    const delta = v => {
      if (Math.abs(v) < 0.05) return `<span>±${NB}${this._ovFmt(0, 1)}${NB}%</span>`;
      const up = v > 0;
      const good = feedin ? up : !up;
      return `<span class="${good ? 'good' : 'bad'}">${up ? '▲' : '▼'}${NB}${this._ovFmt(Math.abs(v), 1)}${NB}%</span>`;
    };

    let inner;
    if (!cfg.energy_entity) {
      inner = `<div class="ov-hero">…</div><div class="ov-lab">${t(hass, 'notConfigured')}</div>`;
    } else if (!data) {
      inner = `<div class="ov-hero">…</div><div class="ov-lab">${t(hass, 'ovLoadingData')}</div>`;
    } else if (data.error) {
      inner = `<div class="ov-hero">!</div><div class="ov-lab">${lutarymEsc(data.error)}</div>`;
    } else {
      const M = this._ovModel();
      const year = M.year;
      const top = `<div class="ov-top">
          <div class="ov-main">
            <div class="ov-lab">${t(hass, feedin ? 'ofRevenueLabel' : 'ovCostLabel', { year })}</div>
            <div class="ov-hero">${money(M.total)}</div>
          </div>
          ${M.costPct != null ? `<div class="ov-delta"><div class="ov-dv">${delta(M.costPct)}</div><div class="ov-dn">${t(hass, 'ovVsPrevPeriod', { year: year - 1 })}</div></div>` : ''}
        </div>`;
      const ch = this._ovChart(M, accent);
      const legend = `<div class="ov-legend">
          <span><i class="ov-sw" style="background:${accent}"></i>${year}</span>
          ${ch.hasPrev ? `<span><i class="ov-sw" style="background:${LUT_OV_PREV_COLOR}"></i>${year - 1}</span>` : ''}
          ${M.ref != null && M.ref > 0 ? `<span><i class="ov-dash"></i>${t(hass, feedin ? 'ofLegendMonthly' : 'ovLegendPayment', { amount: money(M.ref) })}</span>` : ''}
        </div>`;

      let payment = '';
      if (M.pay) {
        const P = M.pay;
        const due = P.saldo < -0.005;
        let since = '';
        if (P.m0 !== 0) {
          let label;
          try {
            label = new Intl.DateTimeFormat(lutarymLang(hass), { month: 'long', year: 'numeric', timeZone: lutarymServerTz(hass) || undefined }).format(new Date(P.start));
          } catch (e) {
            label = new Intl.DateTimeFormat(lutarymLang(hass), { month: 'long', year: 'numeric' }).format(new Date(P.start));
          }
          since = `<div class="ov-cap">${t(hass, 'ovBillingFrom', { month: lutarymEsc(label) })}</div>`;
        }
        payment = `<div class="ov-div"></div>
          <div class="ov-h2"><b>${t(hass, 'ovPaymentHead', { amount: money(P.amount) })}</b><span>${t(hass, 'ovPaymentYear', { amount: money(P.perYear) })}</span></div>
          ${since}
          <div class="ov-cols">
            <div><div class="ov-cl">${P.months === 1 ? t(hass, 'ovPaidOne') : t(hass, 'ovPaidMany', { n: P.months })}</div><div class="ov-cv">${money(P.paid)}</div></div>
            <div><div class="ov-cl">${t(hass, 'ovAccrued')}</div><div class="ov-cv">${money(P.accrued)}</div></div>
            <div class="r ${due ? 'bad' : 'good'}"><div class="ov-cl"><ha-icon class="ov-ic" icon="${due ? 'mdi:alert-circle-outline' : 'mdi:check-circle-outline'}"></ha-icon>${t(hass, due ? 'ovBalanceDue' : 'ovBalanceCredit')}</div><div class="ov-cv">${money(Math.abs(P.saldo))}</div></div>
          </div>`;
      }

      const prevText = (data.previous !== null && data.previous > 0) ? kwh(data.previous) : '–';
      const pair = `<div class="ov-div"></div>
        <div class="ov-pair">
          <div><div class="ov-cl">${t(hass, feedin ? 'ofFeedinLabel' : 'ovConsumptionLabel', { year })}</div>
            <div class="ov-pv">${kwh(data.current)}${M.kwhPct != null ? `<span class="d">${delta(M.kwhPct)}</span>` : ''}</div></div>
          <div class="r"><div class="ov-cl">${t(hass, 'ovPreviousYearLabel', { year: year - 1 })}</div><div class="ov-pv">${prevText}</div></div>
        </div>`;
      const note = data.partialYear
        ? `<div class="ov-note">${t(hass, feedin ? 'ofPartialYearNote' : 'ovPartialYearNote')}</div>` : '';
      inner = `${top}<div class="ov-chart">${ch.svg}</div>${legend}${payment}${pair}${note}`;
    }

    this.shadowRoot.innerHTML = `
      <style>
        /* Keine feste Hoehe und kein min-height:100%: dieses Preset meldet
           rows:auto und bestimmt seine Hoehe aus dem Inhalt. Haengt die
           Hoehe des Rahmens umgekehrt am Inhalt - etwa in einer Vorschau -,
           triebe sich die Karte mit einer Prozenthoehe selbst nach oben. */
        :host { display:block; width:100%; box-sizing:border-box; ${this._appearanceCSSVars()} }
        ha-card { width:100%; box-sizing:border-box; padding:16px 18px; }
        .ov-title { font-size:${cfg.titleFontSize}px; font-weight:500; color:var(--secondary-text-color); margin-bottom:12px; }
        .ov-top { display:flex; justify-content:space-between; align-items:flex-start; gap:14px; }
        .ov-main { min-width:0; }
        .ov-lab { font-size:.8rem; color:var(--secondary-text-color); }
        .ov-hero { font-size:2rem; font-weight:600; line-height:1.1; margin-top:3px; letter-spacing:-.01em; color:var(--primary-text-color); font-variant-numeric:tabular-nums; white-space:nowrap; }
        .ov-delta { text-align:right; padding-top:18px; flex:0 1 auto; min-width:0; }
        .ov-dv { font-size:1.15rem; font-weight:600; line-height:1.1; font-variant-numeric:tabular-nums; white-space:nowrap; }
        .ov-dn { font-size:.72rem; color:var(--secondary-text-color); margin-top:3px; }
        .good { color:var(--success-color, #2e7d32); }
        .bad { color:var(--error-color, #c62828); }
        .ov-chart { margin:14px 0 2px; }
        .ov-legend { display:flex; flex-wrap:wrap; gap:6px 16px; font-size:.75rem; color:var(--secondary-text-color); margin-top:4px; }
        .ov-legend span { display:inline-flex; align-items:center; gap:6px; }
        .ov-sw { width:10px; height:10px; border-radius:2px; display:inline-block; }
        .ov-dash { width:16px; height:0; border-top:1.5px dashed var(--primary-text-color); opacity:.7; display:inline-block; }
        .ov-div { height:1px; background:var(--divider-color, rgba(128,128,128,.2)); margin:14px 0; }
        .ov-h2 { display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:4px 12px; font-size:.9rem; margin-bottom:10px; }
        .ov-h2 b { font-weight:500; color:var(--primary-text-color); }
        .ov-h2 span { color:var(--secondary-text-color); font-size:.8rem; }
        .ov-cap { font-size:.75rem; color:var(--secondary-text-color); margin:-4px 0 10px; }
        .ov-cols { display:flex; justify-content:space-between; flex-wrap:wrap; gap:10px 14px; }
        .ov-cl { font-size:.75rem; color:var(--secondary-text-color); display:flex; align-items:center; gap:5px; white-space:nowrap; min-height:16px; }
        .ov-cv { font-size:1.05rem; font-weight:600; margin-top:4px; white-space:nowrap; font-variant-numeric:tabular-nums; color:var(--primary-text-color); }
        .ov-cols .r { text-align:right; }
        .ov-cols .r .ov-cl, .ov-pair .r .ov-cl { justify-content:flex-end; }
        .ov-cols .bad .ov-cl, .ov-cols .bad .ov-cv { color:var(--error-color, #c62828); }
        .ov-cols .good .ov-cl, .ov-cols .good .ov-cv { color:var(--success-color, #2e7d32); }
        .ov-ic { --mdc-icon-size:16px; width:16px; height:16px; flex:none; }
        .ov-pair { display:flex; justify-content:space-between; align-items:flex-end; gap:14px; }
        .ov-pv { font-size:1.05rem; font-weight:600; margin-top:3px; white-space:nowrap; font-variant-numeric:tabular-nums; color:var(--primary-text-color); }
        .ov-pv .d { font-size:.85rem; margin-left:8px; }
        .ov-pair .r { text-align:right; }
        .ov-pair .r .ov-pv { font-weight:500; color:var(--secondary-text-color); }
        .ov-note { font-size:.75rem; color:var(--secondary-text-color); margin-top:8px; font-style:italic; }
        ${LUT_TOOLTIP_CSS}
      </style>
      <ha-card>
        <div class="ov-title">${titleText}</div>
        ${inner}
        <div class="lut-tooltip" id="lutTooltip"></div>
      </ha-card>`;
    this._attachTooltipHandlers();
  }

  _renderBilling() {
    const hass = this._hass;
    const cfg  = this._config;
    const data = this._billingData;
    const tz   = lutarymServerTz(hass);
    const lang = lutarymLang(hass);
    const accent = cfg.color || this._preset?.color || '#f97316';
    const titleText = lutarymEsc(cfg.title ?? presetInfo(hass, cfg.card_type).title);
    const NB = ' ';
    const num = v => lutarymFmt(hass, v, 1, 1);
    const dateFmt = (ms, opts) => {
      try { return new Intl.DateTimeFormat(lang, { ...opts, timeZone: tz || undefined }).format(new Date(ms)); }
      catch (e) { return new Intl.DateTimeFormat(lang, opts).format(new Date(ms)); }
    };
    const day = ms => dateFmt(ms, { day: '2-digit', month: '2-digit', year: 'numeric' });
    const monthYear = ms => { const w = lutarymWall(ms, tz); return lang === 'ja' ? `${w.y}年${w.mo + 1}月` : `${MONTHS_ABBR[lang][w.mo]} ${w.y}`; };

    // Kachelgrund: bei fester Hell-/Dunkel-Einstellung passend dazu, sonst
    // aus dem Theme.
    const tileBg = cfg.appearance === 'light' ? 'rgba(0,0,0,.045)'
      : cfg.appearance === 'dark' ? 'rgba(255,255,255,.05)'
      : 'var(--secondary-background-color, rgba(128,128,128,.08))';
    let inner;
    if (!cfg.entity) {
      inner = `<div class="bl-msg">${t(hass, 'notConfigured')}</div>`;
    } else if (!cfg.contractStart) {
      inner = `<div class="bl-msg">${t(hass, 'blNoStart')}</div>`;
    } else if (!data) {
      inner = `<div class="bl-msg">${t(hass, 'ovLoadingData')}</div>`;
    } else if (data.error) {
      inner = `<div class="bl-msg">${lutarymEsc(data.error)}</div>`;
    } else {
      const w = this._billingWindow();
      const now = Date.now();
      const S = data.s, E = data.e;
      const lastDay = E - 1;                       // letzter Vertragstag
      const start = data.start;
      const end = data.end;
      const done = !!end && now >= E;
      const cur = this._billingCurrent(start?.v);
      const span = Math.max(1, E - S);
      const frac = done ? 1 : Math.min(1, Math.max(0, (now - S) / span));
      const totalDays = Math.round(span / 86400000);
      const consumed = start ? (done ? end.v - start.v : (cur ? cur.v - start.v : null)) : null;
      // Rest bis Vertragsende: saisonal aus dem Vorjahr bzw. den letzten 30
      // Tagen (siehe _billingRestModel), sonst linear.
      const R = data.rest;
      let restKwh = null, fcMethod = 'linear';
      if (!done && consumed != null) {
        const D = 86400000;
        if (R?.method === 'prev' && now >= R.day && now < R.day + D) {
          restKwh = R.after + R.today * (1 - (now - R.day) / D);
          fcMethod = 'prev';
        } else if (R?.method === 'recent' || (R?.method === 'prev')) {
          // Tageswechsel seit dem Abruf: bis zum naechsten Abruf mit dem
          // Tagesschnitt weiterrechnen.
          const perDay = R.method === 'recent' ? R.perDay : (R.after + R.today) / Math.max(1, (E - R.day) / D);
          restKwh = perDay * Math.max(0, E - now) / D;
          fcMethod = R.method;
        } else if (frac >= 0.02) {
          restKwh = consumed / frac - consumed;
        }
      }
      const projected = restKwh != null ? consumed + restKwh : null;
      const endForecast = projected != null ? start.v + projected : null;
      const remaining = Math.max(0, Math.ceil((E - Math.max(now, S)) / 86400000));
      const perDay = (consumed != null && frac > 0) ? consumed / (frac * span / 86400000) : null;

      const badge = (txt, solid) => `<span class="bl-badge${solid ? ' solid' : ''}">${txt}</span>`;
      const val = (v, approx) => v == null
        ? `<span class="bl-val dim pend">${t(hass, 'blPending')}</span>`
        : `<span class="bl-val${approx ? ' dim' : ''}">${approx ? '≈' + NB : ''}${num(v)}</span><span class="bl-unit">kWh</span>`;

      const startBadge = !start ? '' : start.manual ? badge(t(hass, 'blManual'), false)
        : badge(t(hass, 'blRead'), true);
      const startTile = `<div class="bl-tile">
          <div class="bl-th"><span>${t(hass, 'blStart')}</span>${startBadge}</div>
          <div class="bl-date">${day(S)}</div>
          <div class="bl-vl"${start?.approx ? ` title="${lutarymEsc(t(hass, 'blApproxHint'))}"` : ''}>${val(start ? start.v : null, start?.approx)}</div>
        </div>`;
      const endTile = `<div class="bl-tile${done ? '' : ' open'}">
          <div class="bl-th"><span>${t(hass, 'blEnd')}</span>${done ? badge(t(hass, 'blRead'), true) : (endForecast != null ? badge(t(hass, 'blForecast'), false) : '')}</div>
          <div class="bl-date">${day(lastDay)}</div>
          <div class="bl-vl"${!done && endForecast != null ? ` title="${lutarymEsc(t(hass, fcMethod === 'prev' ? 'blFcPrev' : fcMethod === 'recent' ? 'blFcRecent' : 'blFcLinear'))}"` : ''}>${done ? val(end.v, end.approx) : val(endForecast, true)}</div>
        </div>`;

      const stat = (label, value, unit, cls = '', tip = '') => `<div class="bl-stat"${tip ? ` title="${lutarymEsc(tip)}"` : ''}>
          <div class="bl-sl">${label}</div>
          <div class="bl-sv ${cls}">${value}${unit && value !== '–' ? `<span class="bl-unit">${unit}</span>` : ''}</div>
        </div>`;
      // Kosten des Vertragsjahres: Verbrauch des ganzen Jahres (abgeschlossen:
      // tatsaechlich, sonst prognostiziert) x Arbeitspreis + Grundpreis.
      // Die Hochrechnung in kWh steckt schon im Endstand der Prognose und
      // wird deshalb nicht noch einmal gezeigt.
      const hasPrice = cfg.priceCt != null || cfg.baseFeeYearly != null;
      const yearKwh = done ? consumed : projected;
      const cost = (hasPrice && yearKwh != null)
        ? yearKwh * (cfg.priceCt ?? 0) / 100 + (cfg.baseFeeYearly ?? 0) : null;
      const currency = lutarymEsc(cfg.currency || 'EUR');
      const fi = cfg.feedin;
      const costTip = cost != null ? t(hass, fi ? 'blRevenueTip' : 'blCostTip', {
        kwh: num(yearKwh), price: lutarymFmt(hass, cfg.priceCt ?? 0, 0, 2),
        fee: `${lutarymFmt(hass, cfg.baseFeeYearly ?? 0, 2, 2)}${NB}${currency}`,
      }) : '';
      const costStat = (label) => stat(label, cost != null ? lutarymFmt(hass, cost, 2, 2) : '–', currency, '', costTip);
      const stats = done
        ? stat(t(hass, fi ? 'blFeedin' : 'blConsumed'), consumed != null ? num(consumed) : '–', 'kWh', 'acc')
          + (hasPrice ? costStat(t(hass, fi ? 'blRevenue' : 'blCost'))
                      : stat(t(hass, 'blPerDay'), perDay != null ? num(perDay) : '–', 'kWh'))
          + stat(t(hass, 'blLength'), String(totalDays), t(hass, 'blDays'))
        : stat(t(hass, fi ? 'blFeedinSoFar' : 'blConsumedSoFar'), consumed != null ? num(consumed) : '–', 'kWh', 'acc')
          + (hasPrice ? costStat(t(hass, fi ? 'blRevenueExpected' : 'blCostExpected'))
                      : stat(t(hass, 'blPerDay'), perDay != null ? num(perDay) : '–', 'kWh'))
          + stat(t(hass, 'blRemaining'), String(remaining), t(hass, 'blDays'));

      const pct = lutarymFmt(hass, frac * 100, 1, 1);
      const progress = `<div class="bl-prog"><div class="bl-fill" style="width:${(frac * 100).toFixed(2)}%"></div></div>
        <div class="bl-pl"><span>${monthYear(S)}</span><span>${t(hass, 'blProgress', { pct })}</span><span>${monthYear(lastDay)}</span></div>`;

      let foot = '';
      if (w.done && w.nextStart) {
        foot = t(hass, 'blDone', { date: day(w.nextStart) });
      } else if (w.notStarted) {
        foot = t(hass, 'blNotStarted', { date: day(S) });
      } else if (cur) {
        const time = cur.at ? dateFmt(cur.at, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
        foot = t(hass, 'blCurrent', { time, value: `${num(cur.v)}${NB}kWh` });
      }
      const missing = !start && !w.notStarted ? `<div class="bl-note">${t(hass, 'blNoStartData')}</div>` : '';

      inner = `<div class="bl-sub">${t(hass, 'blPeriod', { from: day(S), to: day(lastDay) })}</div>
        <div class="bl-tiles">${startTile}${endTile}</div>
        ${missing}
        <div class="bl-div"></div>
        <div class="bl-stats">${stats}</div>
        ${progress}
        ${foot ? `<div class="bl-foot">${lutarymEsc(foot)}</div>` : ''}`;
    }

    this.shadowRoot.innerHTML = `
      <style>
        /* Hoehe aus dem Inhalt (rows:auto), wie overview und rooms. */
        :host { display:block; width:100%; box-sizing:border-box; ${this._appearanceCSSVars()} }
        ha-card { width:100%; box-sizing:border-box; padding:16px 18px; }
        .bl-title { font-size:${cfg.titleFontSize}px; font-weight:600; letter-spacing:.03em; text-transform:uppercase; color:var(--secondary-text-color); }
        .bl-sub { font-size:.78rem; color:var(--secondary-text-color); margin:3px 0 14px; }
        .bl-msg { font-size:.9rem; color:var(--secondary-text-color); padding:14px 0 4px; }
        .bl-tiles { display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:10px; }
        .bl-tile { border-radius:10px; padding:11px 12px; display:flex; flex-direction:column; gap:4px; min-width:0;
                   background:${tileBg}; border:1px solid transparent; }
        .bl-tile.open { background:transparent; border:1px dashed var(--divider-color, rgba(128,128,128,.4)); }
        .bl-th { display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:.75rem; color:var(--secondary-text-color); }
        .bl-badge { font-size:.66rem; line-height:1; padding:3px 6px; border-radius:4px; border:1px solid var(--divider-color, rgba(128,128,128,.4)); color:var(--secondary-text-color); white-space:nowrap; }
        .bl-badge.solid { background:${accent}; border-color:${accent}; color:#fff; font-weight:500; }
        .bl-date { font-size:.8rem; color:var(--primary-text-color); opacity:.85; }
        .bl-vl { display:flex; align-items:baseline; gap:4px; min-width:0; }
        .bl-val { font-size:1.45rem; font-weight:600; line-height:1.1; color:var(--primary-text-color); font-variant-numeric:tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .bl-val.dim { color:var(--secondary-text-color); }
        .bl-val.pend { font-size:1.1rem; font-weight:500; }
        .bl-unit { font-size:.75rem; font-weight:400; color:var(--secondary-text-color); margin-left:4px; }
        .bl-div { height:1px; background:var(--divider-color, rgba(128,128,128,.2)); margin:14px 0; }
        .bl-stats { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; }
        .bl-stat { min-width:0; }
        .bl-sl { font-size:.72rem; color:var(--secondary-text-color); line-height:1.25; }
        .bl-sv { font-size:1.05rem; font-weight:600; margin-top:3px; color:var(--primary-text-color); font-variant-numeric:tabular-nums; white-space:nowrap; }
        .bl-sv.acc { color:${accent}; }
        .bl-prog { height:8px; border-radius:4px; background:var(--divider-color, rgba(128,128,128,.2)); overflow:hidden; margin-top:14px; }
        .bl-fill { height:100%; border-radius:4px; background:${accent}; transition:width .4s ease; }
        .bl-pl { display:flex; justify-content:space-between; gap:8px; font-size:.7rem; color:var(--secondary-text-color); margin-top:6px; }
        .bl-pl span:nth-child(2) { text-align:center; }
        .bl-foot { font-size:.72rem; color:var(--secondary-text-color); margin-top:12px; }
        .bl-note { font-size:.75rem; color:var(--secondary-text-color); font-style:italic; margin-top:8px; }
      </style>
      <ha-card>
        <div class="bl-title">${titleText}</div>
        ${inner}
      </ha-card>`;
  }

  _renderRooms() {
    this._roomsLastRender = Date.now();
    const hass = this._hass;
    const cfg  = this._config;
    const data = this._roomsData;
    const year = lutarymWall(Date.now(), lutarymServerTz(hass)).y;
    const accent = lutarymSafeColor(cfg.color, '#03a9f4');
    const cols = this._roomColumns();
    // Senkrechte Trenner zwischen den Spalten. Das Raster fuellt zeilenweise,
    // die zweite Spalte sind also die Elemente 2, 2+cols, 2+2*cols und so
    // weiter.
    const colSep = cols > 1
      ? Array.from({ length: cols - 1 }, (_, i) =>
          `.rm-rows > .rm-row:nth-child(${cols}n+${i + 2}) { border-left:1px solid var(--divider-color, rgba(128,128,128,.18)); padding-left:16px; }`
        ).join('\n        ')
      : '';
    const titleText = lutarymEsc(cfg.title ?? presetInfo(hass, cfg.card_type).title);
    const fmt = (v, a, b) => lutarymFmt(hass, v, a, b ?? a);

    let totalStr = '…';
    let rowsHtml = '';
    let otherHtml = '';
    let splitHtml = '';
    let shareHtml = '';

    // Segmentfarben des Gesamtbalkens. Der goldene Winkel verteilt die
    // Farbtoene gleichmaessig ueber den Kreis, die wechselnde Helligkeit
    // haelt zusaetzlich benachbarte Segmente auseinander - Farbe allein
    // reicht nicht, wenn jemand Farben schlecht unterscheidet.
    const segColor = (i) => {
      const hue = Math.round((i * 137.508) % 360);
      const sat = [64, 72, 50][i % 3];
      const lig = [56, 43, 68][i % 3];
      return `hsl(${hue}, ${sat}%, ${lig}%)`;
    };

    const roomsCfg = this._effectiveRooms();
    if (!cfg.total_entity && !roomsCfg.length) {
      rowsHtml = `<div class="rm-empty">${t(hass, 'notConfigured')}</div>`;
    } else if (data && data.error) {
      totalStr = '!';
      rowsHtml = `<div class="rm-empty">${lutarymEsc(data.error)}</div>`;
    } else if (data) {
      const hasTotal = !!data.hasTotal && data.total !== null;
      const roomSum  = (data.rooms || []).reduce((a, r) => a + (r.kwh ?? 0), 0);
      // Base for percentages: real total when given, else the sum of rooms.
      const base = hasTotal ? data.total : (roomSum > 0 ? roomSum : null);
      // Big number: total when given, else the rooms' sum.
      const heroVal = hasTotal ? data.total : roomSum;
      totalStr = (heroVal !== null && heroVal !== undefined) ? fmt(heroVal, 0, 1) : '–';
      this._rmHeroLabel = hasTotal ? t(hass, 'rmTotalLabel', { year }) : t(hass, 'rmRoomsSumLabel', { year });
      if (hasTotal && data.grid !== null && data.pvSelf !== null) {
        splitHtml = `
          <div class="rm-headcell"><div class="rm-totlabel">${t(hass, 'rmGridLabel')}</div><div class="rm-headval" style="color:var(--error-color, #c62828)">${fmt(data.grid, 0, 1)}<span class="rm-totunit">kWh</span></div></div>
          <div class="rm-headcell"><div class="rm-totlabel">${t(hass, 'rmPvUsedLabel')}</div><div class="rm-headval" style="color:var(--success-color, #2e7d32)">${fmt(data.pvSelf, 0, 1)}<span class="rm-totunit">kWh</span></div></div>`;
      }
      // "Other" is only meaningful with a real total meter: total − listed rooms.
      const hasRooms = !!(data.rooms && data.rooms.length);
      const other = (hasTotal && hasRooms) ? Math.max(0, data.total - roomSum) : null;

      // Die Balkenlaenge richtet sich nach dem groessten Eintrag, nicht nach
      // dem Gesamtverbrauch. Sonst sind fast alle Balken gleich kurz und der
      // Vergleich zwischen den Raeumen ist nicht mehr zu sehen.
      const maxVal = Math.max(0, other ?? 0, ...(data.rooms || []).map(r => r.kwh ?? 0));
      const bar = (v, muted) => {
        const w = (maxVal > 0 && v !== null && v !== undefined) ? Math.min(100, (v / maxVal) * 100) : 0;
        return `<div class="rm-bar${muted ? ' rm-otherbar' : ''}" style="width:${w}%${muted ? '' : `;background:${accent}`}"></div>`;
      };

      // Nach Jahresverbrauch sortieren, groesster zuerst; Raeume ohne
      // Daten (null) stehen hinten.
      const paired = (data.rooms || []).slice()
        .sort((a, b) => (b.kwh ?? -1) - (a.kwh ?? -1));

      rowsHtml = paired.map(room => {
        // Ein Bereich kann mehrere Leistungssensoren haben; angezeigt wird
        // ihre Summe.
        let wattHtml = '';
        let watt = null;
        for (const pe of room.power_entities || []) {
          const w = parseFloat(hass?.states?.[pe]?.state);
          if (Number.isFinite(w)) watt = (watt ?? 0) + w;
        }
        if (watt !== null) {
          wattHtml = `<span class="rm-watt">${fmt(watt, 0, 1)} W</span>`;
        }
        let kwhStr = '–', kwhUnit = '', pctStr = '', pct = 0;
        if (room.kwh !== null) {
          kwhStr = fmt(room.kwh, 0, 1);
          kwhUnit = 'kWh';
          if (base && base > 0) { pct = (room.kwh / base) * 100; pctStr = fmt(pct, 1) + ' %'; }
        }
        return `<div class="rm-row">
          <div class="rm-line">
            <span class="rm-name">${lutarymEsc(room.name)}</span>${wattHtml}
            <span class="rm-sp"></span>
            <span class="rm-kwh">${kwhStr}</span><span class="rm-unit">${kwhUnit}</span>
            <span class="rm-pct">${pctStr}</span>
          </div>
          ${bar(room.kwh)}
        </div>`;
      }).join('');

      let oKwh = '–', oUnit = '', oPct = '';
      if (other !== null && data.total > 0) {
        oKwh = fmt(other, 0, 1); oUnit = 'kWh'; oPct = fmt((other / data.total) * 100, 1) + ' %';
      }
      otherHtml = (hasTotal && hasRooms) ? `<div class="rm-row rm-other">
        <div class="rm-line">
          <span class="rm-name">${t(hass, 'rmOtherLabel')}</span>
          <span class="rm-sp"></span>
          <span class="rm-kwh">${oKwh}</span><span class="rm-unit">${oUnit}</span>
          <span class="rm-pct">${oPct}</span>
        </div>
        ${bar(other, true)}
      </div>` : '';

      // Gesamtbalken: alle Anteile nebeneinander in einem Streifen, darunter
      // die Zuordnung Farbe zu Raum. Die Prozentwerte stehen schon in den
      // Zeilen, deshalb nur Punkt und Name.
      const segs = [];
      if (base && base > 0) {
        paired.forEach((room, i) => {
          if (room.kwh === null || room.kwh <= 0) return;
          segs.push({ name: room.name, pct: (room.kwh / base) * 100, color: segColor(i) });
        });
      }
      if (other !== null && other > 0 && data.total > 0) {
        segs.push({ name: t(hass, 'rmOtherLabel'), pct: (other / data.total) * 100,
                    color: 'var(--secondary-text-color)' });
      }
      if (segs.length) {
        shareHtml = `<div class="rm-share">
          <div class="rm-sharebar">${segs.map(s =>
            `<div class="rm-seg" style="width:${s.pct}%;background:${s.color}" title="${lutarymEsc(s.name)} ${fmt(s.pct, 1)} %"></div>`
          ).join('')}</div>
          <div class="rm-legend">${segs.map(s =>
            `<span class="rm-leg"><i style="background:${s.color}"></i>${lutarymEsc(s.name)}</span>`
          ).join('')}</div>
        </div>`;
      }
    } else {
      rowsHtml = roomsCfg.map(r => `<div class="rm-row">
          <div class="rm-line">
            <span class="rm-name">${lutarymEsc(r.name)}</span>
            <span class="rm-sp"></span>
            <span class="rm-kwh">…</span>
          </div>
          <div class="rm-bar"></div>
        </div>`).join('');
    }

    this.shadowRoot.innerHTML = `
      <style>
        /* Keine feste Hoehe: overview und rooms bestimmen ihre Hoehe aus
           dem Inhalt, passend zu rows:'auto'. min-height fuellt den Platz,
           wenn doch eine feste Zeilenzahl vorgegeben ist, statt den Inhalt
           abzuschneiden. */
        :host { display:block; width:100%; box-sizing:border-box; ${this._appearanceCSSVars()} }
        ha-card { width:100%; box-sizing:border-box; padding:16px 18px; }
        /* Kein min-height:100%. Diese beiden Presets melden rows:auto,
           bestimmen ihre Hoehe also aus dem Inhalt. Haengt die Hoehe des
           Rahmens umgekehrt am Inhalt - etwa in einer Vorschau -, dann
           treibt sich die Karte mit min-height:100% selbst in die Hoehe. */
        .rm-title { font-size:${cfg.titleFontSize}px; font-weight:600; letter-spacing:.03em; text-transform:uppercase; color:var(--secondary-text-color); margin-bottom:14px; }
        .rm-totlabel { font-size:.78rem; color:var(--secondary-text-color); margin-bottom:2px; }
        .rm-totval { font-size:1.7rem; font-weight:600; line-height:1.05; color:var(--primary-text-color); font-variant-numeric:tabular-nums; white-space:nowrap; }
        .rm-totunit { font-size:.8rem; color:var(--secondary-text-color); margin-left:4px; }
        .rm-divider { height:1px; background:var(--divider-color, rgba(128,128,128,.2)); margin:14px 0; }
        .rm-head { display:flex; gap:18px; align-items:flex-end; flex-wrap:wrap; }
        .rm-headcell { display:flex; flex-direction:column; }
        .rm-headval { font-size:1.2rem; font-weight:600; color:var(--primary-text-color); font-variant-numeric:tabular-nums; line-height:1.05; white-space:nowrap; }
        .rm-headval-main { font-size:1.7rem; }
        /* Ein Raster ueber die Raumzeilen. Bei einer Spalte verhaelt es
           sich wie die bisherige Liste. */
        /* Eine Zeile je Raum: Name links, Zahlen rechts, der Balken als
           duenne Linie darunter. Keine graue Balkenspur und keine
           Zeilentrenner, das war der unruhige Teil. Getrennt werden nur
           die Spalten. */
        .rm-rows { display:grid; grid-template-columns:repeat(${cols}, minmax(0, 1fr)); column-gap:26px; }
        .rm-row { display:flex; flex-direction:column; gap:5px; padding:7px 0; min-width:0; }
        ${colSep}
        .rm-line { display:flex; align-items:baseline; gap:6px; min-width:0; }
        .rm-sp { flex:1 1 auto; }
        .rm-name { font-size:.9rem; color:var(--primary-text-color); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .rm-watt { font-size:.72rem; color:var(--secondary-text-color); font-variant-numeric:tabular-nums; white-space:nowrap; }
        .rm-kwh { font-size:.9rem; font-weight:600; color:var(--primary-text-color); font-variant-numeric:tabular-nums; white-space:nowrap; }
        .rm-unit { font-size:.7rem; color:var(--secondary-text-color); }
        .rm-pct { font-size:.78rem; color:var(--secondary-text-color); font-variant-numeric:tabular-nums; white-space:nowrap; text-align:right; min-width:44px; }
        .rm-bar { height:3px; border-radius:2px; background:${accent}; transition:width .4s ease; width:0%; }
        .rm-otherbar { background:var(--secondary-text-color); opacity:.45; }
        .rm-other { border-top:1px solid var(--divider-color, rgba(128,128,128,.2)); margin-top:6px; padding-top:9px; }
        .rm-other .rm-name { font-style:italic; color:var(--secondary-text-color); }
        .rm-empty { color:var(--secondary-text-color); font-size:.9rem; padding:8px 0; }
        /* Gesamtbalken ganz unten: ein Streifen ueber die volle Breite,
           je Raum ein Segment in eigener Farbe. */
        .rm-share { margin-top:14px; padding-top:14px; border-top:1px solid var(--divider-color, rgba(128,128,128,.2)); }
        .rm-sharebar { display:flex; height:12px; border-radius:6px; overflow:hidden; background:var(--divider-color, rgba(128,128,128,.2)); }
        .rm-seg { height:100%; min-width:1px; }
        .rm-legend { display:flex; flex-wrap:wrap; gap:5px 14px; margin-top:10px; }
        .rm-leg { display:inline-flex; align-items:center; gap:5px; font-size:.72rem; color:var(--secondary-text-color); white-space:nowrap; }
        .rm-leg i { width:8px; height:8px; border-radius:2px; flex:0 0 auto; }
      </style>
      <ha-card>
        <div class="rm-title">${titleText}</div>
        <div class="rm-head">
          <div class="rm-headcell"><div class="rm-totlabel">${this._rmHeroLabel || t(hass, 'rmTotalLabel', { year })}</div>
            <div class="rm-headval rm-headval-main"><span class="rm-totval">${totalStr}</span><span class="rm-totunit">kWh</span></div></div>
          ${splitHtml}
        </div>
        <div class="rm-divider"></div>
        <div class="rm-rows">${rowsHtml}</div>
        ${otherHtml}
        ${shareHtml}
      </ha-card>`;
  }

  _buildChart(currentMonth) {
    const lang = lutarymLang(this._hass);
    const MONTHS_ABBR_L    = MONTHS_ABBR[lang];
    const MONTHS_INITIAL_L = MONTHS_INITIAL[lang];

    const px = this._width || 400;
    const lp = this._layoutParams(px);
    const rangeMode = this._isRangeMode();
    const kwp = (this._preset.supportsCapacityLine && this._config.kwp) ? this._config.kwp : null;
    const hasPeakPower = !!(this._preset.supportsPeakPower && this._config.powerEntity);
    const hasTemperature = !!(this._preset.supportsTemperatureLine && this._config.temperatureEntity);
    const hasDistance = !!(this._preset.supportsDistanceLine && this._config.distanceEntity);
    // Graceful degradation: daily resolution needs real width, or it turns
    // into an illegible smear of ~365 points. Falls back to a monthly
    // min/max band first, then — on very narrow cards, where even that gets
    // cramped — down to a plain monthly average.
    let tempMode = hasTemperature ? this._config.tempMode : null;
    if (tempMode === 'daily' && px < 500) tempMode = 'minmax';
    if (tempMode && tempMode !== 'mean' && px < 280) tempMode = 'mean';
    // The kWp line, peak-power markers and distance-driven line are all
    // 0-based (kW/kWp/km); the outdoor-temperature line is in °C and needs a
    // real min too. Either way it's a different unit than the left axis, so
    // they share one right-hand scale — none of these combine on one preset,
    // so there's no clash between e.g. a kW scale and a km scale.
    const showRightAxis = kwp != null || hasPeakPower || hasTemperature || hasDistance;

    const { monthStyle } = lp;
    const H = this._effectiveChartHeight(lp.H, px);
    const { fMonth, fAxis, fVal } = this._labelFontSizes(px, H, lp.H);

    // Reserve enough right-hand margin for the longest label actually drawn
    // there — a fixed pixel offset isn't enough since fAxis scales with card
    // width/height (a wider card gets bigger axis text, which needs more
    // room, or "14.4 kWp" clips and its trailing "p" silently disappears).
    let pad = lp.pad;
    if (showRightAxis) {
      const kwpLabelChars = kwp != null ? String(kwp).length : 0;
      const rightChars = Math.max(kwpLabelChars, 5); // room for tick labels like "17.5" or "-10" too
      const rightExtra = Math.ceil(rightChars * fAxis * 0.62) + 10;
      pad = { ...lp.pad, right: lp.pad.right + rightExtra };
    }

    const W     = px;
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const slotW = plotW / 12;

    const years  = this._seriesYears;
    const series = this._seriesData;
    const N      = Math.max(years.length, 1);
    const lastIndex = N - 1; // index of the current year (last series)

    const colorText = this._config.colorText || 'var(--primary-text-color)';

    // Max value priority:
    //   1. y_max (hard user override) — exact axis top, no rounding, every preset.
    //   2. fixed presets (autarkie/akku 0-100%) — stay 0-100 UNLESS the user
    //      explicitly sets a headroom, which switches them to data-zoom too.
    //   3. dynamic across all series with configurable headroom (default 20%).
    const explicitHeadroom = this._config.yHeadroom != null;
    const headroomFactor = 1 + (this._config.yHeadroom ?? 20) / 100;
    const peakOf = () => {
      if (rangeMode) {
        const allMax = series.flat().filter(v => v !== null).map(v => v.max).filter(v => v != null && v >= 0);
        return allMax.length ? Math.max(...allMax) : 0;
      }
      const allVals = series.flat().filter(v => v !== null && v >= 0);
      return allVals.length ? Math.max(...allVals) : 0;
    };
    let maxVal;
    if (this._config.yMax != null && this._config.yMax > 0) {
      maxVal = this._config.yMax;
    } else if (this._preset.fixedMax != null && !explicitHeadroom) {
      maxVal = this._preset.fixedMax;
    } else {
      maxVal = this._niceMax(peakOf() * headroomFactor);
    }

    // Right-axis scale. For kWp/peak-power it's 0-based (covers the static
    // kWp line and the measured monthly peaks, so a peak that slightly
    // exceeds the nameplate capacity still fits). For outdoor temperature it
    // needs a real min too, since winter months regularly go negative.
    // Monthly {mean,min,max} regardless of how the data was fetched — if
    // temp_mode is 'daily' but we're rendering a degraded monthly view,
    // derive it from the daily array instead of a second network request.
    const monthlyTempFor = yearIdx => {
      if (this._config.tempMode === 'daily') {
        return yearIdx === lastIndex ? EnergyChartsByLutarym.monthlyFromDaily(this._temperatureDaily) : [];
      }
      return this._temperatureMonthly[yearIdx] || [];
    };

    let rightMin = 0, rightMax = null;
    if (hasTemperature) {
      let tVals;
      if (tempMode === 'daily') {
        tVals = (this._temperatureDaily || []).map(p => p.value).filter(v => v != null);
      } else {
        const monthly = monthlyTempFor(lastIndex);
        tVals = monthly.flatMap(m => m ? [m.mean, m.min, m.max] : []).filter(v => v != null);
      }
      [rightMin, rightMax] = tVals.length ? this._niceRange(Math.min(...tVals), Math.max(...tVals)) : [-10, 20];
    } else if (showRightAxis) {
      const peakVals = hasPeakPower
        ? (this._peakPowerData || []).flat().filter(v => v != null && v >= 0)
        : [];
      const distanceVals = hasDistance
        ? (this._distanceData || []).flat().filter(v => v != null && v >= 0)
        : [];
      const candidates = kwp != null ? [...peakVals, kwp] : [...peakVals, ...distanceVals];
      rightMax = this._niceMax(candidates.length ? Math.max(...candidates) : (kwp || 1));
    }
    // Maps a right-axis value (kW/kWp, km, or °C) to its y coordinate.
    const yForRight = v => pad.top + plotH - ((v - rightMin) / (rightMax - rightMin)) * plotH;

    const TICKS = px < 280 ? 4 : 5;
    let grid = '', yLabels = '', yLabelsRight = '';
    for (let i = 0; i <= TICKS; i++) {
      const v = (maxVal / TICKS) * i;
      const y = pad.top + plotH - (v / maxVal) * plotH;
      if (i > 0) grid += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" stroke="var(--divider-color)" stroke-width="0.6" opacity="0.7"/>`;
      yLabels += `<text x="${pad.left - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="${fAxis}" fill="var(--secondary-text-color)" opacity="0.8">${lutarymFmt(this._hass, v, 0, Number.isInteger(v) ? 0 : 1)}</text>`;
    }
    if (showRightAxis) {
      for (let i = 0; i <= TICKS; i++) {
        const v = rightMin + ((rightMax - rightMin) / TICKS) * i;
        const y = yForRight(v);
        yLabelsRight += `<text x="${(pad.left + plotW + 6).toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="start" font-size="${fAxis}" fill="var(--secondary-text-color)">${lutarymFmt(this._hass, v, 0, Number.isInteger(v) ? 0 : 1)}</text>`;
      }
    }

    // Verlauf statt Balken (seit 2.12.0): das laufende Jahr als weiche
    // Flaeche mit Linie, Vorjahre als gestrichelte Linien in ihren Farben.
    // Der laufende Monat bekommt einen Punkt mit Wert-Label. Hinweise
    // haengen an je einer unsichtbaren Monatsspalte mit allen Jahren.
    let bars = '', xLabels = '', valLabels = '', hits = '';
    const xOf = m => pad.left + m * slotW + slotW / 2;
    const yOf = v => pad.top + plotH - (Math.min(Math.max(v, 0), maxVal) / maxVal) * plotH;
    const valOf = v => v == null ? null : (rangeMode ? (v.mean ?? null) : v);
    const fmtVal = v => `${this._num(v, this._preset.decimals ?? 0)}${this._preset.valueSuffix}`;
    const smooth = pts => pts.map((p, i) => {
      if (!i) return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      const q = pts[i - 1], mx = ((q.x + p.x) / 2).toFixed(1);
      // Kontrollpunkte auf Hoehe der Endpunkte: kein Ueberschwingen unter 0
      // oder ueber 100 %.
      return `C${mx} ${q.y.toFixed(1)} ${mx} ${p.y.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }).join(' ');
    const segmentsOf = (s, upto, pick = valOf) => {
      const segs = []; let cur = [];
      for (let m = 0; m <= upto; m++) {
        const v = pick(series[s] ? series[s][m] : null);
        if (v == null) { if (cur.length) segs.push(cur); cur = []; continue; }
        cur.push({ x: xOf(m), y: yOf(v), v, m });
      }
      if (cur.length) segs.push(cur);
      return segs;
    };
    const lineColor = this._config.color;
    const gid = `lutg${(this._gradSeq = (this._gradSeq || 0) + 1)}`;
    const base = pad.top + plotH;
    const NP = 'pointer-events="none"';

    // Vorjahre zuerst, damit das laufende Jahr obenauf liegt.
    for (let s = 0; s < lastIndex; s++) {
      const col = this._seriesColor(s, N);
      segmentsOf(s, 11).forEach(seg => {
        if (seg.length === 1) {
          bars += `<circle ${NP} cx="${seg[0].x.toFixed(1)}" cy="${seg[0].y.toFixed(1)}" r="2.2" fill="${col}"/>`;
        } else {
          bars += `<path ${NP} d="${smooth(seg)}" fill="none" stroke="${col}" stroke-width="1.6" stroke-dasharray="5 4" stroke-linecap="round"/>`;
        }
      });
    }

    // Min/Max-Band im Bereichsmodus (Akku).
    if (rangeMode) {
      const hiSegs = segmentsOf(lastIndex, currentMonth, v => v == null || v.max == null || v.min == null ? null : v.max);
      hiSegs.forEach(seg => {
        if (seg.length < 2) return;
        const lo = seg.map(p => ({ x: p.x, y: yOf(series[lastIndex][p.m].min) })).reverse();
        bars += `<path ${NP} d="${smooth(seg)} ${smooth(lo).replace(/^M/, 'L')} Z" fill="${lineColor}" opacity="0.16"/>`;
      });
    }

    let bubble = null;
    // Laufender Monat: Punkt und Wert-Label in der Akzentfarbe.
    const curVal = valOf(series[lastIndex] ? series[lastIndex][currentMonth] : null);
    if (curVal != null) {
      const cx = xOf(currentMonth), cy = yOf(curVal);
      bars += `<circle ${NP} cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="${lineColor}" stroke="var(--card-background-color, #1c1c1c)" stroke-width="2"/>`;
      if (this._config.showValues && fVal > 0) {
        const lab = this._formatValue(curVal);
        const fs = Math.max(fVal + 2, 10);
        const bw = lab.length * fs * 0.6 + 12, bh = fs + 8;
        let bx = Math.min(Math.max(cx - bw / 2, pad.left), pad.left + plotW - bw);
        let by = cy - bh - 8;
        if (by < 1) by = cy + 9;
        bubble = { x1: bx - 2, x2: bx + bw + 2, y1: by - 2, y2: by + bh + 2 };
        valLabels += `<g ${NP}><rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh}" rx="6" fill="${lineColor}"/>`
          + `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by + bh / 2 + fs * 0.36).toFixed(1)}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${lutarymOnColor(lineColor)}">${lutarymEsc(lab)}</text></g>`;
      }
    }

    const curSegs = segmentsOf(lastIndex, currentMonth);
    curSegs.forEach(seg => {
      const first = seg[0], last = seg[seg.length - 1];
      if (seg.length > 1) {
        bars += `<path ${NP} d="${smooth(seg)} L${last.x.toFixed(1)} ${base.toFixed(1)} L${first.x.toFixed(1)} ${base.toFixed(1)} Z" fill="url(#${gid})"/>`;
        bars += `<path ${NP} d="${smooth(seg)}" fill="none" stroke="${lineColor}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
      }
      seg.forEach(p => {
        if (p.m === currentMonth) return;
        bars += `<circle ${NP} cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.6" fill="var(--card-background-color, #1c1c1c)" stroke="${lineColor}" stroke-width="1.6"/>`;
        const lw = fmtVal(p.v).length * fVal * 0.6;
        const hitsBubble = bubble && p.x + lw / 2 > bubble.x1 && p.x - lw / 2 < bubble.x2
          && p.y - 7 > bubble.y1 && p.y - 7 - fVal < bubble.y2;
        if (this._config.showValues && fVal > 0 && px >= 300 && !rangeMode && !hitsBubble) {
          valLabels += `<text ${NP} x="${p.x.toFixed(1)}" y="${(p.y - 7).toFixed(1)}" text-anchor="middle" font-size="${fVal}" fill="var(--secondary-text-color)">${fmtVal(p.v)}</text>`;
        }
      });
    });

    for (let m = 0; m < 12; m++) {
      const cx = xOf(m);
      const label = monthStyle === 'initial' ? MONTHS_INITIAL_L[m] : MONTHS_ABBR_L[m];
      const isCurrentMonth = m === currentMonth;
      const weight = isCurrentMonth ? 'bold' : 'normal';
      const fcolor = isCurrentMonth ? colorText : 'var(--secondary-text-color)';
      const op = m > currentMonth ? ' opacity="0.5"' : '';
      xLabels += `<text ${NP} x="${cx.toFixed(1)}" y="${H - 5}" text-anchor="middle" font-size="${fMonth}" font-weight="${weight}" fill="${fcolor}"${op}>${label}</text>`;

      // Hinweis je Monat: alle Jahre, das laufende zuerst.
      const parts = [];
      for (let s = lastIndex; s >= 0; s--) {
        if (s === lastIndex && m > currentMonth) continue;
        const v = series[s] ? series[s][m] : null;
        if (v == null || valOf(v) == null) continue;
        parts.push(this._tooltipText(label, years[s], v));
      }
      if (parts.length) {
        hits += `<rect class="lut-tt lut-col" data-tooltip="${EnergyChartsByLutarym.escAttr(parts.join('  ·  '))}" x="${(pad.left + m * slotW).toFixed(1)}" y="${pad.top.toFixed(1)}" width="${slotW.toFixed(1)}" height="${plotH.toFixed(1)}" rx="6" fill="transparent"/>`;
      }

      // Monatliche Spitzenleistung (pv): kurzer Strich je Monat des
      // laufenden Jahres auf der rechten kW-Achse.
      if (hasPeakPower) {
        const peakVal = this._peakPowerData[lastIndex] ? this._peakPowerData[lastIndex][m] : null;
        if (peakVal != null && m <= currentMonth) {
          const yPeak = yForRight(Math.min(Math.max(peakVal, 0), rightMax));
          const tickW = Math.max(slotW * 0.4, 6);
          const peakTooltip = EnergyChartsByLutarym.escAttr(`${label} ${years[lastIndex]}: ${t(this._hass, 'peakLabel')} ${this._num(peakVal, 1)} kW`);
          bars += `<line class="lut-tt" data-tooltip="${peakTooltip}" x1="${(cx - tickW / 2).toFixed(1)}" y1="${yPeak.toFixed(1)}" x2="${(cx + tickW / 2).toFixed(1)}" y2="${yPeak.toFixed(1)}" stroke="transparent" stroke-width="12" stroke-linecap="round"/>`;
          bars += `<line class="lut-tt" data-tooltip="${peakTooltip}" x1="${(cx - tickW / 2).toFixed(1)}" y1="${yPeak.toFixed(1)}" x2="${(cx + tickW / 2).toFixed(1)}" y2="${yPeak.toFixed(1)}" stroke="${colorText}" stroke-width="2" stroke-linecap="round" opacity="0.8"/>`;
        }
      }
    }

    // Legend: one entry per displayed year — opt-in, redundant with the
    // summary line above the chart.
    let legend = '';
    if (this._config.showLegend && px >= 280) {
      const ly = pad.top - 6;
      const lx = pad.left + plotW;
      const entryW = N >= 4 ? 44 : 55;
      years.forEach((yr, idx) => {
        const isCurrentSeries = idx === lastIndex;
        const swColor = isCurrentSeries ? this._config.color : this._seriesColor(idx, N);
        const offsetFromRight = (N - idx) * entryW;
        const sx = lx - offsetFromRight;
        legend += `
          <rect x="${sx.toFixed(1)}" y="${(ly - 8).toFixed(1)}" width="10" height="10" fill="${swColor}" rx="2"/>
          <text x="${(sx + 13).toFixed(1)}" y="${(ly + 1).toFixed(1)}" font-size="9" fill="var(--secondary-text-color)">${yr}</text>
        `;
      });
    }

    const unitLabel = `<text x="${(pad.left - 6).toFixed(1)}" y="${(pad.top - 10).toFixed(1)}" text-anchor="end" font-size="${fAxis}" fill="var(--secondary-text-color)" opacity="0.8">${this._preset.unit}</text>`;

    // Right axis — shared by the installed-capacity line and the peak-power
    // ticks. Unit label follows kWp when a capacity is configured (that's
    // the more specific/meaningful label for this preset); falls back to kW
    // when only peak-power markers are shown without a capacity line.
    let kwpLine = '';
    const rightUnit = hasTemperature ? '°C'
      : (kwp != null ? t(this._hass, 'unitKwp') : (hasDistance ? 'km' : 'kW'));
    const unitLabelRight = showRightAxis
      ? `<text x="${(pad.left + plotW + 4).toFixed(1)}" y="${(pad.top - 10).toFixed(1)}" text-anchor="start" font-size="${fAxis}" fill="var(--secondary-text-color)">${rightUnit}</text>`
      : '';
    if (kwp != null) {
      const yKwp = yForRight(Math.min(kwp, rightMax));
      // No unit suffix here — the axis unit label above already says "kWp",
      // repeating it on every line/value would just be noise.
      kwpLine = `
        <line x1="${pad.left}" y1="${yKwp.toFixed(1)}" x2="${(pad.left + plotW).toFixed(1)}" y2="${yKwp.toFixed(1)}" stroke="${colorText}" stroke-width="1" stroke-dasharray="5 3" opacity="0.85"/>
        <text x="${(pad.left + plotW + 6).toFixed(1)}" y="${(yKwp - 4).toFixed(1)}" text-anchor="start" font-size="${fAxis}" fill="${colorText}">${lutarymFmt(this._hass, kwp, 0, 2)}</text>
      `;
    }

    // Outdoor-temperature line — current year only (comparing several years'
    // temperature lines against several years' bars gets visually busy fast;
    // the summary line already exists for cross-year comparison elsewhere).
    let tempLine = '';
    if (tempMode === 'daily') {
      const points = (this._temperatureDaily || [])
        .filter(p => p.month <= currentMonth)
        .map(p => {
          const daysInMonth = new Date(years[lastIndex], p.month + 1, 0).getDate();
          const cx = pad.left + p.month * slotW + ((p.day - 0.5) / daysInMonth) * slotW;
          return { x: cx, y: yForRight(p.value), v: p.value, month: p.month, day: p.day };
        })
        .sort((a, b) => a.x - b.x);
      if (points.length) {
        const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
        tempLine += `<path d="${pathD}" fill="none" stroke="${this._config.colorTemp}" stroke-width="1.5"/>`;
        // Hover target: one invisible strip per day is too many DOM nodes for
        // a year of data, so a single tooltip source covering the whole path
        // isn't practical either — instead, sample every ~3rd point for a
        // hoverable dot; the line itself already conveys the daily detail.
        points.filter((_, i) => i % 3 === 0 || i === points.length - 1).forEach(p => {
          const monthLabel = monthStyle === 'initial' ? MONTHS_INITIAL_L[p.month] : MONTHS_ABBR_L[p.month];
          const tip = EnergyChartsByLutarym.escAttr(`${p.day}. ${monthLabel} ${years[lastIndex]}: ${this._num(p.v, 1)}°C`);
          tempLine += `<circle class="lut-tt" data-tooltip="${tip}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="6" fill="transparent"/>`;
        });
      }
    } else if (tempMode === 'minmax' || tempMode === 'mean') {
      const monthly = monthlyTempFor(lastIndex);
      const points = [];
      for (let m = 0; m <= currentMonth; m++) {
        const entry = monthly[m];
        if (!entry || entry.mean == null) continue;
        const cx = pad.left + m * slotW + slotW / 2;
        points.push({ x: cx, y: yForRight(entry.mean), entry, m });
      }
      if (tempMode === 'minmax') {
        points.forEach(p => {
          if (p.entry.min == null || p.entry.max == null) return;
          const yMin = yForRight(p.entry.min);
          const yMax = yForRight(p.entry.max);
          tempLine += `<line x1="${p.x.toFixed(1)}" y1="${yMin.toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${yMax.toFixed(1)}" stroke="${this._config.colorTemp}" stroke-width="4" stroke-linecap="round" opacity="0.35"/>`;
        });
      }
      if (points.length) {
        const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
        tempLine += `<path d="${pathD}" fill="none" stroke="${this._config.colorTemp}" stroke-width="2"/>`;
        points.forEach(p => {
          const monthLabel = monthStyle === 'initial' ? MONTHS_INITIAL_L[p.m] : MONTHS_ABBR_L[p.m];
          const tipText = tempMode === 'minmax' && p.entry.min != null && p.entry.max != null
            ? `${monthLabel} ${years[lastIndex]}: Ø ${this._num(p.entry.mean, 1)}°C (${this._num(p.entry.min, 1)}–${this._num(p.entry.max, 1)}°C)`
            : `${monthLabel} ${years[lastIndex]}: ${this._num(p.entry.mean, 1)}°C`;
          const tip = EnergyChartsByLutarym.escAttr(tipText);
          // Invisible larger hit circle + small visible dot, same pattern as elsewhere.
          tempLine += `<circle class="lut-tt" data-tooltip="${tip}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="8" fill="transparent"/>`;
          tempLine += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.5" fill="${this._config.colorTemp}"/>`;
        });
      }
    }

    // Distance-driven line — current year only, same reasoning as the other
    // second-entity overlays. Monthly sum (not mean/min/max — a car's
    // distance driven doesn't have a meaningful "range" within the month the
    // way temperature does, it's just a running total).
    let distanceLine = '';
    if (hasDistance) {
      const dSeries = this._distanceData[lastIndex] || [];
      const points = [];
      for (let m = 0; m <= currentMonth; m++) {
        const v = dSeries[m];
        if (v == null) continue;
        const cx = pad.left + m * slotW + slotW / 2;
        points.push({ x: cx, y: yForRight(Math.max(v, 0)), v, m });
      }
      if (points.length) {
        const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
        distanceLine += `<path d="${pathD}" fill="none" stroke="${this._config.colorDistance}" stroke-width="2"/>`;
        points.forEach(p => {
          const monthLabel = monthStyle === 'initial' ? MONTHS_INITIAL_L[p.m] : MONTHS_ABBR_L[p.m];
          const tip = EnergyChartsByLutarym.escAttr(`${monthLabel} ${years[lastIndex]}: ${this._num(p.v, 0)} km`);
          distanceLine += `<circle class="lut-tt" data-tooltip="${tip}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="8" fill="transparent"/>`;
          distanceLine += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.5" fill="${this._config.colorDistance}"/>`;
        });
      }
    }


    const axes = `<line x1="${pad.left}" y1="${(pad.top + plotH).toFixed(1)}" x2="${(pad.left + plotW).toFixed(1)}" y2="${(pad.top + plotH).toFixed(1)}" stroke="var(--divider-color)" stroke-width="1"/>`;
    const defs = `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${this._config.colorDim || lineColor}" stop-opacity="${this._config.colorDim ? 1 : 0.38}"/><stop offset="1" stop-color="${lineColor}" stop-opacity="0"/></linearGradient></defs>`;

    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:${H}px;display:block;overflow:visible;">
      ${defs}${grid}${axes}${hits}${bars}${kwpLine}${tempLine}${distanceLine}${valLabels}${xLabels}${yLabels}${yLabelsRight}${unitLabel}${unitLabelRight}${legend}
    </svg>`;
  }

  // ── Appearance mode (auto follows dashboard theme via HA CSS vars;
  //    light/dark force local overrides only for this card instance) ──

  _appearanceCSSVars() {
    const mode = this._config.appearance || 'auto';
    if (mode === 'light') {
      return `
        --primary-text-color: #1c1c1c;
        --secondary-text-color: #6b7280;
        --divider-color: #e0e0e0;
        --card-background-color: #ffffff;
      `;
    }
    if (mode === 'dark') {
      return `
        --primary-text-color: #e5e7eb;
        --secondary-text-color: #9ca3af;
        --divider-color: #3f3f46;
        --card-background-color: #1e1e1e;
      `;
    }
    return ''; // auto: nothing overridden, HA theme variables apply as usual
  }

  // ── Summary (average or sum depending on the preset) ─────────────────

  _summary(arr, yearIdx) {
    const vals = arr.filter(v => v !== null);
    if (!vals.length) return null;
    // Verhaeltnis-Presets (Eigenverbrauch, Ladeeffizienz, COP): der
    // Jahreswert ist die Quote der Jahressummen, nicht der Durchschnitt der
    // Monatsquoten. Ein Februar mit 20 kWh PV darf den Jahreswert nicht so
    // stark bewegen wie ein Juni mit 900 kWh.
    if (this._preset?.isRatio && yearIdx != null) {
      const tot = this._ratioTotals?.[yearIdx];
      if (tot && tot.den > 0) {
        const q = tot.num / tot.den;
        return this._preset.valueSuffix === '%' ? q * 100 : q;
      }
    }
    if (this._isRangeMode()) {
      const mins  = vals.map(v => v.min).filter(v => v != null);
      const maxs  = vals.map(v => v.max).filter(v => v != null);
      return {
        mean: this._weightedMean(arr.map(v => v?.mean ?? null), yearIdx),
        min:  mins.length ? Math.min(...mins) : null,
        max:  maxs.length ? Math.max(...maxs) : null,
      };
    }
    if (this._preset.aggregate === 'avg') {
      return this._weightedMean(arr, yearIdx);
    }
    return vals.reduce((a, b) => a + b, 0);
  }

  // Zeitgewichtetes Mittel ueber die Monate eines Jahres. Jeder Monat zaehlt
  // mit der Zeit, die sein Mittelwert abdeckt: ein angebrochener November
  // mit drei Tagen nicht so viel wie ein voller Oktober, ein Februar nicht
  // so viel wie ein Januar. Frueher zaehlte jeder Monat gleich, und der
  // laufende Monat verschob den Jahreswert schon nach wenigen Tagen
  // spuerbar. So verdichtet auch HA Stundenmittel zu Monatsmitteln.
  _weightedMean(values, yearIdx) {
    const year = this._seriesYears?.[yearIdx];
    const b = year != null ? lutarymMonthBounds(lutarymServerTz(this._hass), year) : null;
    const now = Date.now();
    let sum = 0, weight = 0;
    (values || []).forEach((v, m) => {
      if (v == null) return;
      const w = b ? Math.max(0, Math.min(b[m + 1], now) - b[m]) : 1;
      if (!(w > 0)) return;
      sum += v * w;
      weight += w;
    });
    return weight > 0 ? sum / weight : null;
  }

  // Zahl im Format von Home Assistant (Tausender- und Dezimaltrennzeichen
  // nach hass.locale), mit genau d Nachkommastellen.
  _num(v, d) {
    return lutarymFmt(this._hass, v, d, d);
  }

  _formatSummary(val) {
    if (val === null) return '–';
    const unit = this._preset.unit;
    if (this._isRangeMode()) {
      const suffix = this._preset.valueSuffix;
      const meanStr = val.mean != null ? this._num(val.mean, 0) : '–';
      if (val.min != null && val.max != null) {
        return `Ø ${meanStr}${suffix} (${this._num(val.min, 0)}–${this._num(val.max, 0)}${suffix})`;
      }
      return `Ø ${meanStr}${suffix}`;
    }
    if (this._preset.aggregate === 'avg') {
      return `Ø ${this._num(val, this._preset.decimals ?? 1)} ${unit}`.trim();
    }
    return `${this._num(val, this._preset.decimals ?? 0)} ${unit}`.trim();
  }

  // Single-value formatter shared by the hover tooltip — same style as the
  // in-chart bar labels and the summary line (suffix directly attached for
  // %, space-separated unit for kWh etc.).
  _formatValue(v) {
    if (v == null) return '–';
    const suffix = this._preset.valueSuffix;
    const d = this._preset.decimals ?? 0;
    return suffix ? `${this._num(v, d)}${suffix}` : `${this._num(v, d)} ${this._preset.unit}`.trim();
  }

  // Hover-tooltip text for one bar: month + year + value, or month + year +
  // Ø(min–max) in range mode.
  _tooltipText(monthLabel, year, val) {
    if (this._isRangeMode() && val && typeof val === 'object') {
      const meanStr = val.mean != null ? this._formatValue(val.mean) : '–';
      if (val.min != null && val.max != null) {
        const suffix = this._preset.valueSuffix;
        return `${monthLabel} ${year}: Ø ${meanStr} (${this._num(val.min, 0)}–${this._num(val.max, 0)}${suffix})`;
      }
      return `${monthLabel} ${year}: Ø ${meanStr}`;
    }
    return `${monthLabel} ${year}: ${this._formatValue(val)}`;
  }

  // Minimal escaping for text placed inside an HTML attribute.
  static escAttr(s) {
    return lutarymEsc(s);
  }

  // ── Kopf der Diagrammkarten (seit 2.12.0, Stil der Abrechnungskarte) ──

  _tileBg() {
    const a = this._config.appearance;
    return a === 'light' ? 'rgba(0,0,0,.045)'
      : a === 'dark' ? 'rgba(255,255,255,.05)'
      : 'var(--secondary-background-color, rgba(128,128,128,.08))';
  }

  // Zwei Kacheln (laufendes Jahr, Vorjahr) ab 300px Breite, sonst eine.
  _tileCount(px) {
    const n = this._seriesYears?.length || ((this._config.yearsBack ?? 1) + 1);
    return n > 1 && (px === 0 || px >= 300) ? 2 : 1;
  }

  // Abweichung des laufenden Jahres zum Vorjahr. Summen-Vorlagen
  // vergleichen mit dem gleichen Zeitraum des Vorjahres (der laufende
  // Monat anteilig), Durchschnitte mit dem Vorjahreswert. Prozent-Vorlagen
  // zeigen die Differenz in Prozentpunkten.
  _yearDelta(currentMonth) {
    const years = this._seriesYears || [];
    const L = years.length - 1;
    if (L < 1) return null;
    const mean = v => (v != null && typeof v === 'object') ? v.mean : v;
    const cur = mean(this._summary(this._seriesData[L] || [], L));
    let ref;
    if (this._preset.aggregate === 'avg') {
      ref = mean(this._summary(this._seriesData[L - 1] || [], L - 1));
    } else {
      const prev = this._seriesData[L - 1] || [];
      const b = lutarymMonthBounds(lutarymServerTz(this._hass), years[L]);
      const now = Date.now();
      const f = Math.min(1, Math.max(0, (now - b[currentMonth]) / Math.max(1, b[currentMonth + 1] - b[currentMonth])));
      let sum = 0, any = false;
      for (let m = 0; m <= currentMonth; m++) {
        const v = prev[m];
        if (v == null) continue;
        any = true;
        sum += m === currentMonth ? v * f : v;
      }
      ref = any ? sum : null;
    }
    if (cur == null || ref == null) return null;
    const pts = this._preset.valueSuffix === '%';
    if (!pts && !(ref > 0)) return null;
    const d = pts ? cur - ref : (cur - ref) / ref * 100;
    let cls = '';
    if (!this._preset.neutralDelta && Math.abs(d) >= 0.05) {
      const better = this._preset.lowerIsBetter ? d < 0 : d > 0;
      cls = better ? 'good' : 'bad';
    }
    const txt = `${d >= 0 ? '+' : '−'}${this._num(Math.abs(d), 1)}${pts ? ` ${t(this._hass, 'chPts')}` : ' %'}`;
    const label = this._preset.aggregate === 'avg'
      ? t(this._hass, 'chVsYear', { y: years[L - 1] })
      : t(this._hass, 'chVsPeriod');
    const tip = this._preset.aggregate === 'avg' ? '' : t(this._hass, 'chVsPeriodTip');
    return { txt, cls, label, tip };
  }

  _chartHeader(currentMonth, px) {
    const hass = this._hass;
    const years = this._seriesYears || [];
    const L = years.length - 1;
    const isAvg = this._preset.aggregate === 'avg';
    const unit = this._preset.unit;
    const dec = this._preset.decimals ?? (isAvg ? 1 : 0);
    const rangeMode = this._isRangeMode();
    const big = v => {
      const m = (v != null && typeof v === 'object') ? v.mean : v;
      if (m == null) return `<span class="ch-val">–</span>`;
      return `<span class="ch-val">${this._num(m, dec)}</span>${unit ? `<span class="ch-unit">${unit}</span>` : ''}`;
    };
    const label = y => t(hass, isAvg ? 'chAvg' : 'chSum', { y });
    const sumOf = idx => this._summary(this._seriesData[idx] || [], idx);
    const cur = sumOf(L);

    const older = years.slice(0, Math.max(0, L - 1)).reverse();
    const sub = L > 0
      ? t(hass, 'chCompare', { y: years[L], p: years.slice(0, L).reverse().join(', ') })
      : String(years[L] ?? '');

    const dl = this._yearDelta(currentMonth);
    let curLine = dl ? `<div class="ch-dl ${dl.cls}"${dl.tip ? ` title="${lutarymEsc(dl.tip)}"` : ''}>${dl.txt} ${lutarymEsc(dl.label)}</div>` : '';
    if (rangeMode && cur && cur.min != null && cur.max != null) {
      const sfx = this._preset.valueSuffix;
      curLine += `<div class="ch-dl">${lutarymEsc(t(hass, 'chRange', { min: this._num(cur.min, 0) + sfx, max: this._num(cur.max, 0) + sfx }))}</div>`;
    }
    const curTile = `<div class="ch-tile">
        <div class="ch-th"><span>${lutarymEsc(label(years[L]))}</span><span class="ch-badge solid">${t(hass, 'chLive')}</span></div>
        <div class="ch-vl">${big(cur)}</div>${curLine}
      </div>`;
    let prevTile = '';
    if (this._tileCount(px) === 2) {
      const olderTxt = older.map(y => `${y}: ${this._formatSummary(sumOf(years.indexOf(y)))}`).join(' · ');
      prevTile = `<div class="ch-tile prev">
          <div class="ch-th"><span>${lutarymEsc(label(years[L - 1]))}</span><span class="ch-badge">${t(hass, 'chPrev')}</span></div>
          <div class="ch-vl">${big(sumOf(L - 1))}</div>
          <div class="ch-dl">${lutarymEsc(olderTxt || t(hass, 'chFullYear'))}</div>
        </div>`;
    }
    return `<div class="ch-sub">${lutarymEsc(sub)}</div><div class="ch-tiles">${curTile}${prevTile}</div>`;
  }

  // Jahresbalken unter dem Diagramm (nur Summen-Vorlagen mit Vorjahr):
  // wie weit das laufende Jahr im Vergleich zum ganzen Vorjahr ist.
  _hasYearBar(px) {
    const n = this._seriesYears?.length || ((this._config.yearsBack ?? 1) + 1);
    return this._preset.aggregate !== 'avg' && n > 1 && (px === 0 || px >= 280);
  }

  _yearBar(px) {
    if (!this._hasYearBar(px)) return '';
    const years = this._seriesYears || [];
    const L = years.length - 1;
    const cur = this._summary(this._seriesData[L] || [], L);
    const prev = this._summary(this._seriesData[L - 1] || [], L - 1);
    if (cur == null || !(prev > 0)) return '';
    const r = cur / prev;
    return `<div class="ch-yb"><div class="ch-prog"><div class="ch-fill" style="width:${(Math.min(1, Math.max(0, r)) * 100).toFixed(2)}%"></div></div>
      <div class="ch-pl"><span>${lutarymEsc(t(this._hass, 'chYear', { y: years[L] }))}</span><span>${lutarymEsc(t(this._hass, 'chOfPrev', { pct: this._num(r * 100, 1), y: years[L - 1] }))}</span></div></div>`;
  }

  // ── Render ────────────────────────────────────────────────────────────

  _render() {
    if (!this._config) return;
    if (this._isOverview) return this._renderOverview();
    if (this._isRooms) return this._renderRooms();
    if (this._isBilling) return this._renderBilling();
    const hass = this._hass;

    // Laufender Monat in Serverzeit, wie die Monatseintraege von HA
    const currentMonth = lutarymWall(Date.now(), lutarymServerTz(hass)).mo;
    const years        = this._seriesYears;
    const lastIndex    = years.length - 1;
    const px           = this._width || 0;

    const missing = this._missingText(hass);
    let body;
    if (missing) {
      body = `<div class="loading">${missing}</div>`;
    } else if (this._loading) {
      body = `<div class="loading">${t(hass, 'loading')}</div>`;
    } else if (this._error) {
      body = `<div class="error">${lutarymEsc(t(hass, 'error', { msg: this._error }))}</div>`;
    } else {
      body = `
        ${this._chartHeader(currentMonth, px)}
        <div class="chart-wrap">${this._buildChart(currentMonth)}</div>
        ${this._yearBar(px)}
      `;
    }

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          width: 100%;
          height: 100%;
          min-width: 0;
          box-sizing: border-box;
          ${this._appearanceCSSVars()}
        }
        ha-card {
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
          min-width: 0;
        }
        .card-header {
          padding: 16px 18px 0;
          font-size: ${this._config.titleFontSize}px;
          font-weight: 600;
          letter-spacing: 0.03em;
          text-transform: uppercase;
          color: var(--secondary-text-color);
          flex-shrink: 0;
          min-width: 0;
        }
        .ch-sub { font-size: 12.5px; color: var(--secondary-text-color); padding: 3px 18px 0; }
        .ch-tiles { display: grid; grid-template-columns: repeat(${this._tileCount(px)}, minmax(0, 1fr)); gap: 10px; padding: 12px 18px 6px; flex-shrink: 0; }
        .ch-tile { border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; min-width: 0;
                   background: ${this._tileBg()}; border: 1px solid transparent; }
        .ch-tile.prev { background: transparent; border: 1px dashed var(--divider-color, rgba(128,128,128,.4)); }
        .ch-th { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; }
        .ch-th span:first-child { overflow: hidden; text-overflow: ellipsis; }
        .ch-badge { font-size: 10.5px; line-height: 1; padding: 3px 6px; border-radius: 4px; border: 1px solid var(--divider-color, rgba(128,128,128,.4)); color: var(--secondary-text-color); white-space: nowrap; }
        .ch-badge.solid { background: ${this._config.color}; border-color: ${this._config.color}; color: ${lutarymOnColor(this._config.color)}; font-weight: 500; }
        .ch-vl { display: flex; align-items: baseline; gap: 4px; min-width: 0; white-space: nowrap; overflow: hidden; }
        .ch-val { font-size: 1.45rem; font-weight: 600; line-height: 1.15; color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
        .ch-tile.prev .ch-val { color: var(--secondary-text-color); }
        .ch-unit { font-size: 12px; color: var(--secondary-text-color); }
        .ch-dl { font-size: 11.5px; font-weight: 500; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .ch-dl.good { color: var(--success-color, #22c55e); }
        .ch-dl.bad { color: var(--error-color, #ef4444); }
        .ch-yb { padding: 0 18px 14px; flex-shrink: 0; }
        .ch-prog { height: 8px; border-radius: 4px; background: var(--divider-color, rgba(128,128,128,.2)); overflow: hidden; }
        .ch-fill { height: 100%; border-radius: 4px; background: ${this._config.color}; }
        .ch-pl { display: flex; justify-content: space-between; gap: 8px; font-size: 11.5px; color: var(--secondary-text-color); margin-top: 6px; }
        .chart-wrap svg rect.lut-col:hover { fill: var(--secondary-text-color); fill-opacity: 0.08; }
        .chart-wrap {
          padding: 4px 10px 10px;
          flex: 1 1 auto;
          min-height: 0;
          min-width: 0;
        }
        .loading {
          padding: 28px 14px;
          text-align: center;
          color: var(--secondary-text-color);
          font-size: 13px;
        }
        .error {
          padding: 14px;
          color: var(--error-color, red);
          font-size: 12px;
        }
        .chart-wrap svg rect.lut-tt[fill]:not([fill="transparent"]):hover {
          filter: brightness(1.15);
        }
        ${LUT_TOOLTIP_CSS}
      </style>
      <ha-card>
        <div class="card-header">${lutarymEsc(this._config.title ?? presetInfo(hass, this._config.card_type).title)}</div>
        ${body}
        <div class="lut-tooltip" id="lutTooltip"></div>
      </ha-card>
    `;

    this.shadowRoot.querySelector('ha-card').addEventListener('dblclick', () => {
      this._lastFetch = 0;
      if (this._hass && this._dataReady()) this._fetchData(true);
    });

    this._attachTooltipHandlers();
  }

  // Hinweise fuer Balken und Markierungen, nach jedem Zeichnen neu
  // verbunden, weil das SVG jedes Mal neu entsteht.
  // Auf Handy und Tablet kommt pointerenter erst beim Antippen und
  // pointerleave gleich nach dem Loslassen, ein pointermove oft gar nicht.
  // Frueher stand der Hinweis deshalb an der alten Stelle (beim ersten Mal
  // oben links) und war sofort wieder weg. Jetzt setzt schon das Antippen
  // die Position, und bei Beruehrung bleibt er 2,5 s stehen.
  _attachTooltipHandlers() {
    const tooltip = this.shadowRoot.getElementById('lutTooltip');
    if (!tooltip) return;
    const place = ev => {
      tooltip.style.left = `${ev.clientX}px`;
      tooltip.style.top = `${ev.clientY}px`;
    };
    const show = (el, ev) => {
      clearTimeout(this._ttHide);
      tooltip.textContent = el.getAttribute('data-tooltip') || '';
      place(ev);
      tooltip.classList.add('visible');
    };
    this.shadowRoot.querySelectorAll('.lut-tt').forEach(el => {
      el.addEventListener('pointerenter', ev => show(el, ev));
      el.addEventListener('pointerdown', ev => show(el, ev));
      el.addEventListener('pointermove', place);
      el.addEventListener('pointerleave', ev => {
        clearTimeout(this._ttHide);
        if (ev.pointerType === 'touch' || ev.pointerType === 'pen') {
          this._ttHide = setTimeout(() => tooltip.classList.remove('visible'), 2500);
        } else {
          tooltip.classList.remove('visible');
        }
      });
    });
  }

  // Dynamic height estimation instead of a fixed value — otherwise the
  // area reserved by Home Assistant in Masonry/Sections dashboards
  // wouldn't match the actually rendered height (which depends on card
  // width, title, and label font size), causing overlaps or gaps.
  _estimatedPixelHeight() {
    // overview und rooms rendern gar kein Diagramm. Mit der Balkenformel
    // reservierte Home Assistant fuer sie eine Hoehe, die mit der
    // tatsaechlichen nichts zu tun hat - im Masonry-Dashboard fuehrte das
    // zu Ueberlappungen oder grossen Luecken.
    if (this._isOverview) {
      // Titel, Betrag, Diagramm mit Legende, Abschlag-Block (nur mit
      // Abschlag), Verbrauchszeile und gegebenenfalls Hinweis.
      const cfg = this._config || {};
      const hasPay = cfg.direction !== 'feedin' && cfg.monthly_payment > 0;
      const since = hasPay && cfg.billing_start_month > 1 ? 18 : 0;
      const note = this._overviewData?.partialYear ? 22 : 0;
      return 32 + (cfg.titleFontSize || 14) * 1.3 + 12
           + 56 + 16 + 156 + 24
           + (hasPay ? 29 + 26 + since + 44 : 0)
           + 29 + 44 + note;
    }
    if (this._isBilling) {
      const cfg = this._config || {};
      // Titel, Zeitraum, Kacheln, Trenner, Kennzahlen, Fortschritt, Fusszeile
      return 32 + (cfg.titleFontSize || 14) * 1.3 + 32 + 86 + 29 + 40 + 36 + 26;
    }
    if (this._isRooms) {
      const cfg = this._config || {};
      const n = this._roomsData?.rooms?.length ?? this._effectiveRooms().length;
      const cols = this._roomColumns();
      // Mehrspaltig sind es weniger Zeilen, dafuer ist jede hoeher, weil
      // der Balken unter Namen und Werten sitzt.
      const nRows = Math.ceil(n / cols) + (cfg.total_entity && n ? 1 : 0);
      const rowH = cols > 1 ? 46 : 32;
      const hasSplit = !!(cfg.total_entity && cfg.pvEntity && cfg.feedinEntity);
      // Gesamtbalken unten: Trenner, Streifen und die Legende, deren
      // Zeilenzahl von der Kartenbreite abhaengt.
      const perLegRow = Math.max(1, Math.floor((this._width || 400) / 110));
      const share = n ? (28 + 12 + 10 + Math.ceil((n + 1) / perLegRow) * 18) : 0;
      return 32 + (cfg.titleFontSize || 14) * 1.3 + 14
           + (hasSplit ? 66 : 60) + 29 + nRows * rowH + share;
    }
    const px = this._width || 400;
    const lp = this._layoutParams(px);
    return this._nonChartOverhead(px) + lp.H;
  }

  getCardSize() {
    return Math.max(1, Math.ceil(this._estimatedPixelHeight() / 50));
  }

  // Sections-Dashboard: Hoehe in Rasterzeilen (1 Zeile entspricht 56px).
  //
  // overview und rooms wachsen mit ihrem Inhalt - bei rooms haengt die
  // Zeilenzahl an der Zahl der Raeume, die bei automatischer Erkennung
  // erst nach dem Laden der Bereiche feststeht. Eine feste Zahl waere
  // dann immer die von vorhin, deshalb 'auto': Home Assistant misst die
  // tatsaechlich gerenderte Hoehe selbst. Das Balkendiagramm dagegen
  // fuellt die vorgegebene Hoehe aus und bekommt weiter eine Zahl.
  getGridOptions() {
    if (this._isOverview || this._isRooms || this._isBilling) {
      return { columns: 12, rows: 'auto', min_rows: 3 };
    }
    const rows = Math.max(3, Math.ceil(this._estimatedPixelHeight() / 56));
    return { columns: 12, rows, min_rows: 3 };
  }

  // Aeltere Home-Assistant-Versionen fragen diese Variante ab. Sie nutzt
  // eigene Schluesselnamen, ein Durchreichen von getGridOptions wuerde
  // dort nicht erkannt.
  getLayoutOptions() {
    if (this._isOverview || this._isRooms || this._isBilling) {
      return { grid_columns: 12, grid_rows: 'auto', grid_min_rows: 3 };
    }
    const rows = Math.max(3, Math.ceil(this._estimatedPixelHeight() / 56));
    return { grid_columns: 12, grid_rows: rows, grid_min_rows: 3 };
  }
}

if (!customElements.get('energy-charts-by-lutarym')) customElements.define('energy-charts-by-lutarym', EnergyChartsByLutarym);

// ── Visual config editor ────────────────────────────────────────────────
// Uses native HA form elements (<ha-selector>) so the input form looks
// exactly like built-in Home Assistant cards: a dropdown for the card
// type, a searchable entity picker, and text/color fields. NOTHING needs
// to be entered via YAML — everything runs through this GUI.

class EnergyChartsByLutarymEditor extends HTMLElement {
  setConfig(config) {
    // IMPORTANT: Home Assistant calls setConfig again even when WE
    // ourselves just fired config-changed (e.g. on every keystroke in a
    // text field). If we rebuilt the entire form every time (_render with
    // innerHTML), the currently focused input field would lose
    // focus/cursor on every keystroke. So only re-render on the very
    // first call, or when the card type changed externally (e.g. via
    // undo or manual YAML editing).
    const firstLoad    = !this._config;
    const typeChanged   = !firstLoad && config.card_type !== this._config.card_type;

    this._config = { ...config };
    if (Array.isArray(config.rooms)) this._config.rooms = config.rooms.map(r => ({ ...r }));

    if (firstLoad || typeChanged) {
      this._render();
    }
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    // Kommt hass erst nach dem ersten Aufbau, stehen die Beschriftungen in
    // der Browsersprache statt in der von Home Assistant, und die Liste der
    // automatisch erkannten Raeume bleibt leer. Dann einmal neu aufbauen.
    // Spaetere hass-Updates bauen nicht neu auf, sonst verloere ein Feld
    // beim Tippen den Fokus.
    if (this._config && (first || this._renderedLang !== lutarymLang(hass))) {
      this._render();
      return;
    }
    // entity pickers etc. need hass for autocomplete/display
    this.querySelectorAll('ha-selector').forEach(sel => { sel.hass = hass; });
  }

  get _cardType() {
    return CARD_TYPE_KEYS.includes(this._config?.card_type) ? this._config.card_type : 'energy';
  }

  _fireChanged() {
    const event = new CustomEvent('config-changed', {
      detail: { config: this._config },
      bubbles: true,
      composed: true,
    });
    this.dispatchEvent(event);
  }

  _onTypeChange(value) {
    // Only reset the preset overrides so the new type's presets apply.
    // The outer "type" field (custom:energy-charts-by-lutarym) and any other
    // keys managed by Home Assistant (e.g. grid_options) MUST be
    // preserved — otherwise HA no longer recognizes the card and falls
    // back to the raw YAML editor.
    const preserved = { ...this._config };
    delete preserved.entity;
    delete preserved.title;
    delete preserved.color;
    delete preserved.color_prev;
    delete preserved.stat_mode;
    delete preserved.kwp;
    delete preserved.power_entity;
    delete preserved.temperature_entity;
    delete preserved.temp_mode;
    delete preserved.distance_entity;
    delete preserved.color_distance;
    delete preserved.grid_entity;
    delete preserved.feedin_entity;
    delete preserved.heat_entity;
    delete preserved.heat_entity2;
    delete preserved.cop_source;
    delete preserved.cop_entity;
    delete preserved.color_temp;
    delete preserved.total_entity;
    delete preserved.pv_entity;
    delete preserved.rooms;
    delete preserved.rooms_auto;
    delete preserved.rooms_auto_include;
    delete preserved.rooms_auto_exclude;
    delete preserved.rooms_columns;
    delete preserved.energy_entity;
    delete preserved.price_per_kwh;
    delete preserved.base_fee_yearly;
    delete preserved.base_fee_monthly;
    delete preserved.base_fee_mode;
    delete preserved.previous_year_kwh;
    delete preserved.previous_price_per_kwh;
    delete preserved.previous_base_fee_yearly;
    delete preserved.previous_base_fee_monthly;
    delete preserved.monthly_payment;
    delete preserved.billing_start_month;
    delete preserved.contract_start;
    delete preserved.start_reading;
    delete preserved.live_entity;
    delete preserved.show_done_days;
    delete preserved.price_ct_per_kwh;
    delete preserved.currency;
    preserved.card_type = value;

    this._config = preserved;
    this._render();
    this._fireChanged();
  }

  // Immer eine neue Konfiguration bauen statt die gemeldete zu aendern.
  // Home Assistant kann das gemeldete Objekt einfrieren; eine Aenderung
  // daran wuerde dann werfen, und eine Aenderung am selben Objekt erkennt
  // HA nicht immer als Aenderung.
  _onFieldChange(field, value) {
    const next = { ...this._config };
    if (value === '' || value == null) {
      delete next[field];
    } else {
      next[field] = value;
    }
    this._config = next;
    this._fireChanged();
  }

  // ── Rooms editor helpers ──
  // Erst kopieren, dann aendern: neue Objekte fuer Konfiguration, Liste und
  // Raeume. Am gemeldeten (womoeglich eingefrorenen) Objekt wird nie
  // geaendert, und Home Assistant erkennt die Aenderung sicher.
  _rmClone() { this._config = { ...this._config, rooms: (this._config.rooms || []).map(r => ({ ...r })) }; }
  _rmTotalChange(v) { this._rmClone(); if (v) this._config.total_entity = v; else delete this._config.total_entity; this._fireChanged(); }
  _rmRoomChange(i, field, v) { this._rmClone(); if (!this._config.rooms[i]) return; this._config.rooms[i][field] = v; this._fireChanged(); }
  _rmAddRoom() { this._rmClone(); if (this._config.rooms.length >= 10) return; this._config.rooms.push({ name: '', entity: '' }); this._render(); this._fireChanged(); }
  _rmRemoveRoom(i) { this._rmClone(); this._config.rooms.splice(i, 1); this._render(); this._fireChanged(); }

  _renderRoomsEditor(form, hass) {
    if (!Array.isArray(this._config.rooms)) this._config = { ...this._config, rooms: [] };
    const cfg = this._config;

    // Total entity
    form.appendChild(this._row(
      t(hass, 'rmEditorTotalEntity'), t(hass, 'rmEditorTotalHint'), { entity: {} },
      'total_entity', cfg.total_entity,
    ));
    form.appendChild(this._row(
      t(hass, 'rmEditorPvEntity'), t(hass, 'rmEditorPvHint'), { entity: {} },
      'pv_entity', cfg.pv_entity,
    ));
    form.appendChild(this._row(
      t(hass, 'rmEditorFeedinEntity'), null, { entity: {} },
      'feedin_entity', cfg.feedin_entity,
    ));
    // Title
    form.appendChild(this._row(
      t(hass, 'editorTitle'), null, { text: {} }, 'title', cfg.title,
    ));

    // Spaltenzahl: betrifft die Darstellung, deshalb vor der Frage,
    // woher die Raeume kommen.
    form.appendChild(this._row(
      t(hass, 'rmColumnsLabel'), t(hass, 'rmColumnsHint'),
      { select: { mode: 'dropdown', options: [
        { value: '1', label: t(hass, 'rmColumns1') },
        { value: '2', label: t(hass, 'rmColumns2') },
        { value: '3', label: t(hass, 'rmColumns3') },
      ] } },
      'rooms_columns', String(cfg.rooms_columns ?? 1),
    ));

    // ── Automatische Erkennung ──
    const auto = cfg.rooms_auto === true;
    form.appendChild(this._toggleRow(
      t(hass, 'rmAutoLabel'), t(hass, 'rmAutoHint'), 'rooms_auto', auto, true,
    ));

    if (auto) {
      form.appendChild(this._row(
        t(hass, 'rmAutoIncludeLabel'), t(hass, 'rmAutoIncludeHint'), { text: {} },
        'rooms_auto_include', cfg.rooms_auto_include,
      ));
      form.appendChild(this._row(
        t(hass, 'rmAutoExcludeLabel'), t(hass, 'rmAutoExcludeHint'), { text: {} },
        'rooms_auto_exclude', cfg.rooms_auto_exclude,
      ));

      // Bereichsregistry einmal nachladen und danach neu zeichnen. Ohne
      // sie kann die Vorschau nicht gruppieren.
      if (this._hass && !this._areaOf && !this._areaFailed && !this._areaLoading) {
        this._areaLoading = true;
        lutarymLoadAreas(this._hass).then(m => {
          this._areaOf = m;
        }).catch(() => {
          this._areaFailed = true;
        }).finally(() => {
          this._areaLoading = false;
          this._render();
        });
      }

      // Trefferliste direkt im Editor: ohne sie filtert man blind.
      const found = this._hass ? lutarymDetectRooms(this._hass, {
        include: cfg.rooms_auto_include || '',
        exclude: [cfg.rooms_auto_exclude, cfg.total_entity, cfg.pv_entity, cfg.feedin_entity]
          .filter(Boolean).join(','),
        areaOf: this._areaOf,
        flatFallback: this._areaFailed === true,
      }) : [];
      const box = document.createElement('div');
      box.className = 'editor-row';
      box.style.cssText = 'border:1px solid var(--divider-color,#e0e0e0);border-radius:8px;padding:10px;gap:6px;';
      const head = document.createElement('div');
      head.style.cssText = 'font-size:12px;font-weight:600;color:var(--secondary-text-color);';
      head.textContent = this._areaLoading ? t(hass, 'loading')
        : (found.length ? t(hass, 'rmAutoFound', { count: found.length })
                        : t(hass, 'rmAutoNone'));
      box.appendChild(head);
      found.forEach(r => {
        const line = document.createElement('div');
        line.style.cssText = 'display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:2px 0;';
        const nm = document.createElement('span');
        nm.textContent = r.name;
        nm.style.cssText = 'color:var(--primary-text-color);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        const id = document.createElement('span');
        id.textContent = t(hass, 'rmAutoMeters', { count: r.entities.length })
          + (r.power_entities.length ? ' + W' : '');
        id.style.cssText = 'color:var(--secondary-text-color);font-size:11px;white-space:nowrap;';
        line.appendChild(nm); line.appendChild(id);
        box.appendChild(line);
      });
      form.appendChild(box);

      const note = document.createElement('div');
      note.className = 'hint';
      note.textContent = this._areaFailed
        ? t(hass, 'rmAutoNoAreas') + ' ' + t(hass, 'rmAutoListHidden')
        : t(hass, 'rmAutoListHidden');
      form.appendChild(note);
      return; // manuelle Liste und "Raum hinzufuegen" entfallen
    }

    // Section label + hint
    const sec = document.createElement('div');
    sec.className = 'editor-row';
    sec.innerHTML = `<label>${t(hass, 'rmRoomsSectionLabel', { count: cfg.rooms.length })}</label><div class="hint">${t(hass, 'rmRoomsHint')}</div>`;
    form.appendChild(sec);

    cfg.rooms.forEach((room, i) => {
      const box = document.createElement('div');
      box.className = 'editor-row';
      box.style.border = '1px solid var(--divider-color, #e0e0e0)';
      box.style.borderRadius = '8px';
      box.style.padding = '10px';
      box.style.gap = '8px';

      const header = document.createElement('div');
      header.style.display = 'flex';
      header.style.justifyContent = 'space-between';
      header.style.alignItems = 'center';
      const hl = document.createElement('span');
      hl.textContent = t(hass, 'rmRoomHeaderLabel', { n: i + 1 });
      hl.style.fontSize = '12px';
      hl.style.color = 'var(--secondary-text-color)';
      hl.style.fontWeight = '600';
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.textContent = t(hass, 'rmRemoveLabel');
      rm.style.cssText = 'font-size:11px;color:var(--error-color,#c62828);background:none;border:none;cursor:pointer;padding:2px 6px;';
      rm.addEventListener('click', () => this._rmRemoveRoom(i));
      header.appendChild(hl); header.appendChild(rm);
      box.appendChild(header);

      // name (text input)
      const nameWrap = document.createElement('div'); nameWrap.className = 'editor-row';
      const nameLbl = document.createElement('label'); nameLbl.textContent = t(hass, 'rmNameLabel'); nameWrap.appendChild(nameLbl);
      const nameInp = document.createElement('input');
      nameInp.type = 'text'; nameInp.className = 'number-input'; nameInp.style.width = '100%';
      nameInp.value = room.name ?? ''; nameInp.placeholder = t(hass, 'rmNamePlaceholder');
      nameInp.addEventListener('change', ev => this._rmRoomChange(i, 'name', ev.target.value));
      nameWrap.appendChild(nameInp); box.appendChild(nameWrap);

      // entity
      const entWrap = document.createElement('div'); entWrap.className = 'editor-row';
      const entLbl = document.createElement('label'); entLbl.textContent = t(hass, 'rmEntityLabel'); entWrap.appendChild(entLbl);
      const entSel = document.createElement('ha-selector');
      entSel.hass = this._hass; entSel.selector = { entity: {} }; entSel.value = room.entity ?? '';
      entSel.addEventListener('value-changed', ev => { ev.stopPropagation(); this._rmRoomChange(i, 'entity', ev.detail.value); });
      entWrap.appendChild(entSel); box.appendChild(entWrap);

      // power (optional)
      const pWrap = document.createElement('div'); pWrap.className = 'editor-row';
      const pLbl = document.createElement('label'); pLbl.textContent = t(hass, 'rmPowerEntityLabel'); pWrap.appendChild(pLbl);
      const pSel = document.createElement('ha-selector');
      pSel.hass = this._hass; pSel.selector = { entity: {} }; pSel.value = room.power_entity ?? '';
      pSel.addEventListener('value-changed', ev => { ev.stopPropagation(); this._rmRoomChange(i, 'power_entity', ev.detail.value); });
      pWrap.appendChild(pSel); box.appendChild(pWrap);

      form.appendChild(box);
    });

    const add = document.createElement('button');
    add.type = 'button';
    add.textContent = t(hass, 'rmAddRoomLabel');
    add.disabled = cfg.rooms.length >= 10;
    add.style.cssText = 'padding:8px 12px;border:1px dashed var(--divider-color,#ccc);border-radius:6px;background:none;color:var(--primary-color,#03a9f4);font-size:13px;cursor:pointer;';
    add.addEventListener('click', () => this._rmAddRoom());
    form.appendChild(add);
  }

  _row(labelText, hintText, selectorObj, field, value) {
    const wrap = document.createElement('div');
    wrap.className = 'editor-row';

    const label = document.createElement('label');
    label.textContent = labelText;
    wrap.appendChild(label);

    let control;
    if (selectorObj.select) {
      // Native <select> instead of <ha-selector> for dropdowns: ha-selector
      // is loaded asynchronously by Home Assistant — if the editor is
      // created very early (before the component is registered), clicks
      // and values are occasionally lost ("dropdown behaves incorrectly").
      // Native <select> always works reliably, regardless of load timing.
      control = document.createElement('select');
      control.className = 'native-select';
      (selectorObj.select.options || []).forEach(opt => {
        const optionEl = document.createElement('option');
        optionEl.value = opt.value;
        optionEl.textContent = opt.label;
        if (String(opt.value) === String(value)) optionEl.selected = true;
        control.appendChild(optionEl);
      });
      control.addEventListener('change', ev => {
        const newVal = ev.target.value;
        if (field === 'card_type') {
          this._onTypeChange(newVal);
        } else if (field === 'cop_source') {
          // Standard nicht ins YAML schreiben; neu aufbauen, weil die
          // Felder darunter von der Quelle abhaengen.
          this._onFieldChange(field, newVal === 'calculated' ? null : newVal);
          this._render();
        } else if (field === 'billing_start_month') {
          // Januar ist der Standard und bleibt aus dem YAML draussen.
          this._onFieldChange(field, newVal === '1' ? null : Number(newVal));
        } else {
          this._onFieldChange(field, newVal);
        }
      });
    } else {
      control = document.createElement('ha-selector');
      control.hass = this._hass;
      control.selector = selectorObj;
      control.value = value ?? '';
      control.addEventListener('value-changed', ev => {
        ev.stopPropagation();
        const newVal = ev.detail.value;
        this._onFieldChange(field, newVal);
      });
    }
    wrap.appendChild(control);

    if (hintText) {
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = hintText;
      wrap.appendChild(hint);
    }
    return wrap;
  }

  // Compact native color field (<input type="color">) instead of the very
  // wide ha-selector color picker. effectiveValue is the actually
  // effective value (override, if set, otherwise the preset default) —
  // so the field shows the actual default instead of always black. A
  // "Reset" button removes a set override so the automatic default
  // applies again.
  _colorRow(labelText, hintText, field, effectiveValue, isOverridden) {
    const wrap = document.createElement('div');
    wrap.className = 'editor-row';

    const label = document.createElement('label');
    label.textContent = labelText;
    wrap.appendChild(label);

    const controls = document.createElement('div');
    controls.className = 'color-controls';

    const input = document.createElement('input');
    input.type = 'color';
    input.className = 'color-input';
    input.value = effectiveValue;
    input.addEventListener('input', ev => {
      this._onFieldChange(field, ev.target.value);
      resetBtn.style.visibility = 'visible';
    });
    controls.appendChild(input);

    const hexLabel = document.createElement('span');
    hexLabel.className = 'color-hex';
    hexLabel.textContent = effectiveValue;
    input.addEventListener('input', ev => { hexLabel.textContent = ev.target.value; });
    controls.appendChild(hexLabel);

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'color-reset';
    resetBtn.textContent = t(this._hass, 'resetLabel');
    resetBtn.style.visibility = isOverridden ? 'visible' : 'hidden';
    resetBtn.addEventListener('click', () => {
      this._onFieldChange(field, null);
      this._render();
    });
    controls.appendChild(resetBtn);

    wrap.appendChild(controls);

    if (hintText) {
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = hintText;
      wrap.appendChild(hint);
    }
    return wrap;
  }

  // Compact number field for font sizes (px). isAutoAllowed=true shows an
  // "Automatic" button that clears the field. placeholderText is shown
  // when the field is empty — makes it visible which default font size
  // applies, instead of the field just looking empty.
  _numberRow(labelText, hintText, field, value, min, max, isAutoAllowed, placeholderText, step = 1, unitText = 'px') {
    const wrap = document.createElement('div');
    wrap.className = 'editor-row';

    const label = document.createElement('label');
    label.textContent = labelText;
    wrap.appendChild(label);

    const controls = document.createElement('div');
    controls.className = 'color-controls';

    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'number-input';
    input.min = min;
    input.max = max;
    input.step = step;
    if (placeholderText != null) input.placeholder = placeholderText;
    if (value != null) input.value = value;
    input.addEventListener('input', ev => {
      const v = ev.target.value === '' ? null : Number(ev.target.value);
      this._onFieldChange(field, v);
      if (isAutoAllowed) autoBtn.style.visibility = v == null ? 'hidden' : 'visible';
    });
    controls.appendChild(input);

    const unit = document.createElement('span');
    unit.className = 'color-hex';
    unit.textContent = unitText;
    controls.appendChild(unit);

    let autoBtn;
    if (isAutoAllowed) {
      autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      autoBtn.className = 'color-reset';
      autoBtn.textContent = t(this._hass, 'autoLabel');
      autoBtn.style.visibility = value != null ? 'visible' : 'hidden';
      autoBtn.addEventListener('click', () => {
        this._onFieldChange(field, null);
        this._render();
      });
      controls.appendChild(autoBtn);
    }

    wrap.appendChild(controls);

    if (hintText) {
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = hintText;
      wrap.appendChild(hint);
    }
    return wrap;
  }

  // Simple boolean toggle (native checkbox — same reasoning as the native
  // <select> for dropdowns: no dependency on ha-selector loading timing).
  _toggleRow(labelText, hintText, field, checked, rerender) {
    const wrap = document.createElement('div');
    wrap.className = 'editor-row';

    const line = document.createElement('div');
    line.className = 'toggle-line';

    const label = document.createElement('label');
    label.textContent = labelText;
    line.appendChild(label);

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'toggle-input';
    input.checked = checked;
    input.addEventListener('change', ev => {
      this._onFieldChange(field, ev.target.checked);
      // Schalter, die andere Felder ein- oder ausblenden, brauchen einen
      // Neuaufbau: setConfig rendert nur beim ersten Aufruf und beim
      // Kartentyp-Wechsel neu, damit Textfelder den Fokus behalten.
      if (rerender) this._render();
    });
    line.appendChild(input);

    wrap.appendChild(line);

    if (hintText) {
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = hintText;
      wrap.appendChild(hint);
    }
    return wrap;
  }

  // Arrange two form rows side by side instead of stacked
  _sideBySide(...rows) {
    const wrap = document.createElement('div');
    wrap.className = 'row-pair';
    rows.forEach(row => wrap.appendChild(row));
    return wrap;
  }

  _render() {
    if (!this._config) return;
    const hass = this._hass;
    this._renderedLang = lutarymLang(hass);
    const preset = PRESETS[this._cardType];
    const info = presetInfo(hass, this._cardType);

    this.innerHTML = `
      <style>
        .editor-form { display: flex; flex-direction: column; gap: 16px; padding: 4px 0; }
        .editor-row { display: flex; flex-direction: column; gap: 4px; }
        label { font-size: 13px; font-weight: 500; color: var(--primary-text-color); }
        .hint { font-size: 11px; color: var(--secondary-text-color); }
        .color-controls { display: flex; align-items: center; gap: 8px; }
        .color-input {
          width: 40px;
          height: 30px;
          padding: 2px;
          border: 1px solid var(--divider-color, #ccc);
          border-radius: 6px;
          cursor: pointer;
          background: none;
          flex-shrink: 0;
        }
        .color-hex {
          font-size: 12px;
          font-family: monospace;
          color: var(--secondary-text-color);
        }
        .color-reset {
          margin-left: auto;
          font-size: 11px;
          color: var(--primary-color, #03a9f4);
          background: none;
          border: none;
          cursor: pointer;
          padding: 4px 6px;
        }
        .color-reset:hover { text-decoration: underline; }
        .number-input {
          width: 96px;
          padding: 6px 8px;
          border: 1px solid var(--divider-color, #ccc);
          border-radius: 6px;
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color);
          font-size: 14px;
        }
        .native-select {
          width: 100%;
          padding: 8px 10px;
          border: 1px solid var(--divider-color, #ccc);
          border-radius: 6px;
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color);
          font-size: 14px;
          box-sizing: border-box;
          cursor: pointer;
        }
        .row-pair {
          display: flex;
          gap: 16px;
        }
        .row-pair > .editor-row {
          flex: 1;
          min-width: 0;
        }
        .toggle-line {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .toggle-input {
          width: 18px;
          height: 18px;
          flex-shrink: 0;
          cursor: pointer;
          accent-color: var(--primary-color, #03a9f4);
        }
        .section-label {
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--secondary-text-color);
          border-top: 1px solid var(--divider-color, #e0e0e0);
          padding-top: 12px;
          margin-top: 4px;
        }
        .editor-version {
          margin-top: 18px;
          padding-top: 10px;
          border-top: 1px solid var(--divider-color, #e0e0e0);
          font-size: 11px;
          color: var(--secondary-text-color);
          text-align: right;
        }
      </style>
      <div class="editor-form"></div>
      <div class="editor-version">Energy-Charts-by-Lutarym · ${lutarymEsc(t(hass, 'editorVersion', { version: CARD_VERSION }))}</div>
    `;

    const form = this.querySelector('.editor-form');

    form.appendChild(this._row(
      t(hass, 'editorCardType'),
      null,
      { select: { mode: 'dropdown', options: CARD_TYPE_KEYS.map(k => ({ value: k, label: presetInfo(hass, k).label })) } },
      'card_type',
      this._cardType,
    ));

    // Overview mode has its own small set of fields; render them and stop.
    if (preset.mode === 'overview') {
      const feedin = preset.direction === 'feedin';
      form.appendChild(this._row(
        t(hass, feedin ? 'editorFeedinMeter' : 'editorEnergyEntity'), null, { entity: {} },
        'energy_entity', this._config.energy_entity,
      ));
      form.appendChild(this._row(
        t(hass, 'editorTitle'),
        t(hass, 'editorTitleHint', { title: info.title }),
        { text: {} }, 'title', this._config.title,
      ));
      form.appendChild(this._numberRow(
        t(hass, feedin ? 'editorFeedinPrice' : 'editorPrice'),
        t(hass, feedin ? 'editorFeedinPriceHint' : 'editorPriceHint'),
        'price_per_kwh', this._config.price_per_kwh, 0, null, false,
        feedin ? '0.082' : '0.32', feedin ? 0.0001 : 0.01, '',
      ));
      // Grundgebuehr nur in Bezugsrichtung
      if (!feedin) {
        form.appendChild(this._sideBySide(
          this._numberRow(t(hass, 'editorBaseFeeYearly'), null, 'base_fee_yearly',
            this._config.base_fee_yearly, 0, null, false, t(hass, 'phBaseFeeYearly'), 0.01, ''),
          this._numberRow(t(hass, 'editorBaseFeeMonthly'), null, 'base_fee_monthly',
            this._config.base_fee_monthly, 0, null, false, t(hass, 'phBaseFeeMonthly'), 0.01, ''),
        ));
        form.appendChild(this._row(
          t(hass, 'editorBaseFeeMode'), null,
          { select: { mode: 'dropdown', options: [
            { value: 'accrued', label: t(hass, 'ovModeAccrued') },
            { value: 'full',    label: t(hass, 'ovModeFull') },
          ] } },
          'base_fee_mode', this._config.base_fee_mode || 'accrued',
        ));
        // Abschlag an den Stromanbieter und Beginn des Abrechnungsjahres.
        // Monatsnamen in der Sprache von Home Assistant.
        let monthNames;
        try {
          const f = new Intl.DateTimeFormat(lutarymLang(hass), { month: 'long', timeZone: 'UTC' });
          monthNames = Array.from({ length: 12 }, (_, m) => f.format(new Date(Date.UTC(2024, m, 15))));
        } catch (e) {
          monthNames = MONTHS_ABBR[lutarymLang(hass)];
        }
        form.appendChild(this._numberRow(
          t(hass, 'editorMonthlyPayment'), t(hass, 'editorMonthlyPaymentHint'),
          'monthly_payment', this._config.monthly_payment, 0, null, false,
          t(hass, 'phMonthlyPayment'), 0.01, '',
        ));
        form.appendChild(this._row(
          t(hass, 'editorBillingStart'), t(hass, 'editorBillingStartHint'),
          { select: { mode: 'dropdown', options: monthNames.map((n, m) => ({ value: String(m + 1), label: n })) } },
          'billing_start_month', String(Math.round(lutarymNum(this._config.billing_start_month) ?? 1)),
        ));
        // Preise des Vorjahres fuer den Euro-Vergleich
        form.appendChild(this._numberRow(
          t(hass, 'editorPrevPrice'), t(hass, 'editorPrevPriceHint'),
          'previous_price_per_kwh', this._config.previous_price_per_kwh, 0, null, false,
          '0.30', 0.0001, '',
        ));
        form.appendChild(this._sideBySide(
          this._numberRow(t(hass, 'editorPrevBaseFeeYearly'), null, 'previous_base_fee_yearly',
            this._config.previous_base_fee_yearly, 0, null, false, t(hass, 'phBaseFeeYearly'), 0.01, ''),
          this._numberRow(t(hass, 'editorPrevBaseFeeMonthly'), null, 'previous_base_fee_monthly',
            this._config.previous_base_fee_monthly, 0, null, false, t(hass, 'phBaseFeeMonthly'), 0.01, ''),
        ));
      } else {
        form.appendChild(this._numberRow(
          t(hass, 'editorPrevFeedinPrice'), t(hass, 'editorPrevFeedinPriceHint'),
          'previous_price_per_kwh', this._config.previous_price_per_kwh, 0, null, false,
          '0.082', 0.0001, '',
        ));
      }
      form.appendChild(this._row(
        t(hass, 'editorCurrency'), null, { text: {} },
        'currency', this._config.currency || 'EUR',
      ));
      form.appendChild(this._numberRow(
        t(hass, 'editorPreviousYear'), t(hass, 'editorPreviousYearHint'),
        'previous_year_kwh', this._config.previous_year_kwh, 0, null, false, t(hass, 'autoLabel'), 1, '',
      ));
      return;
    }

    if (preset.mode === 'rooms') {
      this._renderRoomsEditor(form, hass);
      return;
    }

    if (preset.mode === 'billing') {
      form.appendChild(this._row(
        info.entityDesc, t(hass, 'editorEntityRequiredHint'), { entity: {} },
        'entity', this._config.entity,
      ));
      // Ein Date aus dem YAML zeigt der Datumswaehler sonst nicht an.
      const cs = lutarymParseDate(this._config.contract_start);
      const csVal = cs ? `${cs.y}-${String(cs.mo + 1).padStart(2, '0')}-${String(cs.d).padStart(2, '0')}` : '';
      form.appendChild(this._row(
        t(hass, 'editorContractStart'), t(hass, 'editorContractStartHint'), { date: {} },
        'contract_start', csVal,
      ));
      form.appendChild(this._numberRow(
        t(hass, 'editorStartReading'), t(hass, 'editorStartReadingHint'),
        'start_reading', this._config.start_reading, 0, null, false, t(hass, 'autoLabel'), 0.1, 'kWh',
      ));
      form.appendChild(this._row(
        t(hass, 'editorLiveEntity'), t(hass, 'editorLiveEntityHint'), { entity: {} },
        'live_entity', this._config.live_entity,
      ));
      const blFeedin = preset.direction === 'feedin';
      form.appendChild(this._numberRow(
        t(hass, blFeedin ? 'editorBlFeedinPrice' : 'editorBlPrice'), t(hass, blFeedin ? 'editorBlFeedinPriceHint' : 'editorBlPriceHint'),
        'price_ct_per_kwh', this._config.price_ct_per_kwh, 0, null, false, blFeedin ? '7.86' : '32', 0.01, 'ct/kWh',
      ));
      if (!blFeedin) form.appendChild(this._sideBySide(
        this._numberRow(t(hass, 'editorBaseFeeYearly'), null, 'base_fee_yearly',
          this._config.base_fee_yearly, 0, null, false, t(hass, 'phBaseFeeYearly'), 0.01, ''),
        this._numberRow(t(hass, 'editorBaseFeeMonthly'), t(hass, 'editorBlBaseFeeHint'), 'base_fee_monthly',
          this._config.base_fee_monthly, 0, null, false, t(hass, 'phBaseFeeMonthly'), 0.01, ''),
      ));
      form.appendChild(this._row(t(hass, 'editorCurrency'), null, { text: {} }, 'currency', this._config.currency || 'EUR'));
      form.appendChild(this._numberRow(
        t(hass, 'editorShowDoneDays'), t(hass, 'editorShowDoneDaysHint'),
        'show_done_days', this._config.show_done_days, 0, 365, false, '30', 1, t(hass, 'unitDays'),
      ));
      form.appendChild(this._row(
        t(hass, 'editorTitle'), t(hass, 'editorTitleHint', { title: info.title }),
        { text: {} }, 'title', this._config.title,
      ));
      form.appendChild(this._colorRow(
        t(hass, 'editorBlColor'),
        t(hass, 'editorBlColorHint', { color: preset.color }),
        'color', this._config.color ?? preset.color, this._config.color != null,
      ));
      form.appendChild(this._row(
        t(hass, 'editorAppearance'), t(hass, 'editorAppearanceHint'),
        { select: { mode: 'dropdown', options: [
          { value: 'auto',  label: t(hass, 'appearanceAuto') },
          { value: 'light', label: t(hass, 'appearanceLight') },
          { value: 'dark',  label: t(hass, 'appearanceDark') },
        ] } },
        'appearance', this._config.appearance || 'auto',
      ));
      return;
    }

    // COP: Quelle waehlen. Bei der COP-Entitaet ist der Stromzaehler nur
    // noch optional (zur Gewichtung), die Waermemenge entfaellt.
    const isCop = preset.ratioMode === 'quotient_monthly';
    const copEntityMode = isCop && this._config.cop_source === 'entity';
    if (isCop) {
      form.appendChild(this._row(
        t(hass, 'editorCopSource'), null,
        { select: { mode: 'dropdown', options: [
          { value: 'calculated', label: t(hass, 'copSourceCalc') },
          { value: 'entity',     label: t(hass, 'copSourceEntity') },
        ] } },
        'cop_source', copEntityMode ? 'entity' : 'calculated',
      ));
      if (copEntityMode) {
        form.appendChild(this._row(
          t(hass, 'editorCopEntity'), t(hass, 'editorCopEntityHint'), { entity: {} },
          'cop_entity', this._config.cop_entity,
        ));
      }
    }

    form.appendChild(this._row(
      info.entityDesc || t(hass, 'editorEntity'),
      copEntityMode ? t(hass, 'editorCopElecHint')
        : preset.entity
          ? t(hass, 'editorEntityHint', { preset: info.label, entity: preset.entity })
          : t(hass, 'editorEntityRequiredHint'),
      { entity: {} },
      'entity',
      this._config.entity,
    ));

    form.appendChild(this._row(
      t(hass, 'editorTitle'),
      t(hass, 'editorTitleHint', { title: info.title }),
      { text: {} },
      'title',
      this._config.title,
    ));

    form.appendChild(this._sideBySide(
      this._numberRow(
        t(hass, 'editorTitleFontSize'),
        t(hass, 'editorTitleFontSizeHint'),
        'title_font_size',
        this._config.title_font_size,
        8, 32, true, '14',
      ),
      this._numberRow(
        t(hass, 'editorLabelFontSize'),
        t(hass, 'editorLabelFontSizeHint'),
        'label_font_size',
        this._config.label_font_size,
        6, 20, true, t(hass, 'autoLabel'),
      ),
    ));

    if (preset.supportsRange) {
      form.appendChild(this._row(
        t(hass, 'editorStatMode'),
        t(hass, 'editorStatModeHint'),
        { select: { mode: 'dropdown', options: [
          { value: 'mean',   label: t(hass, 'statModeMean') },
          { value: 'minmax', label: t(hass, 'statModeMinMax') },
        ] } },
        'stat_mode',
        this._config.stat_mode === 'minmax' ? 'minmax' : 'mean',
      ));
    }

    if (preset.supportsCapacityLine) {
      form.appendChild(this._numberRow(
        t(hass, 'editorKwp'),
        t(hass, 'editorKwpHint'),
        'kwp',
        this._config.kwp,
        0, 100, false, null, 0.1, t(hass, 'unitKwp'),
      ));
    }

    if (preset.supportsPeakPower) {
      form.appendChild(this._row(
        t(hass, 'editorPowerEntity'),
        t(hass, 'editorPowerEntityHint'),
        { entity: {} },
        'power_entity',
        this._config.power_entity,
      ));
    }

    if (preset.supportsTemperatureLine) {
      form.appendChild(this._row(
        t(hass, 'editorTemperatureEntity'),
        t(hass, 'editorTemperatureEntityHint'),
        { entity: {} },
        'temperature_entity',
        this._config.temperature_entity,
      ));
      form.appendChild(this._row(
        t(hass, 'editorTempMode'),
        t(hass, 'editorTempModeHint'),
        { select: { mode: 'dropdown', options: [
          { value: 'daily',  label: t(hass, 'tempModeDaily') },
          { value: 'minmax', label: t(hass, 'tempModeMinMax') },
          { value: 'mean',   label: t(hass, 'tempModeMean') },
        ] } },
        'temp_mode',
        this._config.temp_mode || 'daily',
      ));
    }

    if (preset.supportsDistanceLine) {
      form.appendChild(this._row(
        t(hass, 'editorDistanceEntity'),
        t(hass, 'editorDistanceEntityHint'),
        { entity: {} },
        'distance_entity',
        this._config.distance_entity,
      ));
    }

    if (preset.isRatio && preset.secondKey && !copEntityMode) {
      const lblKey = preset.secondKey === 'feedin_entity' ? 'editorFeedinEntity'
                   : preset.secondKey === 'heat_entity'   ? 'editorHeatEntity'
                   : 'editorGridEntity';
      form.appendChild(this._row(
        t(hass, lblKey),
        t(hass, lblKey + 'Hint'),
        { entity: {} },
        preset.secondKey,
        this._config[preset.secondKey],
      ));
    }

    form.appendChild(this._row(
      t(hass, 'editorYearsBack'),
      t(hass, 'editorYearsBackHint'),
      { select: { mode: 'dropdown', options: [
        { value: '0', label: t(hass, 'yearsBack0') },
        { value: '1', label: t(hass, 'yearsBack1') },
        { value: '2', label: t(hass, 'yearsBack2') },
        { value: '3', label: t(hass, 'yearsBack3') },
      ] } },
      'years_back',
      String(this._config.years_back ?? 1),
    ));

    form.appendChild(this._toggleRow(
      t(hass, 'editorShowValues'),
      t(hass, 'editorShowValuesHint'),
      'show_values',
      this._config.show_values !== false,
    ));

    form.appendChild(this._toggleRow(
      t(hass, 'editorShowLegend'),
      t(hass, 'editorShowLegendHint'),
      'show_legend',
      this._config.show_legend === true,
    ));

    // Axis scaling — available for every card type. For the percentage
    // presets (autarkie/akku) the axis stays 0-100 until y_max or a
    // headroom is set, which then zooms the axis to the data.
    form.appendChild(this._sideBySide(
      this._numberRow(
        t(hass, 'editorYMax'),
        t(hass, 'editorYMaxHint'),
        'y_max',
        this._config.y_max,
        0, 1000000, true, t(hass, 'autoLabel'), 10, '',
      ),
      this._numberRow(
        t(hass, 'editorYHeadroom'),
        t(hass, 'editorYHeadroomHint'),
        'y_headroom',
        this._config.y_headroom,
        0, 200, true, '20', 5, '%',
      ),
    ));

    const sectionLabel = document.createElement('div');
    sectionLabel.className = 'section-label';
    sectionLabel.textContent = t(hass, 'sectionColors');
    form.appendChild(sectionLabel);

    const effectiveColor = this._config.color ?? preset.color;
    // Preview of the "muted color" as a blended solid color, since a
    // native <input type="color"> can't represent transparency —
    // otherwise the default preview value would look like the plain main
    // color instead of the muted color actually used in the chart.
    const effectiveDim = this._config.color_dim ?? EnergyChartsByLutarym.blendWithWhite(effectiveColor, 0x55 / 255);

    form.appendChild(this._sideBySide(
      this._colorRow(
        t(hass, 'colorCurrentYear'),
        t(hass, 'colorCurrentYearHint', { preset: info.label, color: preset.color }),
        'color',
        effectiveColor,
        this._config.color != null,
      ),
      this._colorRow(
        t(hass, 'colorPreviousYears'),
        t(hass, 'colorPreviousYearsHint', { color: preset.colorPrev }),
        'color_prev',
        this._config.color_prev ?? preset.colorPrev,
        this._config.color_prev != null,
      ),
    ));

    form.appendChild(this._sideBySide(
      this._colorRow(
        t(hass, 'colorTextValues'),
        t(hass, 'colorTextValuesHint'),
        'color_text',
        this._config.color_text ?? '#1c1c1c',
        this._config.color_text != null,
      ),
      this._colorRow(
        t(hass, 'colorDimLabel'),
        t(hass, 'colorDimHint'),
        'color_dim',
        effectiveDim,
        this._config.color_dim != null,
      ),
    ));

    form.appendChild(this._row(
      t(hass, 'editorAppearance'),
      t(hass, 'editorAppearanceHint'),
      { select: { mode: 'dropdown', options: [
        { value: 'auto',  label: t(hass, 'appearanceAuto') },
        { value: 'light', label: t(hass, 'appearanceLight') },
        { value: 'dark',  label: t(hass, 'appearanceDark') },
      ] } },
      'appearance',
      this._config.appearance || 'auto',
    ));
  }
}

if (!customElements.get('energy-charts-by-lutarym-editor')) customElements.define('energy-charts-by-lutarym-editor', EnergyChartsByLutarymEditor);

// ── Registration for HACS / "Add Card" dialog ──────────────────

console.info(
  `%c ENERGY CHARTS BY LUTARYM %c ${CARD_VERSION} `,
  "background:#0D131B;color:#E0762E;font-weight:600;padding:2px 6px;border-radius:3px 0 0 3px",
  "background:#E0762E;color:#0D131B;font-weight:600;padding:2px 6px;border-radius:0 3px 3px 0"
);

window.customCards = window.customCards || [];
// Nur einmal eintragen, auch wenn die Datei zweimal geladen wird (etwa als
// Ressource doppelt eingetragen) - sonst stuende die Karte doppelt in der
// Kartenauswahl.
if (!window.customCards.some(c => c && c.type === 'energy-charts-by-lutarym')) window.customCards.push({
  type: 'energy-charts-by-lutarym',
  name: 'Energy-Charts-by-Lutarym',
  description:
    'Monthly energy charts and overviews: self-sufficiency, consumption, PV, feed-in, wallbox, heat pump COP, battery, cost and feed-in overview, per-room energy, billing period meter readings for consumption and feed-in.',
  preview: true,
  documentationURL: 'https://github.com/Lutarym/Energy-Charts-by-Lutarym',
});
