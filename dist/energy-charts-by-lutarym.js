/**
 * energy-charts-by-lutarym.js
 * Lovelace Custom Card — combined monthly charts (area/line since 2.12.0)
 * Covers: self-sufficiency, power consumption, PV yield, wallbox, heat pump, air conditioning,
 * battery, feed-in, self-consumption, charging efficiency, COP, rooms,
 * billing period (meter reading at contract start and end)
 * Current year with the previous year as comparison
 *
 * YAML:
 *   type: custom:energy-charts-by-lutarym
 *   card_type: energy      # autarkie | energy | pv | wallbox | wallbox_eff | eigenverbrauch | cop |
 *                          # wp | klima | akku | einspeisung | rooms | billing |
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
 *   temp_mode: minmax        # optional, only with temperature_entity set: minmax (band, default) | daily | mean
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
 * Added via the UI ("Add Card" → "Energy Charts by Lutarym"); the card type
 * plus optional overrides can be chosen conveniently in the visual editor.
 */

const CARD_VERSION = "2.17.1";

// ── Simple i18n helper (falls back to English) ─────────────────────────

const I18N = {
  en: {
    editorCardType: 'Card type',
    editorVersion: 'Version {version}',
    rmTotalLabel: 'Total consumption {year}',
    rmRoomsSumLabel: 'Rooms total {year}',
    rmGridLabel: 'Grid import',
    rmGridShort: 'Grid',
    rmPvShort: 'PV',
    rmPvUsedLabel: 'PV self-used',
    rmOtherLabel: 'Other',
    rmPage: 'Page {n}',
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
    ovWsError: 'WebSocket error: {msg}',
    ovLoadingData: 'Loading data',
    peakLabel: 'Peak',
    editorBaseFeeYearly: 'Yearly base fee',
    phBaseFeeYearly: 'e.g. 150',
    phBaseFeeMonthly: 'e.g. 12.50',
    editorBaseFeeMonthly: 'Monthly base fee (alternative)',
    editorCurrency: 'Currency',
    editorEntity: 'Entity',
    editorEntityHint: 'Optional. Default for "{preset}": {entity}',
    editorEntityRequiredHint: 'Required. No default entity, please select one for your setup',
    editorTitle: 'Title',
    editorTitleHint: 'Optional. Default: {title}',
    editorTitleFontSize: 'Title font size',
    editorTitleFontSizeHint: 'Default: 14px',
    editorLabelFontSize: 'Label font size',
    editorLabelFontSizeHint: 'Month, axis and value labels. Default: automatic',
    editorShowLegend: 'Legend inside chart',
    editorShowLegendHint: 'Small year swatches in the chart. Off by default, the summary line above already shows them',
    editorYMax: 'Axis maximum',
    editorYMaxHint: 'Fixed top value for the Y-axis. Leave empty for automatic',
    editorYHeadroom: 'Headroom',
    editorYHeadroomHint: 'Extra space above the highest bar (automatic mode). Default: 5%',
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
    editorTempModeHint: 'Default: monthly min/max band with the average as a line. Daily simplifies to the band on narrow cards',
    tempModeDaily: 'Daily',
    tempModeMinMax: 'Monthly min/max band',
    tempModeMean: 'Monthly average',
    editorDistanceEntity: 'Distance driven entity',
    editorDistanceEntityHint: 'Optional. Odometer or trip sensor, shows a line for km driven per month',
    editorGridEntity: 'Grid entity (power W/kW or energy kWh)',
    editorFeedinEntity: 'Grid feed-in entity (kWh)',
    editorHeatEntity: 'Heat produced entity (kWh)',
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
    blDone: 'Period completed · next one running since {date}',
    blArchive: 'Archive',
    blArchiveOpen: 'Show previous billing periods',
    blArchiveClose: 'Back to the current period',
    blArchiveSub: 'Completed billing periods',
    blArchiveEmpty: 'No completed billing period yet. The current one moves here automatically on {date}.',
    blArchiveLoading: 'Loading previous periods',
    blArchivePrev: 'Previous page',
    blArchiveNext: 'Next page',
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
    chVsPeriod: 'vs. last year',
    chVsPeriodTip: 'Compared with the same period of the previous year',
    chVsMonthsTip: 'Compared over {m} only, the months with data in both years',
    chVsYear: 'vs. {y}',
    chPts: 'pts',
    unitKwp: 'kWp',
  },
  de: {
    editorCardType: 'Kartentyp',
    editorVersion: 'Version {version}',
    rmTotalLabel: 'Gesamtverbrauch {year}',
    rmRoomsSumLabel: 'Summe Räume {year}',
    rmGridLabel: 'Netzbezug',
    rmGridShort: 'Netz',
    rmPvShort: 'PV',
    rmPvUsedLabel: 'PV-Eigenverbrauch',
    rmOtherLabel: 'Sonstige',
    rmPage: 'Seite {n}',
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
    ovWsError: 'WebSocket-Fehler: {msg}',
    ovLoadingData: 'Lade Daten',
    peakLabel: 'Spitze',
    editorBaseFeeYearly: 'Grundgebühr jährlich',
    phBaseFeeYearly: 'z. B. 150',
    phBaseFeeMonthly: 'z. B. 12,50',
    editorBaseFeeMonthly: 'Grundgebühr monatlich (Alternative)',
    editorCurrency: 'Währung',
    editorEntity: 'Entity',
    editorEntityHint: 'Optional. Standard für "{preset}": {entity}',
    editorEntityRequiredHint: 'Erforderlich. Keine Standard-Entity, bitte eine für deine Anlage auswählen',
    editorTitle: 'Titel',
    editorTitleHint: 'Optional. Standard: {title}',
    editorTitleFontSize: 'Schriftgröße Titel',
    editorTitleFontSizeHint: 'Standard: 14px',
    editorLabelFontSize: 'Schriftgröße Beschriftung',
    editorLabelFontSizeHint: 'Monats-, Achsen- und Wertebeschriftung. Standard: automatisch',
    editorShowLegend: 'Legende im Diagramm',
    editorShowLegendHint: 'Kleine Jahres-Marker im Diagramm. Standard aus, die Summenzeile oben zeigt sie bereits',
    editorYMax: 'Achsen-Maximum',
    editorYMaxHint: 'Fester oberer Wert der Y-Achse. Leer lassen für automatisch',
    editorYHeadroom: 'Kopffreiheit',
    editorYHeadroomHint: 'Zusätzlicher Platz über dem höchsten Balken (Automatik-Modus). Standard: 5%',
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
    editorTempModeHint: 'Standard: monatliches Min/Max-Band mit dem Durchschnitt als Linie. Täglich vereinfacht sich auf schmalen Karten zum Band',
    tempModeDaily: 'Täglich',
    tempModeMinMax: 'Monatliches Min/Max-Band',
    tempModeMean: 'Monatlicher Durchschnitt',
    editorDistanceEntity: 'Kilometer-Entity',
    editorDistanceEntityHint: 'Optional. Kilometerstand- oder Fahrten-Sensor, zeigt eine Linie für gefahrene km pro Monat',
    editorGridEntity: 'Netz-Entity (Leistung W/kW oder Energie kWh)',
    editorFeedinEntity: 'Netz-Einspeisung-Entity (kWh)',
    editorHeatEntity: 'Wärmemengen-Entity (kWh)',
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
    blDone: 'Zeitraum abgeschlossen · neuer läuft seit {date}',
    blArchive: 'Archiv',
    blArchiveOpen: 'Frühere Abrechnungszeiträume anzeigen',
    blArchiveClose: 'Zurück zum laufenden Zeitraum',
    blArchiveSub: 'Abgeschlossene Abrechnungszeiträume',
    blArchiveEmpty: 'Noch kein abgeschlossener Zeitraum. Der laufende kommt am {date} automatisch hierher.',
    blArchiveLoading: 'Lade frühere Zeiträume',
    blArchivePrev: 'Vorherige Seite',
    blArchiveNext: 'Nächste Seite',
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
    chVsPeriod: 'zum Vorjahr',
    chVsPeriodTip: 'Verglichen mit dem gleichen Zeitraum des Vorjahres',
    chVsMonthsTip: 'Nur über {m} verglichen, die Monate mit Daten in beiden Jahren',
    chVsYear: 'zu {y}',
    chPts: 'Pkt.',
    unitKwp: 'kWp',
  },
  fr: {
    editorCardType: 'Type de carte',
    editorVersion: 'Version {version}',
    rmTotalLabel: 'Consommation totale {year}',
    rmRoomsSumLabel: 'Total des pièces {year}',
    rmGridLabel: 'Soutirage réseau',
    rmGridShort: 'Réseau',
    rmPvShort: 'PV',
    rmPvUsedLabel: 'PV autoconsommé',
    rmOtherLabel: 'Autres',
    rmPage: 'Page {n}',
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
    ovWsError: 'Erreur WebSocket : {msg}',
    ovLoadingData: 'Chargement des données',
    peakLabel: 'Pointe',
    editorBaseFeeYearly: 'Abonnement annuel',
    phBaseFeeYearly: 'p. ex. 150',
    phBaseFeeMonthly: 'p. ex. 12,50',
    editorBaseFeeMonthly: 'Abonnement mensuel (alternative)',
    editorCurrency: 'Devise',
    editorEntity: 'Entité',
    editorEntityHint: 'Facultatif. Valeur par défaut pour « {preset} » : {entity}',
    editorEntityRequiredHint: 'Requis. Aucune entité par défaut, choisissez celle de votre installation',
    editorTitle: 'Titre',
    editorTitleHint: 'Facultatif. Par défaut : {title}',
    editorTitleFontSize: 'Taille du titre',
    editorTitleFontSizeHint: 'Par défaut : 14px',
    editorLabelFontSize: 'Taille des libellés',
    editorLabelFontSizeHint: 'Libellés des mois, des axes et des valeurs. Par défaut : automatique',
    editorShowLegend: 'Légende dans le graphique',
    editorShowLegendHint: 'Petits repères d\'année dans le graphique. Désactivé par défaut, la ligne de synthèse au-dessus les affiche déjà',
    editorYMax: 'Maximum de l\'axe',
    editorYMaxHint: 'Valeur haute fixe de l\'axe Y. Laisser vide pour automatique',
    editorYHeadroom: 'Marge haute',
    editorYHeadroomHint: 'Espace supplémentaire au-dessus de la barre la plus haute (mode automatique). Par défaut : 5%',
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
    editorTempModeHint: 'Par défaut : bande min/max mensuelle avec la moyenne en ligne. Le mode quotidien se simplifie en bande sur les cartes étroites',
    tempModeDaily: 'Quotidien',
    tempModeMinMax: 'Bande min/max mensuelle',
    tempModeMean: 'Moyenne mensuelle',
    editorDistanceEntity: 'Entité kilométrage',
    editorDistanceEntityHint: 'Facultatif. Compteur kilométrique ou capteur de trajet, affiche une courbe des km parcourus par mois',
    editorGridEntity: 'Entité réseau (puissance W/kW ou énergie kWh)',
    editorFeedinEntity: 'Entité injection réseau (kWh)',
    editorHeatEntity: 'Entité énergie thermique produite (kWh)',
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
    blDone: 'Période terminée · la suivante court depuis le {date}',
    blArchive: 'Archives',
    blArchiveOpen: 'Afficher les périodes de facturation précédentes',
    blArchiveClose: 'Retour à la période en cours',
    blArchiveSub: 'Périodes de facturation terminées',
    blArchiveEmpty: 'Aucune période terminée pour l\'instant. La période en cours y passera automatiquement le {date}.',
    blArchiveLoading: 'Chargement des périodes précédentes',
    blArchivePrev: 'Page précédente',
    blArchiveNext: 'Page suivante',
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
    chVsPeriod: 'vs. l\'an dernier',
    chVsPeriodTip: 'Comparé à la même période de l\'année précédente',
    chVsMonthsTip: 'Comparé uniquement sur {m}, les mois avec des données les deux années',
    chVsYear: 'vs. {y}',
    chPts: 'pts',
    unitKwp: 'kWc',
  },
  ja: {
    editorCardType: 'カードの種類',
    editorVersion: 'バージョン {version}',
    rmTotalLabel: '{year}年の総使用量',
    rmRoomsSumLabel: '{year}年の部屋合計',
    rmGridLabel: '系統からの購入電力',
    rmGridShort: '系統',
    rmPvShort: '太陽光',
    rmPvUsedLabel: '太陽光の自家消費',
    rmOtherLabel: 'その他',
    rmPage: '{n} ページ',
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
    ovWsError: 'WebSocketエラー：{msg}',
    ovLoadingData: 'データを読み込み中',
    peakLabel: 'ピーク',
    editorBaseFeeYearly: '基本料金（年額）',
    phBaseFeeYearly: '例：150',
    phBaseFeeMonthly: '例：12.50',
    editorBaseFeeMonthly: '基本料金（月額、いずれか一方）',
    editorCurrency: '通貨',
    editorEntity: 'エンティティ',
    editorEntityHint: '任意。「{preset}」の既定値：{entity}',
    editorEntityRequiredHint: '必須。既定のエンティティはありません。ご自身の設備のものを選択してください',
    editorTitle: 'タイトル',
    editorTitleHint: '任意。既定値：{title}',
    editorTitleFontSize: 'タイトルの文字サイズ',
    editorTitleFontSizeHint: '既定値：14px',
    editorLabelFontSize: 'ラベルの文字サイズ',
    editorLabelFontSizeHint: '月・軸・数値のラベル。既定値は自動',
    editorShowLegend: 'グラフ内に凡例',
    editorShowLegendHint: 'グラフ内の小さな年マーカー。既定はオフで、上の集計行にすでに表示されています',
    editorYMax: '軸の最大値',
    editorYMaxHint: 'Y軸の上限を固定します。空欄で自動',
    editorYHeadroom: '上の余白',
    editorYHeadroomHint: '最も高いバーの上に確保する余白（自動モード）。既定値：5%',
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
    editorTempModeHint: '既定：月間の最小／最大の帯と平均の線。「日ごと」は幅の狭いカードでは帯に簡略化されます',
    tempModeDaily: '日ごと',
    tempModeMinMax: '月間の最小／最大の帯',
    tempModeMean: '月間平均',
    editorDistanceEntity: '走行距離エンティティ',
    editorDistanceEntityHint: '任意。オドメーターまたは走行距離センサー。月ごとの走行距離を折れ線で表示します',
    editorGridEntity: '系統エンティティ（電力 W/kW または電力量 kWh）',
    editorFeedinEntity: '系統への売電エンティティ（kWh）',
    editorHeatEntity: '発生熱量エンティティ（kWh）',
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
    blDone: '期間終了・{date}から次の期間',
    blArchive: '履歴',
    blArchiveOpen: '過去の検針期間を表示',
    blArchiveClose: '現在の期間に戻る',
    blArchiveSub: '終了した検針期間',
    blArchiveEmpty: '終了した期間はまだありません。現在の期間は {date} に自動でここへ移ります。',
    blArchiveLoading: '過去の期間を読み込み中',
    blArchivePrev: '前のページ',
    blArchiveNext: '次のページ',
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
    chVsPeriod: '前年比',
    chVsPeriodTip: '前年の同じ期間との比較',
    chVsMonthsTip: '両年ともデータがある {m} だけで比較',
    chVsYear: '{y}年比',
    chPts: 'pt',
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

// Schrift auf einer Akzentflaeche: dunkel auf hellen Farben (Gelb,
// Limette), sonst weiss.
function lutarymOnColor(c) {
  const h = lutarymNormHex(c);
  if (!h) return '#fff';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 0.68 ? '#1c1c1c' : '#fff';
}

// Hex-Farbe aufhellen (k > 0, Richtung Weiss) oder abdunkeln (k < 0).
// Fuer die Seitenflaechen der 3D-Bloecke in der Raum-Karte.
function lutarymShade(c, k) {
  const h = lutarymNormHex(c);
  if (!h) return c;
  const m = v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  const [r, g, b] = [1, 3, 5].map(i => m(parseInt(h.slice(i, i + 2), 16)));
  return `rgb(${r},${g},${b})`;
}

// Raumfarben der Raum-Karte, in Reihenfolge des Verbrauchs vergeben.
const LUT_ROOM_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#a855f7', '#ef4444',
  '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1'];
const LUT_ROOM_OTHER = '#6b6b75';

// Vorjahresvergleich erst ab so vielen vollen Monaten mit Daten in beiden Jahren.
const LUT_DELTA_MIN_MONTHS = 3;

// Laesst nur Formen durch, die in CSS und SVG gefahrlos einsetzbar sind.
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

// Einheitliche Kartengroesse (seit 2.13.0): alle Kartentypen sind gleich
// hoch, 5 Zeilen im Sections-Raster (5 x 56 px + 4 x 8 px Abstand = 312 px),
// auch im Masonry-Dashboard. Zieht man eine Karte im Sections-Dashboard
// groesser oder kleiner, gilt deren Zeilenzahl.
const LUT_CARD_ROWS = 5;
const lutarymRowsToPx = rows => rows * (56 + 8) - 8;

// Abrufabstaende: Balken stuendlich, Uebersicht und Raeume viertel-
// stuendlich, nach einem Fehler eine Minute.
const LUT_BAR_REFRESH = 60 * 60 * 1000;
const LUT_OV_REFRESH  = 15 * 60 * 1000;
const LUT_RETRY       = 60 * 1000;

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
    if (this._rmTimer) { clearInterval(this._rmTimer); this._rmTimer = 0; }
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
    // Zeilenzahl aus dem Sections-Dashboard, fuer alle Kartentypen.
    this._gridRows = lutarymGridRows(config);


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
      if (changed) { this._billingData = null; this._dataKey = null; this._lastFetch = 0; this._blArchive = null; this._blArchiveKey = null; }
      if (changed && this._hass && entity && start) this._fetchBilling();
      if (changed && this._blArchiveOpen && this._hass && entity && start) this._fetchBillingArchive();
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
    // Seit 2.13.3 immer genau ein Vergleichsjahr: das Vorjahr. Die Option
    // years_back gibt es nicht mehr, ein alter Wert im YAML wird ignoriert.
    const newYearsBack = 1;
    // 'minmax' only applies for presets that opt in (supportsRange); otherwise always 'mean'.
    const newStatMode = (preset.supportsRange && config.stat_mode === 'minmax') ? 'minmax' : 'mean';
    // No default here either — this is a second, distinct entity (instantaneous power,
    // not the cumulative energy entity above), only meaningful for supportsPeakPower presets.
    const newPowerEntity = (preset.supportsPeakPower && config.power_entity) ? config.power_entity : '';
    // Same reasoning for the outdoor-temperature line — a separate entity, only
    // meaningful for supportsTemperatureLine presets.
    const newTemperatureEntity = (preset.supportsTemperatureLine && config.temperature_entity) ? config.temperature_entity : '';
    const TEMP_MODES = ['daily', 'minmax', 'mean'];
    const newTempMode = TEMP_MODES.includes(config.temp_mode) ? config.temp_mode : 'minmax';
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
      yearsBack:  newYearsBack, // immer 1: das Vorjahr als Vergleich
      statMode:   newStatMode,  // 'mean' | 'minmax' — only meaningful for presets with supportsRange
      // Installed capacity reference line — only meaningful for presets with supportsCapacityLine.
      // No default: never assume a value for a card shared publicly. Purely a display constant,
      // doesn't affect data fetching.
      kwp: (preset.supportsCapacityLine && lutarymNum(config.kwp) > 0) ? lutarymNum(config.kwp) : null,
      // Whether to show the number above each bar — applies to every card
      // type, purely a rendering choice, default on. Doesn't affect the
      // axis scale or the summary line above the chart.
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

  // Gezeigt wird immer der laufende Zeitraum (seit 2.17.0; vorher blieb der
  // abgeschlossene noch show_done_days Tage stehen). Fruehere Zeitraeume
  // stehen im Archiv, siehe _fetchBillingArchive.
  _billingWindow() {
    const c = this._config;
    const tz = lutarymServerTz(this._hass);
    const now = Date.now();
    const p = lutarymBillingPeriod(tz, c.contractStart, now);
    return { ...p, done: now >= p.e, notStarted: now < p.s };
  }

  // Archiv: die abgeschlossenen Zeitraeume vor dem laufenden, neuester
  // zuerst. Die Grenzen sind Jahrestage des Vertragsbeginns; vor dem
  // Vertragsbeginn geht es mit denselben Jahrestagen weiter zurueck, solange
  // die Statistik einen Stand hat (hoechstens zehn Jahre). Jeder Grenzstand
  // ist Endstand des einen und Startstand des naechsten Zeitraums.
  async _fetchBillingArchive() {
    const c = this._config;
    if (!this._hass || !c?.entity || !c.contractStart) return;
    const tz = lutarymServerTz(this._hass);
    const cur = lutarymBillingPeriod(tz, c.contractStart, Date.now());
    const key = 'bla|' + JSON.stringify([c.entity, c.startKey, c.manualStart, tz, cur.s]);
    const hit = lutarymCacheGet(key);
    if (hit) {
      this._blArchive = hit.v;
      this._blArchiveKey = key;
      this._render();
      if (!hit.stale) return;
    }
    if (this._blArchiveRun === key) return;
    this._blArchiveRun = key;
    const at = k => lutarymAt(tz, c.contractStart.y + k, c.contractStart.mo, c.contractStart.d);
    const reading = async k => (k === 0 && c.manualStart != null)
      ? { v: c.manualStart, manual: true }
      : this._readingAt(c.entity, at(k)).catch(() => null);
    try {
      const periods = [];
      // Der laufende Zeitraum beginnt bei k = cur.k; sein Startstand ist der
      // Endstand des neuesten Archiveintrags.
      let upper = cur.s <= Date.now() ? await reading(cur.k) : null;
      for (let k = cur.k - 1; k >= cur.k - 10; k--) {
        if (!upper) break;
        const lower = await reading(k);
        if (!lower) break;
        periods.push({ s: at(k), e: at(k + 1), start: lower, end: upper });
        upper = lower;
      }
      const data = { periods, nextMove: cur.e };
      lutarymCacheSet(key, data);
      if (this._blArchiveRun !== key) return;
      this._blArchive = data;
      this._blArchiveKey = key;
    } catch (e) {
      if (this._blArchiveKey !== key) this._blArchive = { periods: [], nextMove: cur.e, error: e?.message ?? String(e) };
    } finally {
      if (this._blArchiveRun === key) this._blArchiveRun = null;
      this._render();
    }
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

    const fMonth = Math.round(11 * scale);
    const fAxis  = Math.round(10.5 * scale);
    const fVal   = px < 240 ? 0 : Math.round(8 * scale);

    return { fMonth, fAxis, fVal };
  }

  // Die Summenzeile unter dem Titel ist seit 2.15.1 immer genau eine
  // Zeile (siehe _fitSummary). Vorher wurde die Zeilenzahl aus der
  // Textlaenge geschaetzt; lag die Schaetzung daneben, sass die
  // Monatsskala einer Karte hoeher oder tiefer als bei den anderen.
  _summaryRows() {
    return 1;
  }

  // Passt die Summenzeile in eine Zeile ein: erst die Schrift etwas
  // kleiner, dann ohne Min-Max-Klammer, zuletzt ohne die hintersten
  // Vorjahre (die stehen weiter im Tooltip). So liegt die Diagramm-
  // flaeche bei allen Karten gleicher Groesse an derselben Stelle.
  _fitSummary() {
    const el = this.shadowRoot.querySelector('.ch-sum');
    if (!el || !el.clientWidth) return;
    const over = () => el.scrollWidth > el.clientWidth + 0.5;
    let fs = 13;
    while (over() && fs > 11) { fs -= 0.5; el.style.fontSize = `${fs}px`; }
    if (over()) el.querySelectorAll('.ch-rng').forEach(x => { x.style.display = 'none'; });
    while (over() && fs > 10) { fs -= 0.5; el.style.fontSize = `${fs}px`; }
    const items = [...el.querySelectorAll('.ch-it')];
    for (let i = items.length - 1; i > 0 && over(); i--) items[i].style.display = 'none';
  }

  // Height of title + summary row + chart padding — everything except the
  // actual chart. Needed to know how much of the total available card
  // height remains for the chart itself.
  _nonChartOverhead(px) {
    const titleFontSize = this._config.titleFontSize || 14;
    // Titel, Summenzeile (immer eine Zeile) und Diagrammabstand.
    const headerH = 16 + titleFontSize * 1.3;
    const rows = this._summaryRows();
    const subH = 3 + rows * 17 + (rows - 1) * 4;
    const chartPad = 4 + 10;
    return headerH + subH + chartPad;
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
    const rows = this._gridRows || LUT_CARD_ROWS;
    // So rechnet das Sections-Raster selbst:
    // rows * (Zeilenhoehe + Zeilenabstand) - Zeilenabstand,
    // mit 56px und 8px als Vorgabe von Home Assistant.
    const slot = lutarymRowsToPx(rows);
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
    const archiveOn = !!this._blArchiveOpen && !!cfg.entity && !!cfg.contractStart;
    if (archiveOn) {
      inner = this._billingArchiveHtml(day, num);
    } else if (!cfg.entity) {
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
      if (w.notStarted) {
        foot = t(hass, 'blNotStarted', { date: day(S) });
      }
      // Die Zeile "Aktueller Stand" entfaellt seit 2.13.2: sie liess die
      // Karte bei 312 px Hoehe ueberlaufen.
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
        /* Feste Hoehe wie alle Kartentypen, ohne Rollbalken. */
        :host { display:block; width:100%; box-sizing:border-box; ${this._appearanceCSSVars()} }
        ha-card { width:100%; height:${this._cardHeight()}px; box-sizing:border-box; padding:16px 18px; overflow:hidden; container-type:inline-size; }
        .bl-head { display:flex; align-items:center; justify-content:space-between; gap:8px; min-height:28px; margin-top:-4px; }
        .bl-title { font-size:${cfg.titleFontSize}px; font-weight:600; letter-spacing:.03em; text-transform:uppercase; color:var(--secondary-text-color); min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .bl-arch { flex:none; display:inline-flex; align-items:center; gap:5px; height:28px; padding:0 9px 0 7px; border-radius:14px; cursor:pointer;
                   border:1px solid var(--divider-color, rgba(128,128,128,.4)); background:transparent; color:var(--secondary-text-color); font:inherit; font-size:.72rem; }
        .bl-arch:hover, .bl-arch:focus-visible { color:var(--primary-text-color); border-color:${accent}; outline:none; }
        .bl-arch.on { background:${accent}; border-color:${accent}; color:#fff; }
        .bl-arch svg { width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
        .bl-arlist { display:flex; flex-direction:column; }
        .bl-ar { display:flex; align-items:center; justify-content:space-between; gap:10px; height:50px; box-sizing:border-box; border-bottom:1px solid var(--divider-color, rgba(128,128,128,.2)); }
        .bl-ar:last-child { border-bottom:none; }
        .bl-arl { min-width:0; }
        .bl-ard { font-size:.85rem; color:var(--primary-text-color); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .bl-arr { font-size:.72rem; color:var(--secondary-text-color); margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-variant-numeric:tabular-nums; }
        .bl-arv { font-size:1.05rem; font-weight:600; color:${accent}; white-space:nowrap; font-variant-numeric:tabular-nums; }
        .bl-pager { display:flex; align-items:center; justify-content:center; gap:12px; margin-top:6px; font-size:.72rem; color:var(--secondary-text-color); }
        .bl-pg { width:28px; height:24px; border-radius:12px; border:1px solid var(--divider-color, rgba(128,128,128,.4)); background:transparent; color:var(--primary-text-color); cursor:pointer; font-size:1rem; line-height:1; padding:0; }
        .bl-pg:disabled { opacity:.35; cursor:default; }
        .bl-sub { font-size:.78rem; color:var(--secondary-text-color); margin:0 0 12px; }
        .bl-msg { font-size:.9rem; color:var(--secondary-text-color); padding:14px 0 4px; }
        .bl-tiles { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; }
        .bl-tile { border-radius:10px; padding:11px 12px; display:flex; flex-direction:column; gap:4px; min-width:0;
                   background:${tileBg}; border:1px solid transparent; }
        .bl-tile.open { background:transparent; border:1px dashed var(--divider-color, rgba(128,128,128,.4)); }
        .bl-th { display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:.75rem; color:var(--secondary-text-color); }
        .bl-badge { font-size:.66rem; line-height:1; padding:3px 6px; border-radius:4px; border:1px solid var(--divider-color, rgba(128,128,128,.4)); color:var(--secondary-text-color); white-space:nowrap; }
        .bl-badge.solid { background:${accent}; border-color:${accent}; color:#fff; font-weight:500; }
        .bl-date { font-size:.8rem; color:var(--primary-text-color); opacity:.85; }
        .bl-vl { display:flex; align-items:baseline; gap:4px; min-width:0; }
        .bl-val { font-size:clamp(1.05rem, 5.2cqw, 1.45rem); font-weight:600; line-height:1.1; color:var(--primary-text-color); font-variant-numeric:tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .bl-val.dim { color:var(--secondary-text-color); }
        .bl-val.pend { font-size:1.1rem; font-weight:500; }
        .bl-unit { font-size:.75rem; font-weight:400; color:var(--secondary-text-color); margin-left:4px; }
        .bl-div { height:1px; background:var(--divider-color, rgba(128,128,128,.2)); margin:12px 0; }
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
        <div class="bl-head">
          <div class="bl-title">${titleText}</div>
          ${cfg.entity && cfg.contractStart ? `<button class="bl-arch${archiveOn ? ' on' : ''}" type="button"
              title="${lutarymEsc(t(hass, archiveOn ? 'blArchiveClose' : 'blArchiveOpen'))}"
              aria-label="${lutarymEsc(t(hass, archiveOn ? 'blArchiveClose' : 'blArchiveOpen'))}" aria-pressed="${archiveOn}">
            ${archiveOn
              ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
              : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9"/><path d="M10 13h4"/></svg>'}
            <span>${t(hass, 'blArchive')}</span>
          </button>` : ''}
        </div>
        ${inner}
      </ha-card>`;
    this._attachBillingHandlers();
  }

  // Archivansicht im Kartenrahmen: feste Hoehe wie alle Karten, deshalb
  // seitenweise statt mit Rollbalken (wie die Raumliste).
  _billingArchiveHtml(day, num) {
    const hass = this._hass;
    const A = this._blArchive;
    const head = `<div class="bl-sub">${t(hass, 'blArchiveSub')}</div>`;
    if (!A) return head + `<div class="bl-msg">${t(hass, 'blArchiveLoading')}</div>`;
    const list = A.periods || [];
    if (!list.length) {
      return head + `<div class="bl-msg">${t(hass, 'blArchiveEmpty', { date: day(A.nextMove) })}</div>`;
    }
    const per = this._blArchivePer();
    const pages = Math.max(1, Math.ceil(list.length / per));
    const page = Math.min(pages - 1, Math.max(0, this._blArchivePage || 0));
    this._blArchivePage = page;
    const rows = list.slice(page * per, page * per + per).map(pd => {
      const kwh = pd.end.v - pd.start.v;
      const approx = pd.start.approx || pd.end.approx;
      return `<div class="bl-ar">
          <div class="bl-arl">
            <div class="bl-ard">${day(pd.s)} – ${day(pd.e - 1)}</div>
            <div class="bl-arr">${approx ? '≈ ' : ''}${num(pd.start.v)} → ${num(pd.end.v)} kWh${pd.start.manual ? ` · ${t(hass, 'blManual')}` : ''}</div>
          </div>
          <div class="bl-arv">${approx ? '≈ ' : ''}${num(kwh)}<span class="bl-unit">kWh</span></div>
        </div>`;
    }).join('');
    const pager = pages > 1 ? `<div class="bl-pager">
        <button type="button" class="bl-pg" data-pg="-1" ${page === 0 ? 'disabled' : ''} aria-label="${lutarymEsc(t(hass, 'blArchivePrev'))}">‹</button>
        <span>${page + 1}/${pages}</span>
        <button type="button" class="bl-pg" data-pg="1" ${page >= pages - 1 ? 'disabled' : ''} aria-label="${lutarymEsc(t(hass, 'blArchiveNext'))}">›</button>
      </div>` : '';
    return head + `<div class="bl-arlist">${rows}</div>${pager}`;
  }

  // Wie viele Zeitraeume passen auf eine Seite: Kartenhoehe minus Kopf,
  // Untertitel und Blaetterleiste, je Zeile 50 px.
  _blArchivePer() {
    return Math.max(1, Math.floor((this._cardHeight() - 32 - 30 - 22 - 30) / 50));
  }

  _attachBillingHandlers() {
    const root = this.shadowRoot;
    root.querySelector('.bl-arch')?.addEventListener('click', ev => {
      ev.stopPropagation();
      this._blArchiveOpen = !this._blArchiveOpen;
      this._blArchivePage = 0;
      if (this._blArchiveOpen) this._fetchBillingArchive();
      this._render();
    });
    root.querySelectorAll('.bl-pg').forEach(b => b.addEventListener('click', ev => {
      ev.stopPropagation();
      this._blArchivePage = (this._blArchivePage || 0) + Number(b.dataset.pg);
      this._render();
    }));
  }

  // Raum-Karte (seit 2.14.0): isometrisches "3D-Haus". Jeder Raum ist ein
  // Block auf einem Grundriss, seine Hoehe entspricht dem Jahresverbrauch.
  // Die Bloecke stehen nach Verbrauch sortiert von hinten nach vorn, damit
  // kein grosser Block einen kleinen verdeckt. Rechts steht die Rangliste
  // mit kWh; Anteil und Live-Leistung zeigt der Tooltip.
  _renderRooms() {
    this._roomsLastRender = Date.now();
    const hass = this._hass;
    const cfg  = this._config;
    const data = this._roomsData;
    const year = lutarymWall(Date.now(), lutarymServerTz(hass)).y;
    const accent = lutarymSafeColor(cfg.color, '#03a9f4');
    const titleText = lutarymEsc(cfg.title ?? presetInfo(hass, cfg.card_type).title);
    const fmt = (v, a, b) => lutarymFmt(hass, v, a, b ?? a);
    const px = this._width || 400;
    const legW = px < 330 ? 118 : 150;

    let sumHtml = '';
    let items = null;         // [{ name, kwh, pct, watt, color, other }]
    let message = '';

    const roomsCfg = this._effectiveRooms();
    if (!cfg.total_entity && !roomsCfg.length) {
      message = t(hass, 'notConfigured');
    } else if (data && data.error) {
      message = lutarymEsc(data.error);
    } else if (data) {
      const hasTotal = !!data.hasTotal && data.total !== null;
      const roomSum  = (data.rooms || []).reduce((a, r) => a + (r.kwh ?? 0), 0);
      const base = hasTotal ? data.total : (roomSum > 0 ? roomSum : null);
      const heroVal = hasTotal ? data.total : roomSum;
      const heroLabel = hasTotal ? String(year) : t(hass, 'rmRoomsSumLabel', { year });
      const dot = c => `<span class="dot" style="background:${c}"></span>`;
      sumHtml = `<span>${dot(accent)}${heroLabel}: <strong>${fmt(heroVal, 0, 0)} kWh</strong></span>`;
      if (hasTotal && data.grid !== null && data.pvSelf !== null) {
        // Kurze Bezeichnungen, damit die Zeile auf einer normalen Karte
        // einzeilig bleibt; die langen stehen im Tooltip.
        sumHtml += `<span title="${t(hass, 'rmGridLabel')}">${dot('var(--error-color, #ef4444)')}${t(hass, 'rmGridShort')} ${fmt(data.grid, 0, 0)}</span>`
          + `<span title="${t(hass, 'rmPvUsedLabel')}">${dot('var(--success-color, #22c55e)')}${t(hass, 'rmPvShort')} ${fmt(data.pvSelf, 0, 0)}</span>`;
      }
      const hasRooms = !!(data.rooms && data.rooms.length);
      const other = (hasTotal && hasRooms) ? Math.max(0, data.total - roomSum) : null;
      items = (data.rooms || []).slice()
        .sort((a, b) => (b.kwh ?? -1) - (a.kwh ?? -1))
        .map((room, i) => {
          let watt = null;
          for (const pe of room.power_entities || []) {
            const w = parseFloat(hass?.states?.[pe]?.state);
            if (Number.isFinite(w)) watt = (watt ?? 0) + w;
          }
          return {
            name: room.name, kwh: room.kwh, watt,
            pct: (room.kwh !== null && base > 0) ? room.kwh / base * 100 : null,
            color: LUT_ROOM_COLORS[i % LUT_ROOM_COLORS.length],
          };
        });
      if (other !== null) {
        items.push({ name: t(hass, 'rmOtherLabel'), kwh: other, watt: null,
          pct: data.total > 0 ? other / data.total * 100 : null, color: LUT_ROOM_OTHER, other: true });
      }
    } else {
      // Noch keine Daten: nur die Namen, ohne Bloecke.
      sumHtml = `<span>…</span>`;
      items = roomsCfg.map((r, i) => ({ name: r.name, kwh: null, pct: null, watt: null,
        color: LUT_ROOM_COLORS[i % LUT_ROOM_COLORS.length] }));
    }

    // Animation nur, wenn sich die Werte geaendert haben. set hass
    // zeichnet bei jeder Aenderung der Leistungssensoren neu; die Bloecke
    // sollen dann nicht jedes Mal erneut aus dem Boden wachsen.
    const animSig = items ? items.map(x => `${x.name}:${x.kwh === null ? '' : Math.round(x.kwh)}`).join('|') : '';
    const animate = !!animSig && animSig !== this._rmAnimSig && items.some(x => x.kwh !== null);
    if (animate) this._rmAnimSig = animSig;

    const tipOf = x => {
      let s = `${x.name}`;
      if (x.kwh !== null && x.kwh !== undefined) s += ` · ${fmt(x.kwh, 0, 1)} kWh`;
      if (x.pct !== null && x.pct !== undefined) s += ` · ${fmt(x.pct, 1)} %`;
      if (x.watt !== null && x.watt !== undefined) s += ` · ${fmt(x.watt, 0, 1)} W`;
      return lutarymEsc(s);
    };
    const showWatt = items && items.length <= 6 && items.some(x => x.watt !== null);
    let bodyHtml;
    if (message) {
      bodyHtml = `<div class="rm-empty">${message}</div>`;
    } else {
      const svgW = Math.max(120, px - 36 - legW - 10);
      const svgH = Math.max(120, this._cardHeight() - 32 - 58);
      // Seitenweise Liste (seit 2.15.0): Die Zeilen behalten ihre volle
      // Groesse. Passen nicht alle Raeume in die Hoehe, zeigt die Liste
      // so viele wie hineinpassen und blaettert alle 5 Sekunden weiter;
      // Punkte unten zeigen die Seite und lassen sich antippen.
      const rowH = 19, dotsH = 16;
      const legH = Math.max(rowH, svgH);
      const maxPer = items.length <= Math.floor(legH / rowH) ? Math.max(1, items.length)
        : Math.max(1, Math.floor((legH - dotsH) / rowH));
      // Gleichmaessig verteilen, damit die letzte Seite nicht fast leer ist.
      const pages = Math.max(1, Math.ceil(items.length / maxPer));
      const per = Math.max(1, Math.ceil(items.length / pages));
      this._rmPer = per;
      this._rmPages = pages;
      if (!(this._rmPage < pages)) this._rmPage = 0;
      const rowHtml = (x, i) => `<div class="rm-lr${x.other ? ' rm-o' : ''}" data-i="${i}" data-tip="${tipOf(x)}">
          <i style="background:${x.color};box-shadow:0 0 6px ${x.color}"></i><span class="rm-n">${lutarymEsc(x.name)}</span>`
        + (showWatt ? `<span class="rm-w">${x.watt !== null ? fmt(x.watt, 0, 1) + ' W' : ''}</span>` : '')
        + `<b>${x.kwh !== null && x.kwh !== undefined ? fmt(x.kwh, 0, 0) : (data ? '–' : '…')}</b></div>`;
      let legend = '';
      for (let p = 0; p < pages; p++) {
        legend += `<div class="rm-pg" data-p="${p}"${p === this._rmPage ? '' : ' hidden'}>`
          + items.slice(p * per, (p + 1) * per).map((x, k) => rowHtml(x, p * per + k)).join('') + `</div>`;
      }
      const dots = pages > 1
        ? `<div class="rm-dots">${Array.from({ length: pages }, (_, p) =>
            `<button data-go="${p}" class="${p === this._rmPage ? 'on' : ''}" aria-label="${t(hass, 'rmPage', { n: p + 1 })}"></button>`).join('')}`
          + `<span class="rm-pc">${this._rmPage + 1}/${pages}</span></div>`
        : '';
      bodyHtml = `<div class="rm-iso">${this._rmIsoSvg(items, svgW, svgH, animate, tipOf)}</div>
        <div class="rm-leg" style="width:${legW}px"><div class="rm-pages">${legend}</div>${dots}</div>`;
    }

    this.shadowRoot.innerHTML = `
      <style>
        :host { display:block; width:100%; box-sizing:border-box; ${this._appearanceCSSVars()} }
        ha-card { position:relative; width:100%; height:${this._cardHeight()}px; box-sizing:border-box; padding:16px 18px; display:flex; flex-direction:column; overflow:hidden; }
        .rm-title { flex:0 0 auto; font-size:${cfg.titleFontSize}px; font-weight:600; letter-spacing:.03em; text-transform:uppercase; color:var(--secondary-text-color); }
        .rm-sum { flex:0 0 auto; display:flex; flex-wrap:wrap; gap:2px 14px; margin:4px 0 6px; font-size:13px; color:var(--secondary-text-color); font-variant-numeric:tabular-nums; }
        .rm-sum strong { color:var(--primary-text-color); font-weight:600; }
        .dot { display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:5px; }
        .rm-body { flex:1 1 auto; min-height:0; display:flex; gap:10px; }
        .rm-iso { flex:1 1 auto; min-width:0; min-height:0; display:flex; color:var(--primary-text-color); }
        .rm-iso svg { width:100%; height:100%; overflow:visible; }
        .rm-leg { flex:0 0 auto; display:flex; flex-direction:column; min-width:0; }
        .rm-pages { flex:1 1 auto; min-height:0; display:flex; flex-direction:column; justify-content:center; }
        .rm-pg[hidden] { display:none; }
        .rm-pg.rm-in { animation:rm-fade .35s ease both; }
        @keyframes rm-fade { from { opacity:0; transform:translateY(4px); } to { opacity:1; transform:none; } }
        .rm-dots { flex:0 0 16px; display:flex; align-items:center; justify-content:flex-end; gap:0; }
        .rm-dots button { width:16px; height:16px; padding:0; border:0; background:none; cursor:pointer; display:flex; align-items:center; justify-content:center; }
        .rm-dots button::after { content:""; width:6px; height:6px; border-radius:50%; background:var(--divider-color, rgba(128,128,128,.45)); transition:background .2s; }
        .rm-dots button.on::after { background:${accent}; box-shadow:0 0 5px ${accent}; }
        .rm-pc { font-size:10px; color:var(--secondary-text-color); margin-left:4px; font-variant-numeric:tabular-nums; }
        .rm-lr { display:flex; align-items:center; gap:6px; font-size:12px; height:19px; line-height:19px; white-space:nowrap; color:var(--primary-text-color); min-width:0; cursor:default; }
        .rm-lr i { flex:0 0 auto; width:8px; height:8px; border-radius:50%; }
        .rm-n { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; }
        .rm-w { color:var(--secondary-text-color); font-size:11px; font-variant-numeric:tabular-nums; }
        .rm-lr b { font-weight:600; font-variant-numeric:tabular-nums; }
        .rm-o .rm-n { font-style:italic; color:var(--secondary-text-color); }
        .rm-empty { color:var(--secondary-text-color); font-size:.9rem; padding:8px 0; }
        [data-i] { transition:opacity .2s; }
        .rm-dim [data-i]:not(.on) { opacity:.25; }
        .rm-tip { position:absolute; z-index:3; pointer-events:none; opacity:0; transition:opacity .15s; white-space:nowrap; font-size:12px; padding:5px 9px; border-radius:8px; color:var(--primary-text-color); background:var(--card-background-color, var(--ha-card-background, #1c1c1e)); border:1px solid var(--divider-color, rgba(128,128,128,.3)); box-shadow:0 4px 14px rgba(0,0,0,.3); }
        @keyframes rm-rise { from { transform:scaleY(0); } to { transform:scaleY(1); } }
        .rm-anim .rm-blk { transform-box:fill-box; transform-origin:50% 100%; animation:rm-rise .8s cubic-bezier(.2,.8,.2,1) both; }
        @media (prefers-reduced-motion: reduce) { .rm-anim .rm-blk, .rm-pg.rm-in { animation:none; } }
      </style>
      <ha-card>
        <div class="rm-title">${titleText}</div>
        <div class="rm-sum">${sumHtml}</div>
        <div class="rm-body">${bodyHtml}</div>
        <div class="rm-tip"></div>
      </ha-card>`;
    this._rmBindHover();
    this._rmPaging();
  }

  // Blaettern der Raumliste: alle 5 Sekunden eine Seite weiter, solange
  // die Maus nicht ueber der Karte ist. Der Zeitgeber ueberlebt das
  // Neuzeichnen (jede Leistungsaenderung zeichnet die Karte neu), damit
  // die Seite nicht bei jedem Update zurueckspringt.
  _rmPaging() {
    if (!(this._rmPages > 1)) {
      if (this._rmTimer) { clearInterval(this._rmTimer); this._rmTimer = 0; }
      return;
    }
    if (!this._rmTimer) {
      this._rmTimer = setInterval(() => {
        if (this._rmHold || !this.isConnected || !(this._rmPages > 1)) return;
        this._rmShowPage((this._rmPage + 1) % this._rmPages);
      }, 5000);
    }
    const card = this.shadowRoot.querySelector('ha-card');
    card?.querySelector('.rm-dots')?.addEventListener('click', e => {
      const b = e.target.closest?.('[data-go]');
      if (b) this._rmShowPage(+b.dataset.go);
    });
  }

  _rmShowPage(p) {
    if (p === this._rmPage) return;
    this._rmPage = p;
    const root = this.shadowRoot;
    root.querySelectorAll('.rm-pg').forEach(g => { g.hidden = +g.dataset.p !== p; g.classList.toggle('rm-in', !g.hidden); });
    root.querySelectorAll('.rm-dots [data-go]').forEach(b => b.classList.toggle('on', +b.dataset.go === p));
    const pc = root.querySelector('.rm-pc');
    if (pc) pc.textContent = `${p + 1}/${this._rmPages}`;
  }

  // Hervorheben beim Ueberfahren: Block und Legendenzeile eines Raums
  // bleiben hell, alles andere wird gedimmt; der Tooltip folgt der Maus.
  _rmBindHover() {
    const card = this.shadowRoot.querySelector('ha-card');
    const tip = this.shadowRoot.querySelector('.rm-tip');
    if (!card || !tip) return;
    const off = () => { card.classList.remove('rm-dim'); tip.style.opacity = '0'; };
    card.addEventListener('mouseenter', () => { this._rmHold = true; });
    card.addEventListener('mouseover', e => {
      const el = e.target.closest?.('[data-i]');
      if (!el) { off(); return; }
      const i = el.dataset.i;
      // Block eines Raums auf einer anderen Listenseite: dorthin blaettern.
      if (this._rmPages > 1 && this._rmPer) this._rmShowPage(Math.floor(+i / this._rmPer));
      card.classList.add('rm-dim');
      card.querySelectorAll('[data-i]').forEach(q => q.classList.toggle('on', q.dataset.i === i));
      const src = card.querySelector(`.rm-lr[data-i="${i}"]`);
      tip.textContent = src ? src.dataset.tip : '';
      tip.style.opacity = '1';
    });
    card.addEventListener('mousemove', e => {
      const b = card.getBoundingClientRect();
      let x = e.clientX - b.left + 12;
      x = Math.max(6, Math.min(x, b.width - tip.offsetWidth - 6));
      tip.style.left = x + 'px';
      tip.style.top = Math.max(4, e.clientY - b.top - 34) + 'px';
    });
    card.addEventListener('mouseleave', () => { off(); this._rmHold = false; });
  }

  // Zeichnet den isometrischen Grundriss. "Sonstige" bekommt keinen Block,
  // es ist kein Raum, und als groesster Posten wuerde er alles andere
  // verdecken; er steht nur in der Legende.
  _rmIsoSvg(items, W, H, animate, tipOf) {
    const blocks = items.map((x, idx) => ({ ...x, idx })).filter(x => !x.other && x.kwh !== null && x.kwh !== undefined);
    const m = Math.max(1, blocks.length);
    const cols = m <= 1 ? 1 : m <= 4 ? 2 : m <= 9 ? 3 : 4;
    const rows = Math.max(1, Math.ceil(m / cols));
    const hf = 2.6;                         // hoechster Block in Kachelgroessen
    const span = cols + rows;
    const s = Math.min(46, (W - 8) / (span * 0.866), (H - 8) / (span * 0.5 + hf));
    const cx = 0.866 * s, cy = 0.5 * s;
    const max = Math.max(...blocks.map(b => b.kwh), 0);
    const cells = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) cells.push([i, j]);
    cells.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]) || a[0] - b[0]);
    blocks.forEach((b, k) => {
      b.i = cells[k][0]; b.j = cells[k][1];
      b.h = s * (0.18 + (hf - 0.18) * (max > 0 ? Math.max(0, b.kwh) / max : 0));
    });
    const P = (i, j, h) => [(i - j) * cx, (i + j) * cy - h];
    let minX = Infinity, maxX = -Infinity, maxY = -Infinity, minY = Infinity;
    const pad = 0.25;
    [[-pad, -pad], [cols + pad, -pad], [-pad, rows + pad], [cols + pad, rows + pad]].forEach(([a, c]) => {
      const [x, y] = P(a, c, 0);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); minY = Math.min(minY, y);
    });
    blocks.forEach(b => { const [, y] = P(b.i, b.j, b.h); minY = Math.min(minY, y); });
    const ox = W / 2 - (minX + maxX) / 2;
    const oy = (H - (maxY + minY)) / 2;
    const Q = (i, j, h) => { const [x, y] = P(i, j, h); return `${(x + ox).toFixed(1)},${(y + oy).toFixed(1)}`; };
    const id = 'rm' + Math.random().toString(36).slice(2, 7);
    let defs = `<filter id="${id}g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>`;
    let out = `<polygon points="${Q(-pad, -pad, 0)} ${Q(cols + pad, -pad, 0)} ${Q(cols + pad, rows + pad, 0)} ${Q(-pad, rows + pad, 0)}" fill="currentColor" fill-opacity=".035" stroke="currentColor" stroke-opacity=".14"/>`;
    for (let i = 0; i <= cols; i++) out += `<polyline points="${Q(i, 0, 0)} ${Q(i, rows, 0)}" fill="none" stroke="currentColor" stroke-opacity=".08"/>`;
    for (let j = 0; j <= rows; j++) out += `<polyline points="${Q(0, j, 0)} ${Q(cols, j, 0)}" fill="none" stroke="currentColor" stroke-opacity=".08"/>`;
    blocks.slice().sort((a, b) => (a.i + a.j) - (b.i + b.j) || a.i - b.i).forEach((b, n) => {
      const a0 = b.i + 0.12, a1 = b.i + 0.88, c0 = b.j + 0.12, c1 = b.j + 0.88, h = b.h;
      defs += `<linearGradient id="${id}L${b.idx}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b.color}"/><stop offset="1" stop-color="${lutarymShade(b.color, -0.55)}"/></linearGradient>`
        + `<linearGradient id="${id}R${b.idx}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lutarymShade(b.color, -0.3)}"/><stop offset="1" stop-color="${lutarymShade(b.color, -0.75)}"/></linearGradient>`;
      out += `<g data-i="${b.idx}"><title>${tipOf(b)}</title>`
        + `<polygon points="${Q(a0, c1, 0)} ${Q(a1, c1, 0)} ${Q(a1, c0, 0)}" fill="${b.color}" opacity=".35" filter="url(#${id}g)"/>`
        + `<g class="rm-blk" style="animation-delay:${(n * 0.07).toFixed(2)}s">`
        + `<polygon points="${Q(a0, c1, 0)} ${Q(a1, c1, 0)} ${Q(a1, c1, h)} ${Q(a0, c1, h)}" fill="url(#${id}L${b.idx})"/>`
        + `<polygon points="${Q(a1, c1, 0)} ${Q(a1, c0, 0)} ${Q(a1, c0, h)} ${Q(a1, c1, h)}" fill="url(#${id}R${b.idx})"/>`
        + `<polygon points="${Q(a0, c0, h)} ${Q(a1, c0, h)} ${Q(a1, c1, h)} ${Q(a0, c1, h)}" fill="${lutarymShade(b.color, 0.3)}" stroke="${lutarymShade(b.color, 0.6)}" stroke-width=".8"/>`
        + `</g></g>`;
    });
    return `<svg class="${animate ? 'rm-anim' : ''}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax meet" role="img"><defs>${defs}</defs>${out}</svg>`;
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
    // Seit 2.16.4 reicht die Zeichenflaeche bis an den Kartenrand (der
    // Diagrammbereich hat keinen seitlichen Innenabstand mehr). Links steht
    // die Skala dicht am Rand, rechts halten ALLE Diagrammkarten denselben
    // schmalen Rand fuer eine zweite Skala (°C, kWp, kW, km) frei, die
    // rechts neben dem Dezember steht. So ist die Monatsskala auf jeder
    // Karte gleicher Breite identisch und das Diagramm nutzt fast die
    // ganze Breite.
    const cw = fAxis * 0.58;   // Breite einer Ziffer
    const pad = { ...lp.pad, left: Math.round(8 + 4.2 * cw), right: Math.round(8 + 3 * cw) };

    const W     = px;
    const plotW = W - pad.left - pad.right;
    const rX = (pad.left + plotW + 4).toFixed(1);
    const plotH = H - pad.top - pad.bottom;
    // Monate von Rand zu Rand statt mittig in zwoelf Spalten (2.16.3): Januar
    // und Dezember sitzen nur so weit innen, dass ihre Beschriftung passt.
    // So rueckt die Kurve naeher an die linke Skala und an die rechte.
    const mInset = Math.max(8, Math.round(fMonth * 0.85));
    const slotW = (plotW - 2 * mInset) / 11;
    const mX = m => pad.left + mInset + m * slotW;

    const years  = this._seriesYears;
    const series = this._seriesData;
    const N      = Math.max(years.length, 1);
    const lastIndex = N - 1; // index of the current year (last series)

    const colorText = this._config.colorText || 'var(--primary-text-color)';

    // Max value priority:
    //   1. y_max (hard user override) — exact axis top, no rounding, every preset.
    //   2. fixed presets (autarkie/akku 0-100%) — stay 0-100 UNLESS the user
    //      explicitly sets a headroom, which switches them to data-zoom too.
    //   3. dynamic across all series with configurable headroom (default 5 %
    //      since 2.13.4; the top is the next tick step above the peak, not
    //      the next "nice" number, so 1.700 no longer gets an axis up to 2.500).
    const explicitHeadroom = this._config.yHeadroom != null;
    const headroomFactor = 1 + (this._config.yHeadroom ?? 5) / 100;
    const peakOf = () => {
      if (rangeMode) {
        const allMax = series.flat().filter(v => v !== null).map(v => v.max).filter(v => v != null && v >= 0);
        return allMax.length ? Math.max(...allMax) : 0;
      }
      const allVals = series.flat().filter(v => v != null && v >= 0);
      return allVals.length ? Math.max(...allVals) : 0;
    };
    const TICKS_TARGET = px < 280 ? 3 : 4;

    // Daten der rechten Achse vorab, damit die Zahl der Teilstriche fuer
    // beide Achsen gemeinsam gewaehlt werden kann. kWp/Spitzenleistung/km
    // sind 0-basiert (die kWp-Linie und gemessene Monatsspitzen passen
    // hinein), die Aussentemperatur braucht ein echtes Minimum.
    // Monthly {mean,min,max} regardless of how the data was fetched — if
    // temp_mode is 'daily' but we're rendering a degraded monthly view,
    // derive it from the daily array instead of a second network request.
    const monthlyTempFor = yearIdx => {
      if (this._config.tempMode === 'daily') {
        return yearIdx === lastIndex ? EnergyChartsByLutarym.monthlyFromDaily(this._temperatureDaily) : [];
      }
      return this._temperatureMonthly[yearIdx] || [];
    };
    let rData = null;
    if (hasTemperature) {
      let tVals;
      if (tempMode === 'daily') {
        tVals = (this._temperatureDaily || []).map(p => p.value).filter(v => v != null);
      } else {
        const monthly = monthlyTempFor(lastIndex);
        tVals = monthly.flatMap(m => m ? [m.mean, m.min, m.max] : []).filter(v => v != null);
      }
      rData = { lo: tVals.length ? Math.min(...tVals) : -10, hi: tVals.length ? Math.max(...tVals) : 20 };
      if (tVals.length) rData.peak = rData.hi;
    } else if (showRightAxis) {
      const peakVals = hasPeakPower
        ? (this._peakPowerData || []).flat().filter(v => v != null && v >= 0)
        : [];
      const distanceVals = hasDistance
        ? (this._distanceData || []).flat().filter(v => v != null && v >= 0)
        : [];
      const candidates = kwp != null ? [...peakVals, kwp] : [...peakVals, ...distanceVals];
      const top = candidates.length ? Math.max(...candidates) : (kwp || 1);
      // 10 % Luft: die kWp-Linie und ihr Label sollen nicht am oberen Rand kleben.
      // Die kWp-Linie traegt ihr eigenes Label, daher dort kein Hoechstwert.
      rData = { lo: 0, hi: top * 1.1, zero: true, peak: (kwp == null && candidates.length && top > 0) ? top : null };
    }
    // Teilstriche fuer einen Bereich lo..hi: runder Schritt mit moeglichst
    // 4 (3 bis 5) beschrifteten Werten innerhalb des Bereichs.
    const ticksFor = (lo, hi) => {
      let pick = null;
      for (const k of [4, 5, 3, 6]) {
        const st = lutarymNiceStep((hi - lo) / k || 1);
        const n = Math.floor(hi / st + 1e-9) - Math.ceil(lo / st - 1e-9) + 1;
        if (n >= 4 && n <= 6) { pick = st; break; }
        if (!pick && n >= 3) pick = st;
      }
      return pick || lutarymNiceStep((hi - lo) / 4 || 1);
    };

    // Seit 2.14.3: die linke Achse endet genau bei Hoechstwert plus
    // Kopffreiheit (Standard 5 %), nicht beim naechsten runden Teilstrich.
    // Die Kurve fuellt so die Hoehe; die Teilstriche liegen bei runden
    // Werten darunter. Vorher endete z. B. die Waermepumpe mit 980 kWh bei
    // 1.200 oder 1.250. Die rechte Achse (°C, kWp, kW, km) hat ihren eigenen
    // engen Bereich mit eigener Beschriftung, ohne eigene Gitterlinien.
    let maxVal, yStep, peakTop = null;
    if (this._config.yMax != null && this._config.yMax > 0) {
      maxVal = this._config.yMax;
      yStep = maxVal / (TICKS_TARGET + 1);
    } else if (this._preset.fixedMax != null && !explicitHeadroom) {
      maxVal = this._preset.fixedMax;
      yStep = lutarymNiceStep(maxVal / 5);
    } else {
      peakTop = peakOf();
      maxVal = peakTop * headroomFactor || 1;
      yStep = ticksFor(0, maxVal);
      if (!(peakTop > 0)) peakTop = null;
    }
    const TICKS = Math.max(1, Math.floor(maxVal / yStep + 1e-9));
    // Nachkommastellen der Achsenbeschriftung aus der Schrittweite, damit
    // 0,25er-Schritte nicht als "0,3" erscheinen.
    let tickDec = 0;
    while (tickDec < 3 && Math.abs(yStep * 10 ** tickDec - Math.round(yStep * 10 ** tickDec)) > 1e-6) tickDec++;

    let rightMin = 0, rightMax = null, rStep = 1;
    if (rData) {
      if (rData.zero) {
        rightMin = 0;
        rightMax = rData.hi || 1;
      } else {
        // Temperatur: das Band fuellt die Hoehe, mit etwas Luft oben/unten.
        const span = Math.max(rData.hi - rData.lo, 1);
        rightMin = rData.lo - span * 0.04;
        rightMax = rData.hi + span * 0.06;
      }
      rStep = ticksFor(rightMin, rightMax);
    }
    // Maps a right-axis value (kW/kWp, km, or °C) to its y coordinate.
    const yForRight = v => pad.top + plotH - ((v - rightMin) / (rightMax - rightMin)) * plotH;

    let grid = '', yLabels = '', yLabelsRight = '';
    // Seit 2.15.2 steht oben auf der Skala der Hoechstwert der Daten
    // (Stephans Wunsch): eine Gitterlinie mit Beschriftung genau auf der
    // Spitze. Vorher endete die Achse 5 % darueber ohne Zahl, und je nach
    // Spitze stand oben ein runder Wert oder eine leere Luecke. Runde
    // Teilstriche, die der Spitze zu nahe kommen, entfallen.
    const peakDec = v => this._preset.decimals ?? (v < 10 ? 1 : 0);
    const yPeak = peakTop != null ? pad.top + plotH - (peakTop / maxVal) * plotH : null;
    const nearPeak = y => yPeak != null && (y < yPeak || Math.abs(y - yPeak) < fAxis * 1.8);
    for (let i = 0; i <= TICKS; i++) {
      const v = Math.min(yStep * i, maxVal);
      const y = pad.top + plotH - (v / maxVal) * plotH;
      if (i > 0 && nearPeak(y)) continue;
      if (i > 0) grid += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" stroke="var(--divider-color)" stroke-width="0.6" opacity="0.7"/>`;
      yLabels += `<text x="${pad.left - 4}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="${fAxis}" fill="var(--secondary-text-color)" opacity="0.8">${lutarymFmt(this._hass, v, tickDec, tickDec)}</text>`;
    }
    if (yPeak != null) {
      grid += `<line x1="${pad.left}" y1="${yPeak.toFixed(1)}" x2="${pad.left + plotW}" y2="${yPeak.toFixed(1)}" stroke="var(--divider-color)" stroke-width="0.6" opacity="0.7"/>`;
      yLabels += `<text x="${pad.left - 4}" y="${(yPeak + 4).toFixed(1)}" text-anchor="end" font-size="${fAxis}" fill="var(--secondary-text-color)" opacity="0.8">${lutarymFmt(this._hass, peakTop, peakDec(peakTop), peakDec(peakTop))}</text>`;
    }
    if (showRightAxis) {
      let rDec = 0;
      while (rDec < 3 && Math.abs(rStep * 10 ** rDec - Math.round(rStep * 10 ** rDec)) > 1e-6) rDec++;
      for (let v = Math.ceil(rightMin / rStep - 1e-9) * rStep; v <= rightMax + 1e-9; v += rStep) {
        const y = yForRight(v);
        // Nicht direkt an den Rand, dort wuerde die Zahl abgeschnitten.
        if (y < pad.top + fAxis * 0.4 || y > pad.top + plotH + 1) continue;
        // Kein Teilstrich-Label, wo das kWp-Label steht (es ueberlappte).
        if (kwp != null && Math.abs(y - (yForRight(Math.min(kwp, rightMax)) - 4)) < fAxis + 2) continue;
        if (rData.peak != null && (y < yForRight(rData.peak) || Math.abs(y - yForRight(rData.peak)) < fAxis * 1.8)) continue;
        yLabelsRight += `<text x="${rX}" y="${(y + 4).toFixed(1)}" text-anchor="start" font-size="${fAxis}" fill="var(--secondary-text-color)">${lutarymFmt(this._hass, Math.abs(v) < 1e-9 ? 0 : v, rDec, rDec)}</text>`;
      }
      // Hoechstwert auch rechts (Temperatur, Spitzenleistung, Strecke).
      if (rData.peak != null) {
        const pd = Math.max(rDec, Math.abs(rData.peak) < 10 ? 1 : 0);
        yLabelsRight += `<text x="${rX}" y="${(yForRight(rData.peak) + 4).toFixed(1)}" text-anchor="start" font-size="${fAxis}" fill="var(--secondary-text-color)">${lutarymFmt(this._hass, rData.peak, pd, pd)}</text>`;
      }
    }

    // Verlauf statt Balken (seit 2.12.0): das laufende Jahr als weiche
    // Flaeche mit Linie, Vorjahre als gestrichelte Linien in ihren Farben.
    // Der laufende Monat bekommt einen Punkt mit Wert-Label. Hinweise
    // haengen an je einer unsichtbaren Monatsspalte mit allen Jahren.
    let bars = '', xLabels = '', valLabels = '', hits = '';
    const xOf = mX;
    const yOf = v => pad.top + plotH - (Math.min(Math.max(v, 0), maxVal) / maxVal) * plotH;
    // Summen-Vorlagen: negative Monatswerte kommen von Zaehlertausch oder
    // -ruecksetzung in der Statistik und werden ignoriert (seit 2.13.4).
    const sumPreset = this._preset.aggregate !== 'avg';
    const valOf = v => v == null ? null : (rangeMode ? (v.mean ?? null) : (sumPreset && v < 0 ? null : v));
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
        // Ein einzelner Vorjahresmonat ohne Nachbarn (z. B. nur Dezember,
        // weil die Aufzeichnung erst dann begann) wird seit 2.14.4 nicht
        // mehr als grauer Punkt gezeichnet; der Wert steht im Tooltip.
        if (seg.length < 2) return;
        bars += `<path ${NP} d="${smooth(seg)}" fill="none" stroke="${col}" stroke-width="1.6" stroke-dasharray="5 4" stroke-linecap="round"/>`;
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

    // Laufender Monat: Punkt in der Akzentfarbe. Kein Wert-Label (seit
    // 2.13.1), es verdeckte den Vormonat; Werte stehen im Tooltip.
    const curVal = valOf(series[lastIndex] ? series[lastIndex][currentMonth] : null);
    if (curVal != null) {
      const cx = xOf(currentMonth), cy = yOf(curVal);
      bars += `<circle ${NP} cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="${lineColor}" stroke="var(--card-background-color, #1c1c1c)" stroke-width="2"/>`;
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
        if (v == null || valOf(v) == null) continue;  // auch negative Summenwerte
        parts.push(this._tooltipText(label, years[s], v));
      }
      if (parts.length) {
        hits += `<rect class="lut-tt lut-col" data-tooltip="${EnergyChartsByLutarym.escAttr(parts.join('  ·  '))}" x="${(mX(m) - slotW / 2).toFixed(1)}" y="${pad.top.toFixed(1)}" width="${slotW.toFixed(1)}" height="${plotH.toFixed(1)}" rx="6" fill="transparent"/>`;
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

    const unitLabel = `<text x="${(pad.left - 4).toFixed(1)}" y="${(pad.top - 13).toFixed(1)}" text-anchor="end" font-size="${fAxis}" fill="var(--secondary-text-color)" opacity="0.8">${this._preset.unit}</text>`;

    // Right axis — shared by the installed-capacity line and the peak-power
    // ticks. Unit label follows kWp when a capacity is configured (that's
    // the more specific/meaningful label for this preset); falls back to kW
    // when only peak-power markers are shown without a capacity line.
    let kwpLine = '';
    const rightUnit = hasTemperature ? '°C'
      : (kwp != null ? t(this._hass, 'unitKwp') : (hasDistance ? 'km' : 'kW'));
    const unitLabelRight = showRightAxis
      ? `<text x="${rX}" y="${(pad.top - 13).toFixed(1)}" text-anchor="start" font-size="${fAxis}" fill="var(--secondary-text-color)">${rightUnit}</text>`
      : '';
    if (kwp != null) {
      const yKwp = yForRight(Math.min(kwp, rightMax));
      // No unit suffix here — the axis unit label above already says "kWp",
      // repeating it on every line/value would just be noise.
      kwpLine = `
        <line x1="${pad.left}" y1="${yKwp.toFixed(1)}" x2="${(pad.left + plotW).toFixed(1)}" y2="${yKwp.toFixed(1)}" stroke="${colorText}" stroke-width="1" stroke-dasharray="5 3" opacity="0.85"/>
        <text x="${rX}" y="${(yKwp - 4).toFixed(1)}" text-anchor="start" font-size="${fAxis}" fill="${colorText}">${lutarymFmt(this._hass, kwp, 0, 2)}</text>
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
          const cx = mX(p.month) - slotW / 2 + ((p.day - 0.5) / daysInMonth) * slotW;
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
        const cx = mX(m);
        points.push({ x: cx, y: yForRight(entry.mean), entry, m });
      }
      // Min/Max als weiches Band (seit 2.13.1, wie das Akku-Band), je
      // zusammenhaengendem Abschnitt von Monaten mit Min und Max.
      if (tempMode === 'minmax') {
        let run = [];
        const flush = () => {
          if (run.length >= 2) {
            const hi = run.map(p => ({ x: p.x, y: yForRight(p.entry.max) }));
            const lo = run.map(p => ({ x: p.x, y: yForRight(p.entry.min) })).reverse();
            tempLine += `<path pointer-events="none" d="${smooth(hi)} ${smooth(lo).replace(/^M/, 'L')} Z" fill="${this._config.colorTemp}" opacity="0.2"/>`;
          }
          run = [];
        };
        points.forEach((p, i) => {
          const ok = p.entry.min != null && p.entry.max != null;
          if (!ok || (i > 0 && p.m !== points[i - 1].m + 1)) flush();
          if (ok) run.push(p);
        });
        flush();
      }
      if (points.length) {
        const pathD = smooth(points);
        tempLine += `<path pointer-events="none" d="${pathD}" fill="none" stroke="${this._config.colorTemp}" stroke-width="1.8"/>`;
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
        const cx = mX(m);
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
    // Negative Monatswerte (Zaehlertausch, Ruecksetzung) zaehlen nicht.
    const pos = vals.filter(v => v >= 0);
    return pos.length ? pos.reduce((a, b) => a + b, 0) : null;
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
        return `Ø ${meanStr}${suffix}<span class="ch-rng"> (${this._num(val.min, 0)}–${this._num(val.max, 0)}${suffix})</span>`;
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

  // Abweichung des laufenden Jahres zum Vorjahr. Summen-Vorlagen
  // vergleichen mit dem gleichen Zeitraum des Vorjahres (der laufende
  // Monat anteilig), Durchschnitte mit dem Vorjahreswert. Prozent-Vorlagen
  // zeigen die Differenz in Prozentpunkten.
  _yearDelta(currentMonth) {
    const years = this._seriesYears || [];
    const L = years.length - 1;
    if (L < 1) return null;
    const val = v => (v != null && typeof v === 'object') ? v.mean : v;
    const isSum = this._preset.aggregate !== 'avg';
    const prev = this._seriesData[L - 1] || [];
    const curArr = this._seriesData[L] || [];
    // Seit 2.14.1 rechnen Summen UND Durchschnitte nur ueber Monate, die in
    // beiden Jahren gueltige Werte haben. 0 im Vorjahr ist bei Summen meist
    // der Monat einer Ruecksetzung, kein echter Wert.
    const okP = m => { const v = val(prev[m]); return v != null && (!isSum || v > 0); };
    const okC = m => { const v = val(curArr[m]); return v != null && (!isSum || v >= 0); };
    const matched = [], curMonths = [], prevMonths = [];
    for (let m = 0; m < 12; m++) {
      if (okP(m)) prevMonths.push(m);
      if (m <= currentMonth && okC(m)) curMonths.push(m);
      if (m <= currentMonth && okP(m) && okC(m)) matched.push(m);
    }
    // Erst ab 3 vollen gemeinsamen Monaten. Ein einzelner, angebrochener
    // Dezember gegen den vollen Vorjahres-Dezember ergab +162 %, und
    // Einspeisung mit 0,4 kWh im Vorjahr ergab −14 % neben "0 kWh".
    if (matched.filter(m => m !== currentMonth).length < LUT_DELTA_MIN_MONTHS) return null;
    let cur, ref;
    if (isSum) {
      const b = lutarymMonthBounds(lutarymServerTz(this._hass), years[L]);
      const f = Math.min(1, Math.max(0, (Date.now() - b[currentMonth]) / Math.max(1, b[currentMonth + 1] - b[currentMonth])));
      ref = 0; cur = 0;
      for (const m of matched) {
        ref += m === currentMonth ? val(prev[m]) * f : val(prev[m]);
        cur += val(curArr[m]);
      }
    } else if (matched.length === curMonths.length && matched.length === prevMonths.length) {
      // Beide Jahre decken dieselben Monate ab: die genauen Jahreswerte
      // (bei Quoten aus den Jahressummen).
      cur = val(this._summary(curArr, L));
      ref = val(this._summary(prev, L - 1));
    } else {
      const only = arr => arr.map((v, m) => matched.includes(m) ? val(v) : null);
      cur = this._weightedMean(only(curArr), L);
      ref = this._weightedMean(only(prev), L - 1);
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
    const label = isSum ? t(this._hass, 'chVsPeriod') : t(this._hass, 'chVsYear', { y: years[L - 1] });
    let tip = isSum ? t(this._hass, 'chVsPeriodTip') : '';
    if (matched.length < curMonths.length) tip = t(this._hass, 'chVsMonthsTip', { m: this._monthRange(matched) });
    return { txt, cls, label, tip };
  }

  // "Nov–Dez" oder "Dez" fuer eine aufsteigende Liste von Monatsindizes.
  _monthRange(months) {
    if (!months.length) return '';
    const M = MONTHS_ABBR[lutarymLang(this._hass)];
    const a = months[0], b = months[months.length - 1];
    return a === b ? M[a] : `${M[a]}–${M[b]}`;
  }

  // Monate eines Jahres mit gueltigen Werten, fuer den Hinweis "(Nov–Dez)"
  // hinter einem unvollstaendigen Vorjahr.
  _coveredMonths(arr) {
    const isSum = this._preset.aggregate !== 'avg';
    const out = [];
    (arr || []).forEach((v, m) => {
      const x = (v != null && typeof v === 'object') ? v.mean : v;
      if (x != null && (!isSum || x > 0)) out.push(m);
    });
    return out;
  }

  // Eine schmale Zeile unter dem Titel: Jahreswert des laufenden Jahres
  // mit Abweichung, danach die Vorjahre. Ersetzt in 2.12.1 die Kacheln,
  // die zu viel Hoehe brauchten.
  _chartSummary(currentMonth, px) {
    const years = this._seriesYears || [];
    const L = years.length - 1;
    if (L < 0) return '';
    const sumOf = idx => this._summary(this._seriesData[idx] || [], idx);
    const dl = this._yearDelta(currentMonth);
    const cur = `<span class="ch-it"><span class="dot" style="background:${this._config.color}"></span>${years[L]}: <strong>${this._formatSummary(sumOf(L))}</strong>`
      + (dl ? ` <span class="ch-dl ${dl.cls}" title="${lutarymEsc(dl.tip || dl.label)}">${dl.txt}</span>` : '') + `</span>`;
    const prev = [];
    for (let i = L - 1; i >= 0; i--) {
      // Unvollstaendiges Vorjahr: abgedeckte Monate dazuschreiben, damit
      // klar ist, worueber die Summe laeuft.
      const cov = this._coveredMonths(this._seriesData[i]);
      const rng = cov.length && cov.length < 12 ? ` (${this._monthRange(cov)})` : '';
      prev.push(`<span class="ch-it"><span class="dot" style="background:${this._seriesColor(i, L + 1)}"></span>${years[i]}${rng}: ${this._formatSummary(sumOf(i))}</span>`);
    }
    return `<div class="ch-sum">${cur}${prev.join('')}</div>`;
  }

  // ── Render ────────────────────────────────────────────────────────────

  _render() {
    if (!this._config) return;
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
        ${this._chartSummary(currentMonth, px)}
        <div class="chart-wrap">${this._buildChart(currentMonth)}</div>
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
          height: ${this._cardHeight()}px;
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
        .ch-sum { display: flex; flex-wrap: nowrap; gap: 4px 14px; padding: 5px 18px 2px; font-size: 13px; line-height: 17px; color: var(--secondary-text-color); flex-shrink: 0; min-width: 0; overflow: hidden; }
        .ch-it { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
        .ch-it strong { color: var(--primary-text-color); font-weight: 600; }
        .ch-dl { font-size: 0.92em; font-weight: 600; }
        .ch-dl.good { color: var(--success-color, #22c55e); }
        .ch-dl.bad { color: var(--error-color, #ef4444); }
        .dot { display: inline-block; width: 9px; height: 9px; border-radius: 2px; flex-shrink: 0; }
        .chart-wrap svg rect.lut-col:hover { fill: var(--secondary-text-color); fill-opacity: 0.08; }
        .chart-wrap {
          padding: 4px 0 10px;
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

    this._fitSummary();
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
    return this._cardHeight();
  }

  // Hoehe jeder Karte in px: die eingestellte Zeilenzahl im Sections-
  // Dashboard, sonst die einheitliche Standardhoehe.
  _cardHeight() {
    return lutarymRowsToPx(this._gridRows || LUT_CARD_ROWS);
  }

  getCardSize() {
    return Math.max(1, Math.ceil(this._estimatedPixelHeight() / 50));
  }

  // Sections-Dashboard: alle Kartentypen gleich gross, 12 Spalten und
  // LUT_CARD_ROWS Zeilen (1 Zeile entspricht 56px).
  getGridOptions() {
    return { columns: 12, rows: LUT_CARD_ROWS, min_rows: 3 };
  }

  // Aeltere Home-Assistant-Versionen fragen diese Variante ab. Sie nutzt
  // eigene Schluesselnamen, ein Durchreichen von getGridOptions wuerde
  // dort nicht erkannt.
  getLayoutOptions() {
    return { grid_columns: 12, grid_rows: LUT_CARD_ROWS, grid_min_rows: 3 };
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
      <div class="editor-version">Energy Charts by Lutarym · ${lutarymEsc(t(hass, 'editorVersion', { version: CARD_VERSION }))}</div>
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
          { value: 'minmax', label: t(hass, 'tempModeMinMax') },
          { value: 'daily',  label: t(hass, 'tempModeDaily') },
          { value: 'mean',   label: t(hass, 'tempModeMean') },
        ] } },
        'temp_mode',
        this._config.temp_mode || 'minmax',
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
  name: 'Energy Charts by Lutarym',
  description:
    'Monthly energy charts and overviews: self-sufficiency, consumption, PV, feed-in, wallbox, heat pump COP, battery, per-room energy, billing period meter readings for consumption and feed-in.',
  preview: true,
  documentationURL: 'https://github.com/Lutarym/Energy-Charts-by-Lutarym',
});
