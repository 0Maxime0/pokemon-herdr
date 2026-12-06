// Kanto MK-I Field HUD: sits cleanly in the bottom-right corner (or whichever edge you drag it to)
// and stays 100% hidden when all agents are clear and the tall grass is empty.
// Surfaces wild Pokemon waiting in the tall grass (with live bobbing sprite + one-click Catch)
// and agents that need you (blocked) or finished (done), with Jump, Peek, Pin, and a compact tuck toggle.
// Keys (keys.json "layout:pokedex"):
//   pokedex-alerts.next-needy  jump to the most urgent agent (blocked first, then done)
//   pokedex-alerts.peek        peek at the most urgent agent
//   pokedex-alerts.pin         pin/unpin the focused agent
//   pokedex-alerts.focus       flip the work area between tabs and one full-size agent

import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, focused, layout, nextCommand, notify, placement, run, shared, setShared } from "herdr";

const C = {
  screenDeep: "#0e1a15",
  screen: "#14251e",
  panel: "#1c3329",
  raised: "#264437",
  line: "#2b4d3e",
  crimson: "#c41e3a",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  lcd: "#d6ecb6",
  lcdShade: "#b5d191",
  ink: "#173026",
  cream: "#f8f2e4",
  creamSoft: "#f5c2ca",
  muted: "#9bb5a5",
  cyan: "#2cc8ff",
  gold: "#f0c75e",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
  key: "#252a30",
  keyHi: "#3b424b",
  keyEdge: "#14171b",
};
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";
const RANK = { blocked: 0, done: 1 };
const ENCOUNTER_MS = 24 * 60 * 60 * 1000;
const WILD_MAX = 5;
// Toasts stack up from the bottom-right corner (pokedex-toast lists them in "pokedex.toasts"); in that corner
// the HUD rises above them so they don't cover its cards. Measured at zoom 1: the first toast needs 50 px,
// each further one 81 px more.
const TOAST_CLEAR = 50, TOAST_PITCH = 81;
const toastsShown = () => Object.values(shared("pokedex.toasts") ?? {}).filter(t => t > Date.now()).length;

const KANTO_NAMES = [
  "", "Bulbasaur", "Ivysaur", "Venusaur", "Charmander", "Charmeleon", "Charizard", "Squirtle", "Wartortle", "Blastoise",
  "Caterpie", "Metapod", "Butterfree", "Weedle", "Kakuna", "Beedrill", "Pidgey", "Pidgeotto", "Pidgeot", "Rattata",
  "Raticate", "Spearow", "Fearow", "Ekans", "Arbok", "Pikachu", "Raichu", "Sandshrew", "Sandslash", "Nidoran F",
  "Nidorina", "Nidoqueen", "Nidoran M", "Nidorino", "Nidoking", "Clefairy", "Clefable", "Vulpix", "Ninetales", "Jigglypuff",
  "Wigglytuff", "Zubat", "Golbat", "Oddish", "Gloom", "Vileplume", "Paras", "Parasect", "Venonat", "Venomoth",
  "Diglett", "Dugtrio", "Meowth", "Persian", "Psyduck", "Golduck", "Mankey", "Primeape", "Growlithe", "Arcanine",
  "Poliwag", "Poliwhirl", "Poliwrath", "Abra", "Kadabra", "Alakazam", "Machop", "Machoke", "Machamp", "Bellsprout",
  "Weepinbell", "Victreebel", "Tentacool", "Tentacruel", "Geodude", "Graveler", "Golem", "Ponyta", "Rapidash", "Slowpoke",
  "Slowbro", "Magnemite", "Magneton", "Farfetch'd", "Doduo", "Dodrio", "Seel", "Dewgong", "Grimer", "Muk",
  "Shellder", "Cloyster", "Gastly", "Haunter", "Gengar", "Onix", "Drowzee", "Hypno", "Krabby", "Kingler",
  "Voltorb", "Electrode", "Exeggcute", "Exeggutor", "Cubone", "Marowak", "Hitmonlee", "Hitmonchan", "Lickitung", "Koffing",
  "Weezing", "Rhyhorn", "Rhydon", "Chansey", "Tangela", "Kangaskhan", "Horsea", "Seadra", "Goldeen", "Seaking",
  "Staryu", "Starmie", "Mr. Mime", "Scyther", "Jynx", "Electabuzz", "Magmar", "Pinsir", "Tauros", "Magikarp",
  "Gyarados", "Lapras", "Ditto", "Eevee", "Vaporeon", "Jolteon", "Flareon", "Porygon", "Omanyte", "Omastar",
  "Kabuto", "Kabutops", "Aerodactyl", "Snorlax", "Articuno", "Zapdos", "Moltres", "Dratini", "Dragonair", "Dragonite",
  "Mewtwo", "Mew",
];
const speciesName = (id) => KANTO_NAMES[id] || `#${String(id).padStart(3, "0")}`;

// The agent whose pane you're in is already in front of you: no card for it.
function needy() {
  const f = focused();
  const here = (a) => Boolean(f) && (a.address === f.terminal || a.address === f.shown || (a.pane != null && a.pane === f.pane));
  return agents().filter(a => a.status in RANK && !here(a))
    .sort((a, b) => RANK[a.status] - RANK[b.status] || b.seq - a.seq);
}

function wildQueue() {
  const list = shared("pokedex.game")?.wild;
  if (!Array.isArray(list)) return [];
  const now = Date.now();
  return list.filter(w => w && Number.isInteger(w.id) && (w.staying || now - w.at <= ENCOUNTER_MS));
}

function findNode(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const c of node.children ?? []) {
    const hit = findNode(c, id);
    if (hit) return hit;
  }
  return null;
}

function activeScreen() {
  const root = layout();
  return findNode(root?.root ?? root, "screen")?.active ?? "work-body";
}

function showWorkspaceScreen() {
  if (activeScreen() !== "work-body") {
    run("layout.select", { stack: "screen", child: "work-body" });
  }
}

// The agent's project mascot: its space's key from pokedex-agents ("pokedex.spaceKeys", by space id), else
// the space name's.
function mascotOf(a) {
  const spaceName = a.space_name;
  if (!spaceName) return null;
  const key = shared("pokedex.spaceKeys")?.[a.space] ?? (shared("pokedex.projects") ?? {})[spaceName] ?? spaceName;
  const id = (shared("pokedex.partners") ?? {})[(shared("pokedex.keys") ?? {})[key] ?? key];
  return Number.isInteger(id) && id >= 1 && id <= 151 ? id : null;
}

export default class PokedexAlerts extends View {
  init(_props, cx) {
    this.tucked = false;
    this.lastWildSig = "";
    // A toast's end changes no shared state, so look for it.
    this.toasts = 0;
    cx.timer.every(500, (cx) => { if (toastsShown() !== this.toasts) cx.notify(); });
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        this.command(c);
        cx.notify();
      }
    });
  }

  command(c) {
    const first = needy()[0];
    if (c === "next-needy" || c === "peek") {
      if (!first) return notify({ title: "No agent needs you", level: "info", timeout: 2000 });
      showWorkspaceScreen();
      run(c === "peek" ? "terminal.peek" : "agent.focus", { terminal: first.address });
      if (c === "next-needy") run("pane.focus", { terminal: first.address });
    } else if (c === "pin") {
      const me = agents().find(a => a.address === focused()?.terminal);
      if (!me) return notify({ title: "Focus an agent to pin it", level: "info", timeout: 2000 });
      run("terminal.pin", { terminal: me.address, pinned: !me.pinned });
    } else if (c === "focus") {
      showWorkspaceScreen();
      const view = findNode(layout()?.root ?? layout(), "view");
      run("layout.select", { stack: "view", child: view?.active === "focus" ? "main" : "focus" });
    }
  }

  icon(p) {
    if (!p?.icon) return null;
    return p.tint ? svg(p.icon).size(12).flex_none().text_color(C.cream) : image(p.icon).size(12).flex_none();
  }

  button(id, label, onClick, primary = false) {
    return h_flex().id(id).h(20).px(6).flex_none().items_center().justify_center().rounded(3)
      .border_1().border_color(primary ? "#9eb87e" : C.line)
      .when(primary, el => el.border_b(1.5))
      .bg(primary ? C.lcd : "#182c24")
      .font_family(PIXEL).text_size(9.5).line_height("10px")
      .text_color(primary ? C.ink : C.cream).cursor_pointer()
      .hover(s => s.bg(primary ? C.cyan : "#223d32").border_color(C.cyan).text_color(primary ? C.ink : C.cream))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); onClick(); })
      .child(label.toUpperCase());
  }

  // Frameless Wild Encounter Radar item inside Herdr's floating frame
  wildCard(wild) {
    const lead = wild[0];
    const name = speciesName(lead.id);
    const extra = wild.length - 1;
    return h_flex().id("hud-wild").h(44).px(5).gap(9).items_center().flex_none()
      .rounded(5).cursor_pointer()
      .tooltip(`Wild ${name} waiting in the tall grass (${wild.length}/${WILD_MAX}) \u00b7 Click to encounter`)
      .hover(s => s.bg(C.panel))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        setShared("pokedex.encounter.req", { seq: Date.now() });
        run("layout.select", { stack: "screen", child: "encounter-screen" });
      })
      .child(div().w(3).h(32).flex_none().rounded(1.5).bg(C.gold))
      .child(div().relative().size(38).flex_none().rounded(19).bg(C.lcd).border(1.5).border_color(C.gold)
        .overflow_hidden().flex().items_center().justify_center()
        .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(32).opacity(0.85))
        .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(lead.id) ? "shiny/" : ""}${lead.id}.png`).size(36).flex_none()
          .loop("top", { from: 0, to: -3, period: 850 })))
      .child(v_flex().flex_none().gap(2)
        .child(h_flex().gap(5).items_center()
          .child(div().size(13).flex_none().rounded(2.5).bg(C.crimson).flex().items_center().justify_center()
            .font_family(PIXEL).text_size(10).text_color(C.cream).child("!")
            .loop("opacity", { from: 0.4, to: 1, period: 900 }))
          .child(div().font_family(PIXEL).text_size(13.5).line_height("14px").text_color(C.cream).child(`WILD ${name.toUpperCase()}`))
          .when(extra > 0, el => el.child(div().px(4).py(0.5).rounded(3).bg(C.panel).border_1().border_color(C.gold + "66")
            .font_family(PIXEL).text_size(9.5).text_color(C.gold).child(`+${extra}`))))
        .child(h_flex().gap(6).items_center()
          .child(div().text_size(10).text_color(C.muted).child(`Tall grass ${wild.length}/${WILD_MAX}`))
          .child(h_flex().gap(2).items_center()
            .children([1, 2, 3].map(n => div().w(8).h(3).rounded(1.5)
              .bg((lead.weak ?? 0) >= n ? C.gold : C.line))))))
      .child(h_flex().id("hud-wild-catch").h(24).px(8).gap(4).flex_none().items_center().rounded(4)
        .bg(C.lcd).border_1().border_color("#9eb87e").border_b(2)
        .font_family(PIXEL).text_size(11).line_height("11px").text_color(C.ink)
        .hover(s => s.bg(C.cyan).border_color(C.cyan).text_color(C.ink))
        .child(image(`${ART}/pokeball.svg`).size(11).flex_none())
        .child("CATCH"));
  }

  // Frameless Agent Signal item for blocked/done agents inside Herdr's floating frame
  agentCard(a) {
    const blocked = a.status === "blocked";
    const accent = blocked ? C.ledRed : C.ledGreen;
    const pet = mascotOf(a);
    const pic = this.icon(a.program);
    return h_flex().id(`al-${a.address}`).h(48).px(5).gap(8).items_center().flex_none()
      .child(div().w(3).h(36).flex_none().rounded(1.5).bg(accent))
      .child(div().relative().size(34).flex_none().rounded(5).bg(C.panel).border_1().border_color(blocked ? C.ledRed + "88" : C.line)
        .flex().items_center().justify_center().overflow_hidden()
        .when(Boolean(pet), el => el.child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(pet) ? "shiny/" : ""}${pet}.png`).size(38).flex_none()))
        .when(!pet && Boolean(pic), el => el.child(pic))
        .child(div().absolute().top(2).right(2).size(6).rounded(3).bg(accent)
          .when(blocked, el => el.loop("opacity", { from: 0.35, to: 1, period: 800 }))))
      .child(v_flex().min_w(0).max_w(200).gap(2)
        .child(h_flex().gap(5).items_center()
          .child(div().truncate().font_family(PIXEL).text_size(12.5).line_height("13px").text_color(C.cream)
            .child((a.program?.name ?? a.app ?? "agent").toUpperCase()))
          .child(div().px(4).py(0.5).rounded(2.5).bg(blocked ? "#3d121d" : "#123322")
            .border_1().border_color(blocked ? C.ledRed + "88" : C.ledGreen + "66")
            .text_size(9).font_semibold().text_color(blocked ? C.ledAmber : C.ledGreen)
            .child(blocked ? "NEEDS YOU" : "DONE")))
        .child(div().truncate().text_size(10).text_color(C.muted).child(`${a.space_name} / ${a.tab_name}`))
        .child(h_flex().gap(4)
          .child(this.button(`al-j-${a.address}`, "Jump", () => {
            showWorkspaceScreen();
            run("agent.focus", { terminal: a.address });
            run("pane.focus", { terminal: a.address });
          }, true))
          .child(this.button(`al-p-${a.address}`, "Peek", () => { showWorkspaceScreen(); run("terminal.peek", { terminal: a.address }); }))
          .child(this.button(`al-n-${a.address}`, a.pinned ? "Unpin" : "Pin",
            () => run("terminal.pin", { terminal: a.address, pinned: !a.pinned })))));
  }

  // Frameless compact indicator inside Herdr's floating frame when minimized
  tuckedPill(list, wild) {
    const blockedCount = list.filter(a => a.status === "blocked").length;
    const doneCount = list.filter(a => a.status === "done").length;
    return h_flex().id("hud-expand").h(22).px(6).gap(7).items_center().rounded(4)
      .cursor_pointer()
      .tooltip("Expand Kanto Field HUD")
      .hover(s => s.bg(C.panel))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); this.tucked = false; cx.notify(); })
      .when(wild.length > 0, el => el.child(h_flex().gap(4).items_center()
        .child(image(`${ART}/pokeball.svg`).size(13).flex_none())
        .child(div().font_family(PIXEL).text_size(11.5).text_color(C.gold).child(`${wild.length}`))))
      .when(blockedCount > 0, el => el.child(h_flex().gap(4).items_center()
        .child(div().size(6).rounded(3).bg(C.ledRed).loop("opacity", { from: 0.35, to: 1, period: 800 }))
        .child(div().font_family(PIXEL).text_size(11.5).text_color(C.ledAmber).child(`${blockedCount}`))))
      .when(doneCount > 0, el => el.child(h_flex().gap(4).items_center()
        .child(div().size(6).rounded(3).bg(C.ledGreen))
        .child(div().font_family(PIXEL).text_size(11.5).text_color(C.ledGreen).child(`${doneCount}`))));
  }

  render() {
    // Hide Field HUD when an embedded Silph OS screen (Trainer, Collection, Encounter) is open
    // so it never overlaps those screens; the bottom hardware deck remains visible at all times.
    if (activeScreen() !== "work-body") return div();

    const content = this.content();
    this.toasts = toastsShown();
    const at = placement();
    const corner = at?.align === "end" && (at.edge === "bottom" || at.edge === "right");
    if (!this.toasts || !corner || (!needy().length && !wildQueue().length)) return content;
    return v_flex().items_end().child(content).child(div().w(1).h(TOAST_CLEAR + (this.toasts - 1) * TOAST_PITCH));
  }

  content() {
    const list = needy();
    const wild = wildQueue();
    // Auto-untuck whenever a brand new wild Pokemon arrives
    const wildSig = wild.map(w => `${w.id}:${w.at}`).join(",");
    if (wildSig && wildSig !== this.lastWildSig) this.tucked = false;
    this.lastWildSig = wildSig;

    // 100% invisible when nothing needs attention and no wild Pokemon wait — zero clutter on the terminal!
    if (!list.length && !wild.length) return div();

    if (this.tucked) return this.tuckedPill(list, wild);

    const vertical = Boolean(placement()?.vertical);
    const wrap = vertical ? v_flex : h_flex;
    const shownAgents = list.slice(0, vertical ? 4 : 2);
    const moreAgents = list.length - shownAgents.length;

    const sep = () => vertical ? div().h(1).w_full().bg(C.line) : div().w(1).h(32).bg(C.line);
    const items = [];
    if (wild.length > 0) items.push(this.wildCard(wild));
    for (const a of shownAgents) {
      if (items.length > 0) items.push(sep());
      items.push(this.agentCard(a));
    }

    const tuckBtn = div().id("hud-tuck").size(20).flex_none().flex().items_center().justify_center()
      .rounded(4).bg(C.panel).border_1().border_color(C.line).text_size(11).font_semibold().text_color(C.muted)
      .cursor_pointer().tooltip("Minimize HUD to compact pill")
      .hover(s => s.bg(C.raised).border_color(C.cyan).text_color(C.cream))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); this.tucked = true; cx.notify(); })
      .child("\u2212");

    return wrap().id("pokedex-alerts").px(4).gap(6).items_center().font_family("Geist")
      .children(items)
      .when(moreAgents > 0, el => el.child(div().id("hud-more").px(6).h(22).flex().items_center().rounded(4)
        .bg(C.panel).border_1().border_color(C.line).font_family(PIXEL).text_size(10.5).text_color(C.cream)
        .cursor_pointer().tooltip("Jump to next alert")
        .hover(s => s.border_color(C.cyan))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => {
          cx.stop_propagation();
          const next = list[shownAgents.length];
          if (next) { showWorkspaceScreen(); run("agent.focus", { terminal: next.address }); run("pane.focus", { terminal: next.address }); }
        })
        .child(`+${moreAgents}`)))
      .child(tuckBtn);
  }
}
