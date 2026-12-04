# Variants and connections

How a template's `variants[]` work, and how to write `variants[].connections[]`: every field, what the generator really does with each connection type, graph rules, and the guard values the built-in templates use.

**Confidence labels.**
- Unmarked: seen in the 66 built-in templates (80 variants, 1696 connections) or in the generator code / editor code.
- **(unverified)**: inferred from data or names, not confirmed.
- **(community report)**: a community in-game test or doc, single source.

---

## 0. Quick rules

1. Every variant is a complete, self-contained map: its own `orientation`, `border`, `river`, `zones`, `connections`. All zone and connection names are scoped to one variant.
2. Each connection needs `from`, `to` (existing zone names in the same variant, never equal) and `connectionType`. Give every passable connection a unique `name` and a `guardValue`.
3. Use `Direct` for normal guarded passages. If the layout cannot make the two zones touch, the generator **silently turns the Direct passage into a portal pair**. Keep the graph close to planar, and keep each zone to 4 or fewer ground neighbours (hubs up to 6–8, only if the zone is large).
4. `Proximity` is a layout-only pull or spacing hint. It creates no passage, no guard and no road.
5. Zone roads reach a passage by connection **name**. An unnamed connection cannot be a road endpoint.
6. All players' spawns must be reachable from one another through passable links (`Direct`, `Default`, `Portal`, `GladiatorArena`). The only exceptions are tournament templates and arena-connection templates.
7. Mirror every player-side link exactly: same type, `guardValue`, `guardWeeklyIncrement` and flags.

---

## 1. Variants

### 1.1 What a variant is

```jsonc
"variants": [
  { "orientation": {…}, "border": {…}, "river": {…}, "zones": [ … ], "connections": [ … ] }
]
```

- `variants` is a required list, never empty. All 80 built-in variants have exactly these 5 keys, in this order.
- **Selection.** The generator picks **one** variant per generated map and resolves zone names against that variant only. The editor UI states the pick is random. A variant has no `name`, `id` or `weight` field, so equal odds is the natural reading **(unverified)**.
- **Count in the built-ins.** 1 variant in 60 files. 3 variants in Arcade, Jebus Cross, Jebus Outcast, Maze and Outcast Tournament. 5 variants in Anarchy.
- **Shared across variants.** Top-level `mandatoryContent`, `contentCountLimits`, `zoneLayouts`, `contentPools`, `contentLists`, `spawnInfos`, `gameRules`, `valueOverrides`. A variant selects these by name, for example a zone's `mandatoryContent: ["mandatory_content_spawn_2"]`.
- **Per variant.** Everything inside the variant. That includes every reference to a zone or connection name: connection `from`/`to`, `guardZone`, zone `roads[]`, mainObject `placementArgs`, `uniformPlacementAnchors`, biome and faction `MatchZone`/`differentFrom` args, and `orientation.zeroAngleZone`.
- **Cross-variant trap.** `mandatoryContent[].content[].rules[]` with `type:"Connection"` is top-level but names a connection. Every variant that uses that content set must contain a connection with that name, touching the zone that uses it.
- **Every player needs a `Spawn` in every variant.** The set of `mainObjects[].spawn` values must equal the `spawnInfos[].spawn` set in each variant.

### 1.2 `orientation` (required dict)

The key order is always `mode, zeroAngleZone, baseAngleMin, baseAngleMax, randomAngleAmplitude, randomAngleStep`. All 6 keys are always present, and all angles are int degrees.

| Field | Type | Values seen | Meaning |
|---|---|---|---|
| `mode` | str | `MinimalBoundingSquare` ×46, `BoundingCircle` ×34 | How the zone-graph layout is fitted onto the square map **(unverified)**. MBS probably picks the rotation that fills the square best. BC treats the layout as a disc, so any rotation fits. |
| `zeroAngleZone` | str (zone name) | `Spawn-A` ×74, plus one each of `SuperTreasure-3`, `AI-1-Spawn`, `Treasure-1`, `Treasure-A1`, `SuperTreasure`, `Spawn-B` | The reference zone whose direction defines angle 0 **(unverified)**. |
| `baseAngleMin` / `baseAngleMax` | int | min 0/45/90/180; max 0/45/90/180/360 | Range for the base rotation **(unverified)**. min ≤ max always holds. |
| `randomAngleAmplitude` | int | 0, 45, 180, 360 | Extra random rotation range **(unverified)**. |
| `randomAngleStep` | int | 0, 90, 180 | Quantisation of the random rotation **(unverified)**. It is 0 exactly when the amplitude is 0. |

The common presets (number of variants using each):

| Preset | n | Use for |
|---|---|---|
| `MinimalBoundingSquare`, `Spawn-A`, 0/0/0/0 | 35 | Fixed layout, no rotation. Most multi-player maps. |
| `BoundingCircle`, `Spawn-A`, 45/45/360/90 | 16 | 1v1 on the diagonal (Jebus family, Exodus): spawn on a 45° diagonal, then a random multiple of 90°. This is the editor's new-template default. |
| `BoundingCircle`, `Spawn-A`, 0/0/0/0 | 10 | Round, hub-shaped maps with no rotation. |
| `MinimalBoundingSquare`, `Spawn-A`, 0/360/45/90 | 6 | Fully random rotation (All Around, Harmony, Junction…). |
| `BoundingCircle`, `Spawn-A`, 0/360/45/90 | 4 | Arcade, Universe. |

- `zeroAngleZone` should name a zone in the same variant. It dangles in 12 built-in variants (Anarchy ×5, Countdown, Hard Place, Last Stand, Nuclear, One for All, Three of a Kind, Yin Yang). All of them use 0/0/0/0, so the game tolerates an unknown name when nothing rotates. In new templates, always name a real zone.
- OctoJebus also has a stray **top-level** `orientation` that differs from its variant's. Do not emit a top-level `orientation`.

### 1.3 `border` (required dict)

The key order is `cornerRadius, obstaclesWidth, obstaclesNoise, waterWidth, waterNoise, waterType`. All keys are always present.

| Field | Type | Values seen (variant counts) | Meaning |
|---|---|---|---|
| `cornerRadius` | float | 0.0 ×56; 0.15–0.4 ×20; 0.7–0.8 ×4 | Rounding of the map corners as a fraction **(unverified)**. 0 is square; 0.7–0.8 is nearly round. |
| `obstaclesWidth` | int | 3 ×74, 4 ×4, 6 ×1, 2 ×1 | Width in tiles of the impassable band along the map edge **(unverified unit)**. |
| `obstaclesNoise` | list of `{amp, freq}` | always 1 entry; amp 0.5/1/2, freq 6/12/8 | Irregularity of the band's inner edge. `amp` can be int or float. |
| `waterWidth` | int | 0 ×77; 3, 4, 6 once each (Crossroads, Helltide, Shamrock) | Width of the water band at the map edge. 0 means none. |
| `waterNoise` | list of `{amp, freq}` | always 1 entry; amp 1, freq 12 ×65 or 1 ×15 | Same structure as `obstaclesNoise`. |
| `waterType` | str | `"water grass"` ×80 (note the space) | Water style. The editor also offers `water sand/death/snow/fallen/dirt` and `lava` **(unverified)**. |

Safe default (the most common preset, 31 variants):

```json
"border": { "cornerRadius": 0.0, "obstaclesWidth": 3, "obstaclesNoise": [{ "amp": 0.5, "freq": 6 }],
            "waterWidth": 0, "waterNoise": [{ "amp": 1, "freq": 12 }], "waterType": "water grass" }
```

### 1.4 `river` (dict; present in all 80 variants)

| Field | Type | Values | Meaning |
|---|---|---|---|
| `createRiverSystem` | bool | true ×79, false ×1 (Sprint) | Whether rivers are generated. |
| `tributarySpacing` | int | 25 everywhere | Spacing between tributaries, probably in tiles **(unverified unit)**. |

Default: `"river": { "createRiverSystem": true, "tributarySpacing": 25 }`.

### 1.5 When to use several variants

| Pattern | Built-in example | What differs between the variants |
|---|---|---|
| Size jitter | Jebus Cross | Only the Center zone `size`: 1.55 / 1.45 / 1.35. |
| Content rotation | Outcast Tournament, Maze, Jebus Outcast | Mandatory-content sets `_1/_2/_3`, pools, which zone gets the Sand biome. |
| Balance tweaks | Arcade | Spawn size 1.25 → 1.1, zone guard multipliers, roads rewired to `Crossroads`, `simTurnSquad` added in v2. |
| Different topology | Anarchy | Entirely different graphs: 15/11/17/20/16 zones and 18/10/34/37/21 connections. |

- In every built-in multi-variant file, `orientation`, `border` and `river` are identical across variants. Variety comes from zones and content.
- Use one variant unless you want replay variety. Each extra variant multiplies validation and balancing work: check spawns, references, connectivity and mirroring **in every variant**.
- Build the extra variants by copying variant 0 and then changing it. Keep zone and connection names identical where the structure is the same, so that shared mandatory-content `Connection` rules still resolve.
- Some built-in variants are asymmetric between players (Jebus Outcast v1/v2 Spawn-B, Maze v2 Spawn-B). Treat that as a bug, not a pattern.

---

## 2. Connections

### 2.1 Shape

The canonical key order, merged from all built-ins:
`name, from, to, connectionType, simTurnSquad, portalPlacementRulesFrom, portalPlacementRulesTo, guardZone, guardValue, guardWeeklyIncrement, guardEscape, guardMatchGroup, guardRandomization, gatePlacement, road, length`

A typical guarded passage:

```json
{ "name": "Spawn-A-Treasure-A", "from": "Spawn-A", "to": "Treasure-A", "connectionType": "Direct",
  "guardValue": 6000, "guardWeeklyIncrement": 0.2, "road": true }
```

### 2.2 Field reference

| Field | Type | Req. | Meaning | Typical |
|---|---|---|---|---|
| `name` | str | strongly recommended | Identifier used by zone roads, `placement:"Connection"` main objects, `Connection` placement rules, and the editor. Optional in the format: 160 of 1696 built-ins are unnamed. Must be unique in the variant: name lookups take the first match. | `"<from>-<to>"` |
| `from`, `to` | str | yes | Zone names in the same variant. `from ≠ to`. A ground passage works in both directions. Direction matters only for `portalPlacementRules{From,To}` and for reading the name. | hub as `from` in hub maps |
| `connectionType` | str enum | yes | `Direct`, `Default`, `Portal`, `Proximity`, `GladiatorArena`. Case-sensitive. If omitted, the code default is `Default`, but always write it. See §2.3. | `Direct` |
| `guardValue` | int | yes for all passable types | Army-value budget of the passage guard. **0 or less = no guard.** Negative values (−2000, −5000, −10000) appear in built-ins. | see §4 |
| `guardWeeklyIncrement` | float | optional | Weekly growth of the passage guard. Compounding: ×(1+x) per week, so 1.0 doubles it every week **(community report)**. If omitted, the zone value is probably used **(unverified)**. | 0.2 (×850), 0.1 (×444), 0.15, 0.05 |
| `guardEscape` | bool | optional | Whether the guard squad can flee. Code default **true**. Built-ins only ever write `false` (747 times, about half of all passable links). | `false` on important chokepoints |
| `guardZone` | str | optional | Preferred **endpoint** zone: the side of the border where the gate and guard go. The generator keeps it only if it equals `from` or `to`; any other value is discarded silently. | omit, or the hub zone |
| `guardMatchGroup` | str | optional | Free-form tag. All connections with the same tag share **one** randomly chosen guard squad. The first in the group picks the squad by `guardValue` and the rest reuse it. Their `guardValue`, `guardWeeklyIncrement`, `guardReaction` and `guardEscape` must be identical, or the generator logs config errors. | `spawn_main_guard` |
| `gatePlacement` | str enum | optional | Where the gate sits on the shared border. `Random` (code default), `Center` (border centroid), or `NearZone` (needs `gatePlacementArgs`). Built-ins use only `Center` (214 times). | `Center` on main lanes |
| `gatePlacementArgs` | list[str] | optional | For `NearZone`: `[zoneName]`, the zone whose graph position the gate is biased toward. An unknown name logs an error and falls back. Not used in any built-in. | — |
| `guardReaction` | str enum | optional | Engine field: `Aggressive`, `Negative`, `Common` (default), `Friendly`, `Peaceful`, `Docile`. Not used in any built-in. Connection guards ignore the zone's `guardReactionDistribution` and always fight **(community report)**. | omit |
| `guardRandomization` | float | optional | Per-guard ± spread, as on zones. It is **not** declared on the generator's Connection class, so its effect on connections is unconfirmed. Built-ins use 0.1–0.25 in 11 files. Never exceed 0.25. | omit |
| `road` | bool | optional | Hint that a road crosses this passage. It is not declared in the generator's Connection class; real roads come from zone `roads[]` (§3.5). Built-ins mostly set `road:true` exactly when the zone roads reference the connection. | `true` on links you route roads through |
| `simTurnSquad` | bool | optional | "Simultaneous-turns boundary" flag. Built-ins only write `true` (509 times, in 51 files), often on links between players' territories or into the contested center (pattern; purpose **unverified**). It is not declared in the generator's Connection class, so its effect is unconfirmed. | `true` on frontier links, mirrored |
| `length` | float | optional | Layout distance target for adjacency-type links (`Direct`, `GladiatorArena`, `Proximity`). Mostly used on `Proximity`. See §2.6. | 0.0–8.0 |
| `portalPlacementRulesFrom` / `…To` | list of rules | optional, Portal only | Where the portal object goes in the `from` / `to` zone. See §2.5. | 1 rule |
| `portalFromEnabled` / `portalToEnabled` | bool | optional | Engine fields, default true. Copied to the portal objects' active flag. Not used in any built-in. | omit |

- Floats are written with a decimal point (`0.2`, `4.0`); `guardValue` is an int.
- Unknown extra keys are harmless to the editor, but do not invent fields.

### 2.3 Connection types: what the generator really does

The engine helpers behind this table:
- `NeedsAdjacency` is true for Direct, GladiatorArena and Proximity. The layout tries to make those zones touch and applies `length`.
- `NeedsGroundConnection` is true for Direct and GladiatorArena.
- `CanHaveGroundConnection` is true for Default, Direct and GladiatorArena. Only these can receive a gate.

| Type | Layout tries to make the zones touch? | Can get a gate (ground passage)? | Effective result | Used in |
|---|---|---|---|---|
| `Direct` | **yes** | yes (required by intent) | A guarded ground gate on the shared border. **If no valid gate can be placed, it becomes a portal pair, silently.** | 57 files, 917 links |
| `Default` | no | yes, opportunistically | A ground gate **if** the zones happen to end up adjacent with a valid gate. **Otherwise a portal pair.** | 13 files, 412 links (8 files use only Default) |
| `Portal` | no | no | Always a pair of linked portals, one in each zone, placed by `portalPlacementRules*`. | 27 files, 187 links (Maze uses nothing else) |
| `Proximity` | **yes** (with `length`) | no | **No passage at all.** It only shapes the layout. It is excluded from zone neighbour lists and is rejected as a road, placement-rule or main-object target. | 31 files, 178 links |
| `GladiatorArena` | yes | yes; needs a non-ramp gate | The gladiator arena object is placed at the gate's guard position instead of a normal guard. **If no arena gate fits, generation fails** with "Failed to place gladiator arena." | Helltide, Symmetry (1 each) |

Consequences:
- **Direct → Portal fallback is silent.** Players often complain about it (editor hint). The fallback happens when zones cannot share a border: too many ground neighbours, a non-planar graph, tiny zones, or zones pushed apart by other constraints.
- Any connection that ends up as an effective portal (a `Portal`, a gate-less `Default` or a failed `Direct`) gets portal objects in both zones, and **the connection's guard squad is placed at both portal ends**.
- `Default` vs `Direct`: use `Direct` when the passage must be on the ground. Use `Default` for "ground if convenient, portal otherwise", typically in big multi-player webs (Expanse, Diamond, Spider, Anarchy). The built-ins show no other difference: Diamond mixes both on identical links.
- `placement:"Connection"` main objects (a town or outpost at a gate) require a **Direct or GladiatorArena** connection that touches the zone and gets a real gate. `Default`, `Portal` and `Proximity` are rejected, and a Direct that fell back to a portal fails too.
- The arena alternative: Blitz and Jebus Arena place the arena as a zone `mainObjects[].type:"GladiatorArena"` instead. Either way, `winConditions.gladiatorArena:true` needs an arena on the map.

### 2.4 Guard fields in practice

- **What `guardValue` buys.** It is an army **value**, not a creature count. The generator fills it with creatures suited to the local biome and faction. Larger values move to higher tiers first, then add stacks (200000 gives about two T7 stacks) **(community report)**.
- **Disabling the guard.** `guardValue: 0` or negative means no guard. Built-ins use 0 (Sand Clover) and −2000/−5000/−10000 for "open" links (King of the Hill, Maneuvers, Madness, Zookeeper, Expanse, Harmony, Mayhem). Prefer `0` for clarity. The community calls an unguarded passage between players a "bugged passage", so do it only on purpose.
- **Weekly growth.** Most built-in links use 0.2 (Classic) or 0.1–0.2 (SingleHero). It compounds: 0.2 gives ×2.07 after 4 weeks **(community report)**.
- **Zone guard settings do not apply.** A zone's `guardMultiplier`, `guardReactionDistribution` and `guardCutoffValue` act on the zone's **content** guards, not on passage guards **(community report; editor UI)**. To make a passage stronger, raise its `guardValue`.
- **`guardZone`.** 160 built-in uses name a zone that does not exist (`Center` on maps without a Center), and 4 name a non-endpoint. All of those are discarded. When you use it, name `from` or `to`; it selects which side's border tiles host the gate and guard.
- **`guardMatchGroup`, the Jebus pattern.** The hub has 5 parallel lanes per spawn. Lane *k* of both spawns carries `spawn_main_guard_k`, so each player meets an identical army on the matching lane. Use one group per "mirror position", never one group for links with different values. In the built-ins **every group has exactly 2 members** (56 groups, all pairs); groups of 3 or more follow from the mechanism but are untested — on 4-player maps prefer pairs (A↔B, C↔D).
- **`guardEscape:false`** stops the guard from fleeing a stronger hero. Built-ins set it on main chokepoints: hub lanes, center entries, duel frontiers.

### 2.5 Portal placement rules

```json
"portalPlacementRulesFrom": [{ "type": "Crossroads", "args": [], "targetMin": 0.25, "targetMax": 0.35, "weight": 2 }],
"portalPlacementRulesTo":   [{ "type": "MainObject", "args": ["0"], "targetMin": 0.2, "targetMax": 0.3, "weight": 2 }]
```

- They have the same grammar as mandatory-content `rules[]`. Engine rule types: `Random, Sid, MainObject, Crossroads, Connection, Road, MandatoryContent`. Built-ins use only `Crossroads` (70), `MainObject` (24) and `Road` (8).
- `From` rules are evaluated in the `from` zone; `To` rules in the `to` zone. If you swap `from` and `to`, swap the rule lists too.
- `MainObject` args: `[index]`, a digit string indexing that endpoint zone's `mainObjects`. It must exist.
- `targetMin`/`targetMax`: normalised distance band, where 0 is at the anchor and 1 is as far as possible within the zone **(unverified scale)**. Weights are 1 or 2.
- A list has 1 or 3 rules and is never empty. Jebus Cross `Portal-C-D` uses Crossroads + MainObject["0"] + Road on both ends.
- Rules are optional: 17 of the 27 portal files never use them. Without rules, the generator places the portal itself.
- Rules apply only to `connectionType:"Portal"`. The editor warns if they are present on another type, and a Direct/Default that falls back to a portal does **not** use them.

### 2.6 `Proximity` and `length`

- A Proximity link makes the layout treat the two zones as linked: it pulls them together, or holds them at a set distance, but creates no gate, portal, guard or road.
- `length` is a target distance in layout units, roughly zone radii **(unverified unit)**. Mayhem proves the geometric meaning: 4 Direct links with `length 4.0` form a square, and 2 Proximity links with `5.657` (4√2) form its diagonals.
- Values seen: 0.0, 0.1, 0.2, 0.25, 0.5, 0.6, 0.75, 0.94, 1.0, 2.0, 2.5, 2.83, 3.0, 4.0, 5.0, 5.66, 8.0. 29 Proximity links omit it.
- Typical uses:

| Goal | Example | length |
|---|---|---|
| Keep the two halves of a tournament map touching, with no passage | Outcast Tournament `Pseudo-Center` (Center-A↔Center-B); Infinity `Pseudo-*` | 0.0 |
| Push the players' spawns far apart | Jebus Cross `Pseudo-A-B` Spawn-A↔Spawn-B | 4.0 |
| | Outcast Tournament `Pseudo-Spawn-A-Spawn-B` | 8.0 |
| Keep a zone near another zone it has no passage to | Jebus Cross Spawn↔Side | omitted |
| | Jebus Outcast, OctoJebus | 0.94 |
| Shape exact geometry | Mayhem square; Exodus Spawn→Center-SuperTreasure | 2.83 |

- Guard fields on Proximity have no gameplay effect: no guard is placed. The editor strips `guardValue`, `road`, `guardWeeklyIncrement`, `guardEscape` and `simTurnSquad` when you switch a link to Proximity. 2 Helltide links carry `guardValue 500000` anyway.
- Name Proximity links `Pseudo-<…>`, as 150 of the 158 named built-in ones are. Make the name match the real endpoints: many built-in `Pseudo-A-C` names are wrong.

### 2.7 Parallel connections (several links between the same pair)

- They are legal and common: 144 zone pairs in the built-ins carry 2–7 links. **N passable connections give N separate guarded passages**, each with its own gate and guard. The editor's "Copy" button exists for exactly this.
- Patterns:
  - A double gate: 2×Direct, as in Exodus, Highway, Infinity.
  - A wide hub front: 5×Direct, `Center-A-Main`, `Center-A-Main-1`…`-4` (Jebus).
  - 7×Direct: Jebus Outcast.
  - A ground passage plus a portal shortcut: Direct + Portal (Madness, Flashback).
  - A passage plus a layout hint: Portal + Proximity (Jebus Cross Side-C↔Side-D).
- Name parallels `<from>-<to>`, `<from>-<to> 2`, `<from>-<to> 3`, or `…-Main-1…`. Avoid a bare `-1`/`-2` suffix when zone names already end in digits: `Spawn-A-Spawn-A-Treasure-1-2` is ambiguous.
- Each parallel link adds one more border segment that needs a valid gate. Several parallel Direct links between small zones push the generator toward portal fallbacks.

### 2.8 Which fields go with which type

| Field | Direct | Default | Portal | Proximity | GladiatorArena |
|---|---|---|---|---|---|
| name, from, to, connectionType | yes | yes | yes | yes | yes |
| guardValue | yes | yes | yes | no (no effect) | yes (Helltide 5,000,000; Symmetry 45,000; effect unknown) |
| guardWeeklyIncrement, guardEscape | yes | yes | yes | no | not in built-ins |
| guardZone, gatePlacement | yes | yes | rare, no effect (no gate) **(unverified)** | no | possible |
| guardMatchGroup | yes | possible | possible | no | — |
| road, simTurnSquad | yes | yes | yes | no | road:true |
| length | rare (Mayhem) | no effect (no adjacency) **(unverified)** | no effect | yes | possible |
| portalPlacementRules* | ignored | ignored | yes | no | no |

- A link that carries `guardZone`, `gatePlacement`, `guardRandomization` or `guardMatchGroup` never also has `road` in the built-ins. This is not a rule, just a fact of the data.

---

## 3. Graph-level guidance

### 3.1 Connectivity

- **Every zone needs at least one passable link** (Direct, Default, Portal or GladiatorArena). Every built-in zone has one. A zone reachable only through Proximity is an unreachable island.
- **The whole variant must be connected** when Proximity links are counted too. The editor reports an error otherwise.
- **All spawns must be mutually reachable over passable links.** The exceptions:
  - **Tournament** templates (`winConditions.tournament:true`). In all 10 of them (Chosen One, Exodus, Exodus Classic, Galaxy, Infinity, Jebus Tournament, Massacre, Mix, Sprint, Outcast Tournament), the passable graph is exactly **2 components**, one per player, and the halves are joined only by Proximity links.
  - **Arena-connection** maps (Helltide, Symmetry). The halves connect only through the `GladiatorArena` link.
- Simultaneous turns end when players *can* meet, and the game checks adjacent zones for that (patch notes). Isolated halves therefore keep simultaneous turns uninterrupted **(unverified link to the template graph)**.

### 3.2 How many links per zone

Distinct ground neighbours (Direct/Default/Arena) per zone across all built-in variants:

| Neighbours | 0* | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|---|
| Zones | 59 | 244 | 317 | 168 | 108 | 7 | 14 | 5 | 5 |

\* Zones with 0 ground neighbours are reached only by portals (all of Maze, and portal-only zones in other files).

- **Normal zones: 1–4 ground neighbours.** 90% of all built-in zones fit this (96% of the zones that have any ground link).
- **Hubs with 6–8 neighbours** exist only as deliberately large zones:
  - Ikarus Center: size 1.5, 8 neighbours.
  - OctoJebus Center: size 2.0, 8 neighbours with 40 lanes.
  - Hard Place Spawn: size 1.6.
  - Eye of the Storm Center: size 1.5.
  - The 7-neighbour Expanse connectors use `Default`, so they are allowed to fall back to portals.
- The editor flags more than 6 distinct ground neighbours: "the game may replace some passages with portals".
- **Planarity.** Zones are regions on a flat map, so the set of Direct (and Arena) links that must become shared borders has to be drawable without crossings. Non-planar sets such as K5 or K3,3, or a "everyone touches everyone" clique of 5+, cannot all be adjacent. Some Direct links will then become portals **(unverified, geometric inference)**. Draw your graph on paper first.
- **Parallel lanes do not add neighbours**, but each needs border length. Give multi-lane endpoints a larger `size` (Jebus Center 1.35–1.55).

### 3.3 Keeping linked zones placeable

1. Use `Direct` only between zones that can sit next to each other in your intended picture. For long jumps, use `Portal` explicitly.
2. Give hubs and multi-lane zones `size` ≥ 1.5. Tiny zones (under about 500 tiles) have little border to host gates.
3. Use Proximity to hold the shape. Pull a zone toward a non-neighbour with `length` 0–1, and push opposite spawns apart with 4–8.
4. Set `orientation.zeroAngleZone` to a real zone, normally `Spawn-A`, so mirrored maps rotate around a meaningful anchor.
5. A `GladiatorArena` link must always be placeable. Give both endpoints room and a direct shared border, or generation fails.
6. After generation, look for portal pairs you did not author. Each one is a Direct that could not be placed.

### 3.4 Naming conventions

Zone names are free-form identifiers. The generator only matches them as strings. Use the established conventions anyway: tools and readers rely on them, and the editor's role guess (spawn/treasure/center/side/connector) is name-based.

| Role | Built-in names (files using the pattern) | Use |
|---|---|---|
| Player start | `Spawn-A`…`Spawn-H` (55) | Letter = player 1…8 |
| Player's own extra zones | `Treasure-A`, `Side-A-1`, `Spawn-A-Side-1`, `Spawn-A-Treasure-1` | Owner letter + index |
| Neutral numbered zones | `Treasure-1`, `Connector-1`, `SuperTreasure-1` | Number when the zone is unowned |
| Middle | `Center` (19), `Center-A`/`Center-B` (split center) | One shared hub |
| Contested side areas | `Side-C`, `Side-D` (Jebus) | Letters after the player letters |
| Layout-only links | `Pseudo-…` | Proximity |

Connection naming:
- Use `"<from>-<to>"`, exactly the two zone names joined by `-`. This is 1119 of 1536 named built-ins.
- Write the hub or inner zone as `from` consistently. The Jebus family uses `Center→Spawn-A`.
- Parallel lanes: append ` 2`, ` 3`, or use `-Main`, `-Main-1…n`.
- Special links: `Pseudo-A-B` (Proximity), `Portal-C-D`, `Win-Connection` / `Arena-Connection` (GladiatorArena).
- **Names must be unique within a variant.** Built-ins contain copy-paste slips the generator silently mis-resolves:
  - All Around has `Spawn-A-Spawn-B-Side-1` twice, one of them really going to Spawn-C-Side-1.
  - Junction and Sworn have self-named links such as `Spawn-B-Side-1-Spawn-B-Side-1`.
- When renaming, update every road, `placementArgs` and rule reference. The editor's rename does this for you.

### 3.5 How other parts reference connections

| Referrer | Form | Constraints |
|---|---|---|
| Zone roads | `{"type":"Stone","from":{"type":"MainObject","args":["0"]},"to":{"type":"Connection","args":["Spawn-A-Treasure-A"]}}` | `args[0]` is the connection name. The connection must touch **this** zone and must not be Proximity. Built-ins have 1900 `to` and 264 `from` Connection endpoints, and 10 dangling ones (bugs). |
| Main object at a gate | `"placement":"Connection","placementArgs":["Center-A-Main"]` | Direct or GladiatorArena only, touching the zone, and the gate must actually be placed (§2.3). 63 uses in 8 files, all on Direct. |
| Mandatory-content rule | `{"type":"Connection","args":["<name>"],"targetMin":…,"targetMax":…,"weight":…}` | Top-level, but the name must exist and touch the zone in **every** variant that uses the set. |
| Portal rules | `{"type":"Connection","args":[…]}` is allowed by the grammar | Not used in the built-ins. |

Standard road set, as built by the editor's "Lay out standard roads":
- In a zone with a town: one road from main object 0 to each named, non-Proximity exit with `road != false`.
- In a zone with no main object: roads from `Crossroads` to each exit.
- Set the connection's `road:true` on exactly those links, and `road:false` on links without a road. The built-ins do this in 98% of cases.

### 3.6 Symmetry checklist for PvP

- Mirror every A-side link onto B (and C, D…): same `connectionType`, `guardValue`, `guardWeeklyIncrement`, `guardEscape`, `gatePlacement`, `simTurnSquad`, `road`, and the same number of parallel lanes.
- Use `guardMatchGroup` on mirrored pairs when you want the **same creatures**, not only the same value.
- Mirror Proximity links and their `length` too. They shape the layout, and asymmetric hints give asymmetric maps.
- Duels: use BoundingCircle 45/45/360/90 with `zeroAngleZone:"Spawn-A"`, or a fixed MBS layout with mirrored geometry.

---

## 4. Typical guard values by link role

Method:
- Built-in templates, first variant of each file.
- Ground links only (Direct/Default/Arena), unless marked Portal.
- Zone "ownership" = the unique nearest spawn by passable-graph distance; zones equidistant to several spawns are neutral.
- Value per template = the median of that template's links in the role. The table summarises across templates.

| Link role | Mode | Templates | Median | Middle 50% | Range |
|---|---|---|---|---|---|
| Own spawn → own first zone (ring 1: own treasure/side) | Classic | 25 | **10,000** | 5,000–18,750 | 500–45,000 |
| | SingleHero | 20 | **13,750** | 5,250–25,000 | 0–45,000 |
| Own zone → deeper own zone | Classic | 12 | **13,000** | 6,000–26,250 | −5,000–50,000 |
| | SingleHero | 12 | **30,000** | 13,600–38,750 | 3,000–60,000 |
| Owned zone ↔ neutral (non-center) zone | Classic | 14 | **24,500** | 6,000–40,000 | −2,000–90,000 |
| **Frontier between two players' territories** | Classic | 12 | **37,500** | 19,500–46,250 | 3,000–60,000 |
| | SingleHero | 11 | **35,000** | 17,000–47,500 | −3,000–240,000 |
| Treasure/side (non-spawn) → Center | Classic | 19 | **32,000** | 14,000–47,500 | 6,000–100,000 |
| | SingleHero | 10 | **40,000** | 26,900–52,500 | 15,000–80,000 |
| Spawn → Center directly (hub maps) | Classic | 11 | **66,666** | 30,000–70,000 | 6,000–77,777 |
| | SingleHero | 4 | **85,000** | 67,500–100,000 | 60,000–100,000 |
| Center ↔ Center (split hub) | Classic | 7 | 25,000 | 18,000–63,333 | 0–66,666 |
| Treasure → SuperTreasure | Classic | 7 | 12,000 | 9,000–45,000 | 6,000–70,000 |
| | SingleHero | 4 | 28,250 | 8,250–53,000 | 3,000–60,000 |

Portals:

| Portal role | Values |
|---|---|
| Ring-1 portal from own spawn | 3,000–12,000 (median about 5,000) |
| Frontier portal between players (Classic) | 45,000 / 80,000 / 90,000 (Fair'n Square, Wastelands, Eye of the Storm) |
| Portal into the center or super treasure | 45,000–88,888 (Jebus Cross `Portal-C-D` 88,888; Exodus 60,000–80,000; Crossroads, Mix 60,000–80,000) |

- **Most frequent single values:** 6,000 ×207, 3,000 ×187, 70,000 ×105, 45,000 ×97, 30,000 ×83, 60,000 ×68, 66,666 ×60, 100,000 ×59. The repeated-digit values 55,555, 66,666, 77,777 and 88,888 mark Jebus-family center lanes.
- **Ladder rule.** Guards rise along the path: start → own zones → contested zones → center. Examples:
  - Sprint: 6k / 12k / 21k / 36k / 60k / 90k.
  - Blitz: 5.5k → 26.5k.
  - Exodus: 17.5k side → 45k center treasure → 80k super-treasure portal.
  - Jebus Cross: 77,777 Spawn→Center, 66,666 Side→Center, 88,888 Side↔Side portal.
- **Scale with the reward behind the guard and with the expected arrival week.** Strong center guards are paired with `guardEscape:false` and weekly growth of 0.1–0.2.
- **Editor defaults for a new link** (built-in medians by zone role):
  - Center link: Spawn 70,000; Treasure 45,000; Center↔Center 25,000; other 66,666.
  - Spawn link: Treasure/Connector 6,000; Side 12,000; Spawn 4,500.
  - SuperTreasure link: Treasure 9,000; other 13,000.
  - Side link 30,000; Treasure link 40,000; fallback 15,000.
  - Weekly growth 0.1, `road:true`.
- The editor's new-template wizard uses 6,000 (spawn→treasure), 45,000 (treasure/spawn→center, hub), 30,000 (ring frontier), 60,000 (ring spawn→center), and weekly growth 0.2.

---

## 5. Common mistakes

| Mistake | Effect | Fix |
|---|---|---|
| Too many Direct links on one zone, a non-planar Direct graph, or Direct between zones on opposite sides of the map | The passage silently becomes a portal pair | ≤ 4 ground neighbours; enlarge hubs; use explicit `Portal` for long jumps |
| `placement:"Connection"` pointing at a Default/Portal/Proximity link, or at a Direct that fell back to a portal | The main object cannot be placed | Point it at a Direct link the layout can satisfy |
| GladiatorArena link between zones that cannot share a non-ramp border | Generation fails ("Failed to place gladiator arena") | Make the arena endpoints adjacent and roomy, or use an arena main object instead |
| Expecting Proximity to be walkable | Zones are unreachable or players are cut off | Use Direct/Default/Portal for passage; Proximity only for shape |
| Proximity is the only link to a zone | An unreachable zone | Add a passable link |
| Spawns not mutually reachable in a non-tournament map | Players can never meet | Add a passable frontier link |
| Tournament map with a passable path between halves | Breaks the isolated-halves tournament design | Join the halves only by Proximity |
| Unnamed connection that zone roads should use | Roads cannot target it | Name every passable link |
| Duplicate connection names in a variant | References resolve to the first match, possibly the wrong link | Unique names; ` 2`/` 3` suffixes for parallels |
| Road endpoint names a link that does not touch the zone, or a Proximity link | Rejected; road missing | Reference only links incident to the zone |
| Renaming a zone or link without updating `roads`, `placementArgs`, `guardZone`, `zeroAngleZone`, faction/biome args and top-level Connection rules | Dangling references | Rename everything (the editor does) |
| `guardZone` set to a non-endpoint (e.g. `Center` on a Side↔Side link) | Silently ignored | Use `from` or `to`, or omit |
| `guardMatchGroup` shared by links with different guard values or flags | Config errors; all members get the first link's squad | One group per mirror position, identical fields |
| Asymmetric guard values, lane counts, flags or Proximity hints between players | Unfair maps (a top community complaint) | Mirror everything; check each variant |
| `portalPlacementRules*` on a non-Portal type, or From/To not swapped after reversing a link | Rules ignored or evaluated in the wrong zone | Portal type only; swap the lists with the endpoints |
| Portal rule `MainObject` index that does not exist in that zone | Invalid rule | Index into that endpoint zone's `mainObjects` |
| `guardValue` left out "to mean default" | The code default is 0, so the passage is unguarded | Always write `guardValue` |
| Positive guard on Proximity | No effect | Drop it |
| `guardRandomization` above 0.25 | Community tests show placement breaking (zone field) | Keep ≤ 0.25, or omit on links |
| Several variants where one lacks a player's Spawn, or a shared mandatory-content Connection rule names a link missing in one variant | That variant fails or mis-generates when picked | Validate every variant |
| `zeroAngleZone` naming a missing zone while rotation is non-zero | Undefined rotation anchor | Name a real zone (`Spawn-A`) |
| A top-level `orientation` | Ignored or confusing (only OctoJebus has one) | Put orientation only inside variants |

---

## 6. Minimal 1v1 connection set (self-written example)

```json
"connections": [
  { "name": "Spawn-A-Treasure-A", "from": "Spawn-A", "to": "Treasure-A", "connectionType": "Direct", "guardValue": 6000,  "guardWeeklyIncrement": 0.2, "road": true },
  { "name": "Spawn-B-Treasure-B", "from": "Spawn-B", "to": "Treasure-B", "connectionType": "Direct", "guardValue": 6000,  "guardWeeklyIncrement": 0.2, "road": true },
  { "name": "Treasure-A-Center",  "from": "Treasure-A", "to": "Center", "connectionType": "Direct", "simTurnSquad": true, "guardValue": 45000, "guardWeeklyIncrement": 0.2, "guardEscape": false, "road": true },
  { "name": "Treasure-B-Center",  "from": "Treasure-B", "to": "Center", "connectionType": "Direct", "simTurnSquad": true, "guardValue": 45000, "guardWeeklyIncrement": 0.2, "guardEscape": false, "road": true },
  { "name": "Pseudo-A-B", "from": "Spawn-A", "to": "Spawn-B", "connectionType": "Proximity", "length": 4.0 }
]
```

Matching roads:
- `Spawn-A`: MainObject 0 → `Spawn-A-Treasure-A`.
- `Treasure-A`: Crossroads → `Spawn-A-Treasure-A` and Crossroads → `Treasure-A-Center`. Use MainObject 0 instead if the zone has a town.
- `Center`: MainObject 0 or Crossroads → `Treasure-A-Center` and → `Treasure-B-Center`.
- Mirror all of these for B.

Orientation for this layout: `BoundingCircle`, `Spawn-A`, 45/45/360/90.
