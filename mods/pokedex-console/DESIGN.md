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
| Charcoal hardware keycaps | `#252a30` (`#333a43` hover, `#14171b` edge, `#2cc8ff` hover border) |
| Silph OS soft-keys | `#182c24` (`#223d32` hover, `#2b4d3e` border) / `#d6ecb6` CTA (`#9eb87e` border) |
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
regions -> native open-clamshell Pokedex shell; scroll owners: spaces list and
agent list independently; the terminal owns its own history. No scrolling
ancestor around the complete workspace.

Sidebar: 308px default, 76px compact spine (`< 115px`), slim tier (`115–219px`),
draggable to 440px. Brand visor (122px) at top, Projects (weight 1.05, min 140)
above Agents (weight 1.35, min 180), and a 44px Trainer + Settings control
footer at bottom. Center: 14px cylindrical 3D barrel hinge (`pokedex-console`,
role `hinge`) with knuckles aligned to the 48px tab bar seam and 44px bottom
rail seam.
Right flap: fixed cartridge tab bar (48px), recessed optical Silph OS screen
housing (`work-bezel` -> `work-screen-frame` -> `screen` stack hosting `work-body`
with terminal panes + `pokedex-files`/`pokedex-changes`, `trainer-screen`,
`collection-screen`, and `encounter-screen`), bottom crimson hardware control
rail (44px, continuous `#7a0e22` finish + `2px` `#4d0815` top seam + `1px`
`#c41e3a` catchlight matching `sidebar-footer` across the hinge, with `28px`
controls), and an auto-hiding bottom-right Kanto Field HUD (`pokedex-alerts`)
that appears only on `work-body`. Preserve `files` and `changes` stack IDs for
existing panel logic and keyboard commands.

## Two-family button system
- **Family A — Hardware Keycaps** (crimson chassis exterior: tab deck `+`/`FILES`/
  `CHANGES`/window controls, footer `Settings`, twin sidebar `+`/`Sort` keys,
  picker `ESC`): `#252a30` charcoal fill, `1px` `#14171b` edge with `2px` bottom
  bevel, `rounded(5)`, hover `#333a43` with `#2cc8ff` border (`h(28)` MD or
  `h(22)`/`size(22)` SM).
- **Family B — Silph OS Soft-Keys** (inside the dark-emerald glass screen:
  screen headers, `trainer`/`collection`/`encounter` controls, visor icon keys,
  `Commit`, Field HUD, arrival toast): `#182c24` fill with `#2b4d3e` hairline
  (or `#d6ecb6` sage-LCD primary CTA with `#9eb87e` border), `rounded(4)`
  standard (`h(24)`–`h(30)`) or `rounded(3)` compact inline (`h(20)`), uppercase
  `PIXEL` labels, hover `#223d32` / `#2cc8ff` (`#c41e3a` / `#ff4757` for close).

## Components and states
- Brand visor: multi-ring cobalt/cyan scanner dome (opens command palette; pulses
  while any agent works), 3 Gen 1 jewel LEDs (blocked red, working amber, online
  green), matching right-aligned `h(15)` `px(5)` `rounded(3)` `PIXEL 9px`
  `MK-I` stamp and live `ACTIVE`/`READY`/`ALERT`/`STANDBY` micro-pill,
  pixel-aligned 3-part stepped diagonal lid contour, and macOS traffic-light clearance.
- Twin sidebar section headers (`PROJECTS / SPACES` and `POKÉMON / AGENTS`):
  identical `h(28)` `px(10)` strips with a `6px` recessed cyan LED dot (no white
  ring), `PIXEL 13px` label, no bottom border, and `22×22` Family A SM charcoal
  action buttons (`+` and Sort).
- Spaces screen: titanium-ivory Gen 1 bezel with twin red top micro-LEDs, recessed
  dark-emerald screen, non-clipping machine header, backlit sage-LCD active row
  with cyan left laser bar, red bottom power LED, and 3 speaker vents.
- Agents deck: obsidian-emerald `KANTO DEX` cartridge bar (`rounded(5)`) with
  Pokeball icon and live progress meter; beveled sage-LCD monitor tiles (up to
  12 idle agents stay as full 3-column tiles before collapsing to compact
  micro-cartridges) with Pokeball watermarks, top focus/alert accent strips,
  floating status jewels, and dark-emerald nameplates. OMO sub-agents (read from
  OMO's task store, not Herdr terminals) show as a `h(14)` dark-emerald Poke Ball
  count chip on the tile (opening a `PARTY` popup) and as Poke Ball + role-species
  sub-rows in cards view (the row whose entry is shown gets a cyan border). Preserve agent ordering,
  subagents, pinning, sort/view popup, and 76px compact spine.
- Tabs & pane visor: warm-ivory optical active cartridge tabs with top cyan accent
  bar (dimmed cyan when an embedded Silph OS screen is open), Family A MD
  charcoal `+` / `FILES` / `CHANGES` / window buttons; dark-emerald pane,
  files, and changes visor headers with Family B `24×24` icon soft-keys,
  normalized `~` folders (POSIX and Windows `\`), mascot micro-sockets, sage-LCD
  program badges, animated status pills, and hover actions.
- Kanto Field HUD & Screens: bottom-right floating HUD hides completely (0x0) when
  all agents are clear and the tall grass is empty, and hides automatically when
  viewing embedded Silph OS screens; surfaces bobbing wild Pokemon radar cards and
  blocked/done agent chips on `work-body`. Trainer License (`pokedex-trainer`),
  Kanto Pokedex (`pokedex-collection`), Wild Encounter Battle Arena
  (`pokedex-encounter`), and the OMO sub-agent entry (`pokedex-subagents` in
  `subagent-screen`: one at a time, Kanto Dex split with a 304px sage-LCD specimen
  pane and the field log beside it, Family B `SAY`/`STOP` soft-keys) render natively inside the right-flap Silph OS display
  with unified 42px headers, single-source-of-truth exit navigation (`×` or
  `← TRAINER`), optical reticles, Gen 1 type pills, SVG streak flames, and
  crimson-trimmed Quick Scan picker (`pokedex-picker`) and arrival toast (`pokedex-toast`).
- No render timers for decorative motion; use native GPUI `.loop(...)` and `.spin(...)`.

## Verification
Run `herdr-app check` across all 14 `pokedex-*` mods and confirm `herdr-app status`
reports `"errors": []`. Inspect live captures at full width (308px), slim width
(210px), compact 76px sidebar rail, Files/Changes panels open, embedded screens,
and Quick Scan picker. Confirm `game.js`, `pokemon.js`, and `server.js` remain
unmodified across all mods.
