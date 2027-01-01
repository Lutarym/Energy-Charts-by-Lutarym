# Energy Charts by Lutarym

[English](README.md) · [Deutsch](README.de.md) · **Français** · [日本語](README.ja.md)

Version 2.17.1 · [Changelog](CHANGELOG.md)

Carte Lovelace personnalisée pour Home Assistant. Une seule carte dont le
comportement se choisit avec `card_type` dans un formulaire de configuration
graphique. La plupart des types tracent des graphiques mensuels en barres
(année en cours face à l'année précédente), quelques-uns affichent
un rapport calculé (efficacité, autoconsommation, COP), un affiche l'énergie
par pièce ; les cartes période de facturation affichent l'index au début et à la fin du
contrat, pour le soutirage et pour l'injection. La
carte et son éditeur parlent quatre langues : anglais, allemand, français et
japonais. Ils suivent automatiquement `hass.language` ; tout autre réglage de
langue revient à l'anglais.

## Apparence des cartes graphiques

Depuis la 2.12, les cartes graphiques reprennent le style de la carte
période de facturation : titre en majuscules, une ligne compacte avec la
valeur annuelle de chaque année affichée (l'année en cours en gras avec son
écart avec l'année précédente, en vert si mieux, en rouge si moins bien ;
pour la consommation, moins est mieux, la batterie reste sans couleur) et en
dessous l'année sous forme de surface lissée avec une ligne. Les années
précédentes sont des lignes pointillées, le mois en cours est marqué d'un
point. Aucun nombre dans le graphique : les valeurs se lisent sur les axes ou
dans l'infobulle.
Pour les sommes (kWh), l'écart se mesure sur la même période de l'année
précédente. Seuls les mois avec des données les deux années comptent, et
l'écart n'apparaît qu'à partir de 3 mois complets de ce type. Si l'année
précédente est incomplète, ses mois sont indiqués, par ex. « 2025 (Nov–Déc) ».
L'axe Y s'arrête juste au-dessus de la valeur la plus haute (5 % de marge,
`y_headroom`), la courbe remplit donc la hauteur. Le haut de l'échelle indique
la valeur la plus haute des données, les lignes de grille sont à des valeurs
rondes en dessous. Un axe de droite (°C, kWc, kW, km) a sa propre plage serrée
et ses propres étiquettes, avec lui aussi la valeur la plus haute en haut ;
il se trouve à droite de décembre. Toutes les cartes graphiques gardent la même
marge droite étroite, l'échelle des mois est donc identique sur chaque carte de
même largeur.

Tous les types de carte ont la même taille : 5 lignes dans le tableau de bord
sections (312 px) et la même hauteur dans le tableau de bord masonry. Si vous
redimensionnez une carte dans le tableau de bord sections, son nombre de
lignes s'applique. Aucune carte ne défile.

## Types de carte

Il existe 14 préréglages `card_type`. Chaque capture ci-dessous montre le
préréglage avec sa mise en forme par défaut ; couleur, titre et entité se
redéfinissent dans l'éditeur.

### autarkie : Autonomie

![Autonomie](Image/Autarkie.png)

Moyenne mensuelle d'un capteur de taux d'autonomie en pourcentage. Axe Y fixe
de 0 à 100 %. La valeur annuelle est la moyenne, pas la somme, pondérée par le
temps : chaque mois compte selon la durée que couvre sa moyenne, un mois à
peine commencé ne pèse donc pas autant qu'un mois complet.
Entité par défaut : `sensor.autarkie`.

### energy : Consommation électrique

![Consommation électrique](Image/Stromverbrauchuebersicht.png)

Consommation mensuelle en kWh (somme du mois). Axe Y mis à l'échelle
automatiquement.
Entité par défaut : `sensor.stromverbrauch`.

### pv : Production PV

![Production PV](Image/PVErtrag.png)

Production PV mensuelle en kWh (somme du mois). Deux superpositions
facultatives :

- `kwp` : puissance installée. Trace une ligne de référence en pointillés
  contre sa propre échelle en kW à droite.
- `power_entity` : un capteur de puissance instantanée (kW/W, `state_class:
  measurement`, p. ex. la puissance AC de l'onduleur). Affiche la pointe
  mensuelle sous forme de court trait sur chaque barre, sur la même échelle en
  kW à droite. Ce doit être une entité **distincte** du capteur de production :
  celui-ci est un compteur cumulatif en kWh dont seule la somme mensuelle a du
  sens, alors que seul un capteur de puissance instantanée fournit un maximum
  mensuel exploitable.

Entité par défaut : `sensor.pv_ertrag`.

### wallbox : Borne de recharge

![Borne de recharge](Image/Wallbox.png)

Énergie de charge mensuelle de la borne en kWh (somme du mois). Superposition
facultative :

- `distance_entity` : un compteur kilométrique ou un capteur de trajet. Trace
  une courbe des kilomètres parcourus sur sa propre échelle en km à droite
  (une somme mensuelle comme l'énergie de charge elle-même, la distance
  parcourue n'ayant pas de plage utile à l'intérieur du mois).

Entité par défaut : `sensor.wallbox`.

### wallbox_eff : Efficacité de charge

![Efficacité de charge](Image/WallboxLadeeffizienz.png)

Part de la charge de la borne effectuée sans soutirage sur le réseau.
Graphique en barres par mois, fixe de 0 à 100 %. Nécessite deux entités :

- `entity` : énergie de charge totale de la borne (kWh).
- `grid_entity` : soutirage réseau, donné en **puissance** (W, kW ou toute
  autre unité de puissance connue de Home Assistant) ou en **énergie** (kWh).
  La puissance est intégrée à partir des moyennes horaires enregistrées en
  kWh soutirés (soutirage uniquement).

Le calcul se fait heure par heure : le soutirage d'une heure couvre d'abord
la charge, la part sans réseau de cette heure vaut donc
max(0, chargé − soutirage). Valeur mensuelle = Σ kWh sans réseau ÷ Σ kWh
chargés × 100. Aucun soutirage pendant la charge signifie 100 %. Les heures
sans valeur réseau sont écartées au lieu de compter comme sans réseau.

La valeur annuelle de la ligne de synthèse est pondérée par l'énergie, soit
Σ kWh sans réseau ÷ Σ kWh chargés, et non la moyenne des taux mensuels.

### eigenverbrauch : Autoconsommation

Part de la production PV consommée sur place au lieu d'être injectée.
Graphique en barres par mois, fixe de 0 à 100 %. Nécessite deux entités :

- `entity` : production PV (kWh).
- `feedin_entity` : injection sur le réseau (kWh).

Valeur mensuelle = (PV − injection) ÷ PV × 100. Les deux valeurs sont mesurées
directement, le simple rapport mensuel est donc exact. La valeur annuelle est
pondérée par l'énergie comme ci-dessus.

### cop : COP pompe à chaleur

![COP pompe à chaleur](Image/WaermepumpeCOP.png)

Chaleur produite par unité d'électricité consommée. Axe mis à l'échelle
automatiquement ; la valeur est un nombre (typiquement 2 à 5 environ), pas un
pourcentage, affiché avec 2 décimales. Deux façons de l'obtenir, au choix avec
`cop_source`.

**Calculé** (`cop_source: calculated`, par défaut) :

- `entity` : énergie électrique consommée (kWh).
- `heat_entity` : énergie thermique produite (kWh, p. ex. depuis HeishaMon).

Valeur mensuelle = chaleur ÷ électricité. Un véritable compteur d'énergie
thermique est nécessaire pour que le résultat ait du sens. La valeur annuelle
est le coefficient de performance annuel Σ chaleur ÷ Σ électricité, et non la
moyenne des douze COP mensuels.

**Depuis une entité COP de la pompe à chaleur** (`cop_source: entity`) :

- `cop_entity` : un capteur qui fournit lui-même le COP. **Requis.**
- `entity` : compteur électrique de la pompe à chaleur (kWh). Facultatif,
  mais recommandé.

Un capteur de COP donne une valeur instantanée, et sa simple moyenne dans le
temps n'est pas le coefficient de performance annuel, car l'arrêt compte
aussi. Avec le compteur électrique, chaque heure est pondérée par
l'électricité consommée : Σ (COP × électricité) ÷ Σ électricité, par mois et
par année. Si le COP est constant au cours d'une heure, c'est exactement
Σ chaleur ÷ Σ électricité, la même valeur qu'en mode calculé. Les heures sans
valeur de COP sont écartées. Sans compteur électrique, la carte affiche la
moyenne dans le temps du capteur, pondérée par le temps sur l'année. Si le
capteur indique 0 à l'arrêt, le mode calculé est plus précis : au sein d'une
heure, la carte ne voit que la moyenne.

### wp : Pompe à chaleur

![Pompe à chaleur](Image/Waermepumpe.png)

Consommation électrique mensuelle de la pompe à chaleur en kWh (somme du
mois). Superposition facultative :

- `temperature_entity` : un capteur de température extérieure. Trace une
  courbe de température sur sa propre échelle en °C à droite (cet axe a un
  minimum **et** un maximum réels, les mois d'hiver passant sous zéro).
  Résolution via `temp_mode` :
  - `minmax` (par défaut) : une bande mensuelle min/max plus une courbe
    moyenne.
  - `daily` : un point par jour calendaire, comme le graphique d'historique
    de Home Assistant. Se simplifie automatiquement en bande mensuelle min/max
    en dessous d'environ 500 px de largeur de carte, puis en simple courbe de
    moyenne mensuelle en dessous d'environ 280 px, calculée à partir des mêmes
    données journalières sans requête supplémentaire.
  - `mean` : toujours une simple courbe de moyenne mensuelle.

Entité par défaut : `sensor.waermepumpe`.

### klima : Climatisation

Consommation électrique mensuelle de la climatisation en kWh (somme du mois).
Prend en charge la même superposition facultative `temperature_entity` /
`temp_mode` que `wp` (l'usage de la climatisation suit plutôt les mois
chauds).
Entité par défaut : `sensor.klimaanlage`.

### akku : État de charge batterie

![État de charge batterie](Image/AkkuLadezustand.png)

État de charge mensuel de la batterie. Axe Y fixe de 0 à 100 %. La barre part
toujours de 0 (hauteur = moyenne mensuelle, comme tous les autres
préréglages). `stat_mode` choisit l'affichage :

- `mean` (par défaut) : simple moyenne mensuelle.
- `minmax` : le min/max mensuel est superposé sous forme de moustache (un
  trait vertical avec embouts, sur la même échelle que la barre). Dans ce mode
  il n'y a pas d'étiquette chiffrée séparée ; les valeurs exactes Ø/min/max
  figurent dans la ligne de synthèse au-dessus du graphique.

Entité par défaut : `sensor.akku_ladezustand`.

### einspeisung : Injection réseau PV

![Injection réseau PV](Image/Netzeinspeisung.png)

Injection mensuelle sur le réseau en kWh (somme du mois). Ce préréglage n'a
**aucune entité par défaut** : un nom de capteur deviné ne correspondrait à
aucune installation réelle, la carte affiche donc une courte invite
« sélectionner une entité » tant qu'aucune n'est configurée.

### rooms : Consommation par pièce

![Consommation par pièce](Image/RaumEnergie.png)

Pas un graphique en barres. Un plan isométrique en 3D : chaque pièce est un
bloc dont la hauteur correspond à sa consommation annuelle, avec un léger halo
au sol. Les blocs s'élèvent au chargement, et le plus gros consommateur se
trouve à l'arrière pour ne rien masquer. À droite, le classement avec les kWh ;
« Autres » (total du logement moins les pièces) n'apparaît que là. Si toutes
les pièces ne tiennent pas en hauteur, la liste passe à la page suivante toutes
les 5 secondes ; les points en dessous indiquent la page et peuvent être
touchés, et elle s'arrête tant que le pointeur survole la carte. Survoler un
bloc ou une ligne met la pièce en avant et affiche kWh, part et, si elle est
configurée, la puissance instantanée. La ligne sous le titre donne le total de
l'année, le soutirage réseau et l'autoconsommation PV. Configuration :

- `total_entity` : compteur général ou de soutirage réseau (facultatif,
  p. ex. OBIS 1.8.0). Laisser vide pour une vue limitée aux pièces (part du
  total des pièces, sans ligne « Autres »).
- `pv_entity` : production PV (facultatif, kWh).
- `feedin_entity` : injection réseau (facultatif, kWh). Avec `pv_entity` et
  `feedin_entity` renseignées : consommation réelle = soutirage + (production
  PV − injection). La ligne « Autres » et les parts reflètent alors l'usage
  réel, autoconsommation PV comprise.
- `rooms` : jusqu'à 10 pièces, chacune avec un `name` libre, sa propre
  `entity` d'énergie et une `power_entity` instantanée facultative.
- Les pièces reçoivent des couleurs fixes dans l'ordre de leur consommation.
  Jusqu'à 6 entrées, le classement affiche aussi la puissance instantanée.

#### Détection automatique

Au lieu d'énumérer les pièces à la main, la carte peut les trouver seule.
Activez **Détecter les pièces automatiquement** dans l'éditeur, ou réglez
`rooms_auto: true`.

Un compteur est retenu s'il a la classe d'appareil `energy` et une state
class `total` ou `total_increasing`. Eux seuls portent la statistique
`change` avec laquelle la carte calcule. Les compteurs retenus sont ensuite
**regroupés par la zone** à laquelle ils sont rattachés dans Home Assistant,
directement ou via leur appareil, et une ligne est tracée par zone : le nom
est celui de la zone, les kWh sont la somme des compteurs de cette zone, et
la valeur instantanée en watts la somme de leurs capteurs de puissance. Un
capteur de puissance est associé à un compteur lorsque les deux
identifiants partagent la même racine une fois le dernier mot retiré, ainsi
`sensor.wallbox_strom_energie` est associé à
`sensor.wallbox_strom_leistung`.

Les compteurs sans zone sont écartés. Leur consommation n'est pas perdue :
avec une `total_entity` définie, elle apparaît dans la ligne « Autres », qui
est l'écart entre le total du logement et les pièces listées.

L'affectation aux zones est lue une fois par carte via
`config/area_registry/list`, `config/device_registry/list` et
`config/entity_registry/list`. Ces trois commandes ne sont pas réservées aux
administrateurs, contrairement aux commandes d'écriture des mêmes
registres. Si elles sont illisibles, la carte revient à une ligne par
compteur et l'indique dans l'éditeur.

Toujours exclus, sans configuration :

- les `total_entity`, `pv_entity` et `feedin_entity` définis plus haut ;
  comptés comme pièces, ils rendraient les parts en pourcentage absurdes
- les variantes de période du même compteur, reconnues à un mot comme
  `today`, `heute`, `daily`, `month`, `monat`, `year` ou `jahr` dans
  l'identifiant. Les compteurs utilitaires portent la même classe d'appareil
  et listeraient deux fois la même consommation
- les compteurs d'injection, de production ou d'une seule phase, reconnus à
  un mot comme `returned`, `export`, `einspeisung`, `production`,
  `erzeugung`, `ertrag`, `pv`, `solar`, `phase`, `l1`, `l2` ou `l3` dans
  l'identifiant ou le nom. À côté du vrai compteur de la même zone, ils
  compteraient sa consommation deux fois ou feraient passer la production
  pour de la consommation
- tout ce qui n'est pas un compteur, par exemple un simple capteur de mesure

Deux filtres facultatifs :

- `rooms_auto_include` : uniquement les entités dont l'identifiant ou le nom
  contient ce texte.
- `rooms_auto_exclude` : identifiants d'entité ou fragments de texte séparés
  par des virgules, à écarter.

L'éditeur affiche chaque correspondance avec son identifiant pendant que
vous tapez ; vous voyez donc l'effet d'un filtre avant d'enregistrer. Quand
la détection automatique est active, la liste manuelle `rooms` est ignorée ;
en la désactivant, la liste revient inchangée.

```yaml
type: custom:energy-charts-by-lutarym
card_type: rooms
rooms_auto: true
rooms_auto_exclude: sensor.refrigerateur_energie
total_entity: sensor.grid_import
pv_entity: sensor.pv_ertrag
feedin_entity: sensor.pv_feedin
```

### billing : Période de facturation

![Période de facturation](Image/Abrechnungszeitraum.png)

Pas de graphique en barres. Affiche l'index du compteur à la date de relevé
du début de contrat et, une fois l'année contractuelle écoulée, l'index du
dernier jour ; les index de début et de fin apparaissent ainsi sans saisie.
Entre les deux, la carte affiche la consommation à ce jour, le coût prévu de
l'année contractuelle (si un prix est indiqué), les jours restants et une barre de
progression ; la tuile de fin montre l'index projeté (marqué « prévision »)
jusqu'à ce que le vrai soit connu.

- `entity` : le compteur électrique, un compteur kWh cumulatif avec
  statistiques à long terme (par exemple le soutirage, OBIS 1.8.0).
  **Obligatoire.**
- `contract_start` : date de relevé au début du contrat, `2026-03-01` (ou
  `01.03.2026`). **Obligatoire.** La période court jusqu'à la veille de
  l'anniversaire (ici le 28.02.2027). Ensuite la carte passe seule à l'année
  contractuelle suivante, sans rien changer chaque année.
- `start_reading` : index de début facultatif en kWh, par exemple celui du
  relevé. Seulement si Home Assistant n'a pas de statistiques pour la date de
  début ; vaut uniquement pour la première année contractuelle.
- `live_entity` : compteur temps réel facultatif pour l'index actuel. Utile
  quand le compteur principal transmet rarement, par exemple un compteur
  communicant relevé deux fois par jour. Il doit afficher le même index (par
  exemple une tête de lecture IR sur le même compteur) ; une valeur inférieure
  à l'index de début est ignorée.
- `price_ct_per_kwh` : prix de l'énergie facultatif, en centimes par kWh.
- `base_fee_yearly` ou `base_fee_monthly` : abonnement facultatif par an ou
  par mois ; une valeur mensuelle est multipliée par 12. Avec un prix, le
  chiffre du milieu affiche le coût prévu de l'année contractuelle,
  consommation prévue × prix + abonnement annuel (après la fin : le coût
  réel). Le survol affiche le calcul. Sans prix, il affiche la consommation
  moyenne par jour.
- `currency` : défaut `EUR`.
- La carte affiche toujours la période en cours. Le bouton **Archives** en
  haut à droite liste les périodes terminées, la plus récente d'abord, avec
  index de début et de fin et la consommation (ou l'injection), trois par
  page. À l'anniversaire, la période terminée y passe d'elle-même. Avant le
  début du contrat, les archives remontent avec les mêmes anniversaires tant
  que les statistiques ont un index (dix ans au plus). Un nouvel appui sur le
  bouton ramène à la période en cours.

Début et fin viennent des statistiques horaires à long terme : l'index à
00:00 de la date de début et à 00:00 de l'anniversaire, soit la dernière
valeur enregistrée avant minuit. Avec un compteur relevé deux fois par jour,
c'est le dernier relevé de la veille, la valeur qui reste valable jusqu'au
relevé suivant.

La prévision est saisonnière : les jours restants jusqu'à la fin du contrat
comptent comme sur la même période de l'année précédente (statistiques
journalières), pour que l'injection en décembre ou la consommation d'une
pompe à chaleur en hiver ne soient pas extrapolées depuis la moyenne
annuelle. Sans données de l'année précédente, la carte prend la moyenne
journalière des 30 derniers jours, et seulement à défaut une extrapolation
linéaire. Le survol de la prévision indique la méthode utilisée.

```yaml
type: custom:energy-charts-by-lutarym
card_type: billing
entity: sensor.grid_import_total
live_entity: sensor.grid_meter_realtime
contract_start: 2026-03-01
price_ct_per_kwh: 32.5
base_fee_monthly: 12.50
```

### billing_feedin : Période de facturation injection

![Période de facturation injection](Image/AbrechnungszeitraumEinspeisung.png)

La même carte pour le compteur d'injection : index au début et à la fin du
contrat, index de fin prévu, injection à ce jour, jours restants et barre de
progression. Toutes les options fonctionnent comme pour `billing` (`entity`
est ici le compteur d'injection). Avec `price_ct_per_kwh` réglé sur le tarif
de rachat, le chiffre du milieu affiche la recette prévue de l'année
contractuelle, injection prévue × tarif (après la fin : la recette réelle) ;
il n'y a pas d'abonnement.

```yaml
type: custom:energy-charts-by-lutarym
card_type: billing_feedin
entity: sensor.grid_export_total
contract_start: 2026-03-01
price_ct_per_kwh: 7.86
```

## Installation via HACS

1. HACS → **⋮** → Dépôts personnalisés
2. Saisir l'URL de ce dépôt, catégorie **Dashboard**
3. Installer « Energy Charts by Lutarym »
4. Recharger Home Assistant (vider le cache du navigateur si nécessaire)

## Installation manuelle

Copier `dist/energy-charts-by-lutarym.js` dans `config/www/` :

```yaml
resources:
  - url: /local/energy-charts-by-lutarym.js
    type: module
```

## Utilisation

Ajouter via **Modifier le tableau de bord → Ajouter une carte →
« Energy Charts by Lutarym »**. Cela ouvre directement le formulaire de
configuration graphique, la voie recommandée pour toutes les options
ci-dessous. La version installée figure en bas du formulaire.

Les mois, les jours et les années suivent le fuseau horaire réglé dans
Home Assistant, comme Home Assistant regroupe lui-même ses statistiques, et
non le fuseau du navigateur. Les nombres suivent le format numérique de
votre profil Home Assistant.

```yaml
type: custom:energy-charts-by-lutarym
card_type: pv            # autarkie | energy | pv | wallbox | wallbox_eff | eigenverbrauch | cop | wp | klima | akku | einspeisung | rooms | billing | billing_feedin
show_legend: false        # facultatif : petits repères d'année dans le graphique, défaut : false
y_max: null               # facultatif : valeur haute fixe de l'axe Y (laisser vide pour automatique)
y_headroom: 5             # facultatif : espace supplémentaire en % au-dessus de la valeur la plus haute en mode automatique (défaut : 5)

# --- akku uniquement ---
stat_mode: mean           # mean | minmax (la barre reste à 0, min/max en moustache, pas d'axe séparé)

# --- pv uniquement ---
kwp: 14.4                 # puissance installée : ligne de référence en pointillés contre une échelle kW à droite
power_entity: sensor.xyz  # capteur de puissance instantanée : pointe mensuelle en trait sur chaque barre

# --- wp / klima uniquement ---
temperature_entity: sensor.aussentemperatur # température extérieure : courbe de température
temp_mode: minmax         # minmax | daily | mean (défaut : minmax)
color_temp: "#0ea5e9"    # couleur de la courbe de température (défaut : bleu ciel)

# --- wallbox uniquement ---
distance_entity: sensor.auto_odometer # compteur kilométrique ou capteur de trajet : courbe des km parcourus
color_distance: "#84cc16" # couleur de la courbe kilométrique (défaut : vert lime)

# --- wallbox_eff uniquement ---
grid_entity: sensor.grid_power   # requis : soutirage réseau (puissance W/kW ou énergie kWh)

# --- eigenverbrauch uniquement ---
feedin_entity: sensor.pv_feedin  # requis : injection réseau (kWh)

# --- cop uniquement ---
heat_entity: sensor.heat_produced # requis : énergie thermique produite (kWh)
# ou prendre le COP directement de la pompe à chaleur :
# cop_source: entity              # calculated (par défaut) | entity
# cop_entity: sensor.wp_cop       # requis avec cop_source: entity

# --- rooms uniquement ---
total_entity: sensor.grid_import  # facultatif
pv_entity: sensor.pv_ertrag       # facultatif
# feedin_entity: sensor.pv_feedin # facultatif (voir la section rooms)
rooms:
  - name: Salon
    entity: sensor.room_salon
    power_entity: sensor.room_salon_power  # facultatif
  - name: Bureau
    entity: sensor.room_bureau

# --- apparence (tous les types) ---
color: "#f59e0b"         # couleur principale de l'année en cours
color_prev: "#888888"    # couleur de l'année précédente immédiate
color_text: "#1c1c1c"    # couleur du texte et des valeurs (défaut : suit le thème)
color_dim: "#f59e0b55"   # remplissage de la surface sous la ligne de l'année en cours
appearance: auto          # auto | light | dark
title: "Mon titre"        # facultatif : remplace le titre du préréglage
title_font_size: 14       # facultatif, défaut 14px
label_font_size: 10       # facultatif, défaut : automatique
```

Survoler ou toucher un mois affiche une petite infobulle avec le mois et la
valeur exacte de chaque année affichée (Ø avec plage min/max dans le mode min/max de
akku ; les traits de pointe du préréglage pv affichent aussi leur valeur).

### Vue d'ensemble des préréglages

| card_type | Entité par défaut | Titre | Couleur | Entité requise en plus |
|---|---|---|---|---|
| autarkie | sensor.autarkie | Autonomie | `#22c55e` | *(aucune)* |
| energy | sensor.stromverbrauch | Consommation électrique | `#facc15` | *(aucune)* |
| pv | sensor.pv_ertrag | Production PV | `#f59e0b` | *(aucune)* |
| wallbox | sensor.wallbox | Borne de recharge | `#3b82f6` | *(aucune)* |
| wallbox_eff | *(aucune)* | Efficacité de charge | `#6366f1` | `grid_entity` |
| eigenverbrauch | *(aucune)* | Autoconsommation | `#84cc16` | `feedin_entity` |
| cop | *(aucune)* | COP pompe à chaleur | `#d946ef` | `heat_entity` ou `cop_entity` |
| wp | sensor.waermepumpe | Pompe à chaleur | `#ef4444` | *(aucune)* |
| klima | sensor.klimaanlage | Climatisation | `#06b6d4` | *(aucune)* |
| akku | sensor.akku_ladezustand | État de charge batterie | `#8b5cf6` | *(aucune)* |
| einspeisung | *(aucune)* | Injection réseau PV | `#ec4899` | *(aucune)* |
| rooms | *(aucune)* | Consommation par pièce | `#10b981` | liste `rooms` |
| billing | *(aucune)* | Période de facturation | `#f97316` | `contract_start` |
| billing_feedin | *(aucune)* | Période de facturation injection | `#ec4899` | `contract_start` |

Les entités par défaut sont des exemples ; saisissez votre propre identifiant
d'entité dans l'éditeur. Les préréglages marqués *(aucune)* n'ont aucune
valeur par défaut et affichent une courte invite « sélectionner une entité »
tant qu'aucune n'est configurée.

En français, la puissance crête s'affiche en kWc dans l'éditeur et sur l'axe
du graphique ; la clé de configuration reste `kwp`.

## Chargement et mise en cache

La carte garde les dernières valeurs chargées, en mémoire et dans le
localStorage du navigateur. Quand une carte est reconstruite, par exemple en
modifiant le tableau de bord ou dans l'aperçu de l'éditeur, elle affiche
aussitôt les valeurs sans nouvelle requête. Après le rechargement de la
page, les dernières valeurs apparaissent immédiatement et les nouvelles
sont récupérées en arrière-plan. Les requêtes de statistiques identiques de
plusieurs cartes ne partent qu'une fois, et les valeurs mensuelles de toutes
les années arrivent en une seule requête. Seules des valeurs finies sont
conservées, sept jours au plus. Un double clic sur une carte en barres la
recharge immédiatement.

## Licence

Usage privé.
