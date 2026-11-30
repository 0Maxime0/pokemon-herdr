# Pokedex coding workspace (Kanto MK-I)

## Brief
An instrument for supervising coding agents dressed in the spirit of a 1st Generation Kanto Pokedex.
The primary action is selecting the agent that needs attention. Projects,
agent identity and truthful status precede decorative device details.
OMP, OMO, Codex, Claude and other programs use Herdr's shared program and
agent model; no tool-specific filter or launcher is introduced.

## Visual system
Tactile 1996 handheld hardware materials paired with crisp modern dark-mode contrast:

| Role | Value |
|---|---|
| Chassis crimson | `#c41e3a` -> `#9c142b` (vertical gradient) |
| Work tray crimson | `#8c1126` -> `#6d0c1d` (165 deg gradient) |
| Deep seams / crevices | `#4d0815` / `#7a0e22` |
| Lacquer rim highlight | `#e8475f` |
| Titanium-ivory screen bezel | `#e6e0d0` (`#f6f2e7` top, `#ada694` shade) |
| Charcoal hardware keycaps | `#252a30` (`#3b424b` hover, `#14171b` edge) |
| Backlit sage LCD | `#d6ecb6` (`#eaf7d5` highlight, `#173026` ink) |
| Dark phosphor screen | `#0e1a15` (`#13221c` base, `#192e25` panel, `#2b4d3e` hairline) |
| Scanner dome lens | `#2cc8ff` (`#0c6ba3` sapphire bowl, `#e8fbff` glint) |
| Jewel LEDs | Red `#ff4757`, Amber `#ffc845`, Green `#4ce68a` |
| Warm silkscreen cream | `#f8f2e4` |
| Quiet UI | Geist, 11-13px |
| Instrument labels | PxPlus IBM VGA 8x16, 12-24px |
| Rhythm | 4, 6, 8, 10, 12px |

Use the installed pixel font only for short instrument labels and counters,
not long task descriptions. Keep the user's terminal font and size.
Multi-ring scanner optics, a stepped diagonal top lid, an ivory-bezeled project
screen with twin red micro-LEDs and speaker vents, charcoal hardware buttons,
and crimson hardware overlay lids evoke a Gen 1 Pokedex without fake telemetry.

## Layout
Layout: coding workspace - fixed device controls beside bounded working
regions -> native fixed-sidebar shell; scroll owners: spaces list and agent
list independently; the terminal owns its own history. No scrolling ancestor
around the complete workspace.

Sidebar: 308px default, 76px compact, draggable to 440px. Brand visor (122px)
at top, Projects (weight 1.05, min 140) above Agents (weight 1.35, min 180),
a 50px Trainer + Settings control footer at bottom. Main: fixed cartridge tab
bar (48px), flexible active tab (10px pane radius, cyan focus ring, 0.18 veil
on unfocused split panes, 36px telemetry visor header), fixed Kanto telemetry
strip (32px), and an auto-hiding bottom-right Kanto Field HUD (`pokedex-alerts`).
Preserve Files and Changes stack IDs for existing panel logic and keyboard commands.

## Components and states
- Brand visor: multi-ring cobalt/cyan scanner dome (opens command palette; pulses
  while any agent works), 3 Gen 1 jewel LEDs (blocked red, working amber, online
  green), `MK-I` stamp, responsive 3-part stepped diagonal lid contour, and macOS
  traffic-light clearance.
- Spaces screen: titanium-ivory Gen 1 bezel with twin red top micro-LEDs, recessed
  dark-emerald screen, non-clipping machine header, backlit sage-LCD active row
  with cyan left laser bar, red bottom power LED, and 3 speaker vents.
- Agents deck: obsidian-emerald `KANTO DEX` cartridge bar with Pokeball icon and
  live progress meter; beveled sage-LCD monitor tiles with Pokeball watermarks,
  top focus/alert accent strips, floating status jewels, and dark-emerald
  nameplates. Preserve agent ordering, subagents, pinning, sort/view popup, and
  76px compact rail.
- Tabs & pane visor: warm-ivory optical active cartridge tabs with top cyan accent
  bar, charcoal hardware `+` / `FILES` / `CHANGES` / window buttons; dark-emerald
  pane headers with normalized `~` folders (POSIX and Windows `\`), mascot
  micro-sockets, sage-LCD program badges, animated status pills, and hover actions.
- Kanto Field HUD & Overlays: bottom-right floating HUD hides completely (0x0) when
  all agents are clear and the tall grass is empty; surfaces bobbing wild Pokemon
  radar cards and blocked/done agent chips when active, with a compact pill tuck
  toggle. The Trainer License (`1080x680`) and Kanto Pokedex (`1040x680`) open as
  native obsidian-emerald Silph OS screens (`#0c1713` / `#0e1a15` with a 2px cyan
  top optical rail matching the terminal pane visors, avoiding duplicate crimson
  hardware shells): the Pokedex pairs a left sage-LCD optical specimen monitor
  (`meta.js` Gen 1 types, clickable evolution lineage with Eevee's 3-way stone
  split, field log, live training XP / scanner signal) with a 6-column 151
  catalog, while the Trainer License pairs a sage-LCD Lead portrait passport,
  quests, gym challenge, and item bag with a 6-slot Battle Party roster and 4x2
  museum-velvet Kanto Badge Case. Wild Encounter battle arena, Quick Scan picker,
  and arrival toast remain compact encounter/picker dialogs.
- No render timers for decorative motion; use native GPUI `.loop(...)` and `.spin(...)`.

## Verification
Run `herdr-app check` across all 11 `pokedex-*` mods and confirm `herdr-app status`
reports `"errors": []`. Inspect live captures at full width, compact 76px sidebar
rail, Files panel open, and every interactive overlay. Confirm `game.js`,
`pokemon.js`, and `server.js` remain unmodified across all mods.
