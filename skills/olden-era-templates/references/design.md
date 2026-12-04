# Designing a good template: shapes, balance, sizing, recipes

Read this when you choose the zone graph, set guards and budgets, or check a draft for fairness.
For field syntax, see the format references. This file covers what makes a template work.

**Evidence labels**
- Plain text: measured from the 66 built-in templates (game build about v0.82.07, Oct–Nov 2026), or read in the decompiled generator code that the community knowledge base cites as `[DC]`.
- **(community report)**: a single player or tool-author source that has not been tested.
- **(inference)**: our own reading of the data.
- **(recommendation)**: advice from this file, not a game rule.
- **Version warning**: patches retune guards, sizes and battle days almost every release. Treat every number here as a typical value, not a constant.

Glossary used below:
- **Hop**: crossing one non-`Proximity` connection.
- **Route**: a path from spawn to spawn. Two routes are *independent* when they share no intermediate zone.
- **Passage**: a `Direct` or `Default` connection that becomes a ground gate.
- **Ring 1**: the zones directly connected to a spawn.

---

## 1. Ground truth that shapes every design

### 1.1 How the generator treats connection types [DC]

| `connectionType` | Ground gate | Forces zones to touch | What happens at generation | Count in built-ins (all variants) |
|---|---|---|---|---|
| `Direct` | required | yes | Ground passage with a guard at the gate. **If no valid gate can be placed, it silently becomes a Portal.** | 917 |
| `Default` | optional | no | Becomes `Direct` if a gate fits, otherwise `Portal`. Used by big FFA and PvE maps. | 412 |
| `Portal` | no | no | Portal building at both ends; **both ends get the connection's guard squad**. | 187 |
| `Proximity` | no | yes | Layout hint only: pulls zones together (`length` adds graph distance). No gate, no guard, no portal. Cannot be a road or placement target. | 178 |
| `GladiatorArena` | required (not a ramp) | yes | The arena is placed at the gate. **If no gate fits, generation throws "Failed to place gladiator arena."** | 2 (Helltide, Symmetry) |

Consequences:
- A design is only as good as the generator's ability to make the connected zones **adjacent**. Every `Direct` edge is an adjacency demand. Too many demands means portals.
- Connection-level `road` and `simTurnSquad` are kept for compatibility but are not read by the inspected generator code [DC]. Real roads come from zone-level `roads[]`, from a main object or crossroads to a connection.
- `guardZone` takes effect only when it names one of the two endpoints; otherwise it is discarded [DC]. 160 built-in connections point it at a missing `Center` zone, which is harmless.
- `guardMatchGroup`: every connection in the group reuses one rolled guard squad. Every built-in group has exactly 2 members with equal `guardValue`, one per player. This is the fairness tool for mirrored passages.
- Several connections between the same zone pair produce several passages. Jebus-style maps use 5–7 parallel `Direct` links (Jebus Cross 5, Jebus Outcast and Outcast Tournament 7).

### 1.2 How the editor measures fairness (`src/core/summary.ts`)

Agents should reason with the same metrics:
- **Territory:** each zone belongs to the spawn with the fewest hops to it. Ties go to "shared". `Proximity` is ignored; `Portal` counts as 1 hop.
- **Per-player share:** zones, summed `size`, towns (Spawn, City, AbandonedOutpost), mines and dwellings from `mandatoryContent`, and estimated content value.
- **Value estimate:**
  - Each budget is `flat + round(freeCells × perArea × 0.1)`, where `freeCells ≈ mapCells × zone.size / Σsize × (1 − obstaclesFill)`.
  - The real engine uses playable cells after obstacles are placed [DC], so this is an estimate.
- **Imbalance:** the largest relative gap `(max−min)/max` between players over towns, mines, dwellings and value. 0 means equal.
- **Routes:** checked for every spawn pair when there are 4 or fewer players, otherwise for each spawn and its nearest rival:
  - `hops`: the fewest crossings;
  - `guardSum`: the weakest total guard on any path (Dijkstra; negative guards count as 0);
  - `guardMax`: the largest single guard on that path;
  - `routes`: the number of vertex-disjoint paths (max-flow).
- **Guard tiers** (the map chips): 0 = ≤0, 1 = ≤10k, 2 = ≤30k, 3 = ≤80k, 4 = ≤150k, 5 = >150k.
- **Symmetry check** (`symmetry.ts`):
  - Pairs zones by name, swapping A↔B, C↔D, E↔F, G↔H, or 1↔2 when there are no letters.
  - Compares size, layout, budgets, pools, guard settings, hire arrays, mandatory and limit sets, and main objects (type, guard, buildings).
  - **Name mirrored zones `X-A` / `X-B` so the check works.**

---

## 2. Catalogue of graph shapes in the built-ins

Notation:
- `p`: players. `size`: map edge in tiles. `z/c`: zones / connections in variant 0, all types included.
- `var`: number of variants. `Cl` = Classic, `SH` = SingleHero.
- `hops`, `rt` (independent routes) and `weak` (weakest guard sum) are computed with the editor's metrics, spawn to spawn.
- A dash means the halves are not connected; players meet only in tournament battles.

### 2.1 Two-player shapes

**A. Duel with a contested centre.** Mirrored arms (spawn, then side or treasure zones) that meet at one or two centre zones. This is the default competitive shape.

| Template | Mode | size | z/c | var | hops | rt | weak | Structure notes |
|---|---|---|---|---|---|---|---|---|
| Universe | Cl | 96 | 5/5 | 1 | 4 | 1 | 95k | Spawn→Side 15k→Center 32.5k; City Hold |
| Arcade | Cl | 80 | 5/5 | 3 | 4 | 1 | 290k | Spawn→Treasure 45k→Center 100k; built cities, City Hold |
| Miracle | Cl | 80 | 7/9 | 1 | 3 | 2 | 36k | Side and Treasure per player; Treasure-A↔B 24k cross-link |
| Crossroads | Cl | 96 | 9/11 | 1 | 4 | 1 | 60k | Two jackpots (SuperTreasure 1.2M, Treasure 700k) linked by a portal |
| Eye of the Storm | Cl | 144 | 7/16 | 1 | 2 | 3 | 60k | Centre 2M; sides double-linked to the centre; side-to-side portals 90k |
| Madness | Cl | 80 | 8/17 | 1 | 4 | 2 | 28k | Two centres; negative guards between own sides |
| Wastelands | Cl | 128 | 9/16 | 1 | 3 | 2 | 63k | 4 connectors + centre + 2 treasures; **asymmetric (vs-AI tag)** |
| Sand Clover | Cl | 128 | 13/26 | 1 | 3 | 3 | 88k | Clover: 4 leaves (size 0.5) around a small centre, 2 unguarded links per leaf |
| Zookeeper | Cl | 80 | 8/10 | 1 | 2 | 2 | 104k | Centre (size 2.0) reachable only by portal 60k |

**B. Jebus hub.** A few huge zones (5,000–6,400 tiles each). Spawns and side zones touch the centre through 5–7 parallel `Direct` passages. Spawn↔side and spawn↔spawn links are `Proximity` only, so every fight happens through the centre.

| Template | Mode | size | z/c | var | Guards (centre side) | Win |
|---|---|---|---|---|---|---|
| Jebus Cross | Cl | 176 | 5/27 | 3 | spawn 77,777 ×5, side 66,666 ×5, side↔side portal 88,888 | City Hold 6 days |
| Jebus Cross Classic | Cl | 160 | 5/24 | 1 | 66,666 / 55,555 (×5) | City Hold |
| Jebus Arena | Cl | 160 | 5/25 | 1 | as Jebus Cross; centre holds the GladiatorArena | Final Battle |
| Jebus Outcast | SH | 160 | 5/26 | 3 | 70k ×7 spawn, ×3 side | Capital Hold flags + cityHold |
| Vendetta | SH | 160 | 5/25 | 1 | 100k ×5; side zones 1M each, reached by `Direct` ×3 + `Portal` | Guardian's Demise |
| OctoJebus | Cl | 240 | 9/48 | 1 | 8 spawns × 5 links at 70k; spawns ring-linked by Proximity | Capital Hold |

- Spawn to spawn is 2 hops with 1 independent route. The weakest guard sum is 133k–200k.
- Paired passages use `guardMatchGroup` (Jebus family, Vendetta).

**C. Lanes / parallel corridors.** Two or three corridors between the bases, with guards rising toward the enemy.

| Template | Mode | size | z/c | hops | rt | Notes |
|---|---|---|---|---|---|---|
| Last Fortress | Cl | 128 | 11/14 | 4 | 1 | One exit per spawn into a 3×3 grid (Side/Left/Right-Center) |
| Trinity | SH | 112 | 11/12 | 3 | 3 | Green (portal 6k, then 9–12k), Yellow (12–45k), Red (45k→70k) lanes |
| Maneuvers | Cl | 128 | 11/12 | 3 | 3 | Same idea, **asymmetric** (Player2 owns the B cities; vs-AI tag) |
| Harmony | SH | 112 | 8/10 | 3 | 2 | Front: Side 10k → Center 32.5k → Center-A↔B 60k. Back: 0.15-size Back zones, −10k, then 240k |

**D. Chains.** Linear sequences where distance is the main defence.

| Template | Mode | size | z/c | hops | Notes |
|---|---|---|---|---|---|
| Highway | SH | 80 | 8/8 | 7 | Spawn→Side1 15k→Side2 30k→Side3 45k, then Side3-A↔Side3-B 80k ×2 |
| Christmas Tree | SH | 128 | 11/16 | 4 | Trunk plus branches, from Spawn-A (1.0) at the top to Spawn-B (1.75, 2 cities); asymmetric, vs-AI tag |
| Sprint | SH | 128 | 14/14 | — | Two separate 7-zone chains with guards 6/12/21/36/60/90k; tournament |

**E. Separated halves (tournament).** Each player gets a closed, mirrored half. The halves are joined only by `Proximity`. This holds for all 80 variants: `tournament == true` exactly when spawns are unreachable through non-Proximity links.

| Template | Mode | size | z/c | var | Half structure |
|---|---|---|---|---|---|
| Exodus / Exodus Classic | SH | 128 | 10/25, 10/23 | 1 | Spawn → 2 treasures (17.5k, ×2 each) → Center-Treasure 45k (35k Classic) → SuperTreasure by portal 80k (60k) |
| Galaxy | SH | 112 | 10/16 | 1 | 2 sides → 2 treasures (portals 14k/24k); Treasure↔Treasure 60k ×3 |
| Infinity | Cl | 112 | 8/15 | 1 | Spawn → Side-1 → Side-2 10k each; Center-A 30k ×2 |
| Mix | SH | 128 | 10/31 | 1 | Two spawn zones per player (second spawn via portal 8–10k); 19 Proximity hints |
| Jebus Tournament | Cl | 160 | 4/14 | 1 | Spawn (2.2) → own Center 66,666 ×5 |
| Outcast Tournament | SH | 160 | 4/16 | 3 | Spawn (0.75) → own Center (1.75) 100k ×7 |
| Chosen One / Massacre | Cl / SH | 192 / 176 | 24/27, 24/31 | 1 | 12 zones per half: sides → side-spawns (cities) → treasures, mostly by portals 17.5–55k |

**F. Final battle / arena.** The halves are linked only by the arena, or the arena sits in a shared jackpot.

| Template | Mode | size | z/c | How the arena joins |
|---|---|---|---|---|
| Helltide | SH | 128 | 8/15 | `GladiatorArena` connection Center-Win-A↔B, guard 5,000,000; treasure halves linked only by Proximity |
| Symmetry | SH | 80 | 6/5 | Spawn→Side 3k→portal 9k→arena connection 45k between the far sides |
| Blitz | SH | 128 | 17/34 | Two chains (portals 12.5k/20.5k) feeding shared SuperTreasure-1..3; the arena is a main object in SuperTreasure-3; guards climb 5.5k→42.5k |
| Jebus Arena | Cl | 160 | 5/25 | Arena main object in the Jebus centre |

**G. Large mesh (1v1 on big maps).** Many neutral city zones, cycles everywhere, and cheap guards (3–6k) on most links.

| Template | Mode | size | z/c | var | hops | rt | Notes |
|---|---|---|---|---|---|---|---|
| Anarchy | Cl | 160 | 15–20 / 10–37 | **5** | 2–6 | 1–5 | Variants differ in graph; mostly `Default` |
| Flashback | SH | 192 | 25/50 | 1 | 6 | 2 | Expanse-like web (connectors, 8 treasures, super-treasure leaves); six "Spawn-C..H" zones hold neutral cities/outposts |
| Overthrow | Cl | 192 | 21/34 | 1 | 6 | 2 | Neutral "Spawn-C..H" zones with cities |
| Full Hire | SH | 240 | 48/52 | 1 | 9 | 2 | 48 zones, all `Default` at 3k; the zone-count maximum |

**H. Islands joined by portals.**
- Maze (SH, 160, 28 zones, 3 variants) uses **only `Portal`** (28/28). It has three 8-hop ladders (Bronze, Silver, Gold) with guards 4k → 15k → 30k → 45k → 60k.
- Portals as deliberate shortcuts or gates elsewhere:
  - Fair'n Square: inner treasure square, 45k.
  - Zookeeper: the centre, 60k.
  - Pyramid: one treasure per player behind a portal.
  - Wastelands: 80k connector portals.
  - Eye of the Storm: side↔side, 90k.
  - Crossroads: jackpot↔jackpot.
  - Chosen One and Massacre: treasures.

### 2.2 Three to eight players

| Shape | Template | p | Mode | size | z/c | Structure |
|---|---|---|---|---|---|---|
| Triangle + jackpot | Pyramid | 3 | Cl | 112 | 6/10 | 3 spawns, 2 treasures, SuperTreasure (3M). A and C reach one treasure by portal, B by passages; asymmetric by design (inference) |
| Shamrock (3-fold) | Shamrock | 3 | Cl | 176 | 16/21 | Spawn→Side→hub Center→3 Center-X pockets (24k); back chain Side-Back-1→Back-2→the next player's Side (12/17.5/39.5k) |
| 2v1 vs AI | Horns | 3 | SH | 112 | 6/12 | Player-1/2 each have a treasure (25k ×3) and a 60k road to the Center; the AI base (900k, extra-rich towns) is next to the Center |
| PvE arms | Sworn, Yin Yang | 3 | SH / Cl | 96 / 112 | 11/12 | Player1 arm vs two AI arms, chained 10–60k; Yin Yang's AIs share a 200k portal |
| Ring of shared treasures | Fair'n Square | 4 | Cl | 128 | 12/16 | Each spawn touches 2 shared treasures (24k) → ring; plus its own portal treasure (12k); inner 2×2 portal square (45k) |
| Corridor | Hallway | 4 | Cl | 144 | 14/29 | Spawn+Side pairs on a 4-zone hallway (30k in, 60k along); 2 big treasures (portals 60k) |
| Grid | Symphony | 4 | Cl | 192 | 33/40 | 24 filler zones + 4 treasures + super; all `Direct` 3–12k |
| 2v2 humans vs AI | Countdown | 4 | Cl | 128 | 6/8 | Player-1/2 both link to Connector-1/2 (40k); each connector leads to one AI spawn (40k); teammates Proximity-linked |
| PvE hub | One for All, Junction | 4 | Cl / SH | 176 / 144 | 16/27, 10/9 | Player hub with 3 arms to AI spawns (`Default` 12.5–60k) |
| PvE star | All Around, Last Stand | 5 | SH / Cl | 144 / 160 | 17/16, 21/24 | Player hub (Spawn-A / Spawn-Player), 4 arms each leading to an AI spawn |
| Rotational 6 | Kerberos | 6 | Cl | 128 | 13/21 | Spawn pairs share 3 connectors (6k) → 3 treasures (24k; ring by portal 45k) → SuperTreasure (45k ×3) |
| 3v3 vs AI | Three of a Kind | 6 | Cl | 176 | 15/24 | Each human: 3 sides (portal 6k, 12k, 45k); each side leads to an AI spawn at 90k; AI budgets 50k/500k/1M |
| PvE chain | Staircase | 6 | SH | 160 | 13/13 | Tree of spawns with rising guards (10k→50k) |
| PvE hub | King of the Hill, Nuclear | 7 | Cl | 144 / 192 | 13/18, 25/24 | Spawn-Player hub with 6 arms (KotH: 6 shared treasures, 45k; AI spawns at −2k) |
| Star (all vs one) | Hard Place | 8 | Cl | 144 | 8/14 | Spawn-Player (1.6) linked to 7 AI spawns, 50k ×2 each |
| Spider web | Spider | 8 | Cl | 192 | 24/40 | Each spawn touches 3 treasures and each treasure 3 spawns (3k); each treasure leads to a SuperTreasure leaf (9k ×2) |
| Diamond (bipartite) | Diamond | 8 | Cl | 144 | 16/32 | A and B at the poles each touch 4 treasures (3k); C–H each touch 4 treasures (6k); treasures 2 cities, 1M |
| Web with connectors | Expanse | 8 | Cl | 192 | 25/44 | Spawns → connectors (3k) / treasures (6k) → 4 SuperTreasure leaves (9k); all `Default` |
| Ring + hub | Ikarus | 8 | Cl | 160 | 17/24 | Each spawn → own treasure (6k); treasures in a ring (45k) and each linked to the Center (45k, 2M) |
| Ring + hub (tiny) | Showdown | 8 | Cl | 96 | 9/16 | Spawns in a ring (3k) plus each to the Center (6k); no cities |
| Two clusters | Mini-Nostalgia | 8 | Cl | 144 | 15/14 | A and B each hub 3 spawns (3k); each of those has a treasure (6k); A and B reach the Center at 70k (tree, no cycles) |
| Team pairs | Mayhem | 8 | SH | 176 | 20/30 | 4 teams of 2; teammates linked at −10k; sides 4k; treasures 30k in a square |
| Team blocks | Syndicate | 8 | Cl | 176 | 20/30 | 4v4; each spawn shares sides with teammates (6k); cross-team side links 6k |
| Hub Jebus | OctoJebus | 8 | Cl | 240 | 9/48 | See 2.1-B |

### 2.3 Players × size × zones (variant 0)

| Players | Templates | Sizes used | Zones (min / median / max) |
|---|---|---|---|
| 2 | 38 | 80 ×6, 96 ×2, 112 ×4, 128 ×11, 144, 160 ×8, 176 ×2, 192 ×3, 240 | 4 / 9 / 48 |
| 3 | 5 | 96, 112 ×3, 176 | 6 / 11 / 16 |
| 4 | 6 | 128 ×2, 144 ×2, 176, 192 | 6 / 14 / 33 |
| 5 | 2 | 144, 160 | 17 / 19 / 21 |
| 6 | 3 | 128, 160, 176 | 13 / 13 / 15 |
| 7 | 2 | 144, 192 | 13 / 19 / 25 |
| 8 | 10 | 96 (Showdown), 144 ×3, 160, 176 ×2, 192 ×2, 240 (OctoJebus) | 8 / 17 / 25 |

- Modes: Classic 41, SingleHero 25.
- Templates with several variants: Anarchy 5; Arcade, Jebus Cross, Jebus Outcast, Maze and Outcast Tournament 3 each; all others 1. The game picks a variant at random (inference).

---

## 3. Balance principles

### 3.1 Symmetry: equal land and value per player
- **Mirror everything that belongs to a player.** Mirror zone `size`, `layout`, the three budgets (and `PerArea`), pools, guard settings (`guardMultiplier`, `guardCutoffValue`, `guardWeeklyIncrement`, `guardReactionDistribution`, `diplomacyModifier`), hire arrays, mandatory and limit sets, main objects, and the guards on mirrored connections.
- **Two-player PvP built-ins are mirrored by name.** Spawn-A/B, Side-A/B, Treasure-A/B; the faction rule `differentFrom: 0 Spawn-B` appears about 63 times.
- **Deliberately asymmetric built-ins** are tagged "versus AI" only:
  - Christmas Tree, Maneuvers and Wastelands: Spawn-B is bigger or richer, or Spawn-A has costly exits.
  - Pyramid (3p) mixes portal and passage access.
  - Shamrock's spawn→side→centre guards are 8k+8k for A, 8k+16k for B and 16k+16k for C (also tagged versus AI only).
  - Pyramid gives B passages to both treasures while A and C each get one portal; it is tagged for both AI and human play, and the intent is unknown.
  - Do not copy these numbers into a PvP template.
- **Symmetric JSON is not a symmetric map.** Players report one side getting 8 stat boosters to the other's 3 on Exodus, and 3 towns to 1 on Christmas Tree (community report).
  - The developers fixed "asymmetrical map generation on competitive templates" in Patch #13.
  - Reduce randomness where fairness matters: put key objects in `mandatoryContent` with placement rules rather than leaving them to random budgets.
- **Shared zones** (equidistant from two players) count as neither player's. In FFA maps, place them so that every player touches the same number of shared zones (Diamond, Spider, Fair'n Square).
- **Faction-safe treasure:** treasure areas "are guaranteed not to match the faction of the player who owns that treasure area" (Jebus Tournament patch note). Use faction `FromList` with `differentFrom: 0 Spawn-X` on treasure cities.
- **Target:** editor imbalance 0 for PvP. A few percent is acceptable only when caused by rounding of per-area value (recommendation).

### 3.2 Path length and independent routes between players

| Feel | hops | Independent routes | Built-in examples |
|---|---|---|---|
| Brawl / fast | 1–2 | 2–5 | Showdown, Eye of the Storm, Anarchy v0 |
| Standard duel | 3–4 | 1–3 | Universe, Miracle, Crossroads, Sand Clover, Trinity |
| Long build-up | 5–9 | 1–2 | Highway (7), Maze (8), Full Hire (9), Flashback (6) |
| Jebus | 2, through one hub | 1 | Jebus family (the strength is in the guards, 133k–200k) |
| No contact | — | 0 | Tournament halves |

- One route means a single choke: the defender knows where the attack comes from (Jebus, Universe, Highway).
- Two or three independent routes reward scouting and allow flanking (Sand Clover, Trinity, Eye of the Storm). Prefer 2+ for maps longer than about 4 hops (recommendation).
- Portals count as 1 hop but cross the map instantly. They shorten a route without making it visible on the terrain.

### 3.3 Guard strength on the way to rivals
- **Guard ladder** (2-player PvP; first exit → contested reward):

| Step | Typical `guardValue` | Built-in examples |
|---|---|---|
| Spawn → ring 1 (own side or treasure) | 3k–6k (Classic); 4k–25k (SingleHero) | Crossroads 6k, Miracle 3k, Galaxy 4k/7k, Blitz 5.5k, Sprint 6k, Highway 15k, Exodus 17.5k, Helltide 25k |
| Ring 1 → mid zones | 9k–35k | Shamrock 8–16k, Sand Clover 35k, Exodus Classic 35k |
| Into treasure / centre | 45k–60k | Arcade 45k, Ikarus 45k, Crossroads 60k, Anarchy 60k |
| Jackpot / super-treasure / final gate | 60k–100k | Exodus portal 80k, Arcade 100k, Vendetta 100k, Jebus 66,666–88,888 |
| Hard wall ("only late") | 200k–240k | Yin Yang portal 200k, Harmony back 240k |

- Across all built-ins, connections touching a spawn have guards with quartiles 4.5k / 15k / 50k (10th percentile 3k, max 100k). Connections touching Center or SuperTreasure zones: median 50k.
- **45,000** is the recurring "primary guard" step (Exodus, Sand Clover, Arcade, Ikarus, Kerberos, the Symmetry arena). It is inherited from HotA's "PG = 45000" (community convention).
- `guardValue` is an army-value budget. Community probes: about 5k ≈ a T1 stack, 200k ≈ two T7 stacks; scaling looks linear (community report).
- **Negative `guardValue`** (−2k to −10k; 35 cases) appears on links between a player's own zones or between teammates: KotH spawn→treasure −2k, Mayhem teammates −10k, Harmony back −10k, Madness and Zookeeper −5k. The meaning is unknown, possibly "no guard" (unverified).
- **`guardValue: 0`** on 8 `Direct` links (Sand Clover leaf→centre). Whether 0 means unguarded is untested (unverified).
- **Equal guard totals on the weakest path for every player** is the key PvP check (`guardSum` in the editor). Pair mirrored passages with `guardMatchGroup` so they also roll the same creature.
- Zone guards (encounters inside a zone) come from zone fields, not connections. Medians:

| Zone fields | Spawn | Side | Treasure | Centre | Super-treasure |
|---|---|---|---|---|---|
| `guardMultiplier` | 1.0 | 1.4 | 1.6 | 1.6 | 1.6 (up to 5.0) |
| `guardCutoffValue` | 1500 | 1500 | 1500 | 2000 | 1500 |
| `guardWeeklyIncrement` | 0.15 | 0.15 | 0.15 | 0.2 | 0.2 |

  - `guardRandomization` is 0.05 in all 1021 zones. Community tests say values above 0.25 break placement (community report; the editor warns).

### 3.4 Buffer and treasure zones
- **Ring 1 is the player's private economy.** It is cheap to enter (3–6k), and holds mines, dwellings and one or two cities in mandatory content.
- **Treasure zones** hold value behind 1.5–1.6× zone guards. Role medians in built-ins:

| Role | `size` median (range) | guarded / unguarded / resources budget (median) | Mines in mandatory (median) |
|---|---|---|---|
| Spawn | 1.0 (0.75–2.2) | 250k / 35k / 20k | 3 |
| Side / buffer | 1.0 (0.15–1.35) | 250k / 25k / 20k | 2 |
| Connector | 1.0 (0.7–1.25) | 300k / 30k / 12.5k | 3 |
| Treasure | 1.0 (0.45–1.5) | 600k / 20k / 10k | 1 |
| Centre | 1.0 (0.35–2.0) | 600k / 20k / 20k (Jebus 2.15M–8M) | 1 |
| Super-treasure | 1.0 (0.5–1.5) | 1M / 0 / 0, plus 12.5k–25k per area | 1 |

- Per-area budgets are mostly 0 for spawns, 5k for treasures and 12.5k for super-treasures. Runtime budget = flat + round(perArea × playableArea × 0.1) [DC].
- If both the flat and per-area budgets are 0, the pool is inert (confirmed by community probe). The editor flags zones with no budget and no mandatory content as "will be empty".
- **Buffer zones between rivals** (side/connector zones on the front) make the first contact a choice rather than an accident. Hallway, Fair'n Square and Kerberos all put a shared zone between neighbours instead of a direct spawn↔spawn link.

### 3.5 Centre as the contested reward
- Make the centre the richest reachable zone and guard it more than anything a player owns: centre median 600k guarded, mult 1.6, 45–100k guards on every entrance.
- Every player must reach it in the same number of hops with the same guard sum. This matches the official design goal that "distance between the starting town and the higher value biomes… is kept similar for all players".
- Options seen:
  - one jackpot (Universe, Arcade, Ikarus, OctoJebus);
  - two centres (Madness, Infinity, Harmony Center-A/B);
  - a centre reached only by portal (Zookeeper);
  - many small super-treasure leaves, one per pair or per player (Spider, Expanse, Anarchy).
- Win conditions that live in the centre:
  - City Hold: one `holdCityWinCon: true` City (Jebus Cross 6 days, Universe 4, Arcade 3).
  - An arena main object (Jebus Arena, Blitz).
  - Players complain when they cannot tell which city is the target (community report). Put the hold city in the obvious centre.

### 3.6 Portals and their effect
- **Intended portals** are fine: shortcuts (Eye of the Storm), gated jackpots (Exodus 80k, Zookeeper 60k), or a portal-only maze.
- **Effects:**
  - The zones need not touch, so portals relieve layout pressure.
  - Both portal ends carry the same guard squad.
  - Hop distance stays 1 while map distance can be anything, so the editor's hop-based territory and route checks still apply.
- `portalPlacementRulesFrom/To` position the portal buildings (Crossroads / MainObject / Road rules). They are valid only on `connectionType: "Portal"`.
- **Unintended portals** come from a `Direct` that found no gate, or a `Default` that fell back. See section 6.

### 3.7 AI-only zones and team templates
- There is no "AI-only" flag. The convention is a naming and role pattern:
  - PvE: Player1 in `Spawn-Player` (Hard Place, Last Stand, Nuclear, One for All, Yin Yang, KotH), AIs in `Spawn-1..N`.
  - Team maps: `Player-1/2` against `Spawn-AI-*` / `AI-Spawn-*`.
  - Nuclear uses separate layouts `zone_layout_player_spawn` / `zone_layout_ai_spawn`.
- **AI bases are richer and better guarded:**
  - Horns AI: 900k guarded, `extra_rich_buildings_construction`, spawn guard 18.5k.
  - Countdown AI spawns: size 1.2 vs the players' 0.8, 2 extra cities.
  - Three of a Kind AI spawns escalate: 50k / 500k / 1M guarded.
  - The approach to AI bases is heavy: 40k (Countdown), 60k (Horns), 90k (Three of a Kind).
- All PvE templates (`templates_description_pve_*`) use `allianceIndex: -1`, with teams chosen in the lobby. They also set `factionLawsExpModifier = astrologyExpModifier = 0.5`.
- Custom templates can feel easier because the AI plays worse on them. The one fix on record changed the spawn `guardCutoffValue` from 2000 to 1500 (community report).

### 3.8 Single Hero vs Classic

| Aspect | Classic (41) | SingleHero (25) |
|---|---|---|
| Hero rules | `heroCountMin/Max/Increment` typically 5/10/1, 3/6–8/1, 2/6/1 | 1/1/1, `heroHireBan: true`, `lostStartHero: true` (24 of 25; Mayhem is the exception) |
| Spawn budget (median guarded / unguarded / resources) | 200k / 35k / 15k | 300k / 50k / 35k |
| Mines in spawn mandatory (median) | 2.5 | 4 |
| Spawn main-object guard (median) | 2,000 | 10,000 |
| Ring-1 guards | 3–6k | 4–25k (Blitz 5.5k, Sprint 6k; Exodus 17.5k, Helltide 25k) |
| Typical bonuses | none, or `add_bonus_hero_stat` (Jebus) | free spell (Town Portal etc. via `add_bonus_hero_spell`), stat bonus, army ×2 (`add_bonus_hero_unit_multipler`: Helltide, Massacre) |
| Bans | rarely any | movement and diplomacy items (Boots of Travel, Diplomacy set…), often `skill_siege` on tournaments |

- Officially, Single Hero templates "have more creature dwellings", and adventure spells may be available from the start (Devlog #2).
- The hero cap is `min(heroCountMax, heroCountMin + heroCountIncrement × citiesOwned)` (inferred; strongly supported by the descriptions). In Classic keep `heroCountMin ≤ heroCountMax`; Single Hero uses 1/1/1.

### 3.9 Tournament and arena templates
- **Tournament:**
  - Exactly 2 players (the editor warns otherwise).
  - **Spawn halves must not be connected** except by `Proximity`. The editor warns about tournament with connected spawns, and about separated spawns without tournament or arena.
  - Battle day *i* = `tournamentAnnounceDays[i] + tournamentDays[i]`; the arrays have equal length; announce days strictly increase; no battle on day 1.
  - `tournamentPointsToWin = ceil(rounds / 2)` (best of 3 → 2, best of 5 → 3).
- **Mirrored halves must give the same reward ladder.** Built-ins add Proximity "pseudo" links between matching zones of the two halves (Exodus has 11). This keeps the halves side by side, and adjacency probably also governs when simultaneous turns break (inference).
- **Arena:**
  - `gladiatorArena: true` needs a `GladiatorArena` main object or connection (error otherwise).
  - An arena connection needs a ground gate, so keep the two arena zones adjacent and not overloaded.
  - Helltide guards its arena link with 5,000,000 (effectively impassable).
  - `gladiatorArenaDaysDelayStart`: Blitz 21, Helltide and Symmetry 30, Jebus Arena 0.
- `championSelectRule: "Selected"` expects a `gladiator_spire` in mandatory content (Infinity, Jebus Arena).

---

## 4. Sizing

### 4.1 Map size and zone count
- Maps are square, `sizeX == sizeZ`, a multiple of 16 from 80 to 240. Built-in sizes: 80, 96, 112, 128, 144, 160, 176, 192, 240.
- **Tiles per zone** (`size² / zoneCount`, variant 0):

| Percentile | 10 % | 25 % | 50 % | 75 % | 90 % |
|---|---|---|---|---|---|
| Tiles per zone | 915 | 1113 | 1422 | 1750 | 2240 |

  - The minimum is 324 (Harmony Back-A, size 0.15). Jebus hubs run at 5,000–6,400.
- **Rule of thumb:** `zoneCount ≈ size² / 1400`, plus or minus 30 %. That gives 80 → 3–6, 96 → 5–9, 112 → 6–12, 128 → 8–15, 144 → 10–19, 160 → 13–24, 176 → 15–29, 192 → 18–34, 240 → 29–53.
- Below about 900 tiles per zone, zones get cramped and adjacency becomes hard to satisfy. The editor flags any zone under 500 cells (its estimate: `size² × zone.size / Σsize`).
- Above about 2,500 tiles per zone, keep parallel passages (Jebus style). Large empty zones walk slowly (inference).
- Bigger maps for more players are a soft rule only: Showdown is 8 players on 96, and Full Hire is 2 players on 240.

### 4.2 Zone `size` values
- `size` is a relative share of the map: zone cells ≈ `mapCells × size / Σ(size)`. Only the ratios matter.
- Observed range 0.15–2.2; most zones are 0.75–1.25. By role (median): spawn 1.0, treasure 1.0, super-treasure 1.0 (often 0.65–0.75 leaves on FFA maps), centre 1.0–1.5 (Jebus 1.35–2.0).
- Small special zones are possible: 0.15–0.5 "back" or "leaf" zones (Harmony, Sand Clover, Zookeeper, Jebus Outcast sides 0.2/0.4). Expect cramped content.
- Mirror sizes exactly between players. Size also scales per-area budgets.

### 4.3 Connections per zone
- **Distinct non-Proximity neighbours per zone** across built-ins: 1 → 178 zones, 2 → 366, 3 → 196, 4 → 92, 5–8 → 31. **95 % have 4 or fewer.**
- Only big hubs go to 6–8 neighbours: Ikarus and OctoJebus centres, Showdown centre, Hard Place `Spawn-Player`, Last Stand, Symphony super-treasure, Expanse.
  - The editor notes any zone with more than 6 distinct `Direct`/`Default` neighbours: "the game may replace some passages with portals".
- **Connections per zone** (non-Proximity count / zones): 10th–90th percentile about 0.94–2.0, median about 1.3. Jebus maps reach 3.6 because of parallel links.
- Parallel links to the **same** neighbour do not add adjacency demands. They widen the front (5–7 in Jebus).
- `Proximity` links add adjacency demands too. Use them for layout only: pairing tournament halves, or keeping a side next to its spawn.

### 4.4 What makes the generator fail or produce portals

| Cause | Result | Source |
|---|---|---|
| `Direct` between zones that cannot be made adjacent (too many neighbours, too many zones for the map, conflicting adjacency demands) | Silent `Portal` instead of a passage | [DC]; tool authors (deKhan #47, Aurora #3) |
| `Default` connections | Passage if a gate fits, otherwise portal; by design | [DC] |
| `GladiatorArena` without a valid non-ramp gate | Generation throws "Failed to place gladiator arena." | [DC] |
| `placement: "Connection"` naming a `Default`, `Portal` or `Proximity` link, or a `Direct` that fell back to a portal | Placement rejected | [DC] |
| Road or rule target pointing at a `Proximity` connection or at a connection that does not touch the zone | Rejected | [DC] |
| Invalid enum (`connectionType`, `guardReaction`, `gatePlacement`), or a missing endpoint zone | Config error logged | [DC] |
| `guardReactionDistribution` not 6 long; hire arrays not 7 long | Config error, default used (editor: error) | [DC], editor |
| Content pool with `weights` ≠ `priceBounds + 1` | Invalid pool | [DC] |
| `guardRandomization` > 0.25 | Breaks placement | community report |
| Editing "Additional Zone Content" in a generator tool | Crashes or freezes | community report (deKhan #36) |

---

## 5. Recipes

Shared conventions for all recipes:
- **Layout presets** (from the editor's `presets.ts`, taken from the built-ins):
  - **PvP-spawn:** fill 0.48/0.48, lakes 0.2, `fractions` [0.66], `roadAttraction` 0.5, `groupSizeWeights` [4,1,1].
  - **PvP-side:** as PvP-spawn but lakes 0.3, `fractions` [0.5].
  - **PvE-spawn/side:** 0.24/0.48, `roadAttraction` −0.3, [20,2,1], noise 0.4.
  - **PvE-centre:** 0.36/0.6.
  - **Small-map:** 0.55/0.55, `elevationClusterScale` 0.128, `roadClusterArea` 128, `minLakeArea` 12, modes [[1,0,0.2],[1,0.7,0.8]].
  - Every layout needs all 10 keys.
- **Content sets** (the editor wizard's defaults):
  - `mandatory_content_spawn`:
    - wood and ore mines near main object 0 (0.1–0.25), gold mine guarded (0.3–0.5);
    - a rare mine from `basic_content_list_rare_mines_by_biome`, a watchtower;
    - `basic_content_list_building_random_hires`, `basic_content_list_building_hero_buff_tier_1`.
  - `mandatory_content_treasure`: crystals, mercury and gemstones mines (guarded), mana well, a tier-2 resource bank, `random_item_epic`.
  - `mandatory_content_center`: `dragon_utopia`, `random_hire_7`, 2× `random_item_legendary`, mana well.
  - Limits: `content_limits_spawn/treasure/center`.
- **Pools:**
  - spawn `classic_template_pool_random_t1_base` + `…unguarded_t1_base` + `content_pool_general_resources_start_zone_medium`;
  - treasure: the seven `classic_template_pool_random_t3_*` pools (item, pandora, hire, unit_bank, res_bank, stat, magic) plus their unguarded twins, with `…treasure_zone_poor`;
  - centre: the same with `t5`, plus `…treasure_zone_rich`.
- **Main objects:**
  - Spawn: `type: Spawn`, `placement: Uniform`, `placementArgs ["true","0.7","0"]`, `default_buildings_construction`, guardChance 0.5, guard 3–5k, `removeGuardIfHasOwner: true`.
  - Side city: `City`, `poor_buildings_construction`, guard 10k, faction `FromList ["differentFrom: 0 Spawn-X"]`.
  - Centre city: `City`, `placement: Center`, `rich_buildings_construction`, guard 25k.
- **Roads:**
  - In a zone with a town: Stone road from `MainObject ["0"]` to each passage (`Connection [name]`).
  - In a zone without a town: from `Crossroads` to each passage. Delete `crossroadsPosition` in zones without main objects (the wizard does).
- Example connection (self-written):
  `{"name":"Side-A-Center","from":"Side-A","to":"Center","connectionType":"Direct","guardValue":30000,"guardWeeklyIncrement":0.2,"guardMatchGroup":"side_center"}`
  The mirror `Side-B-Center` gets the same value and group.

### 5.1 Two-player duel (Classic, 128×128, 9 zones, about 1,800 tiles per zone)
Modelled on Miracle, Crossroads, Universe and Eye of the Storm.

| Zone | Role | size | Layout | Budgets g / u / r | Main objects | Sets |
|---|---|---|---|---|---|---|
| Spawn-A, Spawn-B | spawn | 1.0 | PvP-spawn | 200k / 35k / 20k; mult 1.0, cutoff 1500 | Spawn (Player1 / Player2) | spawn set, `content_limits_spawn` |
| Side-A, Side-B | buffer, own | 0.8 | PvP-side | 250k / 25k / 20k; mult 1.4 | City poor, `differentFrom: 0 Spawn-A/B` | side set (2 mines + dwelling), treasure limits |
| Treasure-A, Treasure-B | treasure, own | 0.9 | PvP-side | 500k / 20k / 10k; mult 1.6 | — (or City poor) | treasure set |
| Front-1, Front-2 | shared buffer | 0.8 | PvP-side | 250k / 25k / 15k; mult 1.4 | — | treasure set |
| Center | contested | 1.4 | PvP-side, fill 0.36 | 1M / 0 / 0; mult 1.6, cutoff 2000, weekly 0.2 | City rich, `placement: Center` (optional `holdCityWinCon`) | centre set |

| Connection | Type | Guard | Note |
|---|---|---|---|
| Spawn-X → Side-X | Direct | 6,000 | ring 1 |
| Spawn-X → Treasure-X | Direct | 12,000 | |
| Side-A → Front-1, Side-B → Front-1 | Direct | 24,000 | match group `front1` |
| Treasure-A → Front-2, Treasure-B → Front-2 | Direct | 24,000 | match group `front2` |
| Front-1 → Center, Front-2 → Center | Direct | 45,000 | |
| Treasure-X → Center | Direct | 60,000 | jackpot back door |
| Spawn-A ↔ Spawn-B | Proximity | — | optional layout hint; Jebus Cross uses `length` 4 on its spawn↔spawn Proximity (effect on distance: inference) |

- Result: 4 hops spawn to spawn, 2 independent routes (through Front-1 and Front-2), weakest guard sum 60k.
- Rules: `heroCountMin/Max/Increment` 3/8/1, classic win, or City Hold 4–6 days on the centre city.
- For a SingleHero duel:
  - Optionally raise ring-1 guards to 15–25k (Exodus, Helltide style); racing templates (Blitz, Sprint) keep 5–6k.
  - Set spawn budgets to 300k / 50k / 35k, with 4+ mines and 2+ dwellings in the spawn set.
  - Rules: heroes 1/1/1, `heroHireBan`, `lostStartHero`, a free Town Portal bonus, and movement and diplomacy item bans.

### 5.2 Four-player free-for-all (Classic, 144×144, 13 zones, about 1,600 tiles per zone)
Modelled on Fair'n Square, Ikarus and Kerberos: a ring of shared buffers around a centre.

| Zone | Role | size | Layout | Budgets g / u / r | Main objects | Sets |
|---|---|---|---|---|---|---|
| Spawn-A..D | spawn | 1.0 | PvP-spawn | 250k / 35k / 20k | Spawn Player1..4 | spawn set |
| Own-A..D | own treasure | 0.9 | PvP-side | 400k / 25k / 15k; mult 1.6 | City poor (`differentFrom: 0 Spawn-X`) | treasure set |
| Border-AB, BC, CD, DA | shared buffer | 1.0 | PvP-side | 600k / 20k / 10k; mult 1.6 | City poor, faction random | treasure set |
| Center | contested | 1.5 | PvP-side, fill 0.36 | 2M / 0 / 0; mult 1.6, cutoff 2000 | City rich, Center | centre set |

| Connection | Type | Guard | Note |
|---|---|---|---|
| Spawn-X → Own-X | Direct | 6,000 | |
| Spawn-A → Border-AB and Border-DA (likewise for each spawn) | Direct | 24,000 | 8 links: every player touches 2 borders |
| Border-* → Center | Direct | 45,000 | 4 links |
| Own-X → Center | Portal | 60,000 | optional late shortcut; keeps Center at 4 Direct neighbours |

- Neighbour counts: Spawn 3, Border 3, Centre 4 Direct (+4 portals). This is within the 95 % range.
- Each player reaches each neighbour in 2 hops (shared border) and the opposite player in 4 hops. Every player has the same pattern.
- Rules: Classic, heroes 3/8/1 or 5/10/1. Capital Hold is a choice, not a requirement: for it set `lostStartCity: true` and `lostStartCityDay: 3`; leave it `false` for a plain elimination game.

### 5.3 2v2 team map (Classic, 144×144, 13 zones)
Modelled on Countdown, Syndicate and Mayhem. Teammates sit side by side, and the fronts face the other team.

```json
"spawnInfos": [
  {"spawn":"Player1","allianceIndex":1,"isAllianceLocked":false},
  {"spawn":"Player2","allianceIndex":1,"isAllianceLocked":false},
  {"spawn":"Player3","allianceIndex":2,"isAllianceLocked":false},
  {"spawn":"Player4","allianceIndex":2,"isAllianceLocked":false}],
"maxAlliancesCount": 2
```
- Either all `allianceIndex` values are ≥1 or all are −1; never mix them.
- `isAllianceLocked` is false in every built-in.
- Allies win together and share storage via Remote Footholds (official).

| Zone | Role | size | Layout | Budgets g / u / r | Main objects |
|---|---|---|---|---|---|
| Spawn-A1, A2, B1, B2 | spawn | 1.0 | PvP-spawn | 250k / 35k / 20k | Spawn Player1..4 |
| Back-A, Back-B | team treasure, behind each team | 1.0 | PvP-side | 500k / 20k / 10k; mult 1.6 | City poor |
| Front-1, Front-2 | contested flank (A1↔B1, A2↔B2) | 1.0 | PvP-side | 400k / 25k / 15k; mult 1.6 | — |
| Side-A1, A2, B1, B2 | own buffer | 0.75 | PvP-side | 200k / 25k / 20k | City poor |
| Center | contested | 1.4 | PvP-side | 1.5M / 0 / 0; mult 1.6 | City rich |

Thirteen zones in total (4 + 2 + 2 + 4 + 1), about 1,600 tiles per zone at 144.

| Connection | Type | Guard | Note |
|---|---|---|---|
| Spawn-X → Side-X | Direct | 6,000 | |
| Spawn-A1 ↔ Spawn-A2 (and B1 ↔ B2) | Proximity (layout only), or Direct with guard 0 | — | keeps teammates adjacent; Mayhem uses −10k, which is unusual |
| Spawn-A1, A2 → Back-A (B likewise) | Direct | 12,000 | shared team treasure |
| Side-A1 → Front-1 ← Side-B1; Side-A2 → Front-2 ← Side-B2 | Direct | 30,000 | match groups per front |
| Front-1, Front-2 → Center | Direct | 45,000 | |
| Back-A → Center, Back-B → Center | Direct | 60,000 | **optional**: it opens a back door from the centre; leave it out if the back area must be safe |

- Check per *team*: the editor's imbalance compares individual players, so also compare team sums by hand. Every player must face one enemy at equal hops.
- Symmetry check with this naming: `Spawn-A1` is compared with `Spawn-B1` (the letter swaps), but teammates `A1`↔`A2` are not compared. Compare teammates' zones yourself, or break one value on purpose once to see which pairs the checker reports.
- **Single Hero version:** `gameMode: "SingleHero"`, heroes 1/1/1, `heroHireBan: true`, `lostStartHero: true` (24 of 25 Single Hero built-ins). Mayhem — the only Single Hero map with fixed teams — has both flags off; whether losing your start hero eliminates you or your whole team is not verified, so tell the user which you chose. Start budgets and first-ring guards differ: see §3.8.

### 5.4 Three-player map (Classic, 144×144, 10 zones)
Modelled on Shamrock and Pyramid. Use 3-fold rotational symmetry. Three cannot be mirrored A/B, so name the zones `-A/-B/-C` and compare the three by hand (the editor's pair check covers only A↔B).

| Zone | Role | size | Layout | Budgets g / u / r | Main objects |
|---|---|---|---|---|---|
| Spawn-A, B, C | spawn | 1.0 | PvP-spawn | 250k / 35k / 20k | Spawn Player1..3 |
| Side-A, B, C | own buffer | 0.8 | PvP-side | 250k / 25k / 20k | City poor |
| Border-AB, BC, CA | shared, between neighbours | 0.9 | PvP-side | 500k / 20k / 10k; mult 1.6 | — |
| Center | contested | 1.5 | PvP-side | 2M / 0 / 0; mult 1.6 | City rich (or 3 cities, like Pyramid's 3M SuperTreasure) |

| Connection | Type | Guard |
|---|---|---|
| Spawn-X → Side-X | Direct | 8,000 |
| Side-A → Border-AB and Border-CA (rotate for B and C) | Direct | 24,000 |
| Side-X → Center | Direct | 45,000 |
| Border-* → Center | Portal | 60,000 (optional) |

- Every player has 1 exit zone (Side), 2 shared borders and 1 centre link.
- Do **not** copy Shamrock's unequal guards (tagged versus AI only) or Pyramid's unequal portal access (intent unknown).
- In 3-player FFA the two weaker players tend to fight while the third grows; a richer centre speeds up the end (inference).

---

### 5.5 Four-player ring and hub with direct neighbour links (Classic, 160×160, 13 zones)
Each player owns a start and two treasure zones; neighbours meet through their treasure zones,
and every start has a short, well-guarded road to a rich centre. Built and checked with this
skill (no errors, imbalance 0); not one of the game's templates.

| Zone | Role | size | Budgets g / u / r | Guards (mult / cutoff / weekly) | Main objects |
|---|---|---|---|---|---|
| Spawn-A..D | spawn | 1.0 | 250k / 35k / 20k | 1.0 / 1500 / 0.2 | Spawn PlayerN |
| Treasure-A-1..D-1 | own treasure, town | 0.9 | 400k / 25k / 15k | 1.6 / 1500 / 0.2 | City poor (`differentFrom: 0 Spawn-X`) |
| Treasure-A-2..D-2 | own treasure, mines | 0.9 | 400k / 25k / 15k | 1.6 / 1500 / 0.2 | — (rare mines in its set) |
| Center | contested | 1.5 | 2M / 0 / 0 | 1.6 / 2500 / 0.2 | City rich, `placement: Center` |

| Connection | Type | Guard | Note |
|---|---|---|---|
| Spawn-X → Treasure-X-1, Spawn-X → Treasure-X-2 | Direct | 6,000 | 8 links |
| Spawn-X → Center | Direct | 60,000 | 4 links, `guardEscape: false` |
| Treasure-A-2 ↔ Treasure-B-2, Treasure-C-2 ↔ Treasure-D-2 | Direct | 30,000 | frontier inside each mirror pair |
| Treasure-B-1 ↔ Treasure-C-1, Treasure-D-1 ↔ Treasure-A-1 | Direct | 30,000 | frontier between the pairs |

- **Which treasure zones form the frontiers.** Any consistent rule is fair. This one ("2" zones
  inside each mirror pair, "1" zones between pairs) makes the map an exact mirror under the
  editor's A↔B, C↔D pairing: swapping the letters maps every link onto a link of the same kind.
  A plain rotation (A-2↔B-1, B-2↔C-1, …) is fair too; it is symmetric under turning, not under
  that mirror. Either way the checker compares each pair's zone fields and link guards.
- Neighbour counts: Spawn 3, Treasure 2, Center 4. The graph is planar.
- Expected check: every pair of players 2 moves (through the centre) and 3 independent routes;
  weakest guard sum 42k between neighbours (6k + 30k + 6k) and 84k between opposite players.
  Compare like with like: neighbours with neighbours, opposites with opposites.
- Guard groups: one `guardMatchGroup` per mirror pair (`frontier_AB`, `frontier_CD`,
  `spawn_treasure_1_AB` …), each with 2 members, as in the game's templates.

## 6. Pre-flight checklist (before saving)

**Structure**
- [ ] `name` set; file name = `name + ".rmg.json"`; optional `<name>.png` preview beside it (700×700 in the built-ins).
- [ ] `sizeX == sizeZ`, a multiple of 16 from 80 to 240.
- [ ] `spawnInfos` = `Player1..PlayerN` in order, unique.
- [ ] Every variant has exactly one `Spawn` main object per player, with `spawn` set. All variants have the same spawn set.
- [ ] Zone names unique per variant. Connection names unique, and present on every connection that roads, placements or rules refer to.
- [ ] No self-loops. All zones connected (all link types). No zone without a connection.
- [ ] Tournament ⇔ halves joined only by `Proximity`; otherwise every spawn reaches every rival through passages or portals.
- [ ] No zone has more than about 4 distinct `Direct` neighbours, unless it is a deliberate hub; the hard limit is 8 in the built-ins.
- [ ] Tiles per zone ≥ about 900 (`size² × z.size / Σsize`); no zone under 500.

**References**
- [ ] Every `zone.layout` is in `zoneLayouts`, and each layout has all 10 keys. `elevationModes` has total weight > 0 and 0 ≤ min ≤ max ≤ 1 per mode. `groupSizeWeights` has 3 entries. `fractions` has one more entry than `countBounds`.
- [ ] Every `zone.mandatoryContent` and `contentCountLimits` entry exists. Write lists, not bare strings.
- [ ] Biome and faction references (`MatchMainObject` index, `MatchZone`, `differentFrom:`) point at existing zones and objects. Put one clause per string.
- [ ] `placement: "Connection"` names a `Direct` link that touches the zone. `NearZone` names a zone.
- [ ] Road endpoints: the MainObject index exists, the Connection touches the zone and is not `Proximity`, the MandatoryContent name is in the zone's set.
- [ ] `portalPlacementRules*` only on `Portal` connections.
- [ ] `guardZone` is one of the two endpoints, or left out.
- [ ] `guardMatchGroup` members have identical guard value, weekly increment, reaction and escape.
- [ ] `guardReactionDistribution` has 6 values (not all 0); hire arrays have 7.
- [ ] `valueOverrides` `(sid, variant)` pairs are unique. Prefer an explicit variant: a community probe says −1 may not apply, but 17 built-ins use −1 for bank guards (community report).

**Symmetry (PvP)**
- [ ] Mirrored zones share size, layout, budgets, pools, guard fields, sets and main objects (run the editor's symmetry check).
- [ ] Mirrored connections have equal guards, preferably with `guardMatchGroup`.
- [ ] Per player: equal hops to each rival and to the centre, equal `guardSum` on the weakest path, equal independent-route count.
- [ ] Editor imbalance = 0 (towns, mines, dwellings, value).

**Economy**
- [ ] Every zone has a budget or mandatory content (otherwise it is empty).
- [ ] Value rises outward: spawn < side < treasure < centre or super-treasure, with guards rising in step (section 3.3 ladder).
- [ ] Spawn has wood and ore close to the town, gold and a rare mine within reach, and at least one dwelling. In SingleHero, more dwellings and mines.
- [ ] Treasure-city factions use `differentFrom` against the owner's spawn.
- [ ] `guardRandomization` ≤ 0.25 (the built-ins all use 0.05).

**Rules and card**
- [ ] `gameMode` matches the hero counts (SingleHero ⇔ `heroCountMax == 1`, and then min, max and increment are all 1). In Classic, `heroCountMin ≤ heroCountMax`.
- [ ] Win flags are consistent:
  - `cityHold` ⇒ a `holdCityWinCon` city exists;
  - `gladiatorArena` ⇔ an arena object or connection exists;
  - tournament: 2 players, equal array lengths, announce days increasing, no battle on day 1, points = ceil(rounds / 2);
  - `championSelectRule: "Selected"` ⇒ a `gladiator_spire` exists.
- [ ] `displayWinCondition` label matches the flags.
- [ ] `descBlocks` (size, players, dates) are regenerated from the data. Built-in cards are often stale: 6 have the wrong size.
- [ ] Keep `desertion`/`heroLighting` defaults (true/3/3000, true/1). Their effect is unknown.
- [ ] Teams: `allianceIndex` all −1 or all ≥ 1; `maxAlliancesCount` = number of distinct teams.

---

## 7. Known complaints and pitfalls

| Pitfall | What happens | Avoid by |
|---|---|---|
| "Portals everywhere" | `Direct`/`Default` links that cannot get a gate become portals silently. Tool authors blame too many zones for the map size (community report; mechanism [DC]). | Stay at ≥ 900 tiles per zone, ≤ 4 neighbours per zone, few Proximity demands; use `Portal` only on purpose. |
| Overloaded hub zone | A zone with 6+ different neighbours cannot touch them all, so passages fall back to portals | Split the hub, or use parallel links to fewer neighbours (Jebus) |
| Asymmetric generation on "symmetric" templates | One side gets more stat boosters or towns (community report) | Put key objects in `mandatoryContent` with placement rules; keep random budgets modest; mirror every field |
| Hidden City Hold target | Players lost to AI timers without knowing which city counted (community report) | One clear hold city in the centre; say so in the description |
| Arena not placed | Generation throws when an arena link has no ground gate [DC] | Keep the arena zones adjacent and lightly connected |
| Connection placement on a non-Direct link | Main object placement rejected [DC] | `placement: "Connection"` only with `Direct` |
| Guards on `Proximity` | Ignored: no gate, no guard [DC] | Never use Proximity as a guarded route |
| `guardZone` not an endpoint | Silently discarded [DC] | Use an endpoint name or leave it out |
| Duplicate connection names | References resolve to the first match (All Around has one) [DC] | Unique names |
| Typos in set names | Dangling limits (built-in typos `content_limits_spaws`, `content_limits_supertreasures`) | Validate references |
| Stale description card | Size, dates or hero counts on the card disagree with the JSON (Mayhem, Spider, Sprint…) | Regenerate `descBlocks` |
| `guardRandomization` > 0.25 | Breaks placement (community report) | Keep 0.05 |
| AI weaker on custom maps | Reported; `guardCutoffValue` 1500 was the tweak (community report) | Use built-in spawn values (cutoff 1500) |
| Predictability | Players find Jebus-style terrain "very predictable" (community report) | Ship 2–5 `variants` with different graphs (Anarchy) or sizes (Jebus Cross) |
| Long or stalled games | Complaints of about 3-hour matches (community report) | Shorter hop counts, a City Hold or tournament schedule |
| Multiplayer desync on custom templates | Reported, not reproduced (unverified) | Test in a 2-player lobby before sharing |

---

## Sources (for maintainers)
- Statistics: computed from the 66 built-in templates of the game (build about v0.82).
- Editor: `src/core/summary.ts`, `validate.ts`, `newTemplate.ts`, `presets.ts`, `symmetry.ts`, `src/i18n/locales/en.json`.
- Generator behaviour: DerpcatMusic `docs/rmg/connections.md` and `treasure-economy.md` (decompiled C#, about May 2026).
- Community and official: Steam devlogs #2 and #6, patch notes v0.81–v0.82; deKhan and AuroraRMG issue trackers; MurtaghJustin probe docs; Steam discussion threads (see the research notes).
