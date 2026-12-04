# File format, top-level fields and game rules

Scope: the `*.rmg.json` file as a whole and every top-level field except the zone graph
(`variants`) and the content libraries (`zoneLayouts`, `mandatoryContent`, `contentCountLimits`),
which have their own reference files.

Evidence: "66 built-ins" = the 66 templates shipped with the game (build ≥ 0.82.07, Nov 2026).
Plain statements come from that data or from the editor code. **(unverified)** = inferred,
**(community report)** = one community source (reverse engineering or tests), not confirmed here.

---

## 1. File basics

### 1.1 Name, folders, preview, install

| Item | Rule |
|---|---|
| File name | `<Name>.rmg.json`. In all 66 built-ins, `$.name` equals the file name without `.rmg.json` exactly (including spaces and apostrophes: `Fair'n Square.rmg.json`). Keep them equal. |
| Preview | `<Name>.png` next to the JSON, same base name. All 66 built-in previews are **700 × 700** PNG (RGBA). The game shows it in the template picker. A missing PNG is not known to break loading **(unverified)**; always ship one. |
| Player folder (recommended) | `%USERPROFILE%\AppData\LocalLow\Unfrozen\HeroesOldenEra\users\Steam_<steamid64>\my_map_templates\` — leaves game files untouched. Community sources disagree on `user\` vs `users\` and `Steam_<id>` vs `<id>`; use the folder that already contains `my_map_templates`. A sibling `...\downloads\map_templates\` is reported to feed the "Downloads" section **(community report)**. |
| Game folder | `<Steam library>\steamapps\common\Heroes of Might and Magic Olden Era\HeroesOldenEra_Data\StreamingAssets\map_templates\` — holds the built-ins. A game update may overwrite or remove files here **(unverified)**. |
| Activation | Copy both files, then **fully restart the game**; templates are read at start-up. |
| Platform | The game is Windows-only (Steam app 3105440). Files made on macOS/Linux must be copied to the Windows (or CrossOver/Proton) install. |
| Multiplayer | Quick Start / ranked matchmaking use the official list (`Core.zip\DB\quickStart.json`); extra files appear in Custom Game **(community report)**. Whether the opponent needs the same file is unverified — share both files. |
| Separate system | `StreamingAssets/map_schemas/Default.mrmg.json` (since 0.81.02) drives the "fully random" Quick Start generator. It is a different format; do not confuse it with `.rmg.json`. |

### 1.2 Encoding and text layout (how the game writes it)

All 66 built-ins share these properties; the editor's serializer (`src/core/format.ts`) reproduces them.

| Property | Value |
|---|---|
| Syntax | Strict JSON: no comments, no trailing commas, no duplicate keys. |
| Encoding | UTF-8 **without BOM**; every built-in is pure ASCII. (The editor strips a BOM on read; whether the game accepts one is unknown — never write one.) |
| Line endings | CRLF (`\r\n`) everywhere; the file ends with `}\r\n`. |
| Indentation | One **tab** per level. |
| Braces | Allman style: a key whose value is a non-flat object/array is written `"key":` then the `{` or `[` on its own line at the key's indentation. |
| Inline forms | Primitive arrays on one line with inner spaces: `[ 3, 3, 3 ]`, `[ "a", "b" ]`; empty array `[ ]`. Short flat records inline: `{ "type": "spacer" }`, `{ "type": "text", "p": [ "..." ] }` (the editor inlines flat records ≤ 160 chars). Empty object `{ }`. |
| Blank lines | One blank line between top-level sections. Built-ins also have hand-placed blank lines inside `gameRules`/`winConditions` and a tab after the colon in `globalBans` (`"heroes":\t[ ],`); these are cosmetic. |
| Key order | Canonical order (section 2). JSON parsers ignore order, but keep it for diffs and readability. |

Whitespace, blank lines and key order are cosmetic for a JSON parser; the editor's slightly different
layout is loaded by the game like the originals **(unverified for every layout detail)**.

### 1.3 Number formatting (`1` vs `1.0`)

- Every numeric path has a kind in `src/data/numberKinds.json`: `int`, `float`, or `mixed` (both forms occur in built-ins).
- The editor writes `float` and `mixed` paths with a decimal point when the value is whole (`1.0`, `0.0`) and `int` paths as plain integers. It also rounds binary noise (`0.30000000000000004` → `0.3`).
- The game accepts integers in float fields: e.g. `border.obstaclesNoise[].amp` is written `1` in all 66 files, `guardChance` and `elevationModes[].min/maxElevatedFraction` appear both ways. So `1` vs `1.0` is not a parse error for floats. The reverse (a decimal in an int field such as `sizeX: 128.0`) is **untested — never do it**.
- Top-level kinds:

| Path | Kind | Path | Kind |
|---|---|---|---|
| `sizeX`, `sizeZ` | int | `gameRules.heroCountMin/Max/Increment` | int |
| `maxAlliancesCount` | int | `gameRules.factionLawsExpModifier` | float (`1.0`) |
| `spawnInfos[].allianceIndex` | int | `gameRules.astrologyExpModifier` | float (`1.0`) |
| `valueOverrides[].variant` | int | `gameRules.bonuses[].receiverSide` | int |
| `valueOverrides[].guardValue` | int | `winConditions.*Day`, `*Days`, `desertionValue`, `tournamentPointsToWin` | int |
| `winConditions.tournamentDays[]`, `tournamentAnnounceDays[]` | int | `descBlocks.blocks[].p[]`, `bonuses[].parameters[]` | **strings**, even numbers (`"128"`, `"-999"`) |

### 1.4 Tolerance

- **Editor**: keeps every unknown key untouched (`[k: string]: unknown` on every type), writes known keys in canonical order and unknown keys after them in their original order.
- **Game** — what the shipped data proves it tolerates:
  - stray or misplaced keys: top-level `orientation` (OctoJebus), `gameRules.tournamentRules` (Anarchy), `gameRules.globalBans` (Vendetta), `winConditions.holdCityWinCon` (Zookeeper), `spawn` on `City` main objects (Maneuvers);
  - a bare object where a list is normal: `gameRules.bonuses` as a single object (Wastelands); zone `contentCountLimits` as a plain string in some files;
  - unused library entries and dangling optional references (unused zone layouts, `guardZone` naming a non-existent zone).
  - Whether the game *reads* a stray key or silently ignores it is unknown in every case.
- Not known: behaviour with missing keys or wrong types in general. The engine has fields absent from all built-ins (section 3.7) **(community report)**, which suggests a lenient deserializer with defaults **(unverified)**. Safe practice: **write every key the built-ins always write**, with the types shown here.
- Several patches fixed crashes/freezes caused by template rules (0.80.09, 0.80.20, 0.82.04). A file that parses can still hang generation — test in game.

---

## 2. Document skeleton (canonical key order)

"Always" = present in all 66 built-ins; write it. Typical values are the most common in the built-ins.

| # | Key | Type | Req. | Meaning | Typical value |
|---|---|---|---|---|---|
| 1 | `name` | string | always | Display name; equals file name | `"My Template"` |
| 2 | `description` | string | always | Description loc key or plain text | `"templates_description_my_template"` |
| 3 | `descBlocks` | `{ "blocks": Block[] }` | always (since 0.81.02) | In-game info card | see §4 |
| 4 | `displayWinCondition` | string enum | always | Victory label in the picker only | `"win_condition_1"` |
| 5 | `gameMode` | `"Classic"` \| `"SingleHero"` | always | Multi-hero or one-hero game | `"Classic"` (41) / `"SingleHero"` (25) |
| 6 | `sizeX` | int | always | Map width in tiles | `128` |
| 7 | `sizeZ` | int | always | Map height in tiles; = sizeX in all built-ins | `128` |
| 8 | `spawnInfos` | `SpawnInfo[]` (2–8) | always | Player slots and teams | `Player1..PlayerN`, `allianceIndex -1` |
| 9 | `maxAlliancesCount` | int | optional (9/66) | Max number of teams | omit for FFA; `2` for 2 teams |
| 10 | `gameRules` | object | always | Heroes, XP, bonuses, win conditions | see §3 |
| 11 | `globalBans` | object of 5 string lists | always | Banned heroes/skills/spells/artifacts/units | all `[ ]` (38/66) |
| 12 | `valueOverrides` | `Override[]` | always (may be `[ ]`) | Guard value per object sid | `[ ]` (37/66) |
| 13 | `variants` | `Variant[]` (≥ 1) | always | Zone graphs; one is picked per map | other file |
| 14 | `zoneLayouts` | `ZoneLayout[]` | always | Terrain presets named by zones | other file |
| 15 | `mandatoryContent` | `Set[]` | always | Guaranteed objects named by zones | other file |
| 16 | `contentCountLimits` | `Set[]` | always | Max counts named by zones | other file |
| 17 | `contentPools` | array | always | Always `[ ]` in built-ins | `[ ]` |
| 18 | `contentLists` | array | always | Always `[ ]` in built-ins | `[ ]` |
| – | `orientation` | object | stray (OctoJebus only) | Leftover copy of a variant orientation | **do not write** |

`contentPools`/`contentLists`: zones reference pools/lists by name from the game database (`Core.zip`).
Embedding definitions here, overriding the database, is a **(community report)** (AuroraRMG); unverified.

Minimal top-level shape (values illustrative, `variants` and libraries elided):

```json
{
	"name": "Two Rivers",
	"description": "Two players, rich centre. Hold your capital.",
	"descBlocks":
	{
		"blocks":
		[
			{ "type": "text", "p": [ "Two players, rich centre. Hold your capital." ] },
			{ "type": "spacer" },
			{ "type": "win_con", "p": [ "winCondition_StartingCapital", "win_condition_sum_3" ] },
			{ "type": "text_count", "p": [ "template_map_desc_capture_days_0", "3" ] },
			{ "type": "spacer" },
			{ "type": "size", "p": [ "size_2", "template_map_desc_size_3", "128", "128" ] },
			{ "type": "spacer" },
			{ "type": "players", "p": [ "playersAndCommands_2_2", "template_map_desc_players_0", "2" ] },
			{ "type": "spacer" },
			{ "type": "difficulty", "p": [ "difficulty_3", "template_map_desc_diff_4" ] },
			{ "type": "spacer" },
			{ "type": "time", "p": [ "other_2", "template_map_desc_game_time_0", "90", "180" ] },
			{ "type": "spacer" },
			{ "type": "players", "p": [ "type_Classic", "template_map_desc_hero_start", "4" ] },
			{ "type": "players", "p": [ "type_Classic", "template_map_desc_hero_max", "8" ] },
			{ "type": "players", "p": [ "type_OneHero", "template_map_desc_hero_plus", "1" ] },
			{ "type": "spacer" },
			{ "type": "text", "p": [ "Longer description shown lower on the card." ] },
			{ "type": "spacer" },
			{ "type": "tags", "p": [ "map_tags_1,map_tags_2,map_tags_4,map_tags_11,map_tags_15" ] }
		]
	},

	"displayWinCondition": "win_condition_3",

	"gameMode": "Classic",

	"sizeX": 128,
	"sizeZ": 128,

	"spawnInfos":
	[
		{ "spawn": "Player1", "allianceIndex": -1, "isAllianceLocked": false },
		{ "spawn": "Player2", "allianceIndex": -1, "isAllianceLocked": false }
	],

	"gameRules":
	{
		"heroCountMin": 3,
		"heroCountMax": 8,
		"heroCountIncrement": 1,
		"heroHireBan": false,
		"factionLawsExpModifier": 1.0,
		"astrologyExpModifier": 1.0,
		"encounterHoles": false,
		"bonuses": [ ],
		"winConditions":
		{
			"classic": true,
			"desertion": true,
			"desertionDay": 3,
			"desertionValue": 3000,
			"heroLighting": true,
			"heroLightingDay": 1,
			"lostStartHero": false,
			"lostStartCity": true,
			"lostStartCityDay": 3,
			"cityHold": false,
			"cityHoldDays": 3,
			"isResetColdownCityHold": false,
			"championSelectRule": "StartHero",
			"gladiatorArena": false,
			"gladiatorArenaRegistrationStartWork": false,
			"gladiatorArenaRegistrationStartFight": true,
			"gladiatorArenaDaysDelayStart": 21,
			"gladiatorArenaCountDay": 8,
			"tournament": false,
			"tournamentPointsToWin": 2,
			"tournamentSaveArmy": true,
			"tournamentDays": [ 3, 3, 3 ],
			"tournamentAnnounceDays": [ 6, 13, 20 ]
		}
	},

	"globalBans": { "heroes": [ ], "skills": [ ], "magics": [ ], "items": [ ], "units": [ ] },

	"valueOverrides": [ ],

	"variants": [ ... ],
	"zoneLayouts": [ ... ],
	"mandatoryContent": [ ... ],
	"contentCountLimits": [ ... ],
	"contentPools": [ ],
	"contentLists": [ ]
}
```

(The game itself writes `spawnInfos` entries and `globalBans` in expanded form; both forms are valid JSON.)

---

## 3. Top-level fields in depth

### 3.1 `name`

- Literal display string, not a loc key. 66 distinct values; equals the file name.
- Use characters valid in Windows file names (no `\ / : * ? " < > |`). Keep it unique among installed templates; behaviour on duplicate names is unknown.

### 3.2 `description` (localisation key behaviour)

- Built-ins: always a loc key `templates_description_<slug>` (64 distinct; PvE maps use `templates_description_pve_<slug>`). Slugs can be legacy codenames (Blitz → `hellblitz`, Exodus → `hellway`, Flashback → `memory_lane`), and two pairs share one key (Exodus/Exodus Classic, Jebus Cross/Jebus Cross Classic).
- In every built-in, `description` equals the first card block `descBlocks.blocks[0].p[0]`.
- Custom templates cannot add loc keys. When a string has no localisation entry the game displays it as is, so write **plain text** here and in card `text` blocks (editor hint; not verified in game data). An invented key like `templates_description_my_map` will most likely show the raw key.
- Reuse an existing key only if you deliberately want that built-in's text.

### 3.3 `gameMode`

| Value | Built-ins | Companion settings (as in built-ins) |
|---|---|---|
| `Classic` | 41 | `heroHireBan: false`, `heroCountMax ≥ 2`, tag `map_tags_15` |
| `SingleHero` | 25 | `heroCountMin = heroCountMax = 1`, `heroCountIncrement: 1`, `heroHireBan: true` (24/25; Mayhem false), `lostStartHero: true` (24/25), tag `map_tags_14` |

- SingleHero: death of the hero means defeat (official devlog); the retreat button is disabled (patch notes). The editor, when switching to SingleHero, sets min = max = 1, `heroHireBan: true`, `lostStartHero: true`.
- `heroHireBan` also removes tavern/prison content from the generator's pools **(community report)**.

### 3.4 `sizeX`, `sizeZ`

- Tiles. Built-in values: 80×6, 96×4, 112×7, 128×14, 144×8, 160×11, 176×7, 192×7, 240×2. Always square and a multiple of 16.
- Editor offers 64–256 in steps of 16 (above 240 flagged experimental); minimum input 32. 64 and 256 are used by community tools (Aurora: 256 standard); 272–512 experimental **(community report)**. Non-square sizes are possible in the file but untested **(unverified)**. Stay within 80–240, square, multiple of 16.
- Typical size by player count (built-ins): 2 players 80–192 (128 most common; 240 once); 3–4 players 96–192; 5–6 players 128–176; 7–8 players 96–240 (144 most common).
- Rule of thumb from the editor checks: each zone should get ≥ ~500 tiles (`sizeX·sizeZ·zone.size / Σsizes`).

### 3.5 `spawnInfos`, teams, `maxAlliancesCount`

`SpawnInfo` = `{ "spawn": string, "allianceIndex": int, "isAllianceLocked": bool }` (this key order).

| Field | Values | Meaning |
|---|---|---|
| `spawn` | `Player1` … `Player8`, contiguous from Player1, ascending | Player slot id. Each variant must contain, for every slot, a zone main object `{ "type": "Spawn", "spawn": "PlayerN" }` (editor error otherwise); `owner` fields elsewhere must name a declared slot. |
| `allianceIndex` | `-1` = no fixed team; `1..N` = fixed team (1-based) | Never mix `-1` and ≥ 1 in one file (editor error). `0` counts as "no team": teams numbered from 0 trigger "Teams: some players have a team set, others do not". |
| `isAllianceLocked` | `false` in all 237 entries | Lock the team in the lobby **(unverified)**. Write `false`. |

- Player counts in built-ins: 2×38, 3×5, 4×6, 5×2, 6×3, 7×2, 8×10. Editor allows 1–8; 1-player templates are experimental **(community report)**.
- Fixed-team built-ins: Countdown `[1,1,2,2]`, Horns `[1,1,2]`, Mayhem `[1,1,2,2,3,3,4,4]`, Syndicate `[1,1,1,1,2,2,2,2]`, Three of a Kind `[1,1,1,2,2,2]`.
- Alliances (patch 0.81.02, official): allies win together; turns are simultaneous; with the lobby "Alliances" option, FFA templates get players assigned to teams randomly when possible.
- `maxAlliancesCount` (int, optional, written right after `spawnInfos`):
  - Fixed-team files: = number of distinct `allianceIndex` values (2, or 4 for Mayhem).
  - Also `2` on four 2-player FFA duels (Jebus Arena, Jebus Tournament, Mix, Sprint); effect there unknown.
  - Absent in the other 57 files. Meaning "maximum number of teams" **(unverified)**.
  - Editor: setting fixed teams writes `maxAlliancesCount = max(allianceIndex)`; switching to free removes it. The checker warns when it differs from the number of distinct teams, and notes teams of different sizes.

### 3.6 Hero limits and XP multipliers (`gameRules`)

`gameRules` key order: `heroCountMin, heroCountMax, heroCountIncrement, heroHireBan, factionLawsExpModifier, astrologyExpModifier, encounterHoles, bonuses, winConditions`.

| Key | Type | Built-in values | Meaning |
|---|---|---|---|
| `heroCountMin` | int ≥ 0 | 0×2, 1×27, 2×7, 3×10, 4×4, 5×14, 6×2 | Base hero limit |
| `heroCountMax` | int | 1×25, 2, 3×2, 4×3, 5×3, 6×14, 7, 8×4, 10×13 | Hard cap |
| `heroCountIncrement` | int ≥ 0 | 1×62, 0×3, 2×1 | Extra limit per owned town |
| `heroHireBan` | bool | true×24 (SingleHero) | No hero hiring |
| `factionLawsExpModifier` | float | 1.0×55, 0.5×10, 1.5 | Speed of Faction Laws progression |
| `astrologyExpModifier` | float | 1.0×51, 0.5×10, 0.25, 1.25, 1.35, 1.9, 2.0 | Speed of Astrology (adventure-map spell unlocks) |
| `encounterHoles` | bool | false×65, true (Anarchy) | Global switch for zone `encounterHolesSettings` (bypass gaps in guards) **(unverified that zones need it)** |

- **Hero limit** = `min(heroCountMax, heroCountMin + heroCountIncrement × towns owned)` (community report + consistent with every built-in card's "start" number = `min(min+inc, max)` for one town). `heroCountMin: 0` (Fair'n Square, One for All) = "one hero per town".
- Do **not** require `min + inc ≤ max`: 30 built-ins violate it (every SingleHero file has 1/1/1). Do require `min ≤ max` and `inc ≥ 0` (editor errors).
- Common combos: SingleHero `1/1/1` + `heroHireBan: true` (24); Classic `5/10/1` (11), `2/6/1` (5), `3/6/1` (4), `3/8/1` (3); fixed caps with inc 0: `3/3/0`, `5/5/0`, `2/2/0`.
- XP multipliers: official patch notes map Sprint's 1.5 to "Laws ×1.5" and astrology to "Global Map spells". PvE convention: both `0.5` in exactly the 10 files whose description key contains `_pve_`. Arcade 0.25 astrology (towns start built). Editor/Aurora range 0.25–2.0. Write as floats (`1.0`).

### 3.7 Other `gameRules` keys

| Key | Status | Notes |
|---|---|---|
| `bonuses` | always | §3.8 |
| `winConditions` | always | §3.9 |
| `tournamentRules` | stray, Anarchy only (`false`) | Not the tournament switch. Don't write. |
| `globalBans` | misplaced, Vendetta only (`{ "items": [...] }`) | Whether the game reads it is unknown. Put bans in top-level `globalBans`. |
| `disableFactionLaws`, `disableMagicGuild`, `disableMagicCustomLearning` (bool), `customAI` (string, e.g. `multi_hero_normal`, `multi_hero_{easy,normal,complicated,hard,unfair}`, `one_hero_*`), `uniqueMagicCostModifiers` | engine fields, in no built-in | **(community report)** from decompiled code. Untested; use only deliberately. |

### 3.8 Start bonuses (`gameRules.bonuses`)

`Bonus` = `{ "sid", "receiverSide", "receiverFilter"?, "parameters" }` (this order). Granted equally to all players at start.
Normally a list (`[ ]` in 47 files); Wastelands writes a single bare object — accepted, but write a list.

| Field | Values |
|---|---|
| `sid` | `add_bonus_res`, `add_bonus_hero_spell`, `add_bonus_hero_stat`, `add_bonus_hero_item`, `add_bonus_hero_unit_multipler` (sic — keep the misspelling) |
| `receiverSide` | int, always `-1` (all players) |
| `receiverFilter` | `start_hero` (31), `all_heroes` (4), absent (4, Arcade resources = player-level) |
| `parameters` | list of **strings** |

| sid | `parameters` | Built-in examples |
|---|---|---|
| `add_bonus_res` | `[resource, amount]` | Arcade: `["gold","10000"]`, `["gemstones","15"]`, `["crystals","15"]`, `["mercury","15"]`, `["alchemicalDust","50"]`. `wood`/`ore` offered by the editor, never seen **(unverified spelling)** |
| `add_bonus_hero_spell` | `[spellSid]` | `neutral_magic_town_portal` ×9, `neutral_magic_shadow_form` ×3, `neutral_magic_dimension_door`, `primal_18_magic_primordial_chaos` |
| `add_bonus_hero_stat` | `["magicCostSidSet", spellSid, delta, "0"]` or `["movementBonus", value]` | `-999` = effectively free; `-10`, `-15` partial; 4th arg always `"0"`. `movementBonus "0"` with `all_heroes` (Jebus maps). Editor also offers `movementPerBonus`, `viewRadius`, `magicSchoolSet`, `spellPowerSidSet` **(unverified)** |
| `add_bonus_hero_item` | `[artifactSid]` | `swamp_boots_artifact` (Trinity, Wastelands, Zookeeper) |
| `add_bonus_hero_unit_multipler` | `[factor]` | `"2"` (Helltide, Massacre start_hero; Last Fortress all_heroes) |

- Standard duel pair (7 SingleHero files) — free Town Portal:
  `add_bonus_hero_spell ["neutral_magic_town_portal"]` + `add_bonus_hero_stat ["magicCostSidSet","neutral_magic_town_portal","-999","0"]`, both `receiverFilter: "start_hero"`.
- Bans do not block bonuses (Trinity bans and grants swamp boots).

### 3.9 Win conditions (`gameRules.winConditions`)

Always write **all 23 keys** in this order, even for modes that are off (dormant defaults below).
Game calendar: 7-day weeks, 4-week (28-day) months; day 1 = month 1, week 1, day 1.

| Key | Type | Default (dormant) | Built-in values | Meaning |
|---|---|---|---|---|
| `classic` | bool | `true` | true×66 | Win by eliminating all opponents. Keep `true`. |
| `desertion` | bool | `true` | true×66 | Town-less rule: a player without towns for `desertionDay` days, with army below `desertionValue`, loses/deserts **(unverified; editor wording)**. Keep defaults. |
| `desertionDay` | int | `3` | 3×66 | |
| `desertionValue` | int | `3000` | 3000×66 | |
| `heroLighting` | bool | `true` | true×66 | Reveal heroes of a town-less player after `heroLightingDay` days **(unverified; a community test saw no effect)**. Keep defaults. |
| `heroLightingDay` | int | `1` | 1×66 | |
| `lostStartHero` | bool | `false` | true×25 | Defeat when the starting hero dies ("Guardian's Demise"). |
| `lostStartCity` | bool | `false` | true×15 | Defeat when the starting town is lost and not retaken in time ("Capital Hold"). |
| `lostStartCityDay` | int | `3` | 3 (all active files); 1×5 dormant | Days to retake the capital. |
| `cityHold` | bool | `false` | true×8 | Win by holding the target town for `cityHoldDays`. Target = a zone main object with `"holdCityWinCon": true`. |
| `cityHoldDays` | int ≥ 1 | `3` | 3, 4 (Horns, Universe), 6 (Jebus Cross/Classic), 7 (Jebus Outcast), 14 (Countdown) | Days to hold. |
| `isResetColdownCityHold` (sic) | bool | `false` | true: Jebus Cross, Universe | `true`: the countdown starts again when the city changes hands (matches official Jebus Cross notes). What `false` does (pause, or keep counting) is **unverified**; use `true` for "hold it N days in a row". |
| `championSelectRule` | `"StartHero"` \| `"Selected"` | `"StartHero"` | Selected×3 | Who fights tournament/arena battles. `Selected` = hero registered at the Hell Light Spire (`gladiator_spire` content object, 0.82.06); add that object to `mandatoryContent`. |
| `gladiatorArena` | bool | `false` | true×4 | "Final Battle" at the Hell Light (gladiator) arena. |
| `gladiatorArenaRegistrationStartWork` | bool | `false` | false×66 | **(unverified)** |
| `gladiatorArenaRegistrationStartFight` | bool | `true` | false: Jebus Arena (+2 dormant) | **(unverified)** |
| `gladiatorArenaDaysDelayStart` | int | `21` | 21 (Blitz), 30 (Helltide, Symmetry), 0 (Jebus Arena) | Day the arena opens / the forced battle comes **(unverified)**. |
| `gladiatorArenaCountDay` | int ≥ 1 | `8` | 3 (Blitz, Helltide, Symmetry), 5 (Jebus Arena) | Length of the arena window **(unverified)**. |
| `tournament` | bool | `false` | true×10 | Scheduled duels; first to `tournamentPointsToWin` wins. |
| `tournamentPointsToWin` | int | `2` | 2×64, 3×2 | Always `ceil(rounds / 2)` (best of N). |
| `tournamentSaveArmy` | bool | `true` | true×66 | Armies are kept after tournament battles **(unverified)**. |
| `tournamentDays` | int[] | `[3,3,3]` | `[3,3,3]`×58, `[4,4,4]`×4, `[4,4,4,4,4]`, `[3,4,5]`, `[2,2,2]`, `[1,1,1,1,1]` | Days from announcement to battle, per round. |
| `tournamentAnnounceDays` | int[] | `[6,13,20]` | `[6,13,20]`×56, `[7,14,21]`×2, `[6,10,14]`×2, `[4,11,18,25,32]`, `[4,6,8,10,12]`, … | Absolute day each round is announced. |

Stray: `holdCityWinCon` inside `winConditions` (Zookeeper) — don't write; the real flag lives on main objects.

**City hold with teams.** Countdown (14 days, 2 targets) and Horns (4 days) combine `cityHold` with fixed
teams; allies win together (patch 0.81.02), so a hold by one ally most likely counts for the team
**(inferred)**. Several targets exist only in Countdown; how the game counts them is unverified (the
checker notes it). Card icon: `winCondition_StartingCapital` (22 built-ins, e.g. Countdown, Jebus Cross) or
`winCondition_StartingCity` (Arcade and Zookeeper with `cityHold`, Shamrock with `lostStartCity`). The
editor's rebuild writes StartingCapital; StartingCity is plausible when the target is a neutral town
**(inferred)**. Label: `win_condition_2` with fixed teams, `win_condition_5` without.

**Tournament date arithmetic**

- Battle day of round i: `B[i] = tournamentAnnounceDays[i] + tournamentDays[i]` (matches official battle days for Outcast Tournament, Infinity, Sprint, Jebus Tournament).
- Card code "MWD" for day B: `M = floor((B-1)/28)+1`, `W = floor(((B-1) mod 28)/7)+1`, `D = (B-1) mod 7 + 1`.
- Example: `[6,13,20]` + `[3,3,3]` → days 9, 16, 23 → `"122,132,142"`. `[4,11,18,25,32]` + `[4,4,4,4,4]` → 8, 15, 22, 29, 36 → `"121,131,141,211,221"`.
- Constraints: both arrays same length (3 or 5 in built-ins); announce days strictly increasing; no battle on day 1 (forbidden since 0.81.04); in all built-ins `B[i] < tournamentAnnounceDays[i+1]` (rounds never overlap) — keep it so.

**Mode requirements and conventions**

| Mode | Flags | Map requirements | Conventions |
|---|---|---|---|
| Elimination | defaults only | — | label `win_condition_1` |
| Guardian's Demise | `lostStartHero: true` | — | SingleHero 2-player duels; label `_8` |
| Capital Hold | `lostStartCity: true`, `lostStartCityDay: 3` | — | label `_3` |
| City Hold | `cityHold: true`, `cityHoldDays` | ≥ 1 main object with `"holdCityWinCon": true` (editor warns) | label `_5` (FFA) or `_2` (fixed teams) |
| Final Battle | `gladiatorArena: true` + arena params | a main object `"type": "GladiatorArena"` or a connection `"connectionType": "GladiatorArena"` (editor error if missing; editor warns if an arena exists while the flag is off) | **2 players only**; ban `skill_siege`; label `_4` |
| Tournament | `tournament: true`, arrays, points | the two players' halves are connected only by `Proximity` links in all 10 built-ins (no walkable path between them) | **2 players only**; ban `skill_siege`; label `_6`; usually `lostStartHero: true` |

- Tournament and Final Battle use exactly 2 score slots in the engine **(community report)**; editor warns for ≠ 2 players.
- `skill_siege` is in `globalBans.skills` in exactly the 14 files with `tournament` or `gladiatorArena` (official 0.82.06 notes: siege can no longer be offered there).
- Flags combine: Harmony uses `lostStartCity` + `lostStartHero`; Countdown `cityHold` + `lostStartCity`; Universe `cityHold` + `lostStartCity`.

### 3.10 `displayWinCondition`

A **label only** for the picker; the rules are the flags in §3.9 (AuroraRMG agrees: the card code does not replace the flags).

| Value | Editor label | Built-ins | Flags it normally goes with |
|---|---|---|---|
| `win_condition_1` | Classic | 22 | none (or `lostStartHero` on 3+ player SingleHero) |
| `win_condition_2` | Capital capture (teams) | 2 (Countdown, Horns) | `cityHold` + fixed teams |
| `win_condition_3` | Capital hold | 16 | `lostStartCity` |
| `win_condition_4` | Final battle | 4 | `gladiatorArena` |
| `win_condition_5` | City hold | 5 | `cityHold`, no fixed teams |
| `win_condition_6` | Tournament | 10 | `tournament` |
| `win_condition_7` | (not used as a label) | 0 | appears only as card text `win_condition_sum_7` (Harmony) |
| `win_condition_8` | Guardian's demise | 7 | `lostStartHero`, 2 players |

Pick it with this precedence (reproduces 63/66 built-ins; `suggestWinCondition` in `src/core/rules.ts`):
`tournament → 6`; `gladiatorArena → 4`; `cityHold → (fixed teams ? 2 : 5)`; `lostStartCity → 3`; `lostStartHero && 2 players → 8`; else `1`.
(Exceptions: Crossroads and Fair'n Square label 3 with no flag; Jebus Outcast label 3 with `cityHold`.)

### 3.11 `globalBans`

Always an object with exactly these five keys, in this order, each a list of id strings:

| Key | Bans | Id style (examples) | Built-in use |
|---|---|---|---|
| `heroes` | hero cannot be picked or hired | `<faction>_hero_<1..18>`, faction ∈ `human, necro, nature, dungeon, demon, unfrozen` (`human_hero_8`) | Arcade 11, Sprint 8 |
| `skills` | skill not offered on level-up | `skill_<name>`: `skill_siege`, `skill_logistic`, `skill_diplomacy`, `skill_scouting`, … (25 known) | 14 files (`skill_siege`), Sprint also `skill_logistic` |
| `magics` | spell absent from guilds/shrines | `neutral_magic_<name>` (`neutral_magic_town_portal`, `_dimension_door`, `_shadow_form`, `_light_gate`, `_pocket_dimension`); school spells `<day\|night\|space\|primal>_<n>_magic_<name>` (`day_17_magic_clear_view`) | 4 files |
| `items` | artifact never generated randomly | `<name>_artifact`; scrolls `magic_scroll_artifact_<spellSid>`, `enchanted_magic_scroll_artifact_<spellSid>` | 24 files |
| `units` | creature (never used) | creature ids like `esquire`, `esquire_upg`, `esquire_upg_alt` **(unverified that it works)** | 0 files |

- Built-in presets:
  - Anti-surrender (23 files): `voodoosh_doll_artifact` (sic), `flag_of_truce_artifact`, `shackles_of_war_artifact`.
  - Duel movement set (9 files): the three above + `wanderers_way_boots_of_travel_artifact`, `wanderers_way_backpack_artifact`, `pole_star_artifact`, `swamp_boots_artifact`, `magic_key_ring_artifact`, `seven_league_boots_artifact`.
  - Movement spells (Arcade, Symmetry, Trinity): `neutral_magic_light_gate`, `_dimension_door`, `_shadow_form`, `_pocket_dimension` (+ `_town_portal` in Arcade, Symmetry).
  - Tournament/arena: `skill_siege`.
- No duplicates within a list (Mix lists swamp boots twice — a bug). Ids are case-sensitive.

### 3.12 `valueOverrides` (object guards)

`Override` = `{ "sid": string, "variant": int, "guardValue": int }` (this order). Sets the guard strength of a content object everywhere on the map.

| Field | Meaning |
|---|---|
| `sid` | Content object sid from the game database (`dragon_utopia`, `pandora_box`, `random_hire_3`, `watchtower`, …). Need not appear elsewhere in the file. |
| `variant` | Object variant index (0-based, from the object's DB `variants`, e.g. Dragon Utopia 0–3 = guard sizes, Pandora's Box number = reward). `-1` (128 entries) or absent (11) = all variants **(unverified)**. Community tests report `-1` may not apply — name a concrete variant when it matters **(community report)**. |
| `guardValue` | Guard strength, int. Built-in range 1000–1,000,000; 6000 (×104) and 7500 (×18) most common. |

- Pair `(sid, variant)` must be unique (editor error).
- Built-in boilerplate (17 files), all variant `-1`: `boreal_call`, `jousting_range`, `petrified_memorial`, `the_gorge`, `unforgotten_grave`, `ritual_pyre` = 6000; `point_of_balance` = 7500.
- Other examples: `dragon_utopia -1 25000` (Arcade); `random_hire_1..7 -1` = 1000, 2000, 3000, 4000, 5000, 7000, 9000 (Sprint); `point_of_balance 0..3` = 18750 each (Jebus Cross); `tree_of_abundance 0 100000`.

---

## 4. `descBlocks` — the in-game card

Purely presentational (it does not change rules) and often stale in built-ins (6 wrong sizes, 5 wrong tournament date strings, wrong hero counts). **Generate it from the rules**; `buildDescBlocks` in `src/core/rules.ts` does this.

Shape: `{ "blocks": [ { "type": string, "p"?: string[] } ] }`. Every `p` element is a string (numbers too).

### 4.1 Block types

| type | `p` | Content |
|---|---|---|
| `spacer` | none | Vertical gap. |
| `text` | `[text]` | First block: = `$.description`. Later: detailed text (`templates_detailed_description_<slug>`), or `template_map_desc_players_0_header` before an alternative players pair. Plain text for custom templates. |
| `win_con` | `[icon, "win_condition_sum_<N>"]` | Icons: `winCondition_Classic`, `_StartingCapital`, `_StartingCity`, `_StartingHero`, `_FinalBattle`, `_Tournament`. N = 1..8. Several allowed (Harmony shows `StartingCapital/sum_7` + `StartingHero/sum_8`). |
| `text_count` | `[key, value]` | `template_map_desc_capture_days_0` + days (cityHold → `cityHoldDays`; lostStartCity → `lostStartCityDay`); `template_map_desc_battle_count_0` + `tournamentPointsToWin`; arena: `template_map_desc_date_after_3_alt` + `"30"` (Helltide). |
| `dates` | `["template_map_desc_date_header", "template_map_desc_date_0", "MWD,MWD,..."]` | Tournament battle dates (§3.9). |
| `size` | `["size_k", "template_map_desc_size_{k+1}", X, Z]` | k by sizeX: ≤80 → 0, ≤112 → 1, ≤144 → 2, ≤176 → 3, ≤208 → 4, else 5. |
| `players` (count) | FFA `["playersAndCommands_<P>_<P>", "template_map_desc_players_0", P]`; teams `["playersAndCommands_<P>_<T>", "template_map_desc_players_0_teams", P, T]` | 4 elements iff `_teams`. Icon combos seen: 2_2, 3_3, 4_4, 5_5, 6_6, 8_8, 3_1, 3_2, 4_2, 5_2, 6_2, 8_2, 6_3, 7_2, 8_4. Other combos (e.g. `7_7`) may have no icon **(unverified)**. |
| `players` (heroes) | `[icon, label, value]` | `type_Classic` + `template_map_desc_hero_start` + `min(min+inc, max)`; `type_Classic` + `template_map_desc_hero_max` + max; `type_OneHero` + `template_map_desc_hero_plus` + inc (only if inc > 0 and min ≠ max). SingleHero: one row `type_OneHero`, `template_map_desc_hero_max`, `"1"`. |
| `difficulty` | `["difficulty_k", "template_map_desc_diff_{k+1}"]` | k = 1..5 (stars; 3 most common). Descriptive only. |
| `time` | `["other_2", "template_map_desc_game_time_0", min, max]` | Minutes; common pairs 90–180, 120–180, 90–150, 120–240, 60–120. |
| `tags` | `["map_tags_a,map_tags_b,..."]` | One comma-joined string, ascending, no spaces, always last block. |

Tags: `1` on 65/66 (Versus AI **(community report)**); `2` Versus human **(community report)**; exactly one of `3/4/5` (short/medium/long game or small/medium/large map **(unverified)**; the editor's auto-tags use sizeX ≤ 128 / ≤ 176 / larger); `7`/`8` economy level **(community report)**; `11` special victory (on every label 2/4/5/6 file) **(unverified)**; `14` = SingleHero, `15` = Classic, `16` = fixed teams (exact in data). 6, 9, 10, 12, 13: unknown.

### 4.2 Canonical block order (what `buildDescBlocks` writes)

```
text(description) · spacer ·
win_con · [dates · text_count(battle_count)] | [text_count(capture_days)] · spacer ·
size · spacer ·
players(count) · spacer ·            (alt: text(players_0_header) · players(FFA) · players(teams))
difficulty · spacer · time · spacer ·
players(hero_start) · players(hero_max) · [players(hero_plus)] · spacer ·   (SingleHero: one hero_max row)
text(detailed) · spacer · tags
```

`win_con` icon/sum chosen from flags: tournament → `Tournament`; gladiatorArena → `FinalBattle`; cityHold or lostStartCity → `StartingCapital`; lostStartHero with label 8 → `StartingHero`; else `Classic`; sum = the `displayWinCondition` number.
Rebuilding keeps texts, difficulty, time and tags from the existing card. The editor reports drift: card size ≠ sizeX/Z, card players ≠ spawnInfos count, dates ≠ computed, hero_max ≠ heroCountMax, first text ≠ description.

---

## 5. Common mistakes

1. `name` differs from the file name, or the `.png` is missing / not named `<Name>.png` / not 700×700.
2. Forgetting to restart the game. Saving with a BOM or another encoding; write UTF-8 without BOM, CRLF, tabs, like the game.
3. Comments or trailing commas — the file must be strict JSON.
4. Writing `128.0` in an int field (`sizeX`, `allianceIndex`, `guardValue`, `*Days`, tournament arrays). Float fields may be `1.0` or `1`, but write `1.0`.
5. Numbers instead of strings in `descBlocks.p` or `bonuses.parameters` (`"-999"`, `"128"` must be strings).
6. `spawnInfos` not `Player1..PlayerN`, or a variant missing a `Spawn` main object for some player.
7. Mixing `allianceIndex: -1` with team numbers; starting teams at 0 (teams are 1-based); forgetting `maxAlliancesCount` for fixed teams.
8. Treating `displayWinCondition` as the rule: it is only a label. Set the `winConditions` flags; then pick the label by the precedence in §3.10.
9. Omitting dormant `winConditions` keys. Always write all 23 with defaults.
10. `cityHold: true` without a main object `"holdCityWinCon": true`; `gladiatorArena: true` without a GladiatorArena object or connection; `championSelectRule: "Selected"` without `gladiator_spire` content.
11. Tournament / Final Battle with ≠ 2 players; tournament halves connected by walkable links; battle on day 1; arrays of different length; `tournamentPointsToWin` ≠ ceil(rounds/2); forgetting the `skill_siege` ban.
12. Validating `heroCountMin + heroCountIncrement ≤ heroCountMax` — wrong (all SingleHero built-ins are 1/1/1). Check only `min ≤ max`.
13. SingleHero without `heroCountMin = heroCountMax = 1`, `heroHireBan: true`, `lostStartHero: true`.
14. Inventing loc keys for `description`/card text (they show raw); write plain text instead.
15. Stale card: copying a built-in card and changing size/players/rules without regenerating `descBlocks`.
16. "Fixing" spellings that are real ids: `add_bonus_hero_unit_multipler`, `isResetColdownCityHold`, `heroLighting`, `voodoosh_doll_artifact`.
17. Putting bans in `gameRules.globalBans` (Vendetta's quirk) instead of top-level `globalBans`; leaving one of the five ban keys out.
18. Duplicate `(sid, variant)` in `valueOverrides`; relying on `variant: -1` when one specific variant must change.
19. Writing stray keys copied from built-ins: top-level `orientation`, `gameRules.tournamentRules`, `winConditions.holdCityWinCon`.
20. Non-square or off-grid sizes (not a multiple of 16), or > 240, without in-game testing.
