<div align="center">

# Olden Era Template Editor

**A visual editor for random map templates in _Heroes of Might and Magic: Olden Era_.**

Draw the zones, link them, fill them with mines, towns and treasure, set the rules,
and save a `.rmg.json` file the game will load. No hand-written JSON needed.

**[Open the editor →](https://data-name-id.github.io/oe-template-editor/)**

![The zone map: a four-player template with the inspector open on a starting zone](docs/images/map.webp)

</div>

---

## Why

The game builds its random maps from template files: zones of land, the passages between them,
what each zone holds, and the rules of the match. A built-in template runs to thousands of
lines of JSON, full of names and numbers that point at each other. A mistake is easy to make
and hard to find.

This editor shows a template as a map you can see and edit. It keeps every reference in step
and checks the file before you save it.

- **See the shape of the map.** Zones and passages are drawn as a diagram and laid out
  automatically, with symmetry where the template has it.
- **Edit with forms, not keys.** Every field has a plain label and a fitting input, with hints
  where they help. Game objects, spells, artifacts and heroes go by their in-game names.
- **Renaming is safe.** Rename a zone, a connection, a content set or a terrain layout, and every
  road, rule and reference that points at it is updated too.
- **Know before you play.** A built-in check catches broken references, unreachable zones and
  mismatched arrays, and a summary shows whether every player gets a fair share.
- **Files stay game-shaped.** The editor writes tabs, CRLF line endings, the key order and the
  number format of the game's own files. Fields it does not know about are kept as they are.

Everything runs in your browser. Your templates never leave your computer.

## A tour

### Start in seconds

Open an existing `.rmg.json` file (or drag it onto the window), or let the wizard build a
working draft. Pick the number of players, the map size, the mode and a layout scheme
(treasure zones and a centre, a ring, a star, or starting zones only). The draft comes with
zones, connections and roads, terrain layouts, mine and limit sets, rules and an in-game card.

Unsaved work is kept in the browser, so a reload or a crash does not lose it. The start screen
offers to pick up where you left off.

<p>
  <img src="docs/images/start.webp" width="49%" alt="Start screen with an unfinished template ready to continue">
  <img src="docs/images/new-template.webp" width="49%" alt="The new template wizard">
</p>

### The zone map

The heart of the editor. Every zone is a disc with its name inside. Starting zones carry the
player's colour and number, towns show a house, and passage guards appear as coloured chips by
strength.

- **Double-click** empty space to add a zone. **Drag from a zone's edge** to another zone to link them.
- **Shift + drag** a box to select several zones and edit them together.
- **Arrange** lays the zones out automatically. The layout engine finds the template's
  symmetry (mirror, half-turn, three- or four-fold rotation) and draws it that way, keeping
  crossings and overlaps to a minimum.
- Click a passage to edit it: type (straight, regular, portal, proximity, arena), guard strength and
  growth, equality groups, whether the guard can flee, roads, and the simultaneous-turns
  boundary. Several identical passages are drawn as one line; click again to step through them.

<p>
  <img src="docs/images/connection.webp" width="32%" alt="A passage selected, with its guard and road settings">
  <img src="docs/images/overlay.webp" width="32%" alt="Zones coloured by guarded content value">
  <img src="docs/images/symmetry.webp" width="32%" alt="Symmetry check of paired zones">
</p>

The **highlight** menu colours zones by guarded or resource value, guard multiplier, biome, or
the parts used for simultaneous turns. **Symmetry** compares paired zones (A ↔ B, C ↔ D) field by
field and points out where they differ.

The zone inspector covers everything a zone can hold: size and terrain, main objects (player
start, town, outpost, arena) with faction rules, placement and guards, biomes, mandatory content
and limits, random content pools and budgets, guard behaviour, weekly hire growth, and roads.

### Summary

The whole template at a glance: zones, passages, towns, mines, dwellings and roads; each player's
land and how it compares with the others; the way to every rival (moves, independent routes, and
the guard on the easiest way); passage guards by strength; content value per zone; biomes; and
the active rules.

![Summary page: key numbers, each player's land, routes between players and passage guards](docs/images/summary.webp)

### Rules, bans and content

<table>
<tr>
<td width="50%"><img src="docs/images/rules.webp" alt="Rules and players"></td>
<td width="50%"><img src="docs/images/bans.webp" alt="Bans"></td>
</tr>
<tr>
<td><b>Rules and players.</b> Mode and map size, players and teams, hero limits, experience
settings, and every win condition: desertion, losing the hero or the capital, holding a city,
the arena and the tournament.</td>
<td><b>Bans.</b> Artifacts, spells, skills, heroes and creatures the game will not grant on this
map, chosen by name, with ready-made presets such as “against fast movement”.</td>
</tr>
<tr>
<td><img src="docs/images/content.webp" alt="Mandatory content sets"></td>
<td><img src="docs/images/layouts.webp" alt="Zone terrain layouts side by side"></td>
</tr>
<tr>
<td><b>Content.</b> Mandatory content sets (mines, dwellings, banks, specific objects or a random
pick from a list) with placement rules, and object count limits.</td>
<td><b>Zone terrain layouts.</b> Terrain presets side by side: obstacles, lakes, elevation, roads.
Start new ones from presets.</td>
</tr>
<tr>
<td><img src="docs/images/overrides.webp" alt="Object guards"></td>
<td><img src="docs/images/json.webp" alt="The template as JSON"></td>
</tr>
<tr>
<td><b>Object guards.</b> Custom guard strength for chosen objects across the whole map, for
example stronger creature banks or weaker low-tier dwellings.</td>
<td><b>JSON.</b> The exact file that will be written. Edit it by hand and apply, or open the
<i>Changes</i> tab to see what has changed since the file was opened or last saved.</td>
</tr>
</table>

### The in-game card and preview picture

The **In-game card** page edits the description players see when they choose the template:
difficulty, match time, labels and text blocks. Rebuild it from the rules in one click.

Next to the template in its list, the game shows a picture of the same name. The editor draws
one for you in the game's style, from your zone layout, and shows it before you save the
700 × 700 `.png`.

<p>
  <img src="docs/images/description.webp" width="49%" alt="The in-game card with its preview picture">
  <img src="docs/images/preview.webp" width="49%" alt="The preview picture dialog">
</p>

### Checks, commands and help

The top bar shows whether the template has problems. Open it for the full list; click a
problem to jump to the zone, connection or page it belongs to. Press <kbd>⌘K</kbd> /
<kbd>Ctrl+K</kbd> to run any command or find a zone or connection by name, and <kbd>?</kbd>
for help with keys and terms.

<p>
  <img src="docs/images/problems.webp" width="32%" alt="Template check panel">
  <img src="docs/images/palette.webp" width="32%" alt="Command palette">
  <img src="docs/images/help.webp" width="32%" alt="Help dialog">
</p>

### Two themes, sixteen languages

A dark theme and a light parchment theme. The interface speaks English, Русский, Deutsch,
Français, Español, Polski, Čeština, Magyar, 한국어, 简体中文, 繁體中文, 日本語,
Português (Brasil), Italiano, Українська and Türkçe. Game object names are shown in English,
or in Russian with the Russian interface.

<p>
  <img src="docs/images/map-parchment-de.webp" width="49%" alt="Parchment theme in German">
  <img src="docs/images/summary-ja.webp" width="49%" alt="Summary in Japanese">
</p>

<sub>The screenshots show “Four Realms”, a draft made by the editor's own wizard.</sub>

## Getting started

You need [Node.js](https://nodejs.org/) 22.12 or newer (an LTS release is safest).

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>.

To build a static copy you can host anywhere:

```bash
npm run build
```

The result is in `dist/`. Serve it with any static web server; `npm run preview` does that
locally. Opening `index.html` straight from disk does not work, because browsers block module
scripts on `file://`.

**Saving.** In Chrome and Edge the editor writes straight back to the file you opened.
Other browsers download the file instead.

## Putting a template into the game

The game reads templates from two folders. Put `Name.rmg.json` and its preview picture
`Name.png` into either of them, then restart the game. The template appears in the game's
template list.

| Folder | Path |
| --- | --- |
| **Your templates** (recommended) | `%USERPROFILE%\AppData\LocalLow\Unfrozen\HeroesOldenEra\users\Steam_<id>\my_map_templates\` |
| **Game templates** | `…\steamapps\common\Heroes of Might and Magic Olden Era\HeroesOldenEra_Data\StreamingAssets\map_templates\` |

- **Your templates** is the better place: the game's own files stay untouched. `Steam_<id>`
  is the folder of your Steam account; if there are several, pick the one that has
  `my_map_templates` inside. To get there, paste
  `%USERPROFILE%\AppData\LocalLow\Unfrozen\HeroesOldenEra\users` into the File Explorer
  address bar.
- **Game templates** holds the built-in templates. Open any of them in the editor to learn from
  it or use it as a base.

The editor's start screen and Help show both paths; the copy button next to your folder copies
the part up to `users`, ready for the address bar.

Zone positions and captions on the map (say, “Witch's Bog” instead of `Treasure-C`) are not part
of the template file. The editor keeps them itself. Use **Save layout scheme** in the variant
inspector to store them in a separate `.editor.json` file you can share along with the template.

## For AI agents

[`skills/olden-era-templates`](skills/olden-era-templates/SKILL.md) is an agent skill for writing
templates: the file format, every zone and connection field, the economy, balance rules, recipes
for common map shapes, and numbers measured on the game's own templates. To use it with Claude
Code, copy the folder into `~/.claude/skills/` (or a project's `.claude/skills/`).

Agents (and people) can check a template from the command line with the editor's own rules:

```bash
npm run check -- "path/to/My Template.rmg.json"
```

It lists errors, warnings and notes, then a balance summary: each player's land, towns, mines and
content value, and the way between every pair of players. `--format` rewrites the file in the
game's layout; `--json` prints machine-readable output.

## Keyboard shortcuts

On Windows and Linux, use <kbd>Ctrl</kbd> in place of <kbd>⌘</kbd>.

| Keys | Action |
| --- | --- |
| <kbd>⌘K</kbd> | All commands; find a zone or connection |
| <kbd>⌘O</kbd> / <kbd>⌘S</kbd> | Open / save (<kbd>⌘⇧S</kbd>: save as) |
| <kbd>⌘Z</kbd> / <kbd>⌘⇧Z</kbd> | Undo / redo |
| <kbd>1</kbd> … <kbd>9</kbd> | Switch page: map, summary, rules, bans, content, terrain, guards, card, JSON |
| <kbd>N</kbd> | New zone |
| <kbd>D</kbd> | Copy the selected zone |
| <kbd>Del</kbd> | Delete the selection |
| <kbd>L</kbd> | Arrange zones automatically |
| <kbd>F</kbd> | Fit the whole map on screen |
| <kbd>&#92;</kbd> | Hide the side panels |
| <kbd>?</kbd> | Help |

On the map: double-click for a new zone, drag from a zone's edge for a new connection,
<kbd>Shift</kbd> + drag to select several zones, scroll to zoom.

## For developers

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type check and production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the tests (Vitest) |
| `npm run typecheck` | Type check only |
| `npm run check -- <file>` | Check a template from the command line |

Built with React, TypeScript, Vite and Zustand.

```
src/
  core/    template model, file format, checks, layout engine, summary, preview renderer
  ui/      React components and pages
  i18n/    translation runtime and a dictionary for each language but Russian
  data/    game vocabulary: object, spell, artifact, hero and creature names; generator lists
tests/     Vitest suites
scripts/   check-template.mjs (npm run check), i18n-keys.mjs (lists every translatable string)
skills/    agent skill for writing templates
```

**Game templates are not included** in this repository. Some tests and the start-screen gallery
use them. To enable both, copy the game's `*.rmg.json` files (and their `.png` pictures) into
`reference/builtin-templates/`. That folder is git-ignored. Without it, those tests are skipped.

**Translations.** Interface strings are written in Russian in the source and looked up in
`src/i18n/locales/<language>.json`; English is the fallback. Languages other than Russian and
English were translated with machine help, so corrections from native speakers are very
welcome.

## Disclaimer

An unofficial community tool, not affiliated with or endorsed by Ubisoft or Unfrozen.
Heroes of Might and Magic: Olden Era is a trademark of Ubisoft; the game is developed by
Unfrozen.
