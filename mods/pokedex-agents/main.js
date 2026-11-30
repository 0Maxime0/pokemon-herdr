// Agents in grouped or priority views; parents take their most urgent sub-agent's place.
// Drawn as a Gen 1 Kanto MK-I Pokedex: crimson chassis, Kanto Dex cartridge bar, and tactile sage-LCD agent modules.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, terminals, panes, focused, spaces, run, theme, shared, setShared, setAgentOrder, openOverlay, closeOverlay, props, layout, settings, exec, hc, checking } from "herdr";
import { game, projectKey, projectLabel, savedKey, defaultPartner, PROJECTS } from "./game.js";
import { send, mirror } from "./server.js";

const BUILD = Math.random(); // module code runs once per source version

// Kanto MK-I Gen 1 Pokedex palette
const HOUSING = "#9c142b";
const HOUSING_DARK = "#7a0e22";
const EDGE = "#4d0815";
const HOUSING_HI = "#e8475f";
const LCD = "#d6ecb6";
const LCD_HI = "#e9f7d4";
const LCD_STRIP = "#c0da9b";
const SCREEN = "#173026";
const SCREEN_DEEP = "#0e1a15";
const SCREEN_PANEL = "#172b22";
const SCREEN_RAISED = "#223f32";
const SCREEN_LINE = "#29483b";
const CYAN = "#2cc8ff";
const CREAM = "#f8f2e4";
const CREAM_SOFT = "#f5c2ca";
const LED_RED = "#e02944";
const LED_AMBER = "#ffc845";
const LED_GREEN = "#4ce68a";
const GOLD = "#f0c75e";
const ART = "mods/pokedex-console/art";

const INK = { soft: SCREEN + "b8", dim: SCREEN + "85", line: SCREEN + "55", wash: SCREEN + "14" };
const LABEL = { soft: CREAM + "d4", line: CREAM + "40" };
const PX = "PxPlus IBM VGA 8x16";

const SCENE = 48;
const SPRITE = 48;
const CARD = 64;
const STATUS_WORD = { working: "WORKING", blocked: "NEEDS YOU", done: "DONE", idle: "IDLE" };
const TILE = 84;
const VIEWS = [
  { id: "tiles", label: "Tiles", icon: "layers" },
  { id: "cards", label: "Cards with sub-agents", icon: "layers" },
];
const viewOf = () => (shared("agents.view") === "cards" ? "cards" : "tiles");

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 308) : 76 });
}

const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();

function leadPanes(all) {
  const leads = new Map();
  for (const p of all) {
    if (!p.terminal) continue;
    const current = leads.get(p.tab);
    if (!current || (!current.program?.agent && (p.program?.agent || (!current.focused && p.focused)))) leads.set(p.tab, p);
  }
  return leads;
}

function title(tab, l) {
  const prog = l?.program?.name;
  const live = clean(l?.title);
  const path = /^[~/]|^[A-Za-z]:\\/.test((l?.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== l?.program?.key;
  return (tab.name === prog || !tab.named) && telling ? live : tab.name;
}
const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
const kidStatus = (k, listed) => {
  const s = listed.get(k.address) ?? k.status;
  return s === "error" ? "blocked" : s === "done" ? "idle" : s;
};
const SORTS = [
  { id: "priority", label: "Priority", icon: "clock" },
  { id: "grouped", label: "Grouped by space", icon: "layers" },
];
const sortOf = () => SORTS.find((s) => s.id === shared("agents.sort")) ?? SORTS[0];
const SECTION = { 4: "Needs you", 3: "Done", 2: "Working", 1: "Idle" };
const SECTION_STATUS = { 4: "blocked", 3: "done", 2: "working" };
const SECTION_DOT = { blocked: LED_RED, done: LED_GREEN, working: CYAN, idle: CREAM_SOFT };
const IDLE = "sec-1";
const IDLE_FEW = 6;

function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

const LEGACY_POKEMON = [1, 4, 7, 10, 16, 25, 35, 39, 52, 54, 60, 63, 74, 77, 79, 92, 104, 113, 133, 147, 152, 155, 158, 175, 179, 194, 200, 216, 220, 231, 252, 255, 258, 280, 300, 311, 312, 393, 390, 387];
const POKEMON = Array.from({ length: 151 }, (_, i) => i + 1);
function projectPet(name) {
  const selected = shared("pokedex.partners")?.[savedKey(name)];
  if (Number.isInteger(selected) && selected >= 1 && selected <= 151) return selected - 1;
  let hash = 2166136261;
  for (const c of name || "?") hash = Math.imul(hash ^ c.codePointAt(0), 16777619);
  const legacy = LEGACY_POKEMON[((hash >>> 0) + (shared("retro-pokemon.steps")?.[name] ?? 0)) % LEGACY_POKEMON.length];
  return defaultPartner(legacy <= 151 ? legacy : (hash >>> 0) % 151 + 1) - 1;
}

function projectIcon(name, size) {
  const id = POKEMON[projectPet(name)];
  const sprite = image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(id) ? "shiny/" : ""}${id}.png`).w(size).h(size).flex_none();
  if (!game().shiny.includes(id)) return sprite;
  return div().relative().w(size).h(size).flex_none().child(sprite)
    .child(div().absolute().top(0).right(0).text_size(Math.max(9, Math.round(size / 4))).font_bold().text_color(GOLD)
      .child("\u2726").loop("opacity", { from: 0.3, to: 1, period: 1400 }));
}
const dexNumber = (name) => String(POKEMON[projectPet(name)]).padStart(3, "0");

function programIcon(p, size, color) {
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

function programName(a) {
  const p = a.program;
  const unknown = !p?.name || p.key === "program" || p.key === "agent";
  return unknown && a.app ? a.app : p?.name ?? a.app ?? "";
}

function petScene(a) {
  const pet = div().relative().child(projectIcon(a.space_name, SPRITE));
  if (a.status === "working") pet.loop("top", { from: 0, to: -3, period: 1000 });
  if (a.status === "blocked") pet.loop("opacity", { from: 0.55, to: 1, period: 800 });
  const mark = { idle: "z", blocked: "!", done: "\u2726" }[a.status];
  return div().id(`pet-${a.address}`).relative().size(SCENE).flex_none()
    .flex().items_center().justify_center().overflow_hidden()
    .bg(INK.wash).border(1.5).border_color(INK.line).rounded(4).cursor_pointer()
    .tooltip(`No. ${dexNumber(a.space_name)} \u00b7 Click to choose this project's mascot from your catches; right-click to open the collection`)
    .on_click((_e, cx) => {
      cx.stop_propagation();
      openOverlay({ mod: "pokedex-collection", kind: "dialog", width: 1040, height: 680, props: { project: projectKey(a.space_name), label: a.space_name, partner: POKEMON[projectPet(a.space_name)] } });
    })
    .on_mouse_down("right", (_e, cx) => {
      cx.stop_propagation();
      openOverlay({ mod: "pokedex-collection", kind: "dialog", width: 1040, height: 680, props: { pokemon: POKEMON[projectPet(a.space_name)] } });
    })
    .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(38).opacity(0.65))
    .child(pet)
    .when(Boolean(mark), el => el.child(div().absolute().top(1).right(3).text_size(11).font_bold()
      .text_color(a.status === "blocked" ? LED_RED : SCREEN).child(mark)));
}

export default class Agents extends View {
  init(_props, cx) {
    if (props()?.sortMenu) return;
    this.keepMirror(cx);
    this.folded = new Set();
    this.idleFlip = false;
    this.idleMany = null;
    this.changed = JSON.parse(localStorage.getItem("changed") ?? "{}");
    this.pendingPins = JSON.parse(localStorage.getItem("pins") ?? "[]");
    this.held = JSON.parse(localStorage.getItem("held") ?? "{}");
    if (!this.pendingPins.length) localStorage.removeItem("pins");
    this.migratingPins = new Set();
    cx.timer.every(30000, (cx) => { this.keepMirror(cx); cx.notify(); });
  }

  keepMirror(cx) {
    if (globalThis.pokedexMirror === BUILD) return;
    globalThis.pokedexMirror = BUILD;
    cx.spawn(async (cx) => {
      try { await mirror(cx); } finally { if (globalThis.pokedexMirror === BUILD) globalThis.pokedexMirror = null; }
    });
  }

  resolveProjects(cx) {
    this.resolving ??= new Set();
    this.resolvedFrom ??= {};
    const known = shared(PROJECTS) ?? {};
    const allPanes = panes();
    for (const sp of spaces()) {
      if (!sp.name || this.resolving.has(sp.name)) continue;
      const tabs = new Set(sp.tabs.map((tab) => tab.id));
      const cwd = allPanes.find((p) => p.terminal && p.cwd && tabs.has(p.tab))?.cwd;
      if (!cwd || this.resolvedFrom[sp.name] === cwd) continue;
      this.resolving.add(sp.name);
      cx.spawn(async () => {
        let key;
        try {
          const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on: sp.machine ?? undefined, timeout: 5000 });
          const top = r.stdout.trim();
          const root = r.code === 0 && top ? top : cwd;
          key = sp.machine ? `${sp.machine}:${root}` : root;
        } catch (error) {
          console.log(`pokedex-agents: project key for ${sp.name} not resolved: ${error}`);
          this.resolving.delete(sp.name);
          return;
        }
        if (known[sp.name] !== key) await send("resolveProject", sp.name, key);
        this.resolvedFrom[sp.name] = cwd;
        this.resolving.delete(sp.name);
      });
    }
  }

  savePartners(list) {
    const partners = shared("pokedex.partners") ?? {};
    const missing = {};
    for (const a of list) {
      if (!a.space_name) continue;
      const key = projectKey(a.space_name);
      if (partners[savedKey(a.space_name)] === undefined && missing[key] === undefined) missing[key] = POKEMON[projectPet(a.space_name)];
    }
    if (!Object.keys(missing).length) return;
    this.askedPartners ??= new Set();
    const fresh = Object.fromEntries(Object.entries(missing).filter(([k]) => !this.askedPartners.has(k)));
    for (const k of Object.keys(fresh)) this.askedPartners.add(k);
    if (Object.keys(fresh).length) send("savePartners", fresh);
  }

  trackSubAgents(list, all) {
    this.subPrev ??= {};
    const listed = new Set(list.map((a) => a.address));
    for (const a of list) {
      for (const { t: k } of this.tree(all, a.address)) {
        if (listed.has(k.address)) continue;
        const prev = this.subPrev[k.address];
        this.subPrev[k.address] = k.status;
        if (prev === "working" && (k.status === "idle" || k.status === "done")) {
          send("subTaskFinished", projectKey(a.space_name), POKEMON[projectPet(a.space_name)]);
        }
      }
    }
  }

  mark(cx, address, seen) {
    cx.spawn(async () => {
      try {
        const r = await hc(["get", address, "--json"]);
        if (r.code !== 0) return;
        const t = JSON.parse(r.stdout);
        if (t.status?.state !== "done" || !Number.isInteger(t.turn)) return;
        const at = Number(t.labels?.["herdr.seen"]);
        if (seen ? at >= t.turn : at < t.turn) return;
        await hc(["label", address, `herdr.seen=${seen ? t.turn : t.turn - 1}`]);
      } catch {}
    });
  }

  go(a, cx) {
    if (a.focused && a.status === "done") {
      this.mark(cx, a.address, true);
      delete this.held[a.address];
      localStorage.setItem("held", JSON.stringify(this.held));
    }
    run("pane.focus", { pane: a.pane });
  }

  gitIn(a) {
    const cwd = panes().find((p) => p.pane === a.pane)?.cwd;
    return cwd ? { cwd, on: spaces().find((sp) => sp.id === a.space)?.machine ?? undefined } : null;
  }

  async head(where) {
    try {
      const r = await exec("git", ["rev-parse", "HEAD"], { ...where, timeout: 3000 });
      return r.code === 0 ? r.stdout.trim() || null : null;
    } catch {
      return null;
    }
  }

  async branch(where) {
    try {
      const r = await exec("git", ["rev-parse", "--abbrev-ref", "HEAD"], { ...where, timeout: 3000 });
      const name = r.code === 0 ? r.stdout.trim() : "";
      return name && name !== "HEAD" ? name : null;
    } catch {
      return null;
    }
  }

  turnStarted(a, resumed) {
    if (checking()) return;
    this.heads ??= {};
    if (resumed && this.heads[a.address]) return;
    const where = this.gitIn(a);
    if (where) this.heads[a.address] = { where, head: this.head(where), branch: this.branch(where) };
    else delete this.heads[a.address];
  }

  turnFinished(a, project, sent, cx) {
    const start = this.heads?.[a.address];
    if (!start) return;
    delete this.heads[a.address];
    cx.spawn(async () => {
      const [before] = await Promise.all([start.head, sent]);
      if (!before) return;
      const after = await this.head(start.where);
      if (!after || after === before) return;
      try {
        const r = await exec("git", ["merge-base", "--is-ancestor", before, after], { ...start.where, timeout: 3000 });
        if (r.code !== 0) return;
      } catch {
        return;
      }
      send("result", project, "commit");
    });
  }

  track(list, now, cx) {
    let dirty = false;
    for (const a of list) {
      const s = a.status === "done" ? "idle" : a.status;
      const prev = this.changed[a.address];
      if (prev?.s === s) continue;
      if (s === "working") this.turnStarted(a, prev?.s === "blocked");
      if (prev?.s === "working" && a.status === "idle") this.mark(cx, a.address, false);
      if (prev?.s === "working" && s === "idle") {
        const project = projectKey(a.space_name);
        const partner = POKEMON[projectPet(a.space_name)], ms = now - prev.at, app = programName(a) || null;
        const sent = Promise.resolve(this.heads?.[a.address]?.branch ?? null).then(branch => send("taskFinished", project, partner, ms, app, branch));
        this.turnFinished(a, project, sent, cx);
      }
      if (prev?.s === "blocked" && a.space_name) send("unblocked", projectKey(a.space_name), now - prev.at);
      this.changed[a.address] = { s, at: now };
      dirty = true;
    }
    if (!dirty) return;
    const listed = new Set(list.map((a) => a.address));
    for (const [k, c] of Object.entries(this.changed)) if (!listed.has(k) && now - c.at > 30 * 86400000) delete this.changed[k];
    localStorage.setItem("changed", JSON.stringify(this.changed));
  }

  migratePins(all) {
    const listed = new Map(all.filter((t) => t.state === "live").map((t) => [t.address, t]));
    const pending = this.pendingPins.filter((address) => {
      const terminal = listed.get(address);
      if (!terminal) return true;
      if (terminal.labels?.["herdr.pinned"]) return false;
      if (!this.migratingPins.has(address)) {
        this.migratingPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length === this.pendingPins.length) return;
    this.pendingPins = pending;
    if (pending.length) localStorage.setItem("pins", JSON.stringify(pending));
    else localStorage.removeItem("pins");
  }

  since(a) {
    return this.changed[a.address]?.at ?? 0;
  }

  holdDone(list, cx) {
    if (!list.length) return list;
    this.rawPrev ??= {};
    const shown = focused()?.agent;
    const held = {};
    for (const a of list) {
      const prev = this.rawPrev[a.address];
      this.rawPrev[a.address] = a.status;
      let h = this.held[a.address];
      if (a.status === "working" || a.status === "blocked") h = undefined;
      else if (!h && (a.status === "done" || (prev === "working" && a.status === "idle"))) h = { away: shown !== a.address };
      if (h && shown !== a.address) h = { away: true };
      if (h?.away && shown === a.address) {
        h = undefined;
        if (a.status === "done") this.mark(cx, a.address, true);
      }
      if (h) held[a.address] = h;
    }
    if (JSON.stringify(held) !== JSON.stringify(this.held)) {
      this.held = held;
      localStorage.setItem("held", JSON.stringify(held));
    }
    return list.map((a) => (held[a.address] && a.status === "idle" ? { ...a, status: "done" } : a));
  }

  rank(a) {
    return RANK[a.status] ?? 0;
  }

  sortMenu() {
    const on = sortOf().id;
    return v_flex()
      .size_full()
      .p(6)
      .gap(2)
      .bg(SCREEN_DEEP)
      .border_2()
      .border_color(HOUSING)
      .rounded(8)
      .text_size(12.5)
      .font_family("Geist")
      .child(div().px(8).pt(4).pb(4).font_family(PX).text_size(12).text_color(CYAN).child("SORT AGENTS"))
      .children(SORTS.map((s) => h_flex()
        .id(`sort-${s.id}`)
        .h(30)
        .px(8)
        .gap(8)
        .rounded(5)
        .items_center()
        .bg(s.id === on ? SCREEN_PANEL : SCREEN_DEEP)
        .text_color(s.id === on ? CREAM : "#a8bfb0")
        .cursor_pointer()
        .hover((el) => el.bg(SCREEN_RAISED).text_color(CREAM))
        .on_click(() => {
          setShared("agents.sort", s.id);
          closeOverlay(props().overlay);
        })
        .child(svg(`mods/workspace-chrome/${s.icon}.svg`).size(13).flex_none().text_color(s.id === on ? CYAN : "#819788"))
        .child(div().flex_1().child(s.label))
        .when(s.id === on, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(13).flex_none().text_color(CYAN)))))
      .child(div().h(1).mx(6).my(3).bg(SCREEN_LINE))
      .child(div().px(8).pt(3).pb(4).font_family(PX).text_size(12).text_color(CYAN).child("DISPLAY MODE"))
      .children(VIEWS.map((v) => h_flex()
        .id(`view-${v.id}`)
        .h(30)
        .px(8)
        .gap(8)
        .rounded(5)
        .items_center()
        .bg(v.id === viewOf() ? SCREEN_PANEL : SCREEN_DEEP)
        .text_color(v.id === viewOf() ? CREAM : "#a8bfb0")
        .cursor_pointer()
        .hover((el) => el.bg(SCREEN_RAISED).text_color(CREAM))
        .on_click(() => {
          setShared("agents.view", v.id);
          closeOverlay(props().overlay);
        })
        .child(div().flex_1().child(v.label))
        .when(v.id === viewOf(), (el) => el.child(svg("mods/workspace-chrome/check.svg").size(13).flex_none().text_color(CYAN)))));
  }

  peek(addr) {
    run("terminal.peek", { terminal: addr });
  }

  // Sleek obsidian-emerald Kanto Dex cartridge bar with Pokeball icon & live progress meter
  collectionButton(compact) {
    const count = (shared("pokedex.caught") ?? []).length;
    const pct = Math.max(count > 0 ? 4 : 0, Math.round((count / 151) * 100));
    if (compact) {
      return h_flex().id("pokedex-collection-open").flex_none().h(24).px(5).gap(3).items_center().justify_center()
        .rounded(4).bg(SCREEN_DEEP).border_1().border_color(EDGE).cursor_pointer()
        .tooltip(`Caught ${count} / 151 \u00b7 Open Kanto Pokedex`)
        .hover(el => el.border_color(CYAN))
        .on_click(() => openOverlay({ mod: "pokedex-collection", kind: "dialog", width: 1040, height: 680 }))
        .child(image(`${ART}/pokeball.svg`).size(12).flex_none())
        .child(div().font_family(PX).text_size(12).text_color(CREAM).child(String(count)));
    }
    return h_flex().id("pokedex-collection-open").flex_none()
      .h(34).px(10).gap(8).items_center()
      .rounded(6).bg(SCREEN_DEEP).border_1().border_color(EDGE)
      .border_b(2).shadow_sm().cursor_pointer()
      .tooltip(`Caught ${count} / 151 \u00b7 Open Kanto Pokedex`)
      .hover(el => el.bg(SCREEN_PANEL).border_color(CYAN))
      .on_click(() => openOverlay({ mod: "pokedex-collection", kind: "dialog", width: 1040, height: 680 }))
      .child(image(`${ART}/pokeball.svg`).size(18).flex_none())
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(h_flex().items_center().justify_between()
          .child(div().font_family(PX).text_size(14).line_height("14px").text_color(CREAM).child("KANTO DEX"))
          .child(div().font_family(PX).text_size(12).line_height("12px").text_color(LCD).child(`${count} / 151`)))
        .child(div().h(3.5).w_full().rounded(2).bg("#1e342a").overflow_hidden()
          .child(div().h_full().rounded(2).bg(count === 151 ? GOLD : CYAN).w(`${pct}%`))))
      .child(svg("mods/workspace-chrome/chevron-right.svg").size(12).flex_none().text_color(CYAN));
  }

  tree(all, addr, lead = []) {
    const kids = all.filter((k) => k.parent === addr && k.state === "live");
    return kids.flatMap((k, i) => {
      const last = i === kids.length - 1;
      return [
        { t: k, lines: [...lead, last ? "\u2514" : "\u251c"] },
        ...this.tree(all, k.address, [...lead, last ? "" : "\u2502"]),
      ];
    });
  }

  subRow(s, shown, compact, project) {
    const k = s.t;
    const st = kidStatus(k, this.listed);
    const on = k.address === shown;
    return h_flex()
      .pl(10)
      .h(26)
      .flex_none()
      .gap(0)
      .items_center()
      .children(s.lines.map(l => div().self_start().mt(-5).w(9).h(18).mr(4).flex_none()
        .when(Boolean(l), el => el.border_l(1.5).border_color(LABEL.line))
        .when(l === "\u2514" || l === "\u251c", el => el.border_b(1.5).rounded_bl(6))))
      .child(h_flex()
        .id(`sub-${k.address}`)
        .flex_1()
        .min_w(0)
        .h(24)
        .pl(6)
        .pr(7)
        .gap(6)
        .items_center()
        .bg(LCD)
        .border(1.5)
        .border_color(on ? CYAN : SCREEN)
        .rounded(4)
        .text_size(11.5)
        .cursor_pointer()
        .hover((el) => el.bg(LCD_HI).border_color(on ? CYAN : SCREEN))
        .on_click(() => (this.listed.has(k.address) ? run("pane.focus", { terminal: k.address }) : this.peek(k.address)))
        .child(projectIcon(project, 14))
        .child(div().flex_1().min_w(0).truncate().text_color(on ? SCREEN : INK.soft).when(on, el => el.font_semibold()).child(k.name || k.template || k.program?.name || k.address))
        .child(this.status({ status: st }, compact)));
  }

  status(a, compact = false) {
    if (a.status === "working") {
      return h_flex().size(16).flex_none().items_center().justify_center().rounded(8).bg(SCREEN)
        .child(svg("mods/workspace-chrome/spinner.svg").size(10).flex_none().text_color(CYAN).spin(900));
    }
    if (a.status === "blocked" && compact) {
      return div().size(16).flex_none().rounded(4).bg(LED_RED).border_1().border_color(EDGE)
        .text_size(10.5).font_bold().text_color(CREAM).flex().items_center().justify_center()
        .loop("opacity", { from: 0.55, to: 1, period: 750 }).child("!");
    }
    if (a.status === "blocked") {
      return div().flex_none().px(5).h(16).rounded(3).bg(LED_RED)
        .text_size(10).font_bold().text_color(CREAM).flex().items_center().child("NEEDS YOU");
    }
    if (a.status === "done") {
      return h_flex().size(16).flex_none().items_center().justify_center().rounded(8).bg(SCREEN)
        .child(div().text_size(10).font_bold().text_color(LED_GREEN).child("\u2726"));
    }
    return div().size(7).mx(3).flex_none().rounded(4).border(1.5).border_color(INK.dim);
  }

  housingMark(status, on = false) {
    if (status === "working") return svg("mods/workspace-chrome/spinner.svg").size(10).flex_none().text_color(on ? SCREEN : CYAN).spin(900);
    const glyph = { blocked: "!", done: "*", idle: "\u00b7" }[status] ?? "";
    const ink = on ? SCREEN : status === "blocked" ? LED_AMBER : status === "done" ? LED_GREEN : LABEL.soft;
    return div().flex_none().font_family(PX).text_size(15).line_height("15px").text_color(ink).child(glyph);
  }

  render(cx) {
    const t = theme();
    if (props()?.sortMenu) return this.sortMenu(t);
    const collapsed = narrow();
    const sort = sortOf();
    let list = agents();
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    const all = terminals();
    this.migratePins(all);
    const shown = focused()?.agent;
    const now = Date.now();
    this.track(list, now, cx);
    this.resolveProjects(cx);
    this.savePartners(list);
    this.trackSubAgents(list, terminals());
    list = this.holdDone(list, cx);
    const nested = new Set(collapsed ? [] : list.flatMap((a) => this.tree(all, a.address).map((s) => s.t.address)));
    list = list.filter((a) => a.pinned || !nested.has(a.address));
    const tabCounts = new Map();
    for (const a of list) tabCounts.set(a.tab, (tabCounts.get(a.tab) ?? 0) + 1);
    const byPriority = sort.id === "priority";
    const urgency = new Map(list.map((a) => [a.address, Math.max(this.rank(a), ...this.tree(all, a.address).map((s) => RANK[kidStatus(s.t, this.listed)] ?? 0))]));
    const rankOf = (a) => urgency.get(a.address);
    if (byPriority) list = [...list].sort((x, y) => rankOf(y) - rankOf(x) || this.since(y) - this.since(x) || y.seq - x.seq);
    const pinned = list.filter((a) => a.pinned);
    const rest = list.filter((a) => !a.pinned);
    list = [...pinned, ...rest];
    setAgentOrder(list.map((a) => a.address));

    const withKids = (a, i) => {
      const subs = collapsed ? [] : this.tree(all, a.address);
      const r = row(a, i, subs);
      if (this.folded.has(a.address)) return [r];
      return [r, ...subs.map((s) => this.subRow(s, shown, byPriority, a.space_name))];
    };

    const fold = (a, subs) => {
      const sts = subs.map((s) => kidStatus(s.t, this.listed));
      const top = sts.reduce((m, s) => ((RANK[s] ?? 0) > (RANK[m] ?? 0) ? s : m), null);
      const open = !this.folded.has(a.address);
      return div()
        .id(`fold-${a.address}`)
        .h(16)
        .px(3)
        .gap(3)
        .flex()
        .items_center()
        .rounded(3)
        .text_size(10.5)
        .text_color(open ? INK.dim : top === "blocked" ? LED_RED : SCREEN)
        .cursor_pointer()
        .hover((s) => s.bg(INK.wash).text_color(SCREEN))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          open ? this.folded.add(a.address) : this.folded.delete(a.address);
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(11).flex_none())
        .when(!open, (el) => el.child(String(subs.length)));
    };

    const leads = leadPanes(panes());
    const tabs = new Map(spaces().flatMap(s => s.tabs).map(tab => [tab.id, tab]));
    const labels = new Map(list.map(a => {
      const tab = tabs.get(a.tab);
      const many = tabCounts.get(a.tab) > 1;
      return [a.address, tab ? title(many ? { ...tab, named: false } : tab, many ? a : leads.get(a.tab)) : (a.title || a.program?.name || "")];
    }));
    const label = (a) => labels.get(a.address);
    const detail = new Map(list.map(a => [a.address, /^\d+$/.test(label(a)) ? null : label(a)]));
    const seen = {};
    for (const a of list) { const k = `${a.space_name}\u0000${detail.get(a.address) ?? ""}`; seen[k] = (seen[k] ?? 0) + 1; }
    for (const a of list) {
      if (detail.get(a.address) == null && seen[`${a.space_name}\u0000`] > 1) detail.set(a.address, label(a));
    }

    const row = (a, i, subs = []) => {
      const more = detail.get(a.address);
      const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
      const on = a.focused;
      if (collapsed) {
        return h_flex().flex_none().justify_center().child(h_flex()
          .id(`ag-${a.address}`)
          .w(34)
          .h(26)
          .rounded(6)
          .border_1()
          .border_color(on ? CYAN : EDGE)
          .gap(3)
          .items_center()
          .justify_center()
          .cursor_pointer()
          .when(on, (el) => el.bg(LCD))
          .when(!on, (el) => el.bg(HOUSING_DARK).hover((s) => s.bg(EDGE)))
          .on_click((_e, cx) => this.go(a, cx))
          .child(div().font_family(PX).text_size(15).line_height("15px").text_color(on ? SCREEN : CREAM).child(String(i + 1)))
          .child(this.housingMark(a.status, on)));
      }
      const when = this.since(a);
      const isPinned = a.pinned;
      const pin = div()
        .id(`pin-${a.address}`)
        .flex_none()
        .p(2)
        .rounded(3)
        .text_color(on ? LCD + "b3" : INK.dim)
        .cursor_pointer()
        .hover((s) => s.bg(on ? LCD + "26" : INK.wash).text_color(on ? LCD : SCREEN))
        .tooltip(isPinned ? "Unpin" : "Pin to the top")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("terminal.pin", { terminal: a.address, pinned: !isPinned });
          this.hovered = null;
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/${isPinned ? "pin-off" : "pin"}.svg`).size(12));
      const full = byPriority || isPinned;
      const name = full ? a.space_name || label(a) : more ?? (/^\d+$/.test(label(a)) ? a.program?.name || label(a) : label(a));
      const task = full ? more : null;
      const program = programName(a);
      return h_flex()
        .id(`ag-${a.address}`)
        .p(6)
        .min_h(CARD)
        .flex_none()
        .gap(8)
        .items_center()
        .bg(LCD)
        .border(1.5)
        .border_color(on ? CYAN : a.status === "blocked" ? LED_RED : EDGE)
        .border_b(2.5)
        .rounded(6)
        .shadow_sm()
        .cursor_pointer()
        .hover((s) => s.bg(LCD_HI).border_color(on ? CYAN : SCREEN))
        .on_hover((over, cx) => {
          if (over) this.hovered = a.address;
          else if (this.hovered === a.address) this.hovered = null;
          cx.notify();
        })
        .on_click((_e, cx) => this.go(a, cx))
        .child(petScene(a))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(h_flex().h(18).px(4).gap(4).items_center().rounded(3).when(on, el => el.bg(SCREEN))
            .child(div().flex_1().min_w(0).truncate().font_family(PX).text_size(15).line_height("15px").text_color(on ? LCD : SCREEN).child(name))
            .when(this.hovered === a.address, el => el.child(pin)))
          .when(Boolean(task), el => el.child(div().px(4).truncate().text_size(11.5).text_color(INK.soft).child(task)))
          .child(h_flex().px(4).gap(5).items_center().text_size(10.5)
            .child(this.status(a, true))
            .child(div().flex_none().font_bold().text_color(a.status === "blocked" ? LED_RED : a.status === "idle" ? INK.soft : SCREEN).child(STATUS_WORD[a.status] ?? ""))
            .when(Boolean(program), el => el.child(h_flex().min_w(0).gap(3).items_center().text_color(INK.soft)
              .when(Boolean(a.program?.icon), el => el.child(programIcon(a.program, 11, INK.soft)))
              .child(div().truncate().child(program))))
            .when(Boolean(machine), el => el.child(div().flex_none().text_color(INK.dim).child(machine)))
            .child(div().flex_1())
            .when(Boolean(when), el => el.child(div().flex_none().text_color(INK.dim).child(duration(now - when))))
            .when(subs.length > 0, el => el.child(fold(a, subs)))));
    };

    const tipOf = (a) => {
      const subs = this.tree(all, a.address);
      const when = this.since(a);
      const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
      return [a.space_name || label(a), machine ? `on ${machine}` : "on this computer", detail.get(a.address), STATUS_WORD[a.status], programName(a), when ? duration(now - when) : null,
        subs.length ? `${subs.length} sub-agent${subs.length > 1 ? "s" : ""}` : null].filter(Boolean).join(" \u00b7 ");
    };

    const MINI = 38;
    const mini = (a) => div()
      .id(`ag-${a.address}`)
      .size(MINI)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .overflow_hidden()
      .bg(LCD)
      .border(1.5)
      .border_color(a.focused ? CYAN : EDGE)
      .border_b(2)
      .rounded(5)
      .shadow_xs()
      .cursor_pointer()
      .tooltip(tipOf(a))
      .hover((s) => s.bg(LCD_HI).border_color(a.focused ? CYAN : SCREEN))
      .on_click((_e, cx) => this.go(a, cx))
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        openOverlay({ mod: "pokedex-collection", kind: "dialog", width: 1040, height: 680, props: { project: projectKey(a.space_name), label: a.space_name, partner: POKEMON[projectPet(a.space_name)] } });
      })
      .child(projectIcon(a.space_name, 44));
    const miniGrid = (members) => {
      const per = Math.max(1, Math.floor((inner + 6) / (MINI + 6)));
      const out = [];
      for (let i = 0; i < members.length; i += per) out.push(h_flex().flex_none().gap(6).children(members.slice(i, i + per).map(mini)));
      return out;
    };

    // Tactile Gen 1 LCD Monitor Tile
    const tile = (a) => {
      const on = a.focused;
      const subs = this.tree(all, a.address);
      const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
      const tip = tipOf(a);
      const pin = div().id(`pin-${a.address}`).flex_none().rounded(2).text_color(INK.dim).cursor_pointer()
        .hover((s) => s.text_color(SCREEN))
        .tooltip(a.pinned ? "Unpin" : "Pin to the top")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("terminal.pin", { terminal: a.address, pinned: !a.pinned });
          this.hovered = null;
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/${a.pinned ? "pin-off" : "pin"}.svg`).size(11));

      return v_flex()
        .id(`ag-${a.address}`)
        .w(tileWidth)
        .flex_none()
        .relative()
        .overflow_hidden()
        .bg(LCD)
        .border(1.5)
        .border_color(on ? CYAN : a.status === "blocked" ? LED_RED : EDGE)
        .border_b(2.5)
        .rounded(6)
        .shadow_sm()
        .cursor_pointer()
        .tooltip(tip)
        .hover((s) => s.bg(LCD_HI).border_color(on ? CYAN : a.status === "blocked" ? LED_RED : CREAM))
        .on_hover((over, cx) => {
          if (over) this.hovered = a.address;
          else if (this.hovered === a.address) this.hovered = null;
          cx.notify();
        })
        .on_click((_e, cx) => this.go(a, cx))
        .on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation();
          openOverlay({ mod: "pokedex-collection", kind: "dialog", width: 1040, height: 680, props: { project: projectKey(a.space_name), label: a.space_name, partner: POKEMON[projectPet(a.space_name)] } });
        })
        // Top optical accent edge (cyan laser bar when focused, crimson when blocked, soft specular highlight otherwise)
        .child(div().h(2.5).w_full().flex_none().bg(on ? CYAN : a.status === "blocked" ? LED_RED : LCD_HI))
        // Recessed sprite display bay with subtle Pokeball watermark
        .child(div().relative().w_full().h(58).flex_none().overflow_hidden().flex().items_center().justify_center()
          .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(44).opacity(0.95))
          .child(div().relative().flex_none().child(projectIcon(a.space_name, 74))
            .when(a.status === "working", (el) => el.loop("top", { from: 0, to: -3, period: 1000 }))
            .when(a.status === "blocked", (el) => el.loop("opacity", { from: 0.55, to: 1, period: 800 }))))
        // Nameplate strip along bottom edge
        .child(h_flex().w_full().h(17).px(4).justify_center().items_center()
          .bg(on ? SCREEN : LCD_STRIP).border_t(1).border_color(on ? SCREEN : SCREEN + "2a")
          .child(div().min_w(0).truncate().font_family(PX).text_size(12).line_height("12px")
            .text_color(on ? LCD : SCREEN).child(a.space_name || label(a))))
        // Floating top badges (remote machine chip, pin, sub-agent count, status jewel)
        .child(h_flex().absolute().top(5).left(4).right(4).h(16).items_center().justify_between()
          .child(h_flex().flex_1().gap(3).items_center()
            .when(Boolean(machine), (el) => el.child(h_flex().flex_none().h(13).px(3).gap(2).items_center().rounded(3)
              .bg(SCREEN).text_color(LCD)
              .child(svg("mods/pokedex-spaces/art/server.svg").size(9).flex_none())
              .child(div().max_w(42).truncate().text_size(8.5).font_bold().child(machine))))
            .when(this.hovered === a.address || a.pinned, (el) => el.child(pin))
            .when(subs.length > 0, (el) => el.child(div().px(3).rounded(3).bg(SCREEN + "22").text_size(9).font_bold().text_color(SCREEN).child(`+${subs.length}`))))
          .child(this.status(a, true)));
    };

    const inner = (this.width ?? 308) / (Number(settings().zoom) || 1) - 24;
    const cols = Math.max(1, Math.floor((inner + 6) / (TILE + 6)));
    const tileWidth = Math.floor((inner - 6 * (cols - 1)) / cols);
    const grid = (members) => {
      const out = [];
      for (let i = 0; i < members.length; i += cols) {
        out.push(h_flex().flex_none().gap(6).children(members.slice(i, i + cols).map(tile)));
      }
      return out;
    };

    const groups = pinned.length ? [{ id: "pinned", label: "Pinned", status: null, members: pinned }] : [];
    for (const a of rest) {
      const r = rankOf(a) || RANK.idle;
      const id = byPriority ? `sec-${r}` : `sp-${a.space}`;
      if (groups.at(-1)?.id === id) groups.at(-1).members.push(a);
      else groups.push({ id, label: byPriority ? SECTION[r] : a.space_name || "", status: byPriority ? SECTION_STATUS[r] : null, members: [a] });
    }

    const idleMany = (groups.find((g) => g.id === IDLE)?.members.length ?? 0) > IDLE_FEW;
    if (idleMany !== this.idleMany) this.idleFlip = false;
    this.idleMany = idleMany;
    const idleMini = idleMany !== this.idleFlip;

    const header = (g) => {
      const idle = g.id === IDLE;
      const open = idle ? !idleMini : !this.folded.has(g.id);
      const top = g.members.reduce((m, a) => ((RANK[a.status] ?? 0) > (RANK[m] ?? 0) ? a.status : m), null);
      const dotColor = SECTION_DOT[g.status ?? (idle ? "idle" : top)] ?? CREAM_SOFT;
      return h_flex()
        .id(g.id)
        .px(2)
        .pt(5)
        .h(26)
        .flex_none()
        .gap(6)
        .items_center()
        .font_family(PX)
        .text_size(13)
        .line_height("13px")
        .text_color(LABEL.soft)
        .cursor_pointer()
        .hover((s) => s.text_color(CREAM))
        .when(idle, (el) => el.tooltip(open ? "Show idle agents as small sprites" : "Show idle agents as full tiles"))
        .on_click((_e, cx) => {
          if (idle) this.idleFlip = !this.idleFlip;
          else open ? this.folded.add(g.id) : this.folded.delete(g.id);
          cx.notify();
        })
        .child(div().size(6).rounded(3).flex_none().bg(dotColor))
        .child(div().flex_none().max_w(165).truncate().child(g.label.toUpperCase()))
        .when(byPriority || !open, (el) => el.child(div().flex_none().px(5).py(1).rounded(3)
          .bg(HOUSING_DARK).border_1().border_color(EDGE).text_size(11).line_height("11px").text_color(CREAM).child(String(g.members.length))))
        .child(div().flex_1().min_w(8).h(1).bg(LABEL.line))
        .when(!open, (el) => el
          .when(!byPriority && top && top !== "idle", (el) => el.child(this.housingMark(top)))
          .child(svg("mods/workspace-chrome/chevron-right.svg").size(11).flex_none()));
    };
    const rows = collapsed
      ? list.flatMap(withKids)
      : groups.flatMap((g) => [header(g), ...(g.id === IDLE && idleMini ? miniGrid(g.members)
        : this.folded.has(g.id) ? [] : viewOf() === "tiles" ? grid(g.members) : g.members.flatMap(withKids))]);

    return v_flex()
      .id("ag-root")
      .on_size_change((size, cx) => {
        this.width = size.width;
        cx.notify();
      })
      .size_full()
      .min_h(0)
      .bg(HOUSING)
      .text_size(13)
      .child(
        h_flex()
          .h(32)
          .pl(12)
          .pr(10)
          .flex_none()
          .items_center()
          .justify_between()
          .bg(HOUSING)
          .border_b(1.5)
          .border_color(EDGE)
          .text_color(CREAM)
          .gap(6)
          .when(collapsed, (el) => el.pl(0).pr(0).justify_center())
          .when(!collapsed, (el) => el.child(h_flex().gap(7).items_center()
            .child(div().size(10).rounded(5).border_1().border_color(CREAM).bg(CYAN).flex_none())
            .child(div().font_family(PX).text_size(14).line_height("14px").child("POK\u00c9MON / AGENTS"))))
          .child(
            div()
              .id("ag-sort")
              .size(22)
              .flex_none()
              .flex()
              .items_center()
              .justify_center()
              .rounded(4)
              .bg(HOUSING_DARK)
              .border_1()
              .border_color(EDGE)
              .cursor_pointer()
              .hover((s) => s.bg(HOUSING_HI).border_color(CREAM))
              .on_click(() => openOverlay({ mod: "pokedex-agents", kind: "popup", width: 210, height: 224, props: { sortMenu: true } }))
              .tooltip(`Sort agents: ${sort.label}`)
              .child(svg(`mods/workspace-chrome/${sort.icon}.svg`).size(12)),
          )
          .when(collapsed, el => el.child(this.collectionButton(true))),
      )
      .when(!collapsed, el => el.child(div().mx(10).mt(7).child(this.collectionButton(false))))
      .when(list.length === 0 && !collapsed, (el) =>
        el.child(v_flex().mx(10).mt(8).p(10).gap(4).flex_none().bg(LCD).border(1.5).border_color(EDGE).rounded(6).shadow_sm()
          .child(div().font_family(PX).text_size(15).line_height("15px").text_color(SCREEN).child("NO SIGNAL"))
          .child(div().text_size(11.5).text_color(INK.soft).child("Agents appear here when they report status. Older versions and agents inside tmux may not."))),
      )
      .child(v_flex().id("ag-list").flex_1().min_h(0).px(collapsed ? 0 : 10).pt(2).pb(12).gap(collapsed ? 4 : 6).overflow_y_scrollbar().mode("always").children(rows))
      .when(collapsed, (el) =>
        el.child(
          h_flex()
            .h(28)
            .flex_none()
            .items_center()
            .justify_center()
            .child(
              div()
                .id("collapse")
                .px(8)
                .py(2)
                .rounded(4)
                .bg(HOUSING_DARK)
                .border_1()
                .border_color(EDGE)
                .font_family(PX)
                .text_size(14)
                .line_height("14px")
                .text_color(CREAM)
                .cursor_pointer()
                .hover((s) => s.bg(CYAN).text_color(SCREEN))
                .on_click(toggleSidebar)
                .child("\u00bb"),
            ),
        ),
      );
  }
}
