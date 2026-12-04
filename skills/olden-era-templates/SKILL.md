---
name: olden-era-templates
description: Create, edit, check and balance random map templates (*.rmg.json) for Heroes of Might and Magic Olden Era. Covers zones, connections, guards, mines and treasure, terrain layouts, rules, win conditions, bans and the in-game card. Use when asked to make, change, fix, review or explain an Olden Era map template, an .rmg.json file or the game's random map generator settings.
---

# Olden Era map templates

The game's random map generator builds every random map from a **template**: one JSON file,
`Name.rmg.json`. The file describes zones of land, the links between them, what each zone
holds, and the rules of the match. This skill tells you how to write one that the game
loads, that generates well, and that plays fairly.

All numbers in this skill and its references come from the 66 templates that ship with the
game (build about 0.82), from the editor's validator, and from community notes on the
decompiled generator. Statements marked *(community report)*, *(inferred)* or *(unverified)*
are not proven. Do not present them to the user as facts.

## Files in this skill

| File | Read it when you… |
| --- | --- |
| [references/format-and-rules.md](references/format-and-rules.md) | write the top level: name, size, players, teams, hero limits, bonuses, **win conditions**, bans, object guards, the in-game card (`descBlocks`), and how the game formats the file |
| [references/variants-and-connections.md](references/variants-and-connections.md) | build the graph: variants, connection types (and the silent portal fallback), guard values on links, parallel lanes, roads to passages |
| [references/zones.md](references/zones.md) | fill in a zone: every zone key, terrain layouts, main objects (start, towns), factions, biomes, zone guards, hire arrays, roads, complete per-role recipes |
| [references/content-and-economy.md](references/content-and-economy.md) | decide what a zone holds: mandatory content sets, limits, random pools and budgets, object ids (mines, dwellings, banks, artifacts), economy numbers |
| [references/design.md](references/design.md) | design the map: shapes used by the game's templates, balance, sizing, **recipes** for duel / 4-player / 2v2 / 3-player maps, the pre-flight checklist |
| [assets/Example Duel.rmg.json](assets/Example%20Duel.rmg.json) | need a complete, valid file to start from: 2 players, 128×128, start → own treasure → shared centre |
| [assets/Example Ring.rmg.json](assets/Example%20Ring.rmg.json) | start a map for 3+ players: 4 players, 160×160, starts in a ring through treasure zones, plus a guarded path to the centre |

The references are long (430–690 lines each). Read the sections the task needs rather than whole
files: the section numbers below point at them, and every file starts with a short scope note.
For a new template the usual path is: design §2, §4, §5 → zones §1, §9 → variants-and-connections
§0, §2, §4 → content-and-economy §1, §3, §7 → format-and-rules §2, §3.9, §4.

## Workflow

1. **Pin down the brief.** Players and teams, Classic or Single Hero, map size, the shape
   (duel, ring, hub, teams, islands), how long a match should run, human or AI opponents,
   any special win condition (hold a city, arena, tournament). Ask only about what changes the
   design; otherwise pick the common default and say so.
2. **Sketch the graph first.** Choose a shape from `design.md` §2 and a recipe from §5. Fix the
   zone count from the map size (about `size² / 1400` zones, see `design.md` §4.1) and give every zone a role:
   player start, side or treasure, super-treasure, centre, buffer.
3. **Start from a working file.** Copy `assets/Example Duel.rmg.json`, or a draft from the
   editor's *New template* wizard, and change it. Writing a template from scratch invites missing
   keys. You may read the game's own templates in its folder to learn from them, but do not
   copy them into anything you publish.
4. **Write the parts in this order:** `zoneLayouts` and content sets (libraries the zones point
   at) → zones with main objects → connections → roads → top-level rules → `descBlocks` last,
   so the card matches the rules.
5. **Check, fix, repeat.** Run the checker (below). Fix every error. Read every warning and
   either fix it or tell the user why it stays. For a player-vs-player map: no symmetry
   differences, `imbalance` 0, and every player's routes to its rivals must look the same when
   you compare like with like (neighbours with neighbours, opposite players with opposite
   players). `moves` is the fewest zones crossed; the weakest guard sum is the cheapest way
   through.
6. **Format and deliver.** Write the file in the game's layout (`--format`), named exactly
   `name + ".rmg.json"`. Tell the user where it goes (below) and that the game must be restarted.

## Checking a template

The template editor at <https://github.com/Data-Name-ID/oe-template-editor> runs the same
checks as its interface, from the command line:

```bash
git clone https://github.com/Data-Name-ID/oe-template-editor.git && cd oe-template-editor && npm install
npm run check -- "path/to/My Template.rmg.json"            # problems + balance summary
npm run check -- "path/to/My Template.rmg.json" --format   # also rewrite in the game's layout
npm run check -- "path/to/My Template.rmg.json" --json     # machine-readable
```

It prints errors (the game will reject or mis-generate), warnings (likely mistakes), notes,
symmetry differences, and per variant: zones, links by type, towns, mines, guard range, each
player's share (zones, towns, mines, dwellings, content value), the shared remainder,
`imbalance` (0 = equal), and for each pair of players the moves, independent routes and weakest
guard sum. Exit code 1 means errors; warnings and symmetry differences do not change it, so read
them. Node.js 22.12 or newer is needed.

What the check covers, and what it does not:
- **Symmetry** pairs zones by player letter: names that differ only in a letter A↔B, C↔D, E↔F,
  G↔H, e.g. `Spawn-A`↔`Spawn-B`, `Treasure-C-2`↔`Treasure-D-2`, `Spawn-A1`↔`Spawn-B1`. A name with no
  player letter is paired by 1↔2 instead (`Front-1`↔`Front-2`); this is decided per name. Teammates
  named `A1`/`A2` are not compared with each other.
  For each pair it compares size, layout, budgets, pools, zone guards, hire arrays, content and
  limit sets, main objects, and the guards on the zone's links. It does **not** compare A with
  C: on 4+ player maps also compare the per-player summary lines yourself.
- **Guard groups** (`guardMatchGroup`) with different guard values are a warning.
- **Rules:** Single Hero with a hero limit other than 1–1 (warning); fixed teams whose count differs
  from `maxAlliancesCount` (warning) or whose sizes differ (note); several city-hold targets (note).
  Not checked: `heroHireBan` and `lostStartHero` in Single Hero — set them yourself.
- **Card:** compares size, number of players, tournament dates, maximum heroes and the first text
  with the rules. It does not check capture days, the team players block, tags or the time range.
- When the check is clean but you are unsure a rule is covered, break one value in a copy and
  run the check again to see whether it is reported.
- It cannot tell whether the generator will fit your zones on the map, whether a `Direct` link
  will fall back to a portal, or how the map plays. Only the game shows that.

Without a shell, the user can open the file in the web editor
(<https://data-name-id.github.io/oe-template-editor/>). It shows the same check, a Summary page,
the map, and makes the 700 × 700 preview picture.

A clean check is necessary, not sufficient: the real test is generating maps in the game.
Say so when you hand over a template.

## Rules that break templates

The checker catches most of these, but know them while writing.

**Structure**
- Write every key the game's own templates always write, with the same types. How the game
  treats a missing key is unknown, and a file that parses can still hang generation. Use the
  skeleton in `format-and-rules.md` §2 and the zone key list in `zones.md` §1.
- `sizeX == sizeZ`, a multiple of 16 from 80 to 240.
- `spawnInfos` lists `Player1`…`PlayerN` in order. Every variant has exactly one `Spawn` main
  object per player.
- Names are unique: zones and connections within a variant; layouts, mandatory content sets
  and limit sets across the file.
- Fixed-length arrays: `guardReactionDistribution` has 6 numbers (not all 0); each of the
  three random-hire arrays has 7.

**References** (names and positions must resolve)
- `connection.from`/`to` → zones of the same variant, never the same zone.
- `zone.layout` → `zoneLayouts`; `zone.mandatoryContent` / `contentCountLimits` → the sets.
- Main objects are referenced **by position** (`differentFrom: 0 Spawn-A`, road endpoints,
  biome rules). Reordering or deleting objects breaks those references.
- Roads reach a passage by its connection **name**, and only a connection that touches the zone
  and is not `Proximity`. Give every passable connection a unique name.
- Pools, content lists and object ids (`sid`) come from the game's database. Never invent one:
  look ids up in `content-and-economy.md` §3 and §5.

**Generation**
- A `Direct` passage between zones the layout cannot make adjacent **silently becomes a
  portal**. Keep the graph close to planar. Most zones have at most 4 ground neighbours; only
  large hub zones go to 6–8. Do not put too many zones on a small map.
- `Proximity` is a layout hint only: no passage, no guard, no road.
- A `GladiatorArena` link that cannot be placed makes generation fail.
- `guardZone` only picks which side of a passage gets the gate and guard, and only if it names
  one of the two endpoints.
- `guardRandomization` above 0.25 is reported to break placement; the game's templates use 0.05.

**Fairness** (player vs player)
- Guard groups: in the game's templates every `guardMatchGroup` has exactly 2 members (one per
  side of a mirror pair). Use one group per mirror pair; larger groups are untested.
- Mirror everything per player: zone sizes, layouts, budgets, pools, guards, content sets, main
  objects, and every player-side link's type, guard and growth. Name zones and links by player
  letter (`Spawn-A`, `Treasure-A`, `Center-A-Main`) so the mirroring is visible.
- Value and guards rise outward from the start: start < side < treasure < centre.
- A start zone needs wood and ore near the town, gold and a rare mine within reach, and at least
  one dwelling.

**Rules and card**
- `gameMode: "SingleHero"` ⇔ hero limits 1/1/1. Win-condition flags need their objects:
  city hold needs a hold city, arena needs an arena, a tournament needs 2 players and consistent
  day arrays (`format-and-rules.md` §3.9).
- Regenerate `descBlocks` from the final rules and size; the card is shown to players and goes
  stale easily. `displayWinCondition` must match the flags.

## Typical values

Starting points measured on the game's templates (medians or most common values; ranges in
`content-and-economy.md` §7.1, `variants-and-connections.md` §4 and `zones.md` §9).
Mirror them exactly between players.

| Zone role | size | guardMultiplier | guardCutoffValue | guardWeeklyIncrement | Budgets guarded / unguarded / resources |
| --- | --- | --- | --- | --- | --- |
| Player start | 1.0 | 1.0 | 1500 | 0.2 (0.15 also common) | 250k / 35k / 20k |
| Side or buffer | 1.0 | 1.0–1.25 | 2000 | 0.15 | 300k / 30k / 25k |
| Treasure | 0.9–1.0 | 1.6 | 1500 | 0.2 | 400k–600k / 15k–25k / 3k–15k |
| Centre | 1.4–1.5 | 1.6 | 2000–2500 | 0.2 | 0.9M–2M / 0 / 0 |

| Link | Typical guard |
| --- | --- |
| Start → its own first zone | 6k–14k (median 10k Classic, 14k Single Hero) |
| Between two players' zones (frontier) | about 35k–38k |
| Into the centre from a treasure or side zone | 32k (Classic) – 40k (Single Hero) |
| Start straight to a centre hub (Jebus style) | about 67k (Classic) – 85k (Single Hero) |

All three random-hire arrays: `[true ×7]`, `[true ×7]`, `[1 ×7]`. `guardRandomization` 0.05,
`diplomacyModifier` -0.5 (see `zones.md` §5, §6).

## Changing the number of players

When you start from an example with a different player count:
- `spawnInfos`: exactly `Player1`…`PlayerN`. One `Spawn` main object per player, `spawn` set.
- Add the zones and links of the new players by copying one player's set and changing the letter
  in every name, including roads, faction rules (`differentFrom: 0 Spawn-X`) and guard groups.
- Towns that must differ from every start: one `differentFrom` clause per spawn.
- `orientation.zeroAngleZone` must name an existing zone (usually `Spawn-A`).
- **Fixed teams:** `allianceIndex` 1, 1, 2, 2 … for every player (never 0, never mixed with −1),
  `maxAlliancesCount` = the number of teams; teammates' starts next to each other
  (`design.md` §5.3); `displayWinCondition` `win_condition_2` with city hold.
- **Single Hero:** `gameMode: "SingleHero"`, heroes 1/1/1, `heroHireBan: true`, `lostStartHero: true`,
  `displayWinCondition: "win_condition_8"` for 2 players; richer start zones (`design.md` §3.8).
- Map size and zone count together (`design.md` §4.1), and recheck neighbours per zone.
- Card: rebuild `descBlocks` (players, size, tags) and `displayWinCondition`.

## Game data lookups

Object ids, pools, content lists and the base limit block come from the game's database; the
editor keeps copies in its repository: `src/data/catalog.json` (objects, artifacts, spells,
skills, heroes, creatures with names), `src/data/gameLists.json` (pools and content lists),
`src/data/vocab.json` (every id seen in the game's templates), `src/data/numberKinds.json`
(which numbers are written as `1.0`), and `src/core/presets.ts` (base limits, terrain presets).
Online: <https://github.com/Data-Name-ID/oe-template-editor/tree/main/src/data>.
The most used ids are already listed in `content-and-economy.md` §3 and §5.

## Delivering the template

- **File:** `Name.rmg.json`, where `Name` equals the `name` field. Optional preview: `Name.png`,
  700 × 700 (the web editor draws one from the zone layout).
- **Where it goes** (Windows):
  - the player's folder (recommended, game files stay untouched):
    `%USERPROFILE%\AppData\LocalLow\Unfrozen\HeroesOldenEra\users\Steam_<id>\my_map_templates\`
    where `Steam_<id>` is the player's Steam account folder;
  - or the game folder:
    `…\steamapps\common\Heroes of Might and Magic Olden Era\HeroesOldenEra_Data\StreamingAssets\map_templates\`.
- **Restart the game.** The template then appears in the template list for random maps.
- Do not overwrite a built-in template's file; use a new name.

## When you are unsure

- Prefer what the game's own templates do (the references give medians and ranges) over
  inventing values.
- If a field's effect is marked unverified, keep the common value and tell the user.
- Never claim a template "works in game" from the checker alone.
