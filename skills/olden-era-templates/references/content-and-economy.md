# Content and economy: what fills a zone

Scope: `mandatoryContent`, `contentCountLimits`, the random-content pools and value budgets,
resources, object ids (sids), and how to size the treasure economy.

Sources and confidence:
- Plain statements come from editor code, decompiled generator notes, or counts over the 66
  built-in templates (1021 zones, all variants).
- *(inferred)* means interpretation of names or patterns.
- *(community)* means a single community source: an in-game probe or a data-mined copy.
- *(unverified)* means nobody has confirmed it.

Unless a table says otherwise, statistics are over variant 0 of each built-in template.

---

## 0. How a zone gets filled (generator pipeline)

| Step | What happens | Controlled by |
|---|---|---|
| 1 | The zone's limit set is chosen. If `contentCountLimits` lists several names, **one is picked at random**. A derived `prison` cap is always added (based on hero pool, spawn count and zone count). | `zones[].contentCountLimits`, `$.contentCountLimits[]` |
| 2 | **Mandatory content** is generated first, against a clone of the limits. Every object it places counts toward the caps, so it can crowd out later random content. | `zones[].mandatoryContent`, `$.mandatoryContent[]` |
| 3 | Three random streams are generated, each from its own budget and pool: **guarded**, **unguarded**, **resources**. | `*ContentPool`, `*ContentValue`, `*PerArea` |
| 4 | Objects go into encounter slots. Buildings take building slots and avoid local duplicates. Pickups take pickup slots and avoid clustering the same sid. If budget is left after the buildings are placed, free building slots get fallback content from the same pool. | the zone layout (`zoneLayouts[]`) |
| 5 | Guards are rolled for guarded encounters from the object guard values and the zone's guard tuning. A guard weaker than `guardCutoffValue` is not placed. | `guardMultiplier`, `guardCutoffValue`, `guardRandomization`, `guardWeeklyIncrement`, `guardReactionDistribution`, `$.valueOverrides` |

The authored budget is only a **target**. The value actually generated depends on terrain, free
slots, limits, and what the pool can supply.

The zone fields covered here are listed below. In the built-ins every one of them is present in every zone, so always write all of them.

```
mandatoryContent            ["mandatory_content_spawn"]        list with exactly 1 name (all 1021 zones)
contentCountLimits          ["content_limits_spawn"]           list (3 built-in zones use a bare string)
guardedContentPool          ["<pool id>"]                       1 id, or 7 ids (classic family)
unguardedContentPool        ["<pool id>"]                       same length/tier as guarded
resourcesContentPool        ["content_pool_general_resources_…"] always exactly 1 id
guardedContentValue         int    guardedContentValuePerArea   int
unguardedContentValue       int    unguardedContentValuePerArea int
resourcesValue              int    resourcesValuePerArea        int
```

The guard fields (`guardMultiplier` and the others) and the random-hire arrays sit next to these
in the zone. They are mostly covered in the zones reference; §6 here explains how they relate to value.

---

## 1. `mandatoryContent`: objects guaranteed to appear in a zone

### 1.1 Library and reference

- Top level: `"mandatoryContent": [ { "name": "...", "content": [ item, ... ] }, ... ]`. A set has only these two keys.
- Zone: `"mandatoryContent": ["<set name>"]`. Every built-in zone has a one-element list. Use exactly one name per zone; the effect of several names is *(unverified)*.
- One set can be shared by many zones (Maze `mandatory_content_green` is used by 12 zones). Every object in the set is placed **in each zone** that references it.
- Names: by convention `mandatory_content_<role>[_<n|letter>]`, for example `mandatory_content_spawn`, `_side_A`, `_treasure_2`, `_center`. Only an exact string match matters.
- Set names must be unique; the editor reports a duplicate as an error. Unused sets are legal (12 built-ins have some).
- Empty sets (`"content": []`) are legal. 11 occur in the built-ins.
- Mandatory placement is *normally* guaranteed. *(community)* In one series of in-game tests, guarded mandatory objects vanished under extreme zone settings (large `size`, `guardRandomization` 0.5). Raising the budget did not bring them back.

### 1.2 The three item shapes (mutually exclusive)

| Shape | Keys | Meaning | Count in built-ins |
|---|---|---|---|
| A. Fixed object | `sid` (+ `variant`) | Places exactly that object | 3057 |
| B. List pick | `includeLists: [ids]` | Places **one** object drawn from the union of the listed content lists (weights from the game data) | 685 |
| C. Weighted list pick | `includeLists` + `content: [{sid, variant?, weight}]` | Like B, but overrides the weight of named list members. **Weight 0 excludes a member.** | 43 |

- An item never has both `sid` and `includeLists`. An item with neither is an error.
- To get N objects, repeat the item N times. One item always means one object.
- Shape C example (Harmony): `random_hire_4..7` at weight 0 restricts a spawn's dwellings to tiers 1–3. A center that zeroes tiers 1–4 gets tiers 5–7.

### 1.3 Item fields

| Field | Type | Meaning / guidance |
|---|---|---|
| `sid` | str | Object id (§5). |
| `variant` | int | Sub-type. `-1` = any/random variant. Used for `pandora_box` (reward type), `dragon_utopia` (0–3 = guard size), `unstable_ruins`, `research_laboratory`, `prison`, `mythic_scroll_box`. Omit it for objects that have no variants. |
| `name` | str | **Label** used by roads and rules (§1.4). Optional. |
| `includeLists` | str[] | Content list ids (§5.10). One to four ids; the draw is from their union. |
| `content` | `[{sid, variant?, weight}]` | Shape C weight overrides. Seen weights: 0, 1, 25, 50, 75. |
| `isMine` | bool | Marks a capturable resource producer. Set it `true` on every `mine_*`, on `alchemy_lab`, and on list picks from `basic_content_list_rare_mines_by_biome`. `false` appears only on `watchtower`. |
| `isGuarded` | bool | `true` forces a guard and `false` forces none. When absent, the generator decides *(the default is unverified)*. Built-ins write explicit `false` on utility buildings: `mana_well` (101/101), `fountain`, `fountain_2`, `stables`, `tavern`, `gladiator_spire`, and most `watchtower`. |
| `soloEncounter` | bool | The object gets its **own** encounter and guard instead of sharing a guarded group. Common on `pandora_box`, `random_item_*`, `mirage` (always), and `tree_of_abundance`. |
| `designatedEncounter` | bool | Marks the zone's key guarded group *(inferred)*. Rare: it is `true` only on Zookeeper's 6 pandoras. |
| `guardValue` | int | Guard-strength override for this one item. Only one built-in item uses it: Crossroads, `tear_of_truth` with 15000. |
| `owner` | `"PlayerN"` | The object starts owned by that player. Used on mines only (Galaxy, Maze). |
| `road` | bool | `false` = no road to the object *(inferred)*. Seen only on `watchtower`. |
| `rules` | Rule[] | Placement rules (§1.5). Two built-in items use a single dict instead of a list; always write a list. |

Key order in the built-ins (keep it for clean diffs): `name, owner, sid, variant, includeLists,
isMine, isGuarded, soloEncounter, designatedEncounter, road, guardValue, content, rules`.

### 1.4 Labels (`name_…`) and how roads use them

- A label names one item so that zone **roads** and **rules** can point at it. The convention is `name_<sid>[_<n>]`: `name_mine_gold`, `name_mine_gold_1..4`, `name_alchemy_lab`, `name_remote_foothold_1`, `name_pandora_box_1`, `name_mine_by_biome_1`. The prefix is only a convention; some built-ins use bare `mana_well` or `watchtower`.
- Scope: a label is looked up **in the set(s) of the zone that uses it**. The same label in different sets is fine. Keep labels unique **within** a set; duplicates are ambiguous and the editor warns.
- Road to a labelled object (zone `roads[]`):

```json
{ "type": "Dirt", "from": { "type": "Crossroads" }, "to": { "type": "MandatoryContent", "args": ["name_mine_gold"] } }
```

- Built-ins have 143 road ends of type `MandatoryContent`, and every one resolves to a label in that zone's set. Common forms are `Stone`/`Dirt` from `MainObject ["0"]` or from `Crossroads`, typically to the gold mine or the rare mines.
- Most labels are never referenced: in 98 of 160 (file, label) pairs the label is only descriptive. You only need a label when a road or a `MandatoryContent`/`Sid` rule points at the item.

### 1.5 Placement rules (`rules[]`)

Rule shape: `{ "type": T, "args": [...], "targetMin": a, "targetMax": b, "weight": w }`.
- **Distance is a fraction of the zone**: 0 = adjacent, 1 = as far as possible. The object is steered into `[targetMin, targetMax]`.
- `weight` is the rule's importance relative to the other rules (1 or 2 is typical). `weight: 0` keeps the rule in the file but switches it off *(inferred)*.
- Several rules combine. The same type may appear twice.
- Keep `targetMin <= targetMax`; the editor reports a reversed range as an error. Hallway uses `targetMax: 2`, meaning "no upper bound".
- 4 built-in rules use `"target": 0.1` instead of a min/max pair. Prefer min/max.

| `type` | `args` | Distance to … | Built-in count |
|---|---|---|---|
| `Road` | `[]` | the nearest road | 1010 |
| `MainObject` | `["<index>"]`: a string index into this zone's `mainObjects` (`"0"` = the town/spawn) | that main object | 551 |
| `Crossroads` | `[]` | the zone's road junction | 347 |
| `Sid` | `["<label or sid>"]` | another object. Lookup order: a **label** in the same set, then a sid. `portal` means the portal of a Portal connection. | 340 |
| `Connection` | `["<connection name>"]` | the point where that connection crosses the zone border | 47 |
| `MandatoryContent` | `["<label>"]` | the labelled item in the same set | 14 |

Common recipes, with values taken from the built-ins:

| Intent | Rule |
|---|---|
| Hugging the town (wood/ore mines) | `MainObject ["0"] 0.0–0.0` or `0.03–0.05`, weight 1–2 |
| Near the town | `MainObject ["0"] 0.15–0.3` (watchtower, mana well) |
| Mid-zone, away from the town | `MainObject ["0"] 0.3–0.6` |
| On the road | `Road 0.0–0.05`, often weight 2 |
| Slightly off the road (a short detour) | `Road 0.15–0.3` |
| Near the junction | `Crossroads 0.1–0.2` |
| Spread copies apart | `Sid ["<own sid>"] 0.5–0.5`. Used on gold mines, mana wells, utopias and banks; for example Jebus Cross center has 3× `dragon_utopia`, each with this rule. |
| Keep a pair at a set distance | `Sid ["mine_ore"] 0.5–0.5` on `mine_wood`, or `MandatoryContent ["name_pandora_box_1"] 0.8–0.8` |
| Near a specific passage | `Connection ["Spawn-A-Side-A"] 0.1–0.2` |
| Far side, toward a passage | `Connection [...] 0.75–0.8` (remote footholds, weight 6) |

- `MainObject` indices are resolved **in each zone that uses the set**. A shared set whose rules say `["1"]` breaks in a zone with only one main object (12 built-in rules point at nothing). Share a set only between zones with the same `mainObjects` layout.
- `Connection` args name a specific connection, so a set that uses them can only be shared by zones that touch that connection. In practice that means one set per zone (Hallway, Jebus, Sprint do this).
- A `Sid` rule pointing at a sid that is not in the set (for example `mine_gold` from a set with no gold mine) is legal. It refers to objects placed by other stages, or to nothing. Avoid it.

### 1.6 Typical mandatory content by zone role (built-ins, distinct sets)

| Role (sets) | Items per set: median, max | Most frequent contents (number of sets containing it) |
|---|---|---|
| spawn (92) | 8, 64 | `mine_wood` 89, `mine_ore` 89, `mine_gold` 58, `watchtower` 57, `alchemy_lab` 49, rare mines ~40 each, `pandora_box` 34, `mana_well` 27, `market` 24, `random_item_epic` 24, `stables` 22, dwellings (`random_hire_5..7` or a hire list) |
| side (84) | 6, 63 | `mine_gold` 55, rare mines ~35 each, `watchtower` 30, `alchemy_lab` 28, wood/ore 27, `random_item_epic` 26, `pandora_box` 19, `market`/`forge`, `rare_mines_by_biome` list 11 |
| treasure (71) | 4, 18 | `random_item_legendary` 40, `dragon_utopia` 39, `pandora_box` 39, `mythic_scroll_box` 27, `random_item_epic` 16, rare mines and `alchemy_lab` ~15 each, `mine_gold` 14 |
| supertreasure (23) | 8, 17 | `random_item_legendary` 15, `alchemy_lab` 10, `random_item_epic` 9, `dragon_utopia` 8, tier-3 stat buildings, `wind_rose`, `tree_of_abundance`, `mirage` |
| center (32) | 9, 66 | `watchtower` 17, `dragon_utopia` 16, `random_item_legendary` 16, `mine_gold` 15, `mana_well` 14, `mirage` 12, `pandora_box` 12, `alchemy_lab` 11, `tree_of_abundance` 8, `unstable_ruins` 8 |

Two design styles exist:
- **Budget-driven**: a few mandatory items, with the rest coming from pools. Classic templates, Anarchy and Maze work this way.
- **Hand-placed**: dozens of mandatory items and modest budgets. Jebus Cross side zones list 64 items, including banks, buildings, prisons, dwellings and pandoras.

### 1.7 A minimal start-zone set (self-written; roads in the zone reference the labels)

```json
{ "name": "mandatory_content_spawn", "content": [
  { "name": "name_mine_wood", "sid": "mine_wood", "isMine": true, "isGuarded": false,
    "rules": [ { "type": "MainObject", "args": ["0"], "targetMin": 0.03, "targetMax": 0.05, "weight": 1 } ] },
  { "name": "name_mine_ore", "sid": "mine_ore", "isMine": true, "isGuarded": false,
    "rules": [ { "type": "MainObject", "args": ["0"], "targetMin": 0.03, "targetMax": 0.05, "weight": 1 } ] },
  { "name": "name_mine_gold", "sid": "mine_gold", "isMine": true, "isGuarded": true,
    "rules": [ { "type": "MainObject", "args": ["0"], "targetMin": 0.3, "targetMax": 0.5, "weight": 1 },
               { "type": "Road", "args": [], "targetMin": 0.0, "targetMax": 0.05, "weight": 2 } ] },
  { "name": "name_mine_by_biome", "includeLists": ["basic_content_list_rare_mines_by_biome"], "isMine": true,
    "rules": [ { "type": "Road", "args": [], "targetMin": 0.15, "targetMax": 0.3, "weight": 1 } ] },
  { "sid": "watchtower", "isGuarded": false,
    "rules": [ { "type": "MainObject", "args": ["0"], "targetMin": 0.15, "targetMax": 0.3, "weight": 1 } ] },
  { "includeLists": ["content_list_building_random_hires_low_tier"] },
  { "includeLists": ["content_list_building_random_hires_low_tier"] },
  { "sid": "mana_well", "isGuarded": false,
    "rules": [ { "type": "Road", "args": [], "targetMin": 0.15, "targetMax": 0.3, "weight": 1 } ] }
] }
```

Matching zone road: `{"type":"Dirt","from":{"type":"MainObject","args":["0"]},"to":{"type":"MandatoryContent","args":["name_mine_gold"]}}`.

`basic_content_list_rare_mines_by_biome` places gemstones on Grass/Dirt, crystals on Autumn/Lava,
and mercury on Deathland/Snow. It has **no Sand entry**, so the pick can fail in a Sand zone *(inferred)*.
In a spawn zone whose biome follows the town (`MatchMainObject`), this list gives the faction's own
rare resource *(community: the faction↔biome↔resource table)*.

---

## 2. `contentCountLimits`: caps on object counts per zone

### 2.1 Structure

```json
"contentCountLimits": [
  { "name": "content_limits_spawn", "limits": [
      { "sid": "beer_fountain", "maxCount": 1 },
      { "sid": "pandora_box", "variant": 44, "maxCount": 2 },
      { "includeLists": ["basic_content_list_building_random_hires"], "maxCount": 4 },
      { "includeLists": ["basic_content_list_building_guarded_resource_banks_tier_3"],
        "content": [ {"sid":"dragon_utopia"}, {"sid":"unstable_ruins"}, {"sid":"research_laboratory"} ], "maxCount": 4 }
  ] }
]
```

| Entry shape | Caps |
|---|---|
| `{sid, maxCount}` | every object with that sid |
| `{sid, variant, maxCount}` | that sid+variant only (`-1` on `prison`, `dragon_utopia` and others = any) |
| `{includeLists:[1 id], maxCount}` | the **combined** count of all members of that list |
| `{includeLists:[1 id], content:[{sid}], maxCount}` | the combined count of only the listed members of that list |

- `maxCount`: **0 = banned**, **99 (or 44) = effectively unlimited**. Common values are 1–4.
- The scope is **per zone**: each zone that uses the set gets its own counters.
- What is capped: random pool content **and** mandatory content. Mandatory objects are counted first. Whether a fixed-sid mandatory item can be blocked by a cap is *(unverified)*. List picks in mandatory content do roll against the caps.
- **Mines are never capped** in the built-ins. Control mines with mandatory content only.
- A zone that lists several names gets **one of them at random**; they are alternatives, not cumulative. Use this for "exactly one special per zone" (§2.4).
- A name that matches no set means no limits apply *(inferred)*. Built-in typos exist (Highway `content_limits_spaws`); don't copy them.
- *(community)* Engine models reportedly also support set-level `playerMin`/`playerMax` gating. No built-in uses them.

### 2.2 The fixed 51-entry base block

Every one of the 341 built-in limit sets starts with the same 51 entries in the same order. Copy the block and change the numbers; put extra entries after it. The editor's `BASE_LIMITS` (`src/core/presets.ts`) holds the default values.

1. Entries 1–27, by sid (default maxCount in brackets):
   - `beer_fountain` 1, `quixs_path` 1, `mysterious_stone` 1, `pile_of_books` 1, `stables` 1, `crystal_trail` 1, `tear_of_truth` 1, `fountain` 2, `fountain_2` 2
   - `mana_well` 1, `huntsmans_camp` 1, `market` 1, `forge` 1, `celestial_sphere` 1, `arena` 1, `sacrificial_shrine` 1, `chimerologist` 1, `wise_owl` 3
   - `circus` 2, `infernal_cirque` 2, `university` 2, `tree_of_abundance` 1, `fickle_shrine` 1, `insaras_eye` 1, `watchtower` 1, `flattering_mirror` 1, `wind_rose` 1
2. Entries 28–51: `pandora_box` variants 36…59 at 4 each.

### 2.3 How built-ins tune limits by role (counts = distinct sets per role)

| Entry | spawn | side | treasure | supertreasure | center |
|---|---|---|---|---|---|
| `stables` | 1 (0 in 27/129) | 1 | 0 or 1 (≈50/50) | 0 or 1 | 1 |
| `watchtower` | 1 (0 in 24) | 1 (4 in 12) | 1 (0 in 17/45) | 0 in 11/19 | 1, or 4 in Jebus sets |
| `tree_of_abundance` | 1 (0 in 14) | 1 | 1 (0 in 11) | 1 | 1, or 3 |
| `pandora_box` 44 (units T1) | 4, or 2 | 4 | 4 (0 in 13) | 4 | 4 (0 in 19) |
| `pandora_box` 50 (units T7) | 4, **0 in 56/129** | 4 | 4 (0 in 13) | 4 | 4 |
| `pandora_box` 55–59 (spells) | 4, or 1 | 4 | 4 / 0 | 4 | 1–2 often |
| Typical extras | `random_hire_1..7` caps (68 sets), `prison` -1, `pandora_box_magic` list, tier-3 bank list, hero-buff list, the sextet | the sextet + `point_of_balance`, `random_hire_*` | `random_hire_*`, the hire list | stat-building lists, bank lists | the sextet + `point_of_balance` (31 sets), unit-bank list, `prison` |

Patterns worth copying:
- **Start zone**: ban or limit top-tier pandoras (`pandora_box` 50 = 0, 48 = 1). Cap dwellings by tier, for example `random_hire_1..7` = 3,3,2,2,1,1,0 (Universe spawn), or 4 each.
- **Treasure zone**: often bans `stables` and `watchtower` (they are useless there).
- **Center**: raise the caps on the specials (sextet / `point_of_balance` 8–99), or use alternatives (below).

### 2.4 Alternatives pattern ("one random special per zone")

- Jebus Cross, Jebus Arena, Jebus Cross Classic and Jebus Tournament define `content_limits_center_1..6`.
  - Set *k* gives one sextet creature bank `maxCount 99` and the other five 0.
  - Sextet order: `jousting_range`, `unforgotten_grave`, `petrified_memorial`, `the_gorge`, `ritual_pyre`, `boreal_call`.
- The Center zone lists all 6 names, so each generated map gets exactly one kind.
- The `content_limits_side_i_j` sets (15 pairs) give each spawn two kinds.
- Universe (`center_1..7`, values 8) and Galaxy (`treasure_1..6`) use the same pattern.

### 2.5 Naming

`content_limits_<role>[_<n>]`. Built-in roles: `spawn`, `side`, `treasure`, `supertreasure`, `center`,
`connector`, `sides`, `spawns`, `treasures`, colour names, `empty` (Harmony: base block only).

---

## 3. Random content: pools and value budgets

### 3.1 Budget formula (generator code)

```
budget = flatValue + round(perAreaValue × playableArea × 0.1)
```

- This is computed separately for guarded (`guardedContentValue` + `guardedContentValuePerArea`), unguarded and resources.
- **`playableArea` = cells of the generated zone that are free for encounters after obstacles.** It is not `size`. The editor estimates it as `sizeX·sizeZ·size/Σsize × (1 − obstaclesFill)`. Its UI text gives the same rule: "Total = value + per-area × (free cells ÷ 10)".
- *(community probe)* PerArea alone also produces content, scaling with zone area. With value 0 and perArea 0, a zone gets **no** random content of that stream; only mandatory objects appear. Symmetry runs this way.
- A non-zero PerArea never occurs with a zero flat value in the built-ins.

PerArea is a large multiplier. Typical free area is 500–1100 cells for a size-1.0 zone on a 128–160 map, so PerArea 1000 adds about 50k–110k.

Real estimates (editor formula, variant 0):

| Zone | Flat G | PerArea G | Free cells (est.) | Estimated G budget |
|---|---|---|---|---|
| Blitz `Spawn-A` (128) | 75 000 | 1 250 | ~780 | ~173 000 |
| Sprint `Spawn-A` (128) | 185 000 | 2 500 | ~540 | ~319 000 |
| Maneuvers `Red-1` (128) | 500 000 | 20 000 | ~590 | ~1 690 000 |
| Crossroads `SuperTreasure` (96) | 1 200 000 | 30 000 | ~640 | ~3 120 000 |
| Kerberos `SuperTreasure` (128) | 2 000 000 | 40 000 | ~1050 | ~6 190 000 |

Rule of thumb: if you are unsure, use **flat values only** (PerArea 0), as 517/1021 built-in
zones do for guarded content. Use PerArea when one zone set must scale across map sizes.

### 3.2 How a budget is spent (generator code)

- Each pool (game data) has `valueDistribution {priceBounds[n], weights[n+1]}`. These are price brackets `[0,b1)`, `[b1,b2)`, …, `[bn,∞)`.
- The generator walks the brackets **from expensive to cheap**. Each bracket gets a share of the budget proportional to its weight. It repeatedly rolls objects from the pool in that bracket and subtracts each object's value, until the bracket's share is spent or nothing more fits.
- Object value = `valueOverrides.goodsValue` if positive, otherwise the game's meta/logic value.
- Consequence: a higher budget gives **more and pricier** objects. A tier-1 pool cannot produce expensive objects even with a huge budget *(inferred: tier = price bracket)*.
- Guarded and unguarded streams use their own pools. The resources stream produces piles and small pickups (§3.5).
- The zone layout field `guardedEncounterResourceFractions` additionally pays part of each guarded group's value as resource piles (see the layouts reference).

### 3.3 Pool families (ids are game data, never defined in the template)

`$.contentPools` and `$.contentLists` are `[]` in all 66 built-ins. Every pool id refers to the
game's database, so **use only existing ids**: an unknown id gives an empty stream *(inferred)*.
Pools are global game data. Built-ins freely reuse another template's pools (Maze uses Anarchy
start pools, Symphony a Spider pool), so you may reference any template-specific pool below.

| Family | Pattern | Use |
|---|---|---|
| Classic tiered | `classic_template_pool_random_t{1..5}_{kind}` / `classic_template_pool_random_unguarded_t{1..5}_{kind}` | The generic choice for new templates |
| Template-specific | `content_pool_template_<codename>[_pools]_{guarded\|unguarded}_<role>` and `template_pool_<codename>_{guarded\|unguarded}_<role>` | Tuned per template (189 guarded ids) |
| Anarchy | `content_pool_anarchy[_poor\|_rich]_{guarded\|unguarded}_<role>` | Anarchy, Maze |
| Resources | `content_pool_general_resources_<role>_<wealth>` | `resourcesContentPool` only (§3.5) |
| Defaults (game data) | `content_pool_default_{guarded,unguarded,resources}`, `template_pool_default` | Present in `gameLists.json`; unused by the built-ins |

**Classic tiered pools: exact usage rules (all 115 classic zones follow them)**

- `kind` ∈ `base`, `item`, `pandora`, `hire`, `unit_bank`, `res_bank`, `stat`, `magic`.
- **`base`** is a single broad mixed pool, used alone and only in spawn zones. It exists as `t1_base`, `t2_base`, `t3_base` and `t4_base`. **There is no `t5_base`.**
- **The 7-kind set** is always all seven, in this order: `[item, pandora, hire, unit_bank, res_bank, stat, magic]`. Each kind biases the mix toward one category *(community)*. How the 7 ids combine (union, or one pool per object) is *(unverified)*.
- The unguarded list mirrors the guarded one exactly: same tier, same kinds, same order, with `unguarded_` inserted.
- Tiers are never mixed within a zone.
- Full set: 39 guarded + 39 unguarded ids (t1–t4 × 8 kinds, plus t5 × 7 kinds). *(community)* t0 pools may also exist; no built-in uses them.

```json
"guardedContentPool":   ["classic_template_pool_random_t3_item","classic_template_pool_random_t3_pandora","classic_template_pool_random_t3_hire","classic_template_pool_random_t3_unit_bank","classic_template_pool_random_t3_res_bank","classic_template_pool_random_t3_stat","classic_template_pool_random_t3_magic"],
"unguardedContentPool": ["classic_template_pool_random_unguarded_t3_item","classic_template_pool_random_unguarded_t3_pandora","classic_template_pool_random_unguarded_t3_hire","classic_template_pool_random_unguarded_t3_unit_bank","classic_template_pool_random_unguarded_t3_res_bank","classic_template_pool_random_unguarded_t3_stat","classic_template_pool_random_unguarded_t3_magic"]
```

### 3.4 Tier ↔ zone role

Each value cell is the guarded value as median (min–max), measured over all variants.

| Tier, form (zones) | Where it is used | Guarded value | guardMultiplier median (range) |
|---|---|---|---|
| t1 base (6) | spawns | 245k (240k–400k) | 1.0 (0.6–1.25) |
| t1 7-kind (6) | spawns | 500k (350k–500k) | 0.85 |
| t2 base (8) | spawns | 325k (300k–500k) | 0.85 (0.85–1.0) |
| t2 7-kind (40) | spawns (16), first sides/treasures (24) | 300k (250k–500k) | 1.25 (0.85–1.45) |
| t3 base (10) | spawns | 380k (350k–1M) | 0.925 (0.85–1.3) |
| t3 7-kind (33) | sides/treasures | 350k (250k–600k) | 1.6 (1.25–1.8) |
| t4 base (1) | Staircase `Spawn-D` | 500k | 0.85 |
| t4 7-kind (27) | deeper sides/treasures | 450k (350k–600k) | 1.5 (1.0–2.25) |
| t5 7-kind (9) | richest zones only: Junction, Last Stand, Staircase, Yin Yang | 750k (600k–750k) | 2.2 (1.6–2.25) |

In the classic family, the pool tier rises faster than the budget does: spawns sit at 250k–500k whatever their tier.

Tier grows with distance from the spawn. Example chain in Highway, as (G value, ×multiplier, cutoff):
- `Spawn` t1 base: (240k, ×1.0, 2500)
- `Side-1` t2: (300k, ×1.25, 1000)
- `Side-2` t3: (400k, ×1.45, 1000)
- `Side-3` t4: (450k, ×1.7, 1000)

The editor's new-template defaults:
- spawn = `t1_base`, 250k
- treasure = 7-kind t3, 500k
- center = 7-kind t5, 1M

Template-specific pool roles: `start_zone`, `side_zone`, `treasure_zone`, `supertreasure_zone`,
`center_zone`, `connector_zone` (plus numbered or coloured variants). The guarded and unguarded
roles normally match, but do **not** assume a mirror. Blitz, Galaxy, Mix and Helltide pair different ids.

### 3.5 Resource pools (`resourcesContentPool`, all 13 ids)

The pool decides **what kind** of pickups appear. `resourcesValue` decides **how much**. The two are independent: `treasure_zone_zero` reaches a value of 75 000 in the built-ins.

Lists contained (per `gameLists.json`, a community copy):
- `basic_resources` = gold 250 / wood 100 / ore 100.
- `rare_resources` = crystals / mercury / gems, plus a ×100 biome bonus.
- `special_resources` = dust 25 / `chest` 250 / `camp_fire` 100.

| `content_pool_general_resources_…` | Contents | Zones in built-ins | `resourcesValue` min / median / max |
|---|---|---|---|
| `start_zone_very_poor` | basic + rare + special + scroll box T1 | 143 | 0 / 10k / 35k |
| `start_zone_poor` | + random item T1 (common) | 110 | 0 / 30k / 100k |
| `start_zone_medium` | same lists | 195 | 3k / 25k / 100k |
| `start_zone_rich` | same lists | 133 | 3k / 50k / 300k |
| `side_zone_poor` / `_medium` / `_rich` | same lists | 56 / 41 / 10 | median 24k / 20k / 10k |
| `treasure_zone_zero` | **empty** | 67 | 0 / 0 / 75k |
| `treasure_zone_poor` / `_medium` / `_rich` | basic + rare + special + **all random items** + scroll T1 | 171 / 16 / 33 | median 8k / 35k / 20k |
| `treasure_zone_rich_no_scrolls` | as `rich`, without scrolls | 44 | median 22.5k |
| `dust_only` | basic + rare + special *(the name suggests dust only; the copy lists more)* | 2 (Helltide) | 0 |

The wealth suffixes within one role have identical list membership in the copy, so the difference presumably lies in weights or value distribution *(inferred)*. The role prefix is a convention only: 142 of 209 side zones use `start_zone_*` resource pools.

### 3.6 Pools defined in `src/data/gameLists.json` (community copy, 31 pools)

- `content_pool_general_resources_*` (the 13 above).
- `classic_template_pool_random_t2_{base,item,pandora,hire,unit_bank,res_bank,stat,magic}`. Only t2 is included; all 8 share the same list membership, so the kind bias is in weights the copy does not hold.
- `content_pool_default_{guarded,unguarded,resources}` and `template_pool_default`.
- `content_pool_{resources,guarded_objects,unguarded_objects}_{start,treasure}_zone_jebus_cross`. These are not used by the built-ins, which use `template_pool_jebus_cross_*`.

The full id set the built-ins use (228 guarded, 222 unguarded, 13 resources) is in
`src/data/vocab.json` under `$.variants[].zones[].guardedContentPool[]`, and likewise for the other pool slots.
For copy-paste, any built-in template whose structure is similar works as a source.

---

## 4. Value fields: observed ranges (all 1021 built-in zones)

| Field | 0 in | Common values | Max |
|---|---|---|---|
| `guardedContentValue` | 10 zones | 250k (112), 300k (101), 500k (86), 600k (78), 200k, 400k, 350k, 700k, 1M | 8 000 000 (OctoJebus Center) |
| `guardedContentValuePerArea` | 517 | 1000, 12 500, 5000, 4000, 7000, 15 000 | 40 000 |
| `unguardedContentValue` | 143 | 15k, 50k, 100k, 25k, 35k, 10k | 350 000 |
| `unguardedContentValuePerArea` | 857 | 1000, 250 | 5000 |
| `resourcesValue` | 230 | 3k, 30k, 10k, 50k, 25k, 20k, 15k, 75k | 300 000 |
| `resourcesValuePerArea` | 888 | 100, 150, 50, 300 | 1200 |

Guarded values are always multiples of 5000. Keep values round.

---

## 5. Object ids (sids): what to place

Where to find ids:
- **`src/data/catalog.json`** (`objects`): 136 map objects with English names and groups.
- **`src/data/vocab.json`**: every string seen at each JSON path of the built-ins (sids, list ids, pool ids, labels).
- **`src/data/gameLists.json`** (`lists`): 144 content lists with members, weights, biomes and variants.

Names below are in-game English names (data-mined, *community*).

### 5.1 Mines (`isMine: true`; never in limits)

| sid | Name | Output *(community)* |
|---|---|---|
| `mine_wood` | Sawmill | +2 wood/day |
| `mine_ore` | Ore Mine | +2 ore/day |
| `mine_gold` | Gold Mine | +1000 gold/day |
| `mine_crystals` | Crystal Vein | +1/day |
| `mine_gemstones` | Gem Mound | +1/day |
| `mine_mercury` | Mercury Fissure | +1/day |
| `alchemy_lab` | Alchemical Lab | Alchemical Dust (the dust "mine") |

Mine lists:
- `basic_content_list_basic_mines` (gold/wood/ore)
- `basic_content_list_rare_mines` (all three rare)
- `basic_content_list_rare_mines_by_biome` (the biome's rare mine)
- `basic_content_list_special_mines` (alchemy_lab)

### 5.2 Dwellings (creature hire)

- `random_hire_1` … `random_hire_7` is a random dwelling of tier N (it becomes a faction dwelling of that tier).
- Lists:
  - `basic_content_list_building_random_hires`: tiers 1–7 at equal weight.
  - `content_list_building_random_hires_low_tier`: T1–4.
  - `content_list_building_random_hires_high_tier`: T5–7.
  - `content_list_building_random_hires`: all tiers, weighted toward low tiers.
  - `basic_content_list_building_random_hires_tier_N`: one tier each.
- Several lists in one item: Blitz uses `[tier_1, tier_2, tier_3, tier_4]`.
- Stock is controlled by the zone arrays `randomHireInitialUnitIncrement` / `randomHireEnableWeeklyUnitIncrement` (7 entries = tiers 1–7). See the zones reference.
- Related: `tavern`, `mercenary_guild`, `prison` (Hero Cage; variants 0, 1 and 3 are used).

**Dwellings in start zones (first variant of each built-in, one start zone per template):**

| Mandatory dwelling items in the start zone | Templates | Example |
|---|---|---|
| none — dwellings come only from the random pools (`…_hire` pools) | 33 | All Around |
| 2× `content_list_building_random_hires` (weighted to low tiers) | 5 | Fair'n Square |
| 2× `content_list_building_random_hires_low_tier` | 3 | Christmas Tree |
| 2–9× `basic_content_list_building_random_hires` (any tier) | 5 | Exodus, Eye of the Storm |
| fixed high tiers `random_hire_5..7`, with or without random ones | 7 | Jebus Arena, Jebus Outcast, OctoJebus |
| low-tier lists plus one high-tier list | 2 | Kerberos, Overthrow |
| other mixes (tier lists, 4× low tier, template pools) | 11 | Blitz, Mix, Harmony |

No built-in start zone has a **single** any-tier random dwelling.

**Fairness.** Each random item rolls on its own, in every zone. A list that spans tiers can give one
player a tier-1 dwelling and the other a tier-7 one, even though the sets are identical. To make
dwellings equal between players:
- name the tier: `random_hire_N`, or a one-tier list `basic_content_list_building_random_hires_tier_N`
  (the town's faction still varies, the tier does not);
- and cap the random pools in the same zone's limit set, so they cannot add more:
  `random_hire_N` = the number of mandatory dwellings of that tier, the other tiers = 0.
  Setting the cap equal to the mandatory count is safe whether or not limits also count
  mandatory items (that part is unknown).

Example of the pattern (one tier-3 dwelling, nothing else from the pools):

```json
{ "includeLists": ["basic_content_list_building_random_hires_tier_3"],
  "rules": [ { "type": "Connection", "args": ["Spawn-A-Quarry-A"], "targetMin": 0.05, "targetMax": 0.2, "weight": 2 },
             { "type": "Road", "args": [], "targetMin": 0.0, "targetMax": 0.05, "weight": 1 } ] }
```
with, in that zone's limit set, `random_hire_1..7` = 0, 0, 1, 0, 0, 0, 0. A whole-list cap also
works: `{ "includeLists": ["basic_content_list_building_random_hires"], "maxCount": 1 }`.

### 5.3 Resource banks (guarded, reward resources and treasure)

| Tier list | Members |
|---|---|
| `basic_content_list_building_guarded_resource_banks_tier_1` | `black_tower`, `abandoned_mansion`, `mereas_shrine`, `shady_den` |
| `…_tier_2` (biome-weighted) and `…_tier_2_no_biome_restriction` | `raiders_camp`, `overgrown_grave`, `legions_memorial`, `alvars_eye`, `cursed_old_house`, `abnormal_structure`, `prismatic_lair`, `uncanny_rite`, `circle_of_life`, `iridescent_abbey` |
| `…_tier_3` / `content_list_building_epic_guarded_resource_banks` | `troglodyte_throne`, `twilight_bloom`, `unstable_ruins` (Overgrown Vori Ruins), `dragon_utopia`, `research_laboratory` |

- `dragon_utopia` variant 0–3 sets the guard size, from small to maximum *(community)*. `-1` means random.
- The epic banks appear as fixed mandatory items with a spacing rule, `Sid [self] 0.5–0.5`.
- Template-specific bank lists: `template_pool_{jebus_cross,blitz,chosen_one,shamrock,jebus_tournament}_guarded_resource_banks_tier_3_{base,pro}`.

Unguarded "resource banks":
- `basic_content_list_building_resource_banks_tier_1`: `gardener`, `windmill`, `village`, `gingerbread_house`, `peasant_cart`, `abandoned_corpse`, `crow_nest`, `goblin_cache`.
- `…_tier_2`: `monty_hall` (variant = artifact rarity 0–3, *community*), `heros_crypt`.
- Weekly storages (`basic_content_list_basic_storage`): `storage_wood`, `storage_ore`, `storage_gold`, `storage_gemstones`, `storage_crystals`, `storage_mercury`, `storage_dust`.

### 5.4 Creature banks (guarded, reward creatures)

| sid | Name | Biome |
|---|---|---|
| `jousting_range` | Colosseum | Grass |
| `unforgotten_grave` | Tomb of Vigilance | Deathland |
| `petrified_memorial` | Petrified Memorial | Dirt |
| `the_gorge` | Carrion Pile | Lava |
| `ritual_pyre` | Ritual Pyre | Autumn |
| `boreal_call` | Boreal Call | Snow |
| `point_of_balance` | Point of Balance | Sand (variants 0–3) |

Lists:
- `basic_content_list_building_guarded_units_banks`: biome-weighted ×1000.
- `…_no_biome_restriction`: flat weights.
- `…_only_biome_restriction`: only the zone biome's bank.
- `content_list_building_uncommon_guarded_units_banks`.

In the built-ins these banks are controlled mainly by limits (0 / 8 / 99) and `valueOverrides` (6000 each, `point_of_balance` 7500).

### 5.5 Artifacts, scrolls, Pandora boxes (pickups)

- `random_item_common` / `_rare` / `_epic` / `_legendary`: one random artifact of that rarity.
  - Built-in frequency: legendary 167, epic 163, rare 43, common 13.
  - Lists: `basic_content_list_pickup_random_items` (all four) and `…_random_items_tier_1..4` (one rarity each).
- `mythic_scroll_box`: variants 0–5 are the six neutral adventure spells *(community)*. `-1` means random.
- `scroll_box` and `enchanted_scroll_box`: reached only through lists (`content_list_pickup_scroll_box_tier_1..5` and others).
- `pandora_box`: the variant selects the reward. The built-ins use **36–60**. *(inferred from limits and usage)*
  - 36–39: gold/resources grades.
  - 40–43: experience grades.
  - **44–50: creatures tier 1–7**.
  - 51–54: stat grades.
  - **55–59: spells tier 1–5**.
  - 60 and 12: unknown presets.
  - Lists: `basic_content_list_pickup_pandora_box[_units|_gold|_exp|_all_stats|_magic_tier|_magic_school]`. Their member variants in `gameLists.json` use an **older 0–27 numbering**; the game resolves these lists itself.
- `chest` (Treasure Chest) and `camp_fire` come via the resources stream.

### 5.6 Hero buildings

- **Buffs** (`basic_content_list_building_hero_buff_tier_1`): `mana_well`, `fountain`, `fountain_2`, `stables`, `tear_of_truth`, `beer_fountain`, `quixs_path`, `pile_of_books`, `mysterious_stone`, `crystal_trail`.
- **Stats and skills**:
  - Tier 1: `stinging_sword`, `armory_automaton`, `magic_wheel`, `knowledge_garden`, `wise_owl`.
  - Tier 2: `fort`, `orb_observatory`, `university`, `circus`, `infernal_cirque`.
  - Tier 3: `maze`, `trial_scales`, `college_of_wonder`.
- **Experience**: `learning_stone` (tier 1); `lost_library`, `tree_of_knowledge` (tier 2).
- **Magic**:
  - Tier 1: `altar_of_magic_1..4`, `mystical_tower`, `celestial_sphere`.
  - Tier 2: `magic_amplifier_1..4`.
  - Also `fickle_shrine` and `sacrificial_shrine`.

### 5.7 Vision, utility and unique objects

- **Vision**: `watchtower` (Redwood Observatory, the most common non-mine mandatory object), `wind_rose` (reveals the map), `flattering_mirror`, `insaras_eye`.
- **Utility**: `market`, `forge`, `tavern`, `arena` (Pit of Glory), `chimerologist`, `tree_of_abundance` (Arborcopia: one week of growth), `eternal_dragon`.
- **Unique**: `mirage` (always `soloEncounter: true`).
- **Movement**:
  - `town_gate` (teleport to your own town; often labelled `name_portal_gate_*`).
  - `remote_foothold` (tied to a passage by a `Connection` rule).
  - `portal` is created by Portal connections. Never place it.
- **Win-condition objects**: `gladiator_spire` (`isGuarded: false`, solo).
- `basic_content_list_non_content` gives `mirage`, `eternal_dragon`, `insaras_eye`, `remote_foothold` and `abandoned_outpost` **weight 0**. They appear only when placed explicitly.

### 5.8 Content lists most useful in mandatory items

| Goal | `includeLists` |
|---|---|
| Rare mine matching the biome | `basic_content_list_rare_mines_by_biome` |
| Low / high / any dwelling | `content_list_building_random_hires_low_tier` / `_high_tier` / `basic_content_list_building_random_hires` |
| Random resource bank T1/T2/T3 | `basic_content_list_building_guarded_resource_banks_tier_{1,2,3}` |
| Creature bank of the zone biome | `basic_content_list_building_guarded_units_banks_only_biome_restriction` |
| Random stat building T2/T3 | `basic_content_list_building_hero_stats_and_skills_tier_{2,3}` |
| Random artifact of any rarity | `basic_content_list_pickup_random_items` (shape C to reweight) |
| Creature Pandora box | `basic_content_list_pickup_pandora_box_units` |
| Mythic scroll | `basic_content_list_pickup_mythic_scroll_box` |
| Hero buff building | `basic_content_list_building_hero_buff_tier_1` |

---

## 6. Guards versus value

- **Zone content guards** = the object guard values × `guardMultiplier` × (1 ± `guardRandomization`), growing each week by `guardWeeklyIncrement`.
  - *(community)* Weekly growth compounds.
  - Objects that share a guarded group sum into one encounter *(inferred)*.
  - An encounter weaker than `guardCutoffValue` gets **no guard**.
- Passage guards come from the connection fields, not from the zone. Zone multiplier and disposition do not affect them (see the connections reference).
- Per-object guard override, map-wide:

  ```json
  "valueOverrides": [ { "sid": "dragon_utopia", "variant": 2, "guardValue": 45000 } ]
  ```

  - *(community)* `variant -1` did **not** match in tests; give the concrete variant.
  - Built-ins nevertheless write `-1` in 17 files, for the sextet at 6000 and `point_of_balance` at 7500.
  - The generator also reads `goodsValue` and `aiValue` from an override; no built-in uses them.
  - Other built-in overrides:
    - `tree_of_abundance` v0 100 000 (Chosen One, Massacre).
    - `random_hire_1..7` 6000→22 500 (Exodus) or 1000→9000 (Sprint).
    - `mine_gold` 1 000 000 (Maze gimmick).
- Item-level `guardValue` overrides one mandatory item only.

Guard tuning by role (built-in medians):

| Role | guardMultiplier | guardCutoffValue | guardWeeklyIncrement | `guardReactionDistribution` (most common) |
|---|---|---|---|---|
| spawn | 1.0 (200/267) | 1500 | 0.15–0.2 | `[2,2,1,1,0,0]` |
| side | 1.3 (mode 1.0) | 1500–2000 | 0.15 | `[120,60,20,10,4,0]` |
| treasure | 1.6 | 1500 | 0.15–0.2 | `[3,2,0,0,0,0]` |
| supertreasure | 1.6 (up to 3.0; 5.0 in Full Hire) | 1500 | 0.2 | `[1,1,4,4,2,1]` / `[3,2,0,0,0,0]` |
| center | 1.6 | 2500 | 0.2 | `[3,2,0,0,0,0]` |

Rule: **richer zone → higher pool tier, higher budget, higher multiplier**. Keep the multiplier at
1.0 in start zones so early content is reachable. Use 1.6+ where the reward is large.

---

## 7. Economy guidance (numbers from the 66 built-ins)

### 7.1 Per-zone budgets by role (all variants; median [q1–q3], max)

| Role (zones) | Guarded | Unguarded | Resources | Typical resource pool |
|---|---|---|---|---|
| spawn (267) | **250k** [125k–400k], 1M | **35k** [10k–75k] | **20k** [10k–50k] | `start_zone_medium` / `_rich` |
| side (209) | **300k** [225k–450k], 1M | 30k [10k–50k] | 25k [18.5k–32.5k] | `side_zone_poor`, `start_zone_*` |
| treasure (212) | **600k** [350k–700k] (+5000/area median) | 15k [15k–40k] | 3k (103 are 0) | `treasure_zone_poor` |
| supertreasure (71) | **1.0M** [675k–1.2M] + 12 500/area | 0 | 0 | `treasure_zone_zero` |
| center (56) | **900k** [400k–2.44M], up to 8M | 0 [0–80k] | 0 [0–32.5k] | `treasure_zone_rich` |
| connector (49) | 250k | 30k | 10k | `start_zone_medium` / `very_poor` |

### 7.2 Totals per player (sum over all zones ÷ players; flat values, variant 0)

| Players (templates) | Guarded per player: median [q1–q3] | Typical map size |
|---|---|---|
| all (66) | **1.49M** [1.04M–2.61M]; ~2.24M including the PerArea estimate | – |
| 2 (38) | 2.26M [1.38M–3.22M] | 128 [112–160] |
| 3 (5) | 1.31M | 112 |
| 4 (6) | 1.39M | 144 |
| 8 (10) | 0.85M | 168 |

- Unguarded per player: median 160k [60k–280k].
- Resources per player: median 97k [38k–186k].
- Shared zones (equally close to two or more spawns, usually treasure/center) hold a median **29 %** of the map's guarded value (q3 57 %).
- Outliers: Full Hire 24.6M/player, Syndicate 70k, Symmetry 0 (mandatory only).

### 7.3 Mines

**In the spawn zone itself** (237 spawn zones):

| Mine | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| `mine_wood` / `mine_ore` (always paired) | 2 | 190 | 33 | 12 |
| `mine_gold` | 122 | 85 | 27 | 3 |
| `mine_crystals` / `_gemstones` / `_mercury` | ~160 | ~75 each | – | – |
| `alchemy_lab` | 130 | 96 | 11 | – |

- Total mines per spawn zone: 2 (91 zones), 3 (42), 4 (21), 7 (18), 9 (15), up to 13.
- The two dominant designs:
  1. **Lean spawn**: wood + ore only. Gold and rare mines sit in the player's adjacent side zone, as in Universe: spawn = gold + wood + ore; side = crystals + mercury + gems + alchemy lab.
  2. **Full spawn**: all seven mine types in the start zone (classic templates such as Staircase and Yin Yang).

**In the player's own territory** (zones uniquely nearest to one spawn):
- Median 2 zones and **7 mines** [2–11].
- Typical composition: wood 1–2, ore 1–2, gold 1–2, one of each rare mine, 1 alchemy lab.
- Own territory budgets: G 675k, U 75k, R 50k (medians).

Recommended baseline for a 2-player 128–160 map (inferred from the medians):

| Zone (per player) | Mandatory mines | Pools | G / U / R |
|---|---|---|---|
| Spawn | wood, ore (hugging town), gold (guarded, mid-zone), 1 rare by biome | `t1_base` or `t2_base`; `start_zone_medium` | 250k / 35k / 20k, ×1.0 |
| Side/treasure ×1–2 | gold or 2 rare mines + alchemy lab | 7-kind t2→t3; `side_zone_poor` / `treasure_zone_poor` | 300k–600k / 15–30k / 3–25k, ×1.3–1.6 |
| Shared center | 1–4 gold mines (labelled, with roads), utopia/legendary | 7-kind t4–t5; `treasure_zone_rich` | 1M–2.5M / 0 / 0, ×1.6, cutoff 2500 |

### 7.4 Fairness between players

- Symmetric templates give every spawn **identical** sets, pools, values and limits. Do the same: one shared set per role, or mirrored `_A`/`_B` sets differing only in labels and connection names.
- Compare each player's territory, not just the spawn zones. The editor's Summary page (`src/core/summary.ts`) assigns each zone to the nearest spawn by hops and reports the largest relative gap in towns, mines, dwellings and value.
- Fixed-sid rare mines differ in value per faction. A `rare_mines_by_biome` pick gives each player the biome's own resource. Fixed sids give everyone the same mine.
- PerArea budgets scale with free cells, so two zones with the same values but different `size` or layout obstacle fill get different budgets.
- Asymmetric built-ins are deliberate (human vs AI, or handicap layouts): All Around, Hard Place, Last Stand, Nuclear, Sworn, Staircase, Yin Yang, Junction, One for All, Three of a Kind, King of the Hill, Expanse, Mini-Nostalgia; Maneuvers and Wastelands spawns also differ. Don't copy their numbers into a fair PvP template.
- `owner` on mines gives a player a running start. Use it symmetrically or not at all.

---

## 8. Common mistakes

1. **Unknown ids.** A pool, list or sid that is not in the game data gives silently empty content. Copy ids from `vocab.json`, `catalog.json` or a built-in. Don't invent `classic_template_pool_random_t5_base` (it does not exist) or `t0` pools.
2. **Non-mirrored classic pools.** The guarded and unguarded 7-kind lists must have the same tier and kinds in order. Don't mix tiers in one zone.
3. **`resourcesContentPool` with 0 or 2+ entries.** Always exactly one id.
4. **A dangling `mandatoryContent` / `contentCountLimits` name.** Every zone name must match a top-level set. Built-in typos exist; don't copy them.
5. **Several limit names expecting them to stack.** The generator picks **one** at random.
6. **Dropping the 51-entry base block** from a limit set. Without it, those objects are uncapped *(inferred)*. Start from `BASE_LIMITS`.
7. **Capping mines with limits.** It has no built-in precedent. Place mines through mandatory content.
8. **`includeLists` together with `sid`** in one item, or nested `content` without `includeLists`.
9. **Expecting a list item to produce several objects.** One item = one object; repeat the item.
10. **Labels that roads or rules use but that are missing or duplicated** in the zone's set. Road `to: MandatoryContent` must name a label in *this zone's* set.
11. **Sharing a set across zones with different `mainObjects`** while its rules use `MainObject ["1"]`, or **sharing a set with `Connection` rules** across zones that don't touch that connection.
12. **Setting `isMine` on a non-mine, or leaving it off a mine** (`alchemy_lab` needs it too).
13. **Guarding utility buildings.** Use `isGuarded: false` for `mana_well`, `fountain`, `stables`, `watchtower`, `tavern`.
14. **Huge PerArea values.** 10 000 PerArea adds roughly 0.5M–1M per zone. Check the estimate before using it.
15. **Rich content in a start zone.** A t4/t5 pool, legendary items or T7 pandoras in the spawn with multiplier 1.0 breaks the early game. Ban `pandora_box` 50 and limit 48 in spawn limits, as built-ins do.
16. **Zero budgets plus an empty mandatory set** give an empty zone. The editor flags only the case where the zone references no set at all; an empty set slips through.
17. **`valueOverrides` with `variant: -1`** may not apply *(community)*. Give concrete variants. Duplicate sid+variant pairs are an error.
18. **Pandora variants from the old 0–27 table.** Built-ins use 36–60.
19. **`rare_mines_by_biome` in a Sand zone** has no matching entry *(inferred)*. Use a fixed rare mine there.
20. **Unfair per-player content.** Run the Summary page's imbalance check. Equal spawn values are not enough if the side and treasure zones differ.

---

## Appendix: contradictions and caveats between sources

- **Pandora variants.** `gameLists.json` and the community "VariantMapping" use 0–27 (gold 0–3, XP 4–7, units 8–14, stats 15–18, schools 19–22, spell tiers 23–27). The built-in templates use 36–60. Treat the 36–60 meanings as inferred.
- **Classic pools.** `gameLists.json` contains only t2 classic pools, and all 8 kinds have identical list membership. One community document mentions t0–t5. The built-ins use t1–t5 and have no `t5_base`.
- **`valueOverrides` variant -1.** 17 built-ins use it, but a community probe found it has no effect. The editor shows an info hint.
- **Rule-type frequencies.** One community document cites MainObject 2594, Road 1053 and Crossroads 1032. The corpus count for `mandatoryContent[].rules` is Road 1010, MainObject 551 and Crossroads 347; the community numbers probably include other structures.
- **Budget formula.** The decompiled code and the editor UI agree (`flat + round(perArea × playableArea × 0.1)`). An early research draft guessed `value + perArea × area` with unknown units.
