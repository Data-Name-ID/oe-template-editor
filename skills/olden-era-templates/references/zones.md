# Zones (`variants[].zones[]`) — complete field reference

Scope: every zone field **except the random-content economy** (`mandatoryContent`, `contentCountLimits`, the three `*ContentPool` lists, and the six `*Value` / `*ValuePerArea` budgets). Those keys are still required in every zone; their values are covered in the economy reference. This file covers identity, size, terrain layouts, main objects, biomes, zone guards, random-hire arrays, roads and per-role recipes.

Confidence labels:
- Plain text: proven by the 66 built-in templates (1021 zones, 1060 main objects, 2596 roads) or by the editor/engine code.
- "engine:": taken from notes on the game's decompiled generator code (not re-checked here).
- (inferred): the most likely reading of the data; not proven.
- (community report): from a single community source or community in-game probe.
- (unverified): no source confirms it.

Where zones live: `$.variants[i].zones[]`. Each variant has its own zone list and connection graph. `$.zoneLayouts[]` is top-level and shared by all variants. Zone names only need to be unique within one variant.

---

## 1. All zone keys at a glance

Write all keys in this order. 29 keys are present in every built-in zone; `crossroadsPosition` is the only one that is sometimes absent.

| # | Key | Type | Covered in |
|---|---|---|---|
| 1 | `name` | string | §2.1 |
| 2 | `size` | float > 0 | §2.2 |
| 3 | `layout` | string (a `$.zoneLayouts[].name`) | §2.3 |
| 4–6 | `zoneBiome`, `contentBiome`, `metaObjectsBiome` | `{type, args[]}` | §4 |
| 7 | `mainObjects` | array (may be `[]`) | §3 |
| 8 | `crossroadsPosition` | int; present only when `mainObjects` is non-empty | §2.4 |
| 9 | `roads` | array (may be `[]`) | §7 |
| 10–11 | `mandatoryContent`, `contentCountLimits` | string[] | economy file |
| 12–14 | `guardedContentPool`, `unguardedContentPool`, `resourcesContentPool` | string[] | economy file |
| 15–20 | `guardedContentValue`, `guardedContentValuePerArea`, `unguardedContentValue`, `unguardedContentValuePerArea`, `resourcesValue`, `resourcesValuePerArea` | int | economy file |
| 21–23 | `randomHireEnableWeeklyUnitIncrement`, `randomHireEnableModificatorWeeklyUnitIncrement`, `randomHireInitialUnitIncrement` | bool[7], bool[7], int[7] | §6 |
| 24 | `diplomacyModifier` | float | §5 |
| 25 | `guardReactionDistribution` | int[6] | §5 |
| 26 | `guardMultiplier` | float | §5 |
| 27 | `guardRandomization` | float | §5 |
| 28 | `guardWeeklyIncrement` | float | §5 |
| 29 | `guardCutoffValue` | int | §5 |
| 30 | `encounterHolesSettings` | `{affectedEncounters, twoHoleEncounters}` | §5 |

Formatting conventions in the shipped files:
- Float fields always carry a decimal point (`1.0`, `0.0`, `0.5`). Int fields never do.
- Every `args` array contains **strings**, even for numbers and booleans: `["0"]`, `["true","0.7","0"]`.
- The files use tabs and CRLF line endings. The game reads ordinary JSON, so formatting is cosmetic.

---

## 2. Identity, size and terrain

### 2.1 `name` (string, required)
- Must be unique within its variant. There are no duplicates in any built-in variant.
- Names are opaque IDs. The generator does not derive roles from names; a role comes from the fields (spawn = a `Spawn` main object).
- Used as a reference by: `connections[].from/to/guardZone`, `orientation.zeroAngleZone`, biome `MatchZone`, biome/faction `differentFrom:` clauses, faction `Match [idx, zone]`, biome `MatchMainObject [idx, zone]`, `placement: NearZone`, and `uniformPlacementAnchors[].zoneName`.
- Conventions (use them for readability): `Spawn-A..H` (player starts), `Side-*` / `Spawn-A-Side-1` (buffers and satellites), `Treasure-*`, `SuperTreasure-*`, `Center`, `Connector-*`. PvE templates use `Spawn-Player` (Player1) plus `Spawn-1..N` (AI players).
- The letter in a name does **not** decide the player. Only `mainObjects[].spawn` does. For example, King of the Hill `Spawn-A` is `Player2`.
- Spaces are legal (Maze `"Corner-Treasure A"`), but avoid them.

### 2.2 `size` (float, required, > 0)
- A **relative area weight**: the map area is shared among the variant's zones in proportion to `size` (inferred, strong; the editor estimates zone cells as `sizeX × sizeZ × size / Σsize`).
- Observed values: 0.15 – 2.2. Most common: `1.0` (438 zones), `1.25` (127), `0.75` (124). Σsize per variant: 3.85 – 54.0 (median 10.5).
- A built-in variant has a median of 11 zones (range 4 – 48). Each zone averages about **1 500 tiles** (roughly 39×39); hub maps such as the Jebus family use 5 000 – 6 400.
- The editor flags a zone below about 500 cells as "very small". (community report) A larger `size` together with other changes once made guarded objects disappear in a probe; it was not isolated.

Relative sizes by role, from the built-ins. "Ratio" is the zone's `size` divided by the median player-spawn `size` in the same variant.

| Role | `size` median [IQR], range | Ratio to spawn | Share of map |
|---|---|---|---|
| Player spawn | 1.0 [0.85–1.1], 0.75–2.2 | 1 | 7.8% [4.9–14.0] |
| AI spawn (PvE) | 1.2 [1.0–1.25], 1.0–1.3 | 0.92 [0.8–1.0] | 8.6% |
| Side / buffer | 1.0 [0.75–1.0], 0.2–1.3 | 0.8 [0.75–1.0] | 5.8% |
| Treasure | 1.0 [0.8–1.0], 0.45–1.5 | 1.0 [0.8–1.18] | 5.8% |
| SuperTreasure | 1.25 [0.75–1.25], 0.5–1.5 | 1.25 [0.75–1.67] | 5.1% |
| Center | 1.0 [1.0–1.5], 0.35–2.0 | 1.11 [0.67–1.57] | 13.7% [8.3–26.3] |
| Connector | 1.0 [0.75–1.0], 0.7–1.25 | 1.0 [0.8–1.15] | 5.3% |

Rules of thumb:
- Keep mirrored zones (Spawn-A vs Spawn-B, Treasure-1 vs Treasure-2) at **identical** sizes. Asymmetric sizes are one of the commonest fairness bugs.
- A central hub or "hold" zone is usually 1.25 – 1.6× a spawn (Jebus Cross: `Center` 1.55, spawns 1.0).
- In PvE templates the human's `Spawn-Player` is usually at least as big as the AI spawns (1.2 – 1.6 vs 1.2 – 1.25).

### 2.3 `layout` (string, required) and `$.zoneLayouts[]`
- `layout` must equal the `name` of an entry in the same file's top-level `zoneLayouts[]`. All 1021 built-in references resolve locally, and the editor treats a missing one as an **error**. (community report) The game may also ship built-in layouts with these names; this is unverified, so **always define every layout you reference**.
- Layout names are local labels: each file defines its own `zone_layout_center` with its own numbers. Reuse one layout for every zone of the same role.
- Common names: `zone_layout_spawns`, `zone_layout_spawn`, `zone_layout_start_zone`, `zone_layout_ai_spawn`, `zone_layout_sides`, `zone_layout_side_zone`, `zone_layout_treasures`, `zone_layout_treasure_zone`, `zone_layout_supertreasure_zone`, `zone_layout_center`.
- Unused layouts are legal (12 built-in files have one); the editor shows an info note.

Every layout object has exactly these 10 keys, in this order:

| Key | Type | Built-in values (common) | Meaning |
|---|---|---|---|
| `name` | string | `zone_layout_*` | Local ID; unique per file. |
| `obstaclesFill` | float 0–1 | 0.18–0.8 (0.24, 0.36, 0.48, 0.5) | Share of the free area given to obstacles such as trees and mountains (inferred). Higher means denser and more maze-like. |
| `obstaclesFillVoid` | float 0–1 | 0.18–0.85 (0.48, 0.6) | Obstacle density in "void" space that no passage or object needs (inferred). Usually ≥ `obstaclesFill`, but not always. |
| `lakesFill` | float 0–1 | 0.0–0.45 (0.3, 0.2) | Share of the obstacle area turned into water (inferred). |
| `minLakeArea` | int | 5–16 (16) | Smaller water bodies are not created (inferred). |
| `elevationClusterScale` | float | 0.04–1.0 (0.16, 0.128) | Frequency of the plateau-grouping noise; lower values give larger plateaus (inferred). `1.0` always goes with the all-or-nothing modes `[[1,0,0],[1,1,1]]`. |
| `elevationModes` | `[{weight:int, minElevatedFraction, maxElevatedFraction}]` | 1–3 entries; default `[{2,0.2,0.4},{1,0.6,0.8}]` | A mode is picked by weight; that share of the zone is raised (inferred). Need at least one entry with weight > 0, and min ≤ max within [0,1]. |
| `roadClusterArea` | int | 52–160 (160) | Tiles per road-branch node; higher means fewer, longer branches (inferred). |
| `guardedEncounterResourceFractions` | `{countBounds:int[], fractions:float[]}` | `countBounds` is always `[]`; `fractions` is `[0.5]` or `[0.66]` | Share of guarded-group value paid out as resource piles (inferred). Keep `len(fractions) == len(countBounds) + 1`. Spawn layouts lean to 0.66. |
| `ambientPickupDistribution` | `{repulsion, noise, roadAttraction, obstacleAttraction, groupSizeWeights:int[3]}` | repulsion 1.0; noise 0.3/0.4; roadAttraction **0.5** or **−0.3**; obstacleAttraction 0.0; gsw `[4,1,1]` or `[20,2,1]` | Scatter of small unguarded "finds" (inferred). `roadAttraction` > 0 pulls finds toward roads, < 0 pushes them away. `groupSizeWeights` are the weights for groups of 1/2/3 pickups. |

Two families of `ambientPickupDistribution`: PvP templates use `roadAttraction 0.5, groupSizeWeights [4,1,1]`; PvE templates, the Jebus family and Blitz use `roadAttraction -0.3, groupSizeWeights [20,2,1]`.

Proven layout bundles (the editor's presets; copy one and rename it):

| Preset | fill / void | lakes | minLake | ecs | elevationModes | rca | fractions | apd road / gsw / noise |
|---|---|---|---|---|---|---|---|---|
| PvP spawn | 0.48 / 0.48 | 0.2 | 16 | 0.16 | `[2,.2,.4],[1,.6,.8]` | 160 | [0.66] | 0.5 / [4,1,1] / 0.3 |
| PvP side / treasure | 0.48 / 0.48 | 0.3 | 16 | 0.16 | same | 160 | [0.5] | 0.5 / [4,1,1] / 0.3 |
| PvE spawn / side | 0.24 / 0.48 | 0.3 | 16 | 0.16 | same | 160 | [0.66] | −0.3 / [20,2,1] / 0.4 |
| PvE center | 0.36 / 0.6 | 0.3 | 16 | 0.16 | same | 160 | [0.5] | −0.3 / [20,2,1] / 0.3 |
| Small map | 0.55 / 0.55 | 0.3 | 12 | 0.128 | `[1,0,.2],[1,.7,.8]` | 128 | [0.66] | 0.5 / [4,1,1] / 0.3 |

Example layout object (PvP spawn bundle):
```json
{ "name": "zone_layout_spawns", "obstaclesFill": 0.48, "obstaclesFillVoid": 0.48, "lakesFill": 0.2,
  "minLakeArea": 16, "elevationClusterScale": 0.16,
  "elevationModes": [ {"weight": 2, "minElevatedFraction": 0.2, "maxElevatedFraction": 0.4},
                      {"weight": 1, "minElevatedFraction": 0.6, "maxElevatedFraction": 0.8} ],
  "roadClusterArea": 160,
  "guardedEncounterResourceFractions": { "countBounds": [], "fractions": [0.66] },
  "ambientPickupDistribution": { "repulsion": 1.0, "noise": 0.3, "roadAttraction": 0.5,
                                 "obstacleAttraction": 0.0, "groupSizeWeights": [4, 1, 1] } }
```
(community report) Game data also has layout fields that no template uses: `guardedEncounterDencity`, `guardedEncounterSizeDistribution`, `unguardedEncounterDencity`, `ambientPickupDensity` (the misspelling is in the data). Whether templates may set them is unverified.

### 2.4 `crossroadsPosition` (int, conditional)
- Present in all 702 zones with a non-empty `mainObjects` and absent in all 319 zones with `mainObjects: []`. **Rule: write `0` when the zone has main objects; omit the key otherwise.**
- Values: `0` (696 zones) and `1` (6 zones, all named `Spawn-A`: All Around, Harmony ×2, Junction, Staircase, Sworn).
- Meaning: the placement mode of the zone's road hub (the editor hint; inferred). (community report) A probe saw `1` route roads through a convergence point near the central town. A `Crossroads` road endpoint works without this key: 91 zones use `Crossroads` endpoints with the key absent, and 104 with `0`.
- Use `0` unless you have tested `1`.

---

## 3. Main objects (`mainObjects[]`)

The zone's anchor objects: player starts, towns, outposts and arenas. 0 objects in 319 zones, 1 in 493, 2 in 109, 3 in 65, 4 in 25, 5 in 9, and 9 in 1 (OctoJebus `Center`).

### 3.1 Position is identity — order matters
These all refer to a main object by its **0-based index** (a string):
- road endpoint `{"type":"MainObject","args":["N"]}` (this zone only);
- biome `MatchMainObject ["N"]` or `["N","Zone"]`;
- faction `Match ["N"]` or `["N","Zone"]`;
- `"differentFrom: N"` and `"differentFrom: N Zone"`;
- mandatory-content placement rules `{type:"MainObject", args:["N"]}`. These live in shared top-level sets and apply to every zone that uses the set.
- portal placement rules `MainObject` on connections.

Consequences:
- **Put the primary object (the Spawn, or the zone's main City) at index 0.** Built-ins do this everywhere except Harmony, where an owned City is at 0, the Spawn is at 1, and the Spawn carries `isKeyObject: true`.
- Inserting, deleting or reordering objects silently retargets every index reference in this zone **and in other zones** that name it. Rewrite them all, including shared mandatory-content rules.
- Never reference an index that does not exist. Eye of the Storm does this; the editor warns.

### 3.2 `type`
| Value | Count | Use |
|---|---|---|
| `Spawn` | 267 | A player's starting town. Needs `spawn`. Exactly one per player per variant (Anarchy v4 has two per player; the editor warns). |
| `City` | 749 | A neutral town, or a pre-owned one with `owner`. |
| `AbandonedOutpost` | 41 | A capturable outpost without a faction ("ruins"). In built-ins it always has exactly `type, placement, buildingsConstructionSid, guardChance, guardValue, guardWeeklyIncrement` and never a `faction`. |
| `GladiatorArena` | 2 | The "Final Battle" arena (Blitz `SuperTreasure-3`, Jebus Arena `Center`). It requires `gameRules.winConditions.gladiatorArena: true`. The alternative is a connection with `connectionType: "GladiatorArena"` (Helltide, Symmetry). engine: an arena connection needs a non-ramp gate, otherwise generation fails with "Failed to place gladiator arena". |
| `{}` (no type) | 1 | Eye of the Storm anomaly. Never write it. |

### 3.3 Field reference
Canonical key order: `type, spawn, owner, holdCityWinCon, placement, placementArgs, uniformPlacementAnchors, faction, buildingsConstructionSid, buildingsBanSid, initialUnitIncrement, enableWeeklyUnitIncrement, guardChance, guardValue, guardWeeklyIncrement, guardRandomization, removeGuardIfHasOwner, isKeyObject`.

| Field | Type | On | Meaning / values |
|---|---|---|---|
| `type` | string | all | See §3.2. |
| `spawn` | `"Player1".."Player8"` | Spawn | Which player starts here. Must be in `$.spawnInfos[].spawn`. The set of Spawn `spawn` values in each variant should equal `spawnInfos`. Do not put `spawn` on a City (Maneuvers does; it is probably meant as `owner`). |
| `owner` | `"PlayerN"` | City | The town starts owned by that player. 51 uses (Fair'n Square, Harmony, Helltide, Horns, Mix, Exodus…). Must be in `spawnInfos`. |
| `holdCityWinCon` | `true` | City / Spawn / Arena | The target of the city-hold win condition. Pair it with `winConditions.cityHold: true`; the editor warns if `cityHold` is on and no object is flagged. 14 uses. |
| `placement` | enum | all | `Uniform` (790), `Center` (198), `Connection` (63), `NearZone` (2). Absent in 7 objects; the default is probably `Uniform` (inferred). Always write it. §3.4. |
| `placementArgs` | string[] | optional | Depends on `placement`. §3.4. |
| `uniformPlacementAnchors` | `[{type:"Zone", weight:1.0, zoneName}]` | Uniform | Biases the random position toward the borders with the named zones (inferred). Only Jebus Cross uses it. |
| `faction` | `{type, args}` | City / Spawn / Arena | §3.5. Absent means random (inferred). On a Spawn, absent means the player's lobby choice (inferred). |
| `buildingsConstructionSid` | string | all | The pre-built buildings preset (game data). §3.6. |
| `buildingsBanSid` | string | City | Banned-buildings list (game data). Only `exodus_poor_buildings_banlist` (Exodus). |
| `guardChance` | float 0–1 | all | Probability that the object gets a guard (inferred). Values 0.0, 0.5, 1.0; the int `1` also appears. |
| `guardValue` | int | all | Guard army value (an army-value budget, not a creature count). 0 – 60 000. If `guardValue` is present without `guardChance`, the default chance is probably 1.0 (inferred). |
| `guardWeeklyIncrement` | float | all | Weekly guard growth: 0.05, 0.1, 0.15, 0.2, 0.5. (community report) Compounding ×(1+x) per week. |
| `guardRandomization` | float | City | Per-object override of the zone spread. Always 0.2; 61 unowned satellite towns in PvE templates. |
| `removeGuardIfHasOwner` | `true` | Spawn / City | Drops the guard when the object has an owner. Put it on every guarded Spawn and owned City. On unowned Cities it is harmless and redundant (122 cases). |
| `isKeyObject` | `true` | Spawn | Only Harmony, where the Spawn is at index 1. (official Notion glossary) "Key Object" is the zone's main castle, which the AI prioritises. |
| `initialUnitIncrement` | int | City | Shamrock center Cities only (`2`): the initial garrison-growth multiplier (inferred). |
| `enableWeeklyUnitIncrement` | `true` | City | Shamrock center Cities only: the neutral garrison grows weekly (inferred). |

(community report) The engine also knows `isStartCity` and `weekOneOnlyModificatorGrowth`; no built-in uses them.

### 3.4 Placement and `placementArgs`

| `placement` | `placementArgs` | Meaning |
|---|---|---|
| `Uniform` | absent, `[]`, or the triple `["<bool>","<float>","<int>"]` | A random point in the zone, optionally shaped by the triple. |
| `Center` | absent, `[]`, or the same triple (e.g. `["true","1","3"]`) | At the zone centre. |
| `Connection` | `["<connection name>"]`, optionally followed by the triple | Next to the gate of that connection. engine: the connection must touch this zone, must be `Direct` (or `GladiatorArena`), and must get a real ground gate. `Default`, `Portal` and `Proximity` are rejected, and a `Direct` that falls back to a portal fails. All 63 built-in uses point at `Direct` connections. Unnamed connections cannot be used. |
| `NearZone` | `["<zone name>"]` | Near the border with that zone, which should be adjacent. Only Christmas Tree uses it (2 owned Cities). |

The triple (the editor calls its parts "anchored, pull, margin"; meanings inferred):
- `[0]` `"true"` / `"false"`. `true` positions relative to the zone itself; it is used on the primary object, index 0. `false` positions relative to the primary object; it is used on index ≥ 1. In the data `true` never appears at index ≥ 1 and `false` never at index 0.
- `[1]` float −1…1: pull. Positive pulls toward the centre/anchor; negative pushes toward the edge or away. `false` always goes with ≤ 0.
- `[2]` int (0, 2, 3, 4): minimum margin in cells.

Observed triples:
- primary object: `true,0.7,0`, `true,0.7,3`, `true,0.0,2`, `true,0.8,2`;
- satellite towns: `false,-0.8,4`, `false,-0.4,3`, `false,-0.8,3`, `false,-1,4`;
- Center: `true,1,3`.

Example: Jebus Cross `Spawn-A` Spawn `["true","0.7","0"]`, its poor town `["false","-0.4","3"]`.

### 3.5 Faction rules (`faction: {type, args}`)
Faction IDs (lowercase): `human` (Temple), `undead` (Necropolis), `nature` (Grove), `dungeon` (Dungeon), `demon` (Hive), `unfrozen` (Schism). Zookeeper writes `"Nature"` capitalised; do not copy that.

| Rule | `type` | `args` | Meaning |
|---|---|---|---|
| Random / any | `FromList` | `[]` | Any faction. |
| From a list | `FromList` | `["human","undead"]` | Random from the listed IDs. |
| Same as object N of this zone | `Match` | `["0"]` | Copy the faction of main object N in this zone. 43 spawn-zone satellites and **all 39 owned Cities** in spawn zones use `["0"]`. |
| Same as object N of another zone | `Match` | `["0","Spawn-B"]` | Copy from another zone (e.g. give a side town the nearest player's faction, or the opponent's). |
| Not the same as object N here | `FromList` | `["differentFrom: 1"]` | Exclude the faction of object N in this zone. |
| Not the same as object N there | `FromList` | `["differentFrom: 0 Spawn-A"]` | Exclude the faction of object N in that zone. |
| Combined | `FromList` | `["human","nature","differentFrom: 0 Spawn-A","differentFrom: 0 Spawn-B"]` | Literals first, then clauses. Every clause applies; use one clause per array element. |

Grammar: `differentFrom: <index>` or `differentFrom: <index> <zoneName>`, with exactly one space after the colon and one between index and zone name. Faction clauses **always include the index**; the zone-only form is a biome feature (§4).
- (community report) An in-game probe confirmed that a town with `differentFrom: 0 Spawn-A` and `differentFrom: 0 Spawn-B` got a faction different from both players.
- Typical pattern: a neutral Center town gets `differentFrom: 0` for every player's Spawn, so it is never a player's own faction.
- Do not create `Match` cycles (A copies B, B copies A); built-ins have none. Do not point a `Match` at the object itself.
- No built-in faction rule joins clauses with commas. Comma-joined strings appear only in Symphony biomes (§4).

### 3.6 `buildingsConstructionSid`
A game-data preset ID; the template cannot define new ones. The names imply a wealth ladder (inferred from names; definitions are not in the template):

`extra_poor` (1) < `poor` (339) < `medium` (26) < `default` (221) < `rich` (96) < `extra_rich` (19) < `ultra_rich` (3) < `full` (3), each with the suffix `_buildings_construction`.

Special presets: `bank_buildings_construction`, `bank_and_gm_buildings_construction`, `army_buildings_construction`, `siege_buildings_construction`. Template-specific presets: `arcade_*`, `jebus_cross_*`, `jebus_tournament_*`, `chosen_one_*` (`_up_1/2/3`), `massacre_*`, `exodus_*`, `sprint_green/orange_*`.

Typical use: player Spawn → `default` or absent (absent on 145 of 222); satellite towns → `poor`; treasure towns → `poor` / `medium`; center and supertreasure towns → `rich`.

### 3.7 Typical main-object settings by role (built-in medians and modes)

| Object (role, index) | n | placement (args) | buildings | guardChance | guardValue median [IQR] | weekly | other |
|---|---|---|---|---|---|---|---|
| Spawn, player zone, idx 0 | 222 | Uniform, no args (115); Center (41); `true,0.7,3` / `true,0.0,2` / `true,0.7,0` | absent (145) / default (60) | 0.5 (117) / absent (67) / 1.0 (38) | 2 000 [2 000–4 000] | 0.2 / 0.1 | `removeGuardIfHasOwner: true` whenever guarded; no `faction` |
| Spawn, PvE AI zone, idx 0 | 43 | Uniform (none or `true,0.7,0`) | default (39) | 1.0 (38) | 25 000 [25 000–30 000] | 0.1 | `removeGuardIfHasOwner: true` |
| City, spawn-zone satellite, unowned | 132 | Uniform `false,-0.8,4` (46) / none (32) / `false,-0.4,3` (20) | poor (92) | 0.5 (90) | 2 000 [2 000–3 000] | 0.2 / 0.1 | faction `Match ["0"]` (43) or absent |
| City, spawn-zone satellite, owned | 39 | Uniform `false,-0.8,4` / `false,-0.0,0` | poor or absent | often none | 2 000 if any | – | `owner` = that player; always `Match ["0"]` |
| City, side/buffer, idx 0 | 123 | Uniform (none, `true,0.7,0`, `true,0.8,2`) | default (66) | 1.0 (77) / 0.5 (37) | 15 000 [5 000–16 875] | 0.1 | faction `Match ["0","Spawn-X"]` (nearest player) or `differentFrom` |
| City, treasure, idx 0 | 148 | Center (71) / Uniform (69) | poor (76) / default / medium | 0.5 (100) / 1.0 (48) | 3 000 [3 000–6 500] | 0.2 | faction absent (95) or `Match ["0","Spawn-X"]` |
| City, supertreasure | 24 | Uniform / Center | rich (20) | 0.5 | 3 000 – 10 000 | 0.2 / 0.1 | – |
| City, center, idx 0 | 35 | Center (21) / Uniform | rich (16) | 1.0 (15) / absent (17) | 15 000 – 20 000 (max 45 000) | 0.1 | faction `FromList` with `differentFrom: 0 <each player zone>` or `[]` |
| City, center, idx ≥ 1 | 58 | Uniform `false,-1,4` / Connection | poor (32) | 0.5 (46) | 10 000 / 7 500 | 0.1 | `differentFrom: 0 Spawn-X` or `differentFrom: 0` |
| City with `holdCityWinCon` | 11 | Center (7) / Uniform (4) | rich / special | absent or 1.0 | 15 000 – 45 000 | 0.1 | faction `[]` or excludes every player |
| AbandonedOutpost | 41 | Center (26) / Uniform (15) | varies | 1.0 (36) / 0.5 (5) | 10 000 [5 000–30 000] | 0.2 (23) / 0.1 (12) / 0.05 (6) | no faction, no args |

---

## 4. Biomes: `zoneBiome`, `contentBiome`, `metaObjectsBiome`

All three are required in every zone, each shaped `{"type": ..., "args": [...]}`.
- `zoneBiome`: the ground terrain.
- `contentBiome`: the biome flavour of content objects (inferred).
- `metaObjectsBiome`: obstacles and decoration (inferred).

They are identical in 795 of 1021 zones; to keep it simple, give all three the same rule.

Biome IDs (case-sensitive): `Grass`, `Sand`, `Dirt`, `Snow`, `Lava`, `Autumn`, `Deathland`.

| Rule | `type` | `args` | Meaning |
|---|---|---|---|
| Same as town | `MatchMainObject` | `["0"]` | The native biome of main object 0's faction. (community report) Probes confirm terrain follows the town faction. Default for every spawn zone (223/224). |
| Same as another zone's object | `MatchMainObject` | `["0","Spawn-A2"]` | Same, but from another zone's object (Mix only). |
| Same as zone | `MatchZone` | `["Spawn-A"]` | The same biome as that zone. Self-reference is allowed (Blitz, Infinity `contentBiome`); it presumably means "same as my own zoneBiome". |
| From list | `FromList` | `["Sand"]` / `["Grass","Snow"]` | Random from the literals. (community report) An explicit biome overrides the faction's native terrain. |
| Any | `FromList` | `[]` | Any biome. |
| Exclusion | `FromList` | `["Grass","Lava","differentFrom: Spawn-A"]` | Literals first, then clauses. |

Exclusion clause grammar for biomes:
- `differentFrom: <zoneName>`: not the biome of that zone.
- `differentFrom: <index> <zoneName>`: not the biome of main object `<index>` of that zone (as in Fair'n Square `Treasure-1`: `["differentFrom: 0 Spawn-A","differentFrom: 0 Spawn-D"]`).
- The own-zone form `differentFrom: <index>` never occurs in biomes.

**Comma-joined clauses.** Symphony packs two clauses into one string with a trailing space, e.g. `"differentFrom: Spawn-A, differentFrom: Zone-2 "`, in all three fields of 24 zones. The editor splits on commas to validate. Whether the engine splits, keeps the first clause, or ignores the string is unverified. **Always write one clause per array element.**

Pitfalls:
- `MatchMainObject` in a zone with no main objects points at nothing (Eye of the Storm does this; the editor warns). Use `FromList` or `MatchZone` for empty zones.
- An empty `MatchZone []` appears 6 times in built-ins (`contentBiome`); never write it.
- No `MatchZone` chains exist in built-ins. Point at a zone whose biome is already decided.

Typical biome rules by role:

| Role | Most common rule (zone / content / meta) |
|---|---|
| Spawn (human or AI) | MMO `["0"]` ×3 |
| Side / buffer | MMO ×3 (105), FL ×3 (45), MZ nearest spawn ×3 (35) |
| Treasure | MMO ×3 (76), FL + MMO + MMO (46), FL ×3 (45), FL + MZ + MZ (20) |
| SuperTreasure | FL ×3 (43); often `[]` or literals minus `differentFrom` the spawns |
| Center | FL ×3 (15), FL + MMO + MMO (14), MMO ×3 (12). Jebus centre: `["Sand"]`. |
| Empty zones (no objects) | FL ×3 or FL + MZ + MZ |

(MMO = MatchMainObject, MZ = MatchZone, FL = FromList.)

---

## 5. Zone guard settings

These govern the neutral guards on the zone's **random and mandatory content**. engine: passage (connection) guards use only the connection's own fields, never the zone's distribution. The editor also says passage guards always attack.

| Field | Type | Built-in values | Meaning |
|---|---|---|---|
| `guardMultiplier` | float | 0.1–5.0; **1.0** (309), **1.6** (184), 1.4 (113), 2.0 (71) | Scales content-guard strength. (community report) Probes confirm it does not affect connection guards. |
| `guardWeeklyIncrement` | float | 0.05, 0.1, 0.15, 0.2 (0.2 most common) | Weekly guard growth. (community report) Compounding ×(1+x) per week; a test at 1.0 doubled guards weekly. |
| `guardCutoffValue` | int | 0, 1000, **1500** (629), 2000, 2500, 3000, 3500 | engine: an encounter guard is placed only if its strength reaches this value; weaker guards are dropped and the object is left unguarded. `0` keeps every guard (Blitz). |
| `guardRandomization` | float | **always 0.05** | ± spread of each guard's strength. (community report) 0.25 visibly varies sizes; 0.5 made guarded objects disappear. Keep it at 0.05 and never above 0.25. |
| `diplomacyModifier` | float | **−0.5** (933), −0.25 (88: Blitz, Chosen One, Massacre, some Countdown/Infinity/Last Fortress/Mayhem zones) | How the Diplomacy skill affects this zone's guards (inferred). The editor hint says −0.5 is normal and −0.25 is a weaker penalty. Use −0.5. |
| `guardReactionDistribution` | int[6] | see below | Weights for each guard's disposition tier. |
| `encounterHolesSettings` | `{affectedEncounters: float, twoHoleEncounters: float}` | `{0.0, 0.0}` (858) or `{0.66, 0.66}` (163: every zone of Anarchy and Maze) | Share of guarded encounters that get a bypass opening in their obstacle ring, and the share of those with two openings (inferred). Only Anarchy has `gameRules.encounterHoles: true`; the zone values probably do nothing without it (unverified). Default `{0.0, 0.0}`. |

**`guardReactionDistribution`**: exactly 6 non-negative numbers, used as relative weights (sums range from 5 to 214). engine: each content guard's reaction is rolled from these weights. The slots, in enum order:

| Index | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Reaction | Aggressive | Negative (hostile) | Common | Friendly | Peaceful | Docile |

- engine: an array that is not length 6 logs a config error, and the runtime default `[1,1,1,1,1,0]` is used.
- (community report) The tier sets readiness to flee or join, not strength. Tiers 0–4 join only a hero with Diplomacy; tier 5 can join without it. Connection guards ignore this array.
- (community report) The native type is float[], but every built-in uses ints; write ints.
- All zeros is meaningless; the editor warns.

Common vectors:

| Vector | Feel | Typical use |
|---|---|---|
| `[2,2,1,1,0,0]` | mixed, mild | PvP spawns (93 of 224) |
| `[3,2,0,0,0,0]` | hostile | treasure (75), center, supertreasure |
| `[120,60,20,10,4,0]` | mostly hostile, a few friendly | sides (46), treasure, center |
| `[80,30,10,10,3,0]` | similar | sides |
| `[60,20,10,10,2,0]`, `[60,20,10,5,2,0]` | hostile | PvE AI spawns |
| `[40,20,10,5,2,0]` | hostile | PvE human spawn, Jebus center |
| `[6,2,1,0,0,0]` | hostile | Highway/Staircase spawns |
| `[1,1,4,4,2,1]` | friendly, some free joins | every zone of Anarchy, Maze, Full Hire |
| `[0,10,10,10,10,0]` | never aggressive | Jebus `Side-C/D` |

Typical zone guard settings by role (median or mode; n = zones):

| Role (n) | guardMultiplier median [IQR] | cutoff (mode, next) | weekly (mode) | reaction (top) | diplomacy |
|---|---|---|---|---|---|
| Player spawn (224) | 1.0 [1.0–1.0], 0.6–1.8 | 1500 (167), 2500 | 0.2 (116), 0.1 (78) | `[2,2,1,1,0,0]` | −0.5 |
| PvE AI spawn (43) | 0.85 [0.85–1.0] | 2000 (22), 2500 (16) | 0.15 (38) | `[60,20,10,10,2,0]` | −0.5 |
| PvE human spawn (5 `Spawn-Player`) | 1.0 – 1.3 | 3000 (5/5) | 0.15 (5/5) | `[40,20,10,5,2,0]` | −0.5 |
| Side / buffer (209) | 1.3 [1.0–1.6] | 2000 (83), 1500 (58), 1000 (45) | 0.15 (101), 0.2 (80) | `[120,60,20,10,4,0]` | −0.5 |
| Treasure (212) | 1.6 [1.5–1.8], max 3.0 | 1500 (151) | 0.2 (97) | `[3,2,0,0,0,0]` | −0.5 |
| SuperTreasure (70) | 1.6 [1.6–3.0], max 5.0 | 1500 (59) | 0.2 (40) | `[1,1,4,4,2,1]` / `[3,2,0,0,0,0]` | −0.5 |
| Center (55) | 1.6 [1.55–1.8], max 3.5 | 2500 (21), 1500 (15) | 0.2 (33) | `[3,2,0,0,0,0]` / `[120,60,20,10,4,0]` | −0.5 |
| Connector (49) | 1.4 [1.0–1.4] | 1500 (47) | 0.2 / 0.1 | `[1,1,4,4,2,1]` / `[2,2,1,1,0,0]` | −0.5 |

`guardRandomization` is 0.05 in every role. A probe-based community tool maps HotA "monster strength" to `guardMultiplier ≈ 0.7 + 0.3·s` (community report). (community report) One tool reports that lowering a spawn's `guardCutoffValue` from 2000 to 1500 fixed "AI weaker on custom templates".

---

## 6. Random-hire arrays (per creature tier)

Three parallel arrays, **always exactly 7 entries**; index *i* = creature tier *i+1* (inferred, strong; the sids `random_hire_1..7` exist). They tune "random hire" dwellings placed in this zone. The dwellings themselves come from content (e.g. `basic_content_list_building_random_hires`), not from these arrays.

| Field | Type | Meaning (editor hints; inferred) | Built-ins |
|---|---|---|---|
| `randomHireEnableWeeklyUnitIncrement` | bool[7] | The dwelling restocks every week. | all-true (985), all-false (36) |
| `randomHireEnableModificatorWeeklyUnitIncrement` | bool[7] | Growth bonuses and modifiers (weeks, buildings) apply to the restock. | **always all-true** |
| `randomHireInitialUnitIncrement` | int[7] | Weeks of growth already in stock at game start. | `[1×7]` (961), `[2×7]` (26), `[3×7]` (24), `[4×7]` (8), `[6,5,5,4,4,3,3]` (2) |

Patterns:
- Default for every role: `[true×7]`, `[true×7]`, `[1×7]`.
- Weekly growth off is always paired with initial ≥ 2: a fixed, non-renewing stock (Arcade and Universe at 3; All Around satellites at 4; Infinity centers `[6,5,5,4,4,3,3]`).
- To make a zone's hires richer but still renewing, raise the initial stock (Blitz spawns, sides and treasures at 2; Jebus `Side-C/D` at 2–3).
- Wrong lengths are an editor **error**.

---

## 7. Roads inside a zone (`roads[]`)

Roads are drawn only where zone `roads[]` say so. engine: the connection-level `road` flag is not read by the inspected generator code (community tools agree). It is still conventional to set `road: true` on connections that zone roads use.

Item shape: `{"type": "Stone"|"Dirt", "from": <endpoint>, "to": <endpoint>}`. Key order: `type, from, to`. There are 2 454 `Stone` and 142 `Dirt` roads. (patch notes) Dirt roads mark start-zone exits in Miracle.

Endpoint types:

| Endpoint | JSON | Points at |
|---|---|---|
| `MainObject` | `{"type":"MainObject","args":["0"]}` | Main object by index in **this** zone. |
| `Connection` | `{"type":"Connection","args":["Spawn-A-Center"]}` | The gate or portal of a **named** connection that touches this zone. engine: unknown names, connections that do not touch this zone, and `Proximity` connections are rejected. Built-in road targets: Direct 1308, Default 709, Portal 133, GladiatorArena 4, Proximity 0. |
| `Crossroads` | `{"type":"Crossroads"}` | The zone's implicit road hub. **No `args` key at all.** One hub per zone. |
| `MandatoryContent` | `{"type":"MandatoryContent","args":["name_mine_gold"]}` | A mandatory-content item whose `name` label is in one of this zone's `mandatoryContent` sets. Only used as `to`. |

Common patterns (counts are zones):
- Town zone: `MainObject 0 → Connection X` for each passable exit. Treasure 123, spawn 98, side 69.
- Spawn with satellites: the above plus `MainObject 0 → MainObject N` for each satellite town (76), sometimes `MainObject 0 → MandatoryContent <mine>` (14).
- Hub: `MainObject 0 → Crossroads`, then `Crossroads → Connection X` per exit. Used by AI spawns, sides and spawns.
- Empty pass-through zone: `Crossroads → Connection X` per exit, or `Connection A → Connection B`.
- No roads at all: 152 zones (empty treasure, supertreasure and "other" zones). Maze has no roads anywhere. Roads are optional.

Pitfalls:
- An unnamed connection cannot be a road target. Name every connection you want a road to.
- Renaming a connection or a mandatory-content label breaks every road that references it; rewrite them.
- Built-ins contain 10 dangling road `Connection` names (All Around, Nuclear, Symphony). Do not copy them.
- Duplicate identical roads exist (Anarchy, Mayhem); they are harmless but pointless.

---

## 8. Simultaneous turns (zone-graph aspect)

No zone field controls simultaneous turns. (official FAQ) Simultaneous turns end "when the players can meet each other". (patch notes) The game checks adjacent zones to decide when to interrupt them. So the zone graph decides it (inferred):
- Tournament templates keep the two halves joined only by `Proximity` links, so players never meet on the map.
- Connections carry a `simTurnSquad` flag (509 built-in uses). engine: the inspected generator code does not read it; it is kept for compatibility.

Connections are covered in the connections reference.

---

## 9. Role recipes

### 9.1 Complete PvP player-start zone (1v1, medium map)
Economy values are corpus medians; tune them with the economy reference.
```json
{
  "name": "Spawn-A", "size": 1.0, "layout": "zone_layout_spawns",
  "zoneBiome": {"type": "MatchMainObject", "args": ["0"]},
  "contentBiome": {"type": "MatchMainObject", "args": ["0"]},
  "metaObjectsBiome": {"type": "MatchMainObject", "args": ["0"]},
  "mainObjects": [
    {"type": "Spawn", "spawn": "Player1", "placement": "Uniform", "placementArgs": ["true", "0.7", "0"],
     "buildingsConstructionSid": "default_buildings_construction",
     "guardChance": 0.5, "guardValue": 3000, "guardWeeklyIncrement": 0.1, "removeGuardIfHasOwner": true},
    {"type": "City", "placement": "Uniform", "placementArgs": ["false", "-0.4", "3"],
     "faction": {"type": "Match", "args": ["0"]},
     "buildingsConstructionSid": "poor_buildings_construction",
     "guardChance": 0.5, "guardValue": 2000, "guardWeeklyIncrement": 0.1}
  ],
  "crossroadsPosition": 0,
  "roads": [
    {"type": "Stone", "from": {"type": "MainObject", "args": ["0"]}, "to": {"type": "MainObject", "args": ["1"]}},
    {"type": "Stone", "from": {"type": "MainObject", "args": ["0"]}, "to": {"type": "Connection", "args": ["Spawn-A-Treasure-A"]}},
    {"type": "Stone", "from": {"type": "MainObject", "args": ["0"]}, "to": {"type": "Connection", "args": ["Spawn-A-Center"]}}
  ],
  "mandatoryContent": ["mandatory_content_spawn"], "contentCountLimits": ["content_limits_spawn"],
  "guardedContentPool": ["classic_template_pool_random_t1_base"],
  "unguardedContentPool": ["classic_template_pool_random_unguarded_t1_base"],
  "resourcesContentPool": ["content_pool_general_resources_start_zone_medium"],
  "guardedContentValue": 250000, "guardedContentValuePerArea": 0,
  "unguardedContentValue": 35000, "unguardedContentValuePerArea": 0,
  "resourcesValue": 20000, "resourcesValuePerArea": 0,
  "randomHireEnableWeeklyUnitIncrement": [true, true, true, true, true, true, true],
  "randomHireEnableModificatorWeeklyUnitIncrement": [true, true, true, true, true, true, true],
  "randomHireInitialUnitIncrement": [1, 1, 1, 1, 1, 1, 1],
  "diplomacyModifier": -0.5, "guardReactionDistribution": [2, 2, 1, 1, 0, 0],
  "guardMultiplier": 1.0, "guardRandomization": 0.05, "guardWeeklyIncrement": 0.2,
  "guardCutoffValue": 1500,
  "encounterHolesSettings": {"affectedEncounters": 0.0, "twoHoleEncounters": 0.0}
}
```
The mirrored `Spawn-B` must be identical except for `name`, `spawn` (`Player2`) and the connection names.

### 9.2 Deltas for other roles
Start from 9.1 and change only these keys.

**Treasure / side-treasure zone (one per player, between spawn and center)**
- `size` 1.0 (0.8–1.0); `layout` a treasure/side layout (fill 0.48, fractions [0.5]).
- Biomes: `FromList []` ×3, or `MatchMainObject ["0"]` if it has a town.
- `mainObjects`: `[]`, or one City `{placement:"Center", faction absent or Match ["0","Spawn-A"], buildingsConstructionSid:"poor_buildings_construction", guardChance:0.5, guardValue:3000, guardWeeklyIncrement:0.2}`.
- `crossroadsPosition`: only if it has objects.
- `roads`: `MainObject 0 → Connection` per exit, or `Crossroads → Connection` when empty.
- Guards: `guardMultiplier 1.6`, `guardCutoffValue 1500`, `guardWeeklyIncrement 0.2`, `guardReactionDistribution [3,2,0,0,0,0]`.

**Side / buffer zone (between two players, or flanking a spawn)**
- `size` 0.75–1.0 (about 0.8× a spawn).
- Town (if any) at idx 0: `Uniform`, `default_buildings_construction`, `guardChance 1.0`, `guardValue ~15000`, `guardWeeklyIncrement 0.1`. Faction `Match ["0","Spawn-A"]` (the nearer player) or `differentFrom` both players.
- Biome: `MatchMainObject ["0"]`, or `MatchZone ["Spawn-A"]` to blend with the nearer player.
- Guards: `guardMultiplier 1.3`, `guardCutoffValue 2000`, `guardWeeklyIncrement 0.15`, `guardReactionDistribution [120,60,20,10,4,0]`.

**Center zone (shared, richest; contested by all players)**
- `size` 1.25–1.6 (1.1–1.6× a spawn; Jebus 1.55); `layout` a center layout (fill 0.36/void 0.6 in PvE, or the PvP bundle).
- Biome: `FromList` with one literal (e.g. `["Sand"]`) or `[]`; content and meta often `MatchMainObject ["0"]`.
- Main town idx 0: `placement:"Center"`, `buildingsConstructionSid:"rich_buildings_construction"`, `guardChance 1.0`, `guardValue 15000–25000`, `guardWeeklyIncrement 0.1`.
- Faction: `FromList ["differentFrom: 0 Spawn-A","differentFrom: 0 Spawn-B"]`.
- For a city-hold map, add `holdCityWinCon:true` and set `winConditions.cityHold`.
- Guards: `guardMultiplier 1.6`, `guardCutoffValue 2500`, `guardWeeklyIncrement 0.2`, `guardReactionDistribution [3,2,0,0,0,0]` (or `[40,20,10,5,2,0]`).

**SuperTreasure zone**
- `size` 1.25; `mainObjects` usually `[]` (45/70); otherwise a `rich` City with `guardChance 0.5`.
- Biome `FromList []`; `roads` often `[]`.
- Guards: `guardMultiplier 1.6` (up to 3.0–5.0 for "vault" zones), cutoff 1500, weekly 0.2.

**Connector / hallway (thin pass-through)**
- `size` 0.75–1.0; usually no objects.
- `roads`: `Connection A → Connection B` or via `Crossroads`.
- Guards: `guardMultiplier 1.0–1.4`, cutoff 1500.

**PvE AI start zone (`Spawn-1..N` vs human `Spawn-Player`)**
- `size` 1.2–1.25; layout `zone_layout_spawns` or `zone_layout_ai_spawn`.
- Spawn: `Uniform`, `default_buildings_construction`, `guardChance 1.0`, `guardValue 25000–30000`, `guardWeeklyIncrement 0.1`, `removeGuardIfHasOwner:true`.
- Often one satellite City with `Match ["0"]`, `poor`, and `guardChance 0.0` or `0.5`.
- Guards: `guardMultiplier 0.85`, `guardCutoffValue 2000`, `guardWeeklyIncrement 0.15`, `guardReactionDistribution [60,20,10,10,2,0]` or `[100,30,10,10,2,0]`.
- The human `Spawn-Player` zone gets size 1.2–1.6, `guardMultiplier 1.0–1.3`, cutoff 3000, weekly 0.15 and `[40,20,10,5,2,0]`.
- Whether a slot is human or AI is decided in the lobby, not by the template (inferred). The PvE convention is Player1 = human.

**Pre-owned extra town (Harmony / Fair'n Square style)**
- Add a City with `owner:"Player1"`, `faction: Match ["0"]` (the owner's Spawn) and `removeGuardIfHasOwner:true`, or no guard fields.
- Place it with Uniform `["false","-0.8","4"]`, or `Connection [<a Direct connection of this zone>]`.

**Outpost zone**
- One `AbandonedOutpost` with `placement:"Center"`, `buildingsConstructionSid` (poor or rich), `guardChance 1.0`, `guardValue 10000–30000`, `guardWeeklyIncrement 0.1–0.2`. No `faction`, no `placementArgs`.

---

## 10. Common mistakes (checklist)

Structure and references:
1. `layout` names a layout missing from `$.zoneLayouts` (editor **error**). Define every layout you use, and do not leave unused ones.
2. Two zones in one variant share a `name` (**error**).
3. `size` ≤ 0 (**error**), or mirrored zones with different sizes (unfair).
4. A Spawn without `spawn`, a `spawn`/`owner` not in `spawnInfos`, or a player with no Spawn in some variant (**error**). Every variant needs one Spawn per player.
5. `spawn` written on a City where `owner` was meant.
6. `crossroadsPosition` written on an empty zone, or missing on a zone with objects. Use `0`.

Index references:
7. Index references broken by reordering or deleting `mainObjects` (roads, `MatchMainObject`, `Match`, `differentFrom: N`, and shared mandatory-content `MainObject` rules). The primary object belongs at index 0.
8. `MatchMainObject ["0"]` or a road from `MainObject 0` in a zone with no main objects.

Rule syntax:
9. Faction `differentFrom` without an index (`differentFrom: Spawn-A` is the **biome** form).
10. Missing or extra spaces in a clause, or comma-joined clauses; use one clause per element.
11. Capitalised faction IDs (`"Nature"`) or lowercase biome IDs (`"grass"`).
12. A `Match` faction rule that points at itself or forms a cycle.
13. Numbers instead of strings in `args` / `placementArgs` (`[0]` instead of `["0"]`).

Placement:
14. `placement: "Connection"` pointing at an unnamed, `Default`, `Portal` or `Proximity` connection, or at one that does not touch the zone. engine: only a touching `Direct` (or `GladiatorArena`) connection with a real gate works.
15. `NearZone` naming a non-adjacent zone. The `placementArgs` triple with `true` on a satellite object, or `false` on index 0, departs from every built-in.

Guards:
16. `guardReactionDistribution` not of length 6, or all zeros. engine: the default `[1,1,1,1,1,0]` is used.
17. Random-hire arrays not of length 7 (**error**).
18. Zone `guardRandomization` > 0.25. (community report) It breaks placement; keep 0.05.
19. `guardCutoffValue` set above all content guard values, which unintentionally strips every content guard.
20. Expecting the zone's `guardMultiplier` or `guardReactionDistribution` to change passage guards. They do not; set the connection's `guardValue` instead.
21. Non-zero `encounterHolesSettings` without `gameRules.encounterHoles: true`; probably no effect.

Roads:
22. A road to an unnamed or `Proximity` connection, or to a connection of another zone.
23. A road to a `MandatoryContent` label that is not in this zone's sets.
24. `Crossroads` endpoints with an `args` key.
25. Relying on connection `road: true` alone; zone `roads[]` draws the roads.

Win conditions and topology:
26. A `GladiatorArena` object without `winConditions.gladiatorArena: true`, or `holdCityWinCon` without `cityHold`.
27. Too many direct neighbours for one zone. (community report) The editor warns above 6, and the game replaces passages it cannot build with portals; keep linked zones adjacent-friendly.
28. Zones that are too small (under about 500 cells; median about 1 500). Size the map for about 1 500 tiles per zone.

---

## Sources
- Editor code: `src/core/types.ts`, `src/core/format.ts` (key order), `src/core/validate.ts`, `src/core/ops.ts` (index remapping, defaults), `src/core/newTemplate.ts`, `src/core/presets.ts`, `src/core/model.ts`, `src/ui/Inspector.tsx`, `src/ui/editors.tsx`, `src/ui/pages/LayoutsPage.tsx`, `src/i18n/locales/en.json`.
- Statistics: all 66 built-in templates, recomputed for this file.
- Engine notes (decompiled source): connection, placement and guard-reaction behaviour.
- Community: MurtaghJustin in-game probes, AuroraRMG reverse-engineering, the Khan generator data copy.
