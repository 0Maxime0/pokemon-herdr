// Each agent's project and its mascot: the key it is saved under and the Pokemon drawn for it.
import { div, image } from "gpui-kit";
import { shared } from "herdr";
import { game, projectKey, defaultPartner, KEYS } from "./game.js";
import { GOLD } from "./look.js";
import { openCollection } from "./screens.js";

export const LEGACY_POKEMON = [1, 4, 7, 10, 16, 25, 35, 39, 52, 54, 60, 63, 74, 77, 79, 92, 104, 113, 133, 147, 152, 155, 158, 175, 179, 194, 200, 216, 220, 231, 252, 255, 258, 280, 300, 311, 312, 393, 390, 387];
export const POKEMON = Array.from({ length: 151 }, (_, i) => i + 1);

// An agent's project: its space's repo root (machine-qualified for a remote space) once resolveProjects
// found it, else the space name. Kept by space id, since two spaces can share a name (two worktrees,
// two unnamed spaces in folders with the same name); loaded from localStorage in init.
let spaceKeys = {};
export const projectOf = (a) => spaceKeys[a.space] ?? projectKey(a.space_name);
// The project's key in the save (a hash), as the server reported it.
export const savedOf = (a) => shared(KEYS)?.[projectOf(a)] ?? projectOf(a);

export function projectPet(a) {
  const name = a.space_name;
  const selected = shared("pokedex.partners")?.[savedOf(a)];
  if (Number.isInteger(selected) && selected >= 1 && selected <= 151) return selected - 1;
  let hash = 2166136261;
  for (const c of spaceKeys[a.space] ?? (name || "?")) hash = Math.imul(hash ^ c.codePointAt(0), 16777619);
  const legacy = LEGACY_POKEMON[((hash >>> 0) + (shared("retro-pokemon.steps")?.[name] ?? 0)) % LEGACY_POKEMON.length];
  return defaultPartner(legacy <= 151 ? legacy : (hash >>> 0) % 151 + 1) - 1;
}

// `fill`: the sprite fills its parent instead of taking `size`, so a parent can squash it.
export function projectIcon(a, size, fill = false) {
  const id = POKEMON[projectPet(a)];
  const sized = (el) => (fill ? el.size_full() : el.w(size).h(size).flex_none());
  const sprite = sized(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(id) ? "shiny/" : ""}${id}.png`));
  if (!game().shiny.includes(id)) return sprite;
  return sized(div().relative()).child(sprite)
    .child(div().absolute().top(0).right(0).text_size(Math.max(9, Math.round(size / 4))).font_bold().text_color(GOLD)
      .child("\u2726").loop("opacity", { from: 0.3, to: 1, period: 1400 }));
}
// A working agent's Pokemon hops, natively (Herdr has no GIFs): it rises `lift` px and lands squashed,
// both loops sharing one period so the squash comes at the landing.
export const HOP_MS = 700;
export function hopping(a, size, lift) {
  return div().relative().flex_none().w(size).h(size).flex().flex_col().justify_end().items_center()
    .loop("top", { from: 0, to: -lift, period: HOP_MS })
    .child(div().w(size).loop("height", { from: Math.round(size * 0.84), to: size, period: HOP_MS }).child(projectIcon(a, size, true)));
}
// Every sprite of an agent: hopping while it works, pulsing while it needs the person.
export const agentSprite = (a, size, lift) => (a.status === "working" ? hopping(a, size, lift)
  : div().relative().flex_none().child(projectIcon(a, size)).when(a.status === "blocked", (el) => el.loop("opacity", { from: 0.55, to: 1, period: 800 })));
export const dexNumber = (a) => String(POKEMON[projectPet(a)]).padStart(3, "0");
// Opens the collection to pick the project's mascot from the person's catches.
export const chooseMascot = (a) => openCollection({ mode: "mascot", project: projectOf(a), label: a.space_name, partner: POKEMON[projectPet(a)] });
export const loadSpaceKeys = (keys) => { spaceKeys = keys ?? {}; };
export const spaceKey = (id) => spaceKeys[id];
// Records a space's key, dropping spaces no longer in `live`; returns every key, for saving.
export function setSpaceKey(id, key, live) {
  spaceKeys = Object.fromEntries([...Object.entries(spaceKeys).filter(([s]) => live.has(s)), [id, key]]);
  return spaceKeys;
}
