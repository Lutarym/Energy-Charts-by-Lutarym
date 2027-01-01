# Energy Charts by Lutarym

[English](README.md) · **Deutsch** · [Français](README.fr.md) · [日本語](README.ja.md)

Version 2.17.1 · [Changelog](CHANGELOG.md)

Lovelace Custom Card für Home Assistant. Eine einzige Karte, deren Verhalten
über `card_type` in einem grafischen Konfigurationsformular gewählt wird. Die
meisten Typen zeichnen monatliche Diagramme (aktuelles Jahr gegen das
Vorjahr), einige zeigen ein berechnetes Verhältnis (Effizienz,
Eigenverbrauch, COP), eine zeigt die Energie je Raum; die Karten
Abrechnungszeitraum zeigen
den Zählerstand zu Vertragsbeginn und -ende, für Bezug und für Einspeisung. Karte und Editor sprechen
vier Sprachen: Englisch, Deutsch, Französisch und Japanisch. Sie folgen
automatisch `hass.language`, jede andere Spracheinstellung fällt auf Englisch
zurück.

## Aussehen der Diagrammkarten

Seit 2.12 haben die Diagrammkarten den Stil der Abrechnungskarte: Titel in
Großbuchstaben, darunter eine schmale Zeile mit dem Jahreswert jedes
angezeigten Jahres (das laufende fett mit der Abweichung zum Vorjahr, grün
wenn besser, rot wenn schlechter; bei Verbrauch ist weniger besser, der Akku
bleibt ohne Farbe) und darunter das Jahr als weiche Fläche mit Linie.
Vorjahre sind gestrichelte Linien, der laufende Monat ist mit einem Punkt
markiert. Zahlen stehen nicht in der Grafik, die Werte liest man an den
Achsen oder im Tooltip ab.
Bei Summen (kWh) zählt die Abweichung gegen den gleichen Zeitraum des
Vorjahres. Es zählen nur Monate mit Daten in beiden Jahren, und die
Abweichung erscheint erst ab 3 solchen vollen Monaten. Ist das Vorjahr
unvollständig, stehen seine Monate dahinter, z. B. „2025 (Nov–Dez)“. Die
Y-Achse endet knapp über dem höchsten Wert (5 % Kopffreiheit, `y_headroom`),
die Kurve füllt also die Höhe. Oben auf der Skala steht der höchste Wert der
Daten, darunter liegen die Gitterlinien bei runden Werten. Eine rechte Achse
(°C, kWp, kW, km) hat ihren eigenen engen Bereich und eigene Beschriftungen,
ebenfalls mit dem Höchstwert oben; sie steht rechts neben dem Dezember. Alle
Diagrammkarten halten rechts denselben schmalen Rand frei, die Monatsskala ist
deshalb auf jeder Karte gleicher Breite identisch.

Alle Kartentypen sind gleich groß: 5 Zeilen im Sections-Dashboard (312 px)
und dieselbe Höhe im Masonry-Dashboard. Zieht man eine Karte im
Sections-Dashboard größer oder kleiner, gilt ihre Zeilenzahl. Keine Karte
rollt.

## Kartentypen

Es gibt 14 `card_type`-Vorlagen. Jeder Screenshot unten zeigt die Vorlage in
ihrer Standardgestaltung; Farbe, Titel und Entity lassen sich im Editor
überschreiben.

### autarkie: Autarkie

![Autarkie](Image/Autarkie.png)

Monatsdurchschnitt eines Autarkiegrad-Sensors in Prozent. Y-Achse fest
von 0 bis 100 %. Der Jahreswert ist der Durchschnitt, nicht die Summe, und zwar
zeitgewichtet: jeder Monat zählt mit der Zeit, die sein Mittelwert abdeckt,
ein gerade begonnener Monat also nicht so viel wie ein voller.
Standard-Entity: `sensor.autarkie`.

### energy: Stromverbrauch

![Stromverbrauch](Image/Stromverbrauchuebersicht.png)

Monatsverbrauch in kWh (Monatssumme). Automatisch skalierte Y-Achse.
Standard-Entity: `sensor.stromverbrauch`.

### pv: PV Ertrag

![PV Ertrag](Image/PVErtrag.png)

Monatlicher PV-Ertrag in kWh (Monatssumme). Zwei optionale Überlagerungen:

- `kwp`: installierte Leistung. Zeichnet eine gestrichelte Referenzlinie gegen
  eine eigene kW-Skala auf der rechten Seite.
- `power_entity`: ein Momentanleistungs-Sensor (kW/W, `state_class:
  measurement`, z. B. die AC-Leistung des Wechselrichters). Zeigt die
  Monatsspitze als kurzen Strich auf jedem Balken, auf derselben rechten
  kW-Achse. Das muss eine **eigene** Entity sein, getrennt vom Ertragssensor:
  der Ertragssensor ist ein kumulativer kWh-Zähler, bei dem nur eine
  Monatssumme sinnvoll ist, während nur ein Momentanleistungs-Sensor ein
  sinnvolles monatliches Maximum liefert.

Standard-Entity: `sensor.pv_ertrag`.

### wallbox: Wallbox

![Wallbox](Image/Wallbox.png)

Monatliche Ladeenergie der Wallbox in kWh (Monatssumme). Optionale
Überlagerung:

- `distance_entity`: ein Kilometerstand- oder Fahrtensensor. Zeichnet eine
  Linie der gefahrenen Kilometer auf einer eigenen km-Skala rechts (eine
  Monatssumme wie die Ladeenergie selbst, da die gefahrene Strecke keinen
  sinnvollen Bereich innerhalb des Monats hat).

Standard-Entity: `sensor.wallbox`.

### wallbox_eff: Wallbox Ladeeffizienz

![Wallbox Ladeeffizienz](Image/WallboxLadeeffizienz.png)

Anteil der Wallbox-Ladung, der ohne Netzbezug stattfand. Festes
Balkendiagramm von 0 bis 100 % je Monat. Benötigt zwei Entities:

- `entity`: gesamte Ladeenergie der Wallbox (kWh).
- `grid_entity`: Netzbezug, angegeben als **Leistung** (W, kW oder jede
  andere Leistungseinheit, die Home Assistant kennt) oder **Energie** (kWh).
  Leistung wird aus den aufgezeichneten Stundenmittelwerten zu Bezugs-kWh
  integriert (nur Bezug, keine Einspeisung).

Gerechnet wird Stunde für Stunde: der Netzbezug einer Stunde deckt zuerst
die Ladung, der netzfreie Teil dieser Stunde ist also
max(0, geladen − Netzbezug). Monatswert = Σ netzfreie kWh ÷ Σ geladene kWh
× 100. Kein Netzbezug während des Ladens bedeutet 100 %. Stunden ohne
Netzwert fallen heraus, statt als netzfrei zu zählen.

Der Jahreswert in der Summenzeile ist energiegewichtet, also
Σ netzfreie kWh ÷ Σ geladene kWh, nicht der Durchschnitt der Monatsquoten.

### eigenverbrauch: Eigenverbrauchsquote

Anteil der PV-Erzeugung, der im Haus verbraucht statt eingespeist wurde.
Festes Balkendiagramm von 0 bis 100 % je Monat. Benötigt zwei Entities:

- `entity`: PV-Ertrag (kWh).
- `feedin_entity`: Netzeinspeisung (kWh).

Monatswert = (PV − Einspeisung) ÷ PV × 100. Beide Werte sind direkt gemessen,
das einfache Monatsverhältnis ist daher exakt. Der Jahreswert ist wie oben
energiegewichtet.

### cop: Wärmepumpe COP

![Wärmepumpe COP](Image/WaermepumpeCOP.png)

Erzeugte Wärme je eingesetzter Stromeinheit. Automatisch skalierte Achse; der
Wert ist eine Zahl (typisch etwa 2 bis 5), kein Prozentwert, mit 2 Nachkommastellen.
Es gibt zwei Wege dorthin, gewählt mit `cop_source`.

**Berechnet** (`cop_source: calculated`, Standard):

- `entity`: verbrauchte elektrische Energie (kWh).
- `heat_entity`: erzeugte thermische Energie (kWh, z. B. aus HeishaMon).

Monatswert = Wärme ÷ Strom. Braucht einen echten Wärmemengensensor, um
aussagekräftig zu sein. Der Jahreswert ist die Jahresarbeitszahl
Σ Wärme ÷ Σ Strom, nicht der Durchschnitt der zwölf Monats-COPs.

**Aus einer COP-Entität der Wärmepumpe** (`cop_source: entity`):

- `cop_entity`: ein Sensor, der den COP selbst liefert. **Pflicht.**
- `entity`: Stromzähler der Wärmepumpe (kWh). Optional, aber empfohlen.

Ein COP-Sensor ist ein Augenblickswert, und sein einfacher Zeitdurchschnitt
ist nicht die Jahresarbeitszahl, weil auch der Stillstand mitzählt. Ist der
Stromzähler gesetzt, zählt jede Stunde mit ihrem Stromverbrauch:
Σ (COP × Strom) ÷ Σ Strom, je Monat und je Jahr. Ist der COP innerhalb einer
Stunde gleich, ist das genau Σ Wärme ÷ Σ Strom, also derselbe Wert wie im
Rechenmodus. Stunden ohne COP-Wert fallen heraus. Ohne Stromzähler zeigt
die Karte den Zeitdurchschnitt des COP-Sensors, im Jahr zeitgewichtet.
Zeigt der Sensor im Stillstand 0, ist der Rechenmodus genauer: innerhalb
einer Stunde sieht die Karte nur den Mittelwert.

### wp: Wärmepumpe

![Wärmepumpe](Image/Waermepumpe.png)

Monatlicher Stromverbrauch der Wärmepumpe in kWh (Monatssumme). Optionale
Überlagerung:

- `temperature_entity`: ein Außentemperatursensor. Zeichnet eine
  Temperaturlinie auf einer eigenen °C-Skala rechts (diese Achse hat ein
  echtes Minimum **und** Maximum, da Wintermonate ins Negative gehen).
  Auflösung über `temp_mode`:
  - `minmax` (Standard): ein monatliches Min/Max-Band plus Mittellinie.
  - `daily`: ein Punkt je Kalendertag, wie im Verlaufsdiagramm von Home
    Assistant. Vereinfacht sich unterhalb von etwa 500 px Kartenbreite
    automatisch zum monatlichen Min/Max-Band, unterhalb von etwa 280 px zu
    einer einfachen Monatsmittellinie, jeweils aus denselben Tagesdaten ohne
    zusätzliche Abfrage.
  - `mean`: immer eine einfache Monatsmittellinie.

Standard-Entity: `sensor.waermepumpe`.

### klima: Klimaanlage

Monatlicher Stromverbrauch der Klimaanlage in kWh (Monatssumme). Unterstützt
dieselbe optionale `temperature_entity` / `temp_mode`-Überlagerung wie `wp`
(mehr Klimabetrieb fällt meist in die heißeren Monate).
Standard-Entity: `sensor.klimaanlage`.

### akku: Akku-Ladezustand

![Akku-Ladezustand](Image/AkkuLadezustand.png)

Monatlicher Ladezustand des Akkus. Y-Achse fest von 0 bis 100 %. Der Balken beginnt
immer bei 0 (Höhe = Monatsmittel, wie bei allen anderen Vorlagen).
`stat_mode` wählt die Darstellung:

- `mean` (Standard): einfacher Monatsdurchschnitt.
- `minmax`: das monatliche Min/Max wird als Whisker überlagert (eine
  senkrechte Linie mit Endkappen, auf derselben Skala wie der Balken). In
  diesem Modus gibt es keine eigene Zahlenbeschriftung; die genauen
  Ø/Min/Max-Werte stehen in der Summenzeile über dem Diagramm.

Standard-Entity: `sensor.akku_ladezustand`.

### einspeisung: PV Netz-Einspeisung

![PV Netz-Einspeisung](Image/Netzeinspeisung.png)

Monatliche Netzeinspeisung in kWh (Monatssumme). Diese Vorlage hat **keine
Standard-Entity**: ein geratener Sensorname würde in keiner echten Anlage
passen, deshalb zeigt die Karte einen kurzen Hinweis "Entity auswählen", bis
eine konfiguriert ist.

### rooms: Stromverbrauch Räume

![Stromverbrauch Räume](Image/RaumEnergie.png)

Kein Balkendiagramm. Ein isometrischer Grundriss in 3D: Jeder Raum ist ein
Block, dessen Höhe seinem Jahresverbrauch entspricht, mit einem weichen
Lichtschein am Boden. Die Blöcke wachsen beim Laden nach oben, der größte
Verbraucher steht hinten und verdeckt nichts. Rechts steht die Rangliste mit
kWh; „Sonstige“ (Hausverbrauch minus Räume) steht nur dort. Passen nicht alle
Räume in die Höhe, blättert die Liste alle 5 Sekunden eine Seite weiter; die
Punkte darunter zeigen die Seite und lassen sich antippen, und über der Karte
bleibt sie stehen. Fährt man über
einen Block oder eine Zeile, wird der Raum hervorgehoben und zeigt kWh,
Anteil und, falls eingerichtet, die Live-Leistung. Die Zeile unter dem Titel
zeigt Jahressumme, Netzbezug und PV-Eigenverbrauch. Konfiguration:

- `total_entity`: Gesamt- oder Netzbezugszähler (optional, z. B. OBIS 1.8.0).
  Leer lassen für eine reine Raumansicht (Anteil an der Raumsumme, ohne Zeile
  "Sonstige").
- `pv_entity`: PV-Ertrag (optional, kWh).
- `feedin_entity`: Netzeinspeisung (optional, kWh). Sind `pv_entity` und
  `feedin_entity` beide gesetzt, gilt: echter Verbrauch = Netzbezug +
  (PV-Ertrag − Einspeisung). Die Zeile "Sonstige" und die Anteile geben dann
  den tatsächlichen Verbrauch einschließlich PV-Eigenverbrauch wieder.
- `rooms`: bis zu 10 Räume, jeder mit frei wählbarem `name`, eigener Energie-
  `entity` und optionaler Live-`power_entity`.
- Die Räume bekommen feste Farben in der Reihenfolge ihres Verbrauchs. Bei
  bis zu 6 Einträgen zeigt die Rangliste zusätzlich die Live-Leistung.

#### Automatische Erkennung

Statt die Räume von Hand einzutragen, kann die Karte sie selbst finden. Im
Editor **Räume automatisch erkennen** einschalten oder `rooms_auto: true`
setzen.

Ein Zähler kommt in Frage, wenn er die Geräteklasse `energy` und eine
State-Class `total` oder `total_increasing` hat. Nur für diese gibt es die
`change`-Statistik, mit der die Karte rechnet. Die passenden Zähler werden
dann **nach dem Bereich gruppiert**, dem sie in Home Assistant zugeordnet
sind, direkt oder über ihr Gerät. Je Bereich entsteht eine Zeile: der Name
ist der Bereichsname, die kWh sind die Summe der Zähler dieses Bereichs, und
der Live-Wattwert ist die Summe ihrer Leistungssensoren. Ein Leistungssensor
gehört zu einem Zähler, wenn beide Entity-IDs nach dem Abschneiden des
letzten Wortes denselben Stamm haben, so findet
`sensor.wallbox_strom_energie` seinen Partner
`sensor.wallbox_strom_leistung`.

Zähler ohne Bereich bleiben außen vor. Ihr Verbrauch geht nicht verloren:
mit gesetzter `total_entity` erscheint er in der Zeile "Sonstige", die die
Differenz zwischen Hausverbrauch und den gelisteten Räumen ist.

Die Bereichszuordnung wird einmal je Karte über
`config/area_registry/list`, `config/device_registry/list` und
`config/entity_registry/list` gelesen. Diese drei sind nicht adminpflichtig,
anders als die Schreibbefehle derselben Registries. Sind sie nicht lesbar,
fällt die Karte auf eine Zeile je Zähler zurück und sagt das im Editor.

Immer ausgeschlossen, ohne Konfiguration:

- die oben gesetzten `total_entity`, `pv_entity` und `feedin_entity`. Als
  Raum gezählt würden sie die Prozentanteile unbrauchbar machen
- Zeitraum-Varianten desselben Zählers, erkannt an einem Wort wie `heute`,
  `taeglich`, `monat`, `jahr` oder `today` in der Entity-ID.
  Utility-Meter-Helfer tragen dieselbe Geräteklasse und würden denselben
  Verbrauch ein zweites Mal auflisten
- Zähler für Einspeisung, Erzeugung oder eine einzelne Phase, erkannt an
  einem Wort wie `returned`, `export`, `einspeisung`, `production`,
  `erzeugung`, `ertrag`, `pv`, `solar`, `phase`, `l1`, `l2` oder `l3` in Entity-ID
  oder Name. Neben dem eigentlichen Zähler im selben Bereich würden sie
  dessen Verbrauch doppelt zählen oder Erzeugung als Verbrauch buchen
- alles, was kein Zähler ist, etwa ein reiner Momentanwert

Zwei optionale Filter:

- `rooms_auto_include`: nur Entities, deren ID oder Name diesen Text enthält.
- `rooms_auto_exclude`: kommagetrennte Entity-IDs oder Textteile, die
  wegfallen sollen.

Der Editor listet jeden Treffer mit Entity-ID schon beim Tippen auf, du
siehst also vor dem Speichern, was ein Filter bewirkt. Bei aktiver Automatik
wird die manuelle `rooms`-Liste ignoriert; beim Ausschalten ist sie
unverändert wieder da.

```yaml
type: custom:energy-charts-by-lutarym
card_type: rooms
rooms_auto: true
rooms_auto_exclude: sensor.kuehlschrank_energie
total_entity: sensor.grid_import
pv_entity: sensor.pv_ertrag
feedin_entity: sensor.pv_feedin
```

### billing: Abrechnungszeitraum

![Abrechnungszeitraum](Image/Abrechnungszeitraum.png)

Kein Balkendiagramm. Zeigt den Zählerstand am Ablesedatum des
Vertragsbeginns und, sobald das Vertragsjahr vorbei ist, den Stand am
letzten Vertragstag. Anfangs- und Endstand erscheinen so ohne Handarbeit.
Dazwischen zeigt die Karte den Verbrauch bisher, die erwarteten Kosten des
Vertragsjahres (mit eingetragenem Preis), die Restlaufzeit und einen Fortschrittsbalken; die
Ende-Kachel zeigt bis zum echten Endstand den hochgerechneten (Markierung
„Prognose“).

- `entity`: der Stromzähler, ein fortlaufender kWh-Zähler mit
  Langzeitstatistik (z. B. Netzbezug, OBIS 1.8.0). **Pflicht.**
- `contract_start`: Ablesedatum zum Vertragsbeginn, `2026-03-01` (auch
  `01.03.2026`). **Pflicht.** Der Zeitraum läuft bis zum Tag vor dem Jahrestag
  (hier 28.02.2027). Danach springt die Karte von selbst ins nächste
  Vertragsjahr, jedes Jahr ohne Änderung.
- `start_reading`: optionaler Zählerstand Beginn in kWh, etwa vom
  Ablesebeleg. Nur nötig, wenn Home Assistant für den Vertragsbeginn keine
  Statistik hat; gilt nur für das erste Vertragsjahr.
- `live_entity`: optionaler Echtzeitzähler für den aktuellen Stand. Sinnvoll,
  wenn der Hauptzähler nur selten meldet, etwa ein iMSys mit zwei Auslesungen
  am Tag. Er muss denselben Zählerstand zeigen (z. B. ein IR-Lesekopf am
  selben Zähler); ein Wert unter dem Startstand wird ignoriert.
- `price_ct_per_kwh`: optionaler Arbeitspreis in Cent pro kWh.
- `base_fee_yearly` oder `base_fee_monthly`: optionaler Grundpreis pro Jahr
  oder pro Monat; ein Monatswert wird mal 12 gerechnet. Mit Preis zeigt die
  mittlere Kennzahl die erwarteten Kosten des Vertragsjahres, prognostizierter
  Verbrauch × Arbeitspreis + Grundpreis im Jahr (nach Vertragsende: die
  tatsächlichen Kosten). Mit der Maus darüber erscheint die Rechnung. Ohne
  Preis steht dort der Verbrauch pro Tag.
- `currency`: Standard `EUR`.
- Die Karte zeigt immer den laufenden Zeitraum. Der Knopf **Archiv** oben
  rechts listet die abgeschlossenen Zeiträume, neuester zuerst, mit Anfangs-
  und Endstand und dem Verbrauch (bzw. der Einspeisung), drei je Seite. Am
  Jahrestag wandert der beendete Zeitraum von selbst dorthin. Vor dem
  Vertragsbeginn geht das Archiv mit denselben Jahrestagen weiter zurück,
  solange die Statistik einen Stand hat (höchstens zehn Jahre). Ein weiterer
  Tipp auf den Knopf führt zurück.

Beginn und Ende kommen aus der stündlichen Langzeitstatistik: der Stand um
00:00 Uhr des Ablesedatums und um 00:00 Uhr des Jahrestags, also der letzte
aufgezeichnete Wert vor Mitternacht. Bei einem Zähler, der nur zweimal am Tag
ausgelesen wird, ist das die letzte Auslesung des Vortags, der Wert, der bis
zur nächsten Auslesung gilt.

Die Prognose ist saisonal: Die Resttage bis Vertragsende zählen wie im
gleichen Zeitraum des Vorjahres (Tagesstatistik), damit Einspeisung im
Dezember oder Wärmepumpenverbrauch im Winter nicht aus dem Jahresschnitt
hochgerechnet wird. Ohne Vorjahresdaten nimmt die Karte den Tagesschnitt
der letzten 30 Tage, erst ohne diesen eine lineare Hochrechnung. Mit der
Maus über der Prognose steht, welches Verfahren gilt.

```yaml
type: custom:energy-charts-by-lutarym
card_type: billing
entity: sensor.netzbezug_zaehlerstand
live_entity: sensor.stromzaehler_echtzeit
contract_start: 2026-03-01
price_ct_per_kwh: 32.5
base_fee_monthly: 12.50
```

### billing_feedin: Abrechnungszeitraum Einspeisung

![Abrechnungszeitraum Einspeisung](Image/AbrechnungszeitraumEinspeisung.png)

Dieselbe Karte für den Einspeisezähler: Zählerstand zu Vertragsbeginn und
-ende, prognostizierter Endstand, Einspeisung bisher, Restlaufzeit und
Fortschrittsbalken. Alle Optionen wie bei `billing` (`entity` ist hier der
Einspeisezähler). Mit `price_ct_per_kwh` als Einspeisevergütung zeigt die
mittlere Kennzahl die erwartete Vergütung des Vertragsjahres, prognostizierte
Einspeisung × Vergütung (nach Vertragsende: die tatsächliche); einen
Grundpreis gibt es hier nicht.

```yaml
type: custom:energy-charts-by-lutarym
card_type: billing_feedin
entity: sensor.einspeisung_zaehlerstand
contract_start: 2026-03-01
price_ct_per_kwh: 7.86
```

## Installation über HACS

1. HACS → **⋮** → Benutzerdefinierte Repositories
2. URL dieses Repositorys eintragen, Kategorie **Dashboard**
3. "Energy Charts by Lutarym" installieren
4. Home Assistant neu laden (bei Bedarf den Browser-Cache leeren)

## Manuelle Installation

`dist/energy-charts-by-lutarym.js` nach `config/www/` kopieren:

```yaml
resources:
  - url: /local/energy-charts-by-lutarym.js
    type: module
```

## Verwendung

Hinzufügen über **Dashboard bearbeiten → Karte hinzufügen →
"Energy Charts by Lutarym"**. Das öffnet direkt das grafische
Konfigurationsformular, der empfohlene Weg für alle Optionen unten. Unten
im Formular steht die installierte Version.

Monate, Tage und Jahre richten sich nach der Zeitzone, die in Home Assistant
eingestellt ist, so wie Home Assistant auch seine Statistik zusammenfasst,
und nicht nach der Zeitzone des Browsers. Zahlen folgen dem Zahlenformat aus
deinem Home-Assistant-Profil.

```yaml
type: custom:energy-charts-by-lutarym
card_type: pv            # autarkie | energy | pv | wallbox | wallbox_eff | eigenverbrauch | cop | wp | klima | akku | einspeisung | rooms | billing | billing_feedin
show_legend: false        # optional: kleine Jahres-Marker im Diagramm, Standard: false
y_max: null               # optional: fester oberer Wert der Y-Achse (leer lassen für automatisch)
y_headroom: 5             # optional: zusätzlicher Platz in % über dem höchsten Wert im Automatikmodus (Standard: 5)

# --- nur akku ---
stat_mode: mean           # mean | minmax (Balken bleibt bei 0, Min/Max als Whisker, keine eigene Achse)

# --- nur pv ---
kwp: 14.4                 # installierte Leistung: gestrichelte Referenzlinie gegen eine kW-Skala rechts
power_entity: sensor.xyz  # Momentanleistungs-Sensor: Monatsspitze als Strich je Balken

# --- nur wp / klima ---
temperature_entity: sensor.aussentemperatur # Außentemperatur: Temperaturlinie
temp_mode: minmax         # minmax | daily | mean (Standard: minmax)
color_temp: "#0ea5e9"    # Farbe der Temperaturlinie (Standard: Himmelblau)

# --- nur wallbox ---
distance_entity: sensor.auto_odometer # Kilometerstand-/Fahrtensensor: Linie der gefahrenen km
color_distance: "#84cc16" # Farbe der Kilometerlinie (Standard: Limettengrün)

# --- nur wallbox_eff ---
grid_entity: sensor.grid_power   # Pflicht: Netzbezug (Leistung W/kW oder Energie kWh)

# --- nur eigenverbrauch ---
feedin_entity: sensor.pv_feedin  # Pflicht: Netzeinspeisung (kWh)

# --- nur cop ---
heat_entity: sensor.heat_produced # Pflicht: erzeugte thermische Energie (kWh)
# oder den COP direkt von der Wärmepumpe nehmen:
# cop_source: entity              # calculated (Standard) | entity
# cop_entity: sensor.wp_cop       # Pflicht bei cop_source: entity

# --- nur rooms ---
total_entity: sensor.grid_import  # optional
pv_entity: sensor.pv_ertrag       # optional
# feedin_entity: sensor.pv_feedin # optional (siehe Abschnitt rooms)
rooms:
  - name: Wohnzimmer
    entity: sensor.room_wohnzimmer
    power_entity: sensor.room_wohnzimmer_power  # optional
  - name: Büro
    entity: sensor.room_buero

# --- Darstellung (alle Typen) ---
color: "#f59e0b"         # Hauptfarbe für das aktuelle Jahr
color_prev: "#888888"    # Farbe für das unmittelbare Vorjahr
color_text: "#1c1c1c"    # Farbe für Text und Werte (Standard: folgt dem Theme)
color_dim: "#f59e0b55"   # Füllung der Fläche unter der Linie des laufenden Jahres
appearance: auto          # auto | light | dark
title: "Mein Titel"       # optional: überschreibt den Titel der Vorlage
title_font_size: 14       # optional, Standard 14px
label_font_size: 10       # optional, Standard: automatisch
```

Beim Überfahren oder Antippen eines Monats erscheint ein kleiner Tooltip mit
dem genauen Wert aller angezeigten Jahre (Ø mit Min/Max-Bereich im akku-Min/Max-Modus;
die Spitzenleistungs-Striche der pv-Vorlage zeigen ebenfalls ihren Wert).

### Übersicht der Vorlagen

| card_type | Standard-Entity | Titel | Farbe | Zusätzlich nötige Entity |
|---|---|---|---|---|
| autarkie | sensor.autarkie | Autarkie | `#22c55e` | *(keine)* |
| energy | sensor.stromverbrauch | Stromverbrauch | `#facc15` | *(keine)* |
| pv | sensor.pv_ertrag | PV Ertrag | `#f59e0b` | *(keine)* |
| wallbox | sensor.wallbox | Wallbox | `#3b82f6` | *(keine)* |
| wallbox_eff | *(keine)* | Wallbox Ladeeffizienz | `#6366f1` | `grid_entity` |
| eigenverbrauch | *(keine)* | Eigenverbrauchsquote | `#84cc16` | `feedin_entity` |
| cop | *(keine)* | Wärmepumpe COP | `#d946ef` | `heat_entity` oder `cop_entity` |
| wp | sensor.waermepumpe | Wärmepumpe | `#ef4444` | *(keine)* |
| klima | sensor.klimaanlage | Klimaanlage | `#06b6d4` | *(keine)* |
| akku | sensor.akku_ladezustand | Akku-Ladezustand | `#8b5cf6` | *(keine)* |
| einspeisung | *(keine)* | PV Netz-Einspeisung | `#ec4899` | *(keine)* |
| rooms | *(keine)* | Stromverbrauch Räume | `#10b981` | Liste `rooms` |
| billing | *(keine)* | Abrechnungszeitraum | `#f97316` | `contract_start` |
| billing_feedin | *(keine)* | Abrechnungszeitraum Einspeisung | `#ec4899` | `contract_start` |

Die Standard-Entities sind Platzhalter; trage im Editor deine tatsächliche
Entity-ID ein. Vorlagen mit *(keine)* haben überhaupt keinen Standard und
zeigen einen kurzen Hinweis "Entity auswählen", bis eine konfiguriert ist.

## Laden und Zwischenspeicher

Die Karte merkt sich die zuletzt geladenen Werte, im Speicher und im
localStorage des Browsers. Wird eine Karte neu aufgebaut, etwa beim
Bearbeiten des Dashboards oder in der Editor-Vorschau, zeigt sie die Werte
sofort und fragt nicht neu. Nach dem Neuladen der Seite erscheinen die
letzten Werte gleich und werden im Hintergrund frisch geholt. Gleiche
Statistikabfragen mehrerer Karten laufen nur einmal, und die Monatswerte
aller Jahre kommen in einer Abfrage. Gespeichert werden nur fertig
gerechnete Werte, höchstens sieben Tage lang. Ein Doppelklick auf eine
Balkenkarte lädt sofort neu.

## Lizenz

Private Nutzung.
