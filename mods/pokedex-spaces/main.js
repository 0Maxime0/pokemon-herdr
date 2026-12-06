// Modified from Herdr's shipped mod (Apache License 2.0, see LICENSE): Gen 1 Pokedex ivory-bezel screen restyle.
// Workspace spaces: stable colored avatars, worktrees under their checkout,
// grouped by machine when more than one is known. Click to switch, right-click for its menu, drag to reorder.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, machines, panes, run, openOverlay, exec, hc, theme, shared, setShared, watchFolder, window, layout, home, settings } from "herdr";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

function showWorkspaceScreen() {
  const root = layout();
  if (find(root?.root ?? root, "screen")?.active !== "work-body") {
    run("layout.select", { stack: "screen", child: "work-body" });
  }
}

// Where a space is now: its first terminal's live folder, else where it was made.
function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}
const rowHeight = ({ tree }) => (tree ? 25 : 27);
const RAIL_CELL = 34;
const railCell = (el) => h_flex().flex_none().justify_center().child(el);
const where = (s, ps) => JSON.stringify([s.machine ?? null, place(s, ps)]);
const base = (path) => path.replace(/[/\\]+$/, "").split(/[/\\]/).pop();
const FALLBACK = 60000;

const MARK = { ansi6: "#2cc8ff", ansi3: "#f08a4b", ansi4: "#5b8def", ansi5: "#9b7cf6", ansi2: "#4ce68a", ansi1: "#e85d8a" };

// Kanto MK-I Gen 1 Pokedex Screen palette
const PX = "PxPlus IBM VGA 8x16";
const CHASSIS = "#9c142b";
const CHASSIS_DARK = "#7a0e22";
const CHASSIS_DEEP = "#4d0815";
const CHASSIS_HI = "#e8475f";
const BEZEL = "#e6e0d0";
const BEZEL_HI = "#f6f2e7";
const BEZEL_SHADE = "#ada694";
const KEY = "#252a30";
const KEY_HOVER = "#333a43";
const KEY_EDGE = "#14171b";
const LCD = "#d6ecb6";
const SCREEN = "#0e1a15";
const SCREEN_PANEL = "#172b22";
const SCREEN_RAISED = "#213c30";
const SCREEN_LINE = "#29483b";
const INK = "#173026";
const TRIM = "#2cc8ff";
const CREAM = "#f8f2e4";
const CREAM_SOFT = "#c5d8c8";
const LED_RED = "#e02944";
const LED_AMBER = "#ffc845";
const LED_GREEN = "#4ce68a";
const ART = "mods/pokedex-spaces/art";

function normFolder(at) {
  if (!at) return "";
  const h = home();
  const normAt = at.replace(/\\/g, "/");
  const normH = h.replace(/\\/g, "/").replace(/\/+$/, "");
  if (normAt === normH) return "~";
  if (normAt.toLowerCase().startsWith((normH + "/").toLowerCase())) return "~" + normAt.slice(normH.length);
  return at;
}

// A heading inside the dark phosphor screen: icon, LABEL, subtle rule, count pill and +.
export function pixelHeading(t, { icon, label, color, right = [] }) {
  return h_flex().flex_1().min_w(0).gap(6).items_center()
    .when(Boolean(icon), el => el.child(image(icon).w(13).h(11).flex_none()))
    .child(div().flex_none().max_w(130).truncate().font_family(PX).text_size(14).line_height("14px").text_color(color).child(label.toUpperCase()))
    .child(div().flex_1().min_w(6).h(1).bg(SCREEN_LINE))
    .children(right);
}

export function glyph(status) {
  return status === "blocked" || status === "done" ? "\u25cf" : "\u00b7";
}

export function tone(t, status) {
  return t[status] ?? t.unknown;
}

export default class Spaces extends View {
  init(_props, cx) {
    this.width = 308;
    this.git = {};
    this.checked = {};
    this.unsure = new Set();
    this.pending = new Set();
    this.busy = {};
    this.ready = {};
    this.at = {};
    this.watching = new Set();
    this.shown = new Set(spaces().map((s) => s.id));
    this.born = {};
    this.pressed = null;
    this.over = null;
    this.machines = [];
    this.reconnecting = JSON.parse(localStorage.getItem("machines.reconnecting") ?? "{}");
    for (const state of Object.values(this.reconnecting)) state.busy = false;
    this.folded = new Set(JSON.parse(localStorage.getItem("machines.folded") ?? "[]"));
    this.refreshMachines(cx);
    cx.timer.every(15000, cx => this.refreshMachines(cx));
    cx.timer.every(250, (cx) => this.checkNew(cx));
  }

  checkNew(cx) {
    const now = Date.now();
    const sp = spaces();
    for (const s of sp) if (!this.shown.has(s.id)) this.born[s.id] ??= now;
    const due = this.due(now, sp, panes());
    if (due.size) this.refreshGit(due, cx);
    if (sp.some((s) => !this.shown.has(s.id)) || this.orderingDue(now)) cx.notify();
  }

  due(now, sp, ps) {
    const at = {};
    for (const s of sp) at[s.id] = where(s, ps);
    const keys = new Set(Object.values(at).filter((k) => JSON.parse(k)[1]));
    const due = new Set([...keys].filter((k) => !(k in this.git)));
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k && keys.has(k)) due.add(k);
    this.at = at;
    const spaceOf = {};
    for (const s of sp) for (const t of s.tabs ?? []) spaceOf[t.id] = s;
    const busy = {};
    for (const p of ps) {
      if (!p.terminal || !spaceOf[p.tab]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) this.sameRepo(at[spaceOf[p.tab].id], keys).forEach((k) => due.add(k));
    }
    this.busy = busy;
    for (const m of machines()) {
      const ready = m.layout === "ready";
      if (ready && this.ready[m.name] === false) for (const k of keys) if (JSON.parse(k)[0] === m.name) due.add(k);
      this.ready[m.name] = ready;
    }
    if (window()?.active) {
      for (const k of keys) {
        const asks = this.git[k] || this.unsure.has(k);
        if (asks && !this.folded.has(JSON.parse(k)[0]) && now - (this.checked[k] ?? 0) > FALLBACK) due.add(k);
      }
    }
    return due;
  }

  sameRepo(key, keys) {
    const repo = this.git[key]?.repo;
    return [key, ...(repo ? [...keys].filter((k) => this.git[k]?.repo === repo) : [])];
  }

  refreshMachines(cx) {
    cx.spawn(async cx => {
      try { const r = await hc(["machine", "ls", "--json"]); if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => !m.temporary); } catch {}
      cx.notify();
    });
  }

  rebuilt(machine) {
    return machine?.state === "unreachable" && /^a different core answers there \("[^"]+"\)$/.test(machine.why ?? "");
  }

  reconnect(machine, cx) {
    const name = machine.name;
    if (this.reconnecting[name]?.busy) return;
    const state = this.reconnecting[name] ??= { machine, removed: false };
    state.busy = true;
    state.error = null;
    localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
    cx.notify();
    cx.spawn(async cx => {
      try {
        const ask = async args => {
          const r = await hc([...args, "--json"]);
          if (r.code !== 0) {
            let error;
            try { error = JSON.parse(r.stdout || r.stderr).error?.message; } catch {}
            throw new Error(error || r.stderr || r.stdout || "Couldn't connect.");
          }
        };
        if (!state.removed) {
          await ask(["machine", "rm", name]);
          state.removed = true;
          localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
        }
        const args = ["machine", "add"];
        if (machine.via) args.push("--via", machine.target);
        else args.push(machine.target);
        args.push("--name", name);
        if (machine.session) args.push("--session", machine.session);
        if (machine.temporary) args.push("--temp");
        await ask(args);
        this.folded.delete(name);
        localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
        delete this.reconnecting[name];
      } catch (e) {
        state.error = String(e.message ?? e);
        state.busy = false;
      }
      localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
      this.refreshMachines(cx);
      cx.notify();
    });
  }

  refreshGit(keys, cx) {
    for (const k of keys) this.pending.add(k);
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const keys = [...this.pending];
        this.pending.clear();
        for (const key of keys) await this.check(key, cx);
      }
      const used = new Set(Object.values(this.git).filter(Boolean).map((g) => JSON.parse(g.repo)).filter(([on]) => !on).map(([, repo]) => repo));
      for (const repo of this.watching) if (!used.has(repo)) this.watching.delete(repo);
      this.refreshing = false;
      cx.notify();
    });
  }

  async check(key, cx) {
    const [on, cwd] = JSON.parse(key);
    this.checked[key] = Date.now();
    this.unsure.delete(key);
    try {
      const r = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "status", "--porcelain=v2", "--branch"], { cwd, on });
      if (r.code !== 0) {
        if (!/not a git repository/i.test(r.stderr)) this.unsure.add(key);
        this.git[key] = null;
        return;
      }
      const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on });
      const common = await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on });
      const repo = common.stdout.trim();
      const name = repo.endsWith("/.git") ? base(repo.slice(0, -5)) : base(repo).replace(/\.git$/, "");
      const info = { name, branch: null, ahead: 0, behind: 0, repo: JSON.stringify([on, repo]), linked: repo !== `${top.stdout.trim()}/.git` };
      for (const line of r.stdout.split("\n")) {
        if (line.startsWith("# branch.head ")) info.branch = line.slice(14);
        else if (line.startsWith("# branch.ab ")) {
          const [a, b] = line.slice(12).split(" ");
          info.ahead = Math.abs(parseInt(a, 10)) || 0;
          info.behind = Math.abs(parseInt(b, 10)) || 0;
        }
      }
      this.git[key] = info;
      if (!on) this.watch(repo, cx);
    } catch {
      this.git[key] ??= null;
      this.unsure.add(key);
    }
  }

  watch(repo, cx) {
    if (this.watching.has(repo)) return;
    this.watching.add(repo);
    cx.spawn(async (cx) => {
      try {
        while (this.watching.has(repo)) {
          await watchFolder(repo);
          const mine = JSON.stringify([null, repo]);
          if (this.watching.has(repo)) this.refreshGit(Object.keys(this.git).filter((k) => this.git[k]?.repo === mine), cx);
        }
      } catch { this.watching.delete(repo); }
    });
  }

  menu(w) {
    openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: w.id } } });
  }

  orderingDue(now) {
    return this.ordering && now - this.ordering.at >= 1000
      && this.ordering.machines.every(name => machines().some(m => m.name === name && m.layout === "ready"));
  }

  ordered() {
    const sp = spaces(), ps = panes();
    const ready = (w) => this.shown.has(w.id) || where(w, ps) in this.git || Date.now() - (this.born[w.id] ??= Date.now()) > 1500;
    for (const w of sp) if (!this.shown.has(w.id) && ready(w)) this.shown.add(w.id);
    const total = {}, nth = {};
    const same = (w) => JSON.stringify([w.machine ?? null, w.name]);
    for (const w of sp) total[same(w)] = (total[same(w)] ?? 0) + 1;
    const list = sp.map((w, i) => ({ w, i, g: this.git[where(w, ps)] ?? null, at: place(w, ps),
      nth: total[same(w)] > 1 ? (nth[same(w)] = (nth[same(w)] ?? 0) + 1) : 0 }));
    const mains = new Set(list.filter((r) => r.g && !r.g.linked).map((r) => r.g.repo));
    const nested = (r) => r.g?.linked && mains.has(r.g.repo);
    const out = [];
    const placed = new Set();
    for (const r of list) {
      if (nested(r)) continue;
      out.push({ ...r, tree: null });
      if (!r.g || r.g.linked || placed.has(r.g.repo)) continue;
      placed.add(r.g.repo);
      const kids = list.filter((k) => nested(k) && k.g.repo === r.g.repo);
      kids.forEach((k, n) => out.push({ ...k, tree: n === kids.length - 1 ? "\u2514\u2500" : "\u251c\u2500" }));
    }
    const order = sp.map(w => w.id);
    const target = out.map(r => r.w.id);
    const key = JSON.stringify([order, target, machines()]);
    if (order.every((id, i) => id === target[i])) {
      this.ordering = null;
    } else if (this.ordering?.key !== key || this.orderingDue(Date.now())) {
      const moved = new Set();
      this.ordering = { key, at: Date.now(), machines: [] };
      for (let i = 0; i < out.length; i++) {
        const from = order.indexOf(out[i].w.id);
        if (from === i) continue;
        run("space.move", { id: out[i].w.id, index: i + 1 });
        moved.add(out[i].w.machine ?? null);
        order.splice(i, 0, order.splice(from, 1)[0]);
      }
      this.ordering.machines = [...moved];
    }
    return out.filter(r => this.shown.has(r.w.id));
  }

  grouped(t, sideW, tier) {
    const isSpine = tier === "spine";
    const isSlim = tier === "slim";
    const rows = this.ordered();
    const draw = (r) => (isSpine ? this.compact(r, t) : this.row(r, t, sideW, tier));
    const remote = [...new Set([...rows.map(r => r.w.machine).filter(Boolean), ...this.machines.map(m => m.name), ...Object.keys(this.reconnecting)])].sort();
    const loading = m => {
      const layout = machines().find(k => k.name === m)?.layout;
      return layout === "loading" || (!layout && this.machines.some(k => k.name === m && k.state === "connected"))
        || spaces().some(s => (s.machine ?? null) === m && !this.shown.has(s.id));
    };
    const loadingRow = m => h_flex().id(`machine-loading-${m ?? "local"}`).h(26).flex_none().px(isSpine ? 0 : 8).items_center().when(isSpine, el => el.justify_center()).font_family(PX).text_size(13).text_color(CREAM_SOFT).child(isSpine ? "\u2026" : "Loading\u2026");
    if (!remote.length && (isSpine || (isSlim && sideW < 180) || (loading(null) && !rows.length))) {
      return loading(null) && !rows.length ? [loadingRow(null)] : rows.map(draw);
    }
    const machineNames = [null, ...remote];
    return machineNames.flatMap((m) => {
      const mine = rows.filter((r) => (r.w.machine ?? null) === m);
      const repair = this.reconnecting[m];
      const machine = this.machines.find(k => k.name === m) ?? repair?.machine;
      const connected = !m || machine?.state === "connected";
      const rebuilt = this.rebuilt(machine) || !!repair;
      const folded = this.folded.has(m);
      const icon = svg(`mods/workspace-chrome/${m ? "server" : "monitor"}.svg`).size(12).flex_none();
      const badge = div().absolute().right(-3).bottom(-2).size(6).rounded(3).border_1().border_color(SCREEN).bg(connected ? TRIM : CREAM);
      const head = h_flex().id(`machine-${m ?? "local"}`).h(24).flex_none().px(isSpine ? 0 : 6).gap(6).items_center().font_family(PX).text_size(13).text_color(CREAM)
        .when(isSpine, el => el.mt(2).w_full().justify_center().rounded(4).tooltip(m ? `${m} \u00b7 ${connected ? "connected" : (machine?.state ?? "asleep").replace(/_/g, " ")}` : "This computer"))
        .cursor_pointer().hover(s => s.bg(SCREEN_RAISED))
        .on_click((_e, cx) => {
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          cx.notify();
        })
        .when(!isSpine, el => el.child(icon))
        .when(isSpine, el => el.child(div().relative().flex_none().child(icon).when(Boolean(m), el => el.child(badge))))
        .when(!isSpine, el => el.child(div().flex_1().truncate().child(m ?? "This computer"))
          .when(!connected && !rebuilt, el => el.child(div().flex_none().child((machine?.state ?? "asleep").replace(/_/g, " "))))
          .when(rebuilt, el => el.child(h_flex().flex_none().gap(3).items_center()
            .child(div().max_w(120).truncate().child(repair?.error || "rebuilt \u00b7"))
            .child(div().id(`machine-connect-${m}`).text_color(repair?.error ? LED_AMBER : CREAM)
              .hover(s => s.text_color(TRIM))
              .tooltip(repair?.error || "This machine was rebuilt or replaced. Click to connect to the new one.")
              .on_click((_e, cx) => { cx.stop_propagation(); this.reconnect(machine, cx); })
              .child(repair?.busy ? "Connecting\u2026" : "Connect"))))
          .when(connected, el => el.child(div().id(`machine-add-${m ?? "local"}`).flex_none().px(4).rounded(4).hover(s => s.bg(SCREEN_RAISED).text_color(TRIM))
            .on_click((_e, cx) => { cx.stop_propagation(); run("space.new", { machine: m ?? "" }); }).child("+")))
          .child(div().size(6).rounded(3).flex_none().bg(connected ? TRIM : CREAM))
          .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none()));
      const empty = h_flex().id(`machine-new-${m ?? "local"}`).h(26).flex_none().px(isSpine ? 0 : 8).gap(7).items_center().rounded(5)
        .text_size(12).text_color(CREAM_SOFT).hover(s => s.bg(SCREEN_RAISED).text_color(TRIM))
        .on_click(() => run("space.new", { machine: m ?? "" }))
        .when(isSpine, el => el.w_full().rounded(4).justify_center().tooltip(`New space on ${m ?? "this computer"}`)
          .child(h_flex().size(18).rounded(5).border_1().border_color(CREAM).items_center().justify_center()
            .child(svg("mods/workspace-chrome/plus.svg").size(10))))
        .when(!isSpine, el => el.child(svg("mods/workspace-chrome/plus.svg").size(12)).child(div().font_family(PX).text_size(13).child("New space there")));
      if (!isSpine && rebuilt) return [head];
      if (isSlim && sideW < 180 && !remote.length) return mine.map(draw);

      // Crisp machine band inside the dark emerald screen — padded generously so count & + never clip
      const pixelHead = !isSpine && h_flex().id(`machine-${m ?? "local"}`).h(26).mt(3).mb(2).flex_none().pl(7).pr(6).items_center()
        .rounded(4).bg(SCREEN_PANEL).border_l(2.5).border_color(connected ? TRIM : LED_AMBER)
        .cursor_pointer().hover(s => s.bg(SCREEN_RAISED))
        .on_click((_e, cx) => {
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          cx.notify();
        })
        .child(pixelHeading(t, {
          icon: `${ART}/${m ? "server" : "monitor"}.svg`,
          label: isSlim ? (m ?? "Local") : (m ?? "This machine"),
          color: connected ? LCD : LED_AMBER,
          right: [
            div().flex_none().px(5).py(1).rounded(3).bg(SCREEN).border_1().border_color(SCREEN_LINE)
              .font_family(PX).text_size(12).line_height("12px").text_color(connected ? CREAM : LED_AMBER)
              .child(connected ? String(mine.length) : (machine?.state ?? "asleep").replace(/_/g, " ")),
            ...(connected ? [div().id(`machine-add-${m ?? "local"}`).size(18).flex_none().flex().items_center().justify_center()
              .rounded(3).bg(SCREEN).border_1().border_color(SCREEN_LINE)
              .font_family(PX).text_size(13).line_height("13px").text_color(CREAM)
              .hover(s => s.bg(TRIM).text_color(INK).border_color(TRIM))
              .tooltip(`New space on ${m ?? "this computer"}`)
              .on_click((_e, cx) => { cx.stop_propagation(); run("space.new", { machine: m ?? "" }); }).child("+")] : []),
          ],
        }));
      if (!isSpine) return [pixelHead, ...(folded ? [] : mine.length ? mine.map(draw) : [loading(m) ? loadingRow(m) : empty])];
      return [head, ...(folded ? [] : mine.length ? mine.map(draw) : [loading(m) ? loadingRow(m) : empty])];
    });
  }

  gitArrows(g, on) {
    return h_flex().flex_none().gap(4).items_center().font_family(PX).text_size(12)
      .when(g.ahead > 0, (el) => el.child(div().flex_none().px(3).rounded(2)
        .bg(on ? INK + "20" : SCREEN_PANEL).text_color(on ? INK : LED_GREEN).child(`\u2191${g.ahead}`)))
      .when(g.behind > 0, (el) => el.child(div().flex_none().px(3).rounded(2)
        .bg(on ? INK + "20" : SCREEN_PANEL).text_color(on ? INK : LED_AMBER).child(`\u2193${g.behind}`)));
  }

  partner(w) {
    const key = shared("pokedex.spaceKeys")?.[w.id] ?? shared("pokedex.projects")?.[w.name] ?? w.name;
    const id = shared("pokedex.partners")?.[shared("pokedex.keys")?.[key] ?? key];
    return Number.isInteger(id) && id >= 1 && id <= 151 ? id : null;
  }

  row({ w, i, g, tree, at, nth }, t, sideW, tier) {
    const on = w.active;
    const isSlim = tier === "slim";
    const pet = tree ? null : this.partner(w);
    const folder = normFolder(at);
    const tip = [nth ? `${w.name} #${nth}` : w.name, folder, g ? [g.name, g.branch ?? "detached"].join(" \u00b7 ") : "",
      g && (g.ahead || g.behind) ? `\u2191${g.ahead} \u2193${g.behind}` : ""].filter(Boolean).join("\n");
    const fromIndex = this.pressed === null ? -1 : spaces().findIndex(s => s.id === this.pressed);
    const colors = shared("space.colors") ?? {};
    const color = colors[w.id] ?? "ansi6";
    const fill = color.startsWith("#") ? color : (MARK[color] ?? t[color]);
    const sockSize = isSlim ? 18 : 22;
    return v_flex()
      .relative()
      .id(`space-${w.id}`)
      .pl(isSlim ? 5 : 8)
      .pr(isSlim ? 4 : 6)
      .h(isSlim ? 25 : rowHeight({ tree }))
      .flex_none()
      .justify_center()
      .rounded(4)
      .tooltip(tip)
      .border_l(isSlim ? 2.5 : 3)
      .border_color(on ? TRIM : SCREEN)
      .when(on, (el) => el.bg(LCD))
      .when(!on, (el) => el.hover((s) => s.bg(SCREEN_PANEL).border_color(SCREEN_LINE)))
      .when(this.pressed === w.id && this.over !== w.id, (el) => el.opacity(0.5))
      .when(this.pressed !== null && this.over === w.id && this.pressed !== w.id, (el) => el.child(
        div().absolute().left(0).right(0).h(2).bg(TRIM)
          .when(fromIndex < i, line => line.bottom(0))
          .when(fromIndex > i, line => line.top(0)),
      ))
      .on_mouse_down("left", () => {
        this.pressed = w.id;
        this.over = w.id;
      })
      .on_mouse_move((_e, cx) => {
        const source = spaces().find(s => s.id === this.pressed);
        const over = source && (source.machine ?? null) === (w.machine ?? null) ? w.id : null;
        if (this.pressed !== null && this.over !== over) {
          this.over = over;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.pressed;
        const over = this.over;
        this.pressed = null;
        this.over = null;
        if (from !== null && over === w.id && from !== w.id) {
          const index = spaces().findIndex(s => s.id === w.id);
          if (index !== -1) run("space.move", { id: from, index: index + 1 });
        } else if (from === w.id) { showWorkspaceScreen(); run("space.select", { id: w.id }); }
        cx.notify();
      })
      .on_mouse_down("right", () => this.menu(w))
      .child(
        h_flex()
          .min_w(0)
          .gap(isSlim ? 5 : 7)
          .items_center()
          .when(Boolean(tree), el => el.pl(isSlim ? 10 : 18).child(svg("mods/workspace-chrome/branch.svg").size(isSlim ? 10 : 12).text_color(on ? INK : CREAM_SOFT)))
          .when(!tree, el => el.child(div().size(isSlim ? 5 : 6).rounded(2).flex_none().bg(fill)))
          .when(Boolean(pet), el => el.child(div().id(`pet-${w.id}`).size(sockSize).flex_none().overflow_hidden()
            .rounded(3).bg(on ? INK + "16" : SCREEN_PANEL).border_1().border_color(on ? INK + "26" : SCREEN_LINE)
            .flex().items_center().justify_center()
            .tooltip(`Mascot: #${String(pet).padStart(3, "0")}`)
            .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(pet) ? "shiny/" : ""}${pet}.png`).size(isSlim ? 24 : 30).flex_none())))
          .child(div().flex_1().min_w(0).truncate().font_family(PX).text_size(isSlim ? 13 : 15).line_height(isSlim ? "13px" : "15px")
            .text_color(on ? INK : CREAM).child(w.name))
          .when((w.tabs?.length ?? 0) > 1 && tier === "full" && sideW >= 270 && !nth, el => el.child(div().flex_none().px(3.5).rounded(2)
            .bg(on ? INK + "14" : SCREEN_PANEL)
            .font_family(PX).text_size(10.5).line_height("12px")
            .text_color(on ? INK + "99" : CREAM_SOFT + "88").child(`${w.tabs.length}t`)))
          .when(Boolean(nth) && (!isSlim || sideW >= 185), el => el.child(div().flex_none().px(3).rounded(2)
            .bg(on ? INK + "1a" : SCREEN_PANEL)
            .font_family(PX).text_size(12).line_height("14px")
            .text_color(on ? INK + "cc" : CREAM_SOFT + "b3").child(`#${nth}`)))
          .when(w.status === "blocked" || w.status === "done", el => el.child(div().flex_none().px(4).rounded(3)
            .bg(w.status === "blocked" ? LED_RED : LED_GREEN)
            .font_family(PX).text_size(11).line_height("13px")
            .text_color(w.status === "blocked" ? CREAM : INK)
            .child(w.status === "blocked" ? "!" : "*")))
          .when(Boolean(g) && (!isSlim || sideW >= 185), el => el.child(this.gitArrows(g, on))),
      );
  }

  compact({ w, i, at, g, tree, nth }, t) {
    const on = w.active;
    const pet = tree ? null : this.partner(w);
    const colors = shared("space.colors") ?? {};
    const color = colors[w.id] ?? "ansi6";
    const fill = color.startsWith("#") ? color : (MARK[color] ?? t[color]);
    const folder = normFolder(at);
    const tip = [nth ? `${w.name} #${nth}` : w.name, folder, g ? [g.name, g.branch ?? "detached"].join(" \u00b7 ") : ""].filter(Boolean).join("\n");
    return h_flex()
      .id(`space-${w.id}`)
      .relative()
      .w_full()
      .h(28)
      .px(4)
      .gap(4)
      .rounded(4)
      .border_l(2.5)
      .border_color(on ? TRIM : SCREEN)
      .justify_center()
      .items_center()
      .cursor_pointer()
      .tooltip(tip)
      .when(on, (el) => el.bg(LCD))
      .when(!on, (el) => el.hover((s) => s.bg(SCREEN_PANEL).border_color(SCREEN_LINE)))
      .on_click(() => { showWorkspaceScreen(); run("space.select", { id: w.id }); })
      .on_mouse_down("right", () => this.menu(w))
      .when(Boolean(pet), el => el.child(div().size(22).flex_none().overflow_hidden().rounded(3)
        .bg(on ? INK + "14" : SCREEN_PANEL).flex().items_center().justify_center()
        .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(pet) ? "shiny/" : ""}${pet}.png`).size(26).flex_none())))
      .when(!pet, el => el.child(h_flex().gap(4).items_center()
        .child(div().size(6).rounded(2).bg(fill))
        .child(div().font_family(PX).text_size(13).text_color(on ? INK : CREAM).child(String(i + 1)))))
      .when(w.status === "blocked" || w.status === "done", el => el.child(div().absolute().top(2).right(2).size(6).rounded(3)
        .bg(w.status === "blocked" ? LED_RED : LED_GREEN)));
  }

  render() {
    const t = theme();
    const root = layout();
    const sidebarPx = find(root?.root ?? root, "sidebar")?.size?.px;
    const w = Number.isFinite(sidebarPx) ? sidebarPx : (this.width / (Number(settings().zoom) || 1));
    const tier = w < 115 ? "spine" : w < 220 ? "slim" : "full";
    const isSpine = tier === "spine";
    const isSlim = tier === "slim";

    const palette = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
    const sp = spaces();
    const ids = new Set(sp.map(p => p.id));
    const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
    let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
    for (const p of sp) {
      if (kept[p.id] || p.name === "~") continue;
      const uses = c => Object.values(kept).filter(v => v === c).length;
      kept[p.id] = palette.reduce((best, c) => uses(c) < uses(best) ? c : best);
      changed = true;
    }
    if (changed) setShared("space.colors", kept);

    // Gen 1 Pokedex Titanium-Ivory Screen Bezel across ALL widths (spine, slim, full)
    return v_flex().id("sp-root").size_full().min_h(0).bg(CHASSIS)
      .pb(isSpine ? 6 : isSlim ? 6 : 8).gap(isSpine ? 4 : isSlim ? 5 : 6).text_size(13)
      .on_size_change((size, cx) => { this.width = size.width; cx.notify(); })
      // Section header strip (twin of pokedex-agents header)
      .child(h_flex().h(28).flex_none().px(isSpine ? 6 : 10).items_center().justify_between().text_color(CREAM).gap(isSpine ? 4 : 6)
        .child(h_flex().min_w(0).gap(6).items_center()
          .child(div().size(10).rounded(5).bg(CHASSIS_DEEP).p(2).flex_none()
            .child(div().size_full().rounded(3).bg(TRIM)))
          .when(!isSpine, el => el.child(div().truncate().font_family(PX).text_size(13).line_height("13px").text_color(CREAM)
            .child(tier === "full" && w >= 256 ? "PROJECTS / SPACES" : "SPACES"))))
        .child(div().id("space-new").size(22).flex_none().flex().items_center().justify_center()
          .rounded(5).bg(KEY).border_1().border_color(KEY_EDGE).border_b(2)
          .font_family(PX).text_size(14).line_height("14px").text_color(CREAM)
          .cursor_pointer().tooltip("New space")
          .hover(s => s.bg(KEY_HOVER).border_color(TRIM))
          .on_click(() => run("space.new")).child("+")))
      // Iconic Gen 1 Titanium-Ivory Screen Bezel
      .child(v_flex().flex_1().min_h(0).mx(isSpine ? 5 : isSlim ? 7 : 10)
        .rounded(isSpine ? 6 : 8).rounded_bl(isSpine ? 12 : isSlim ? 14 : 18)
        .bg(BEZEL).border_1().border_color(CHASSIS_DEEP)
        .border_t(1.5).border_b(2.5).shadow_md()
        // Top bezel ridge with twin red indicator dots
        .child(h_flex().h(isSpine ? 10 : isSlim ? 12 : 14).flex_none().items_center().justify_center().gap(isSpine ? 6 : 10)
          .rounded_t(isSpine ? 5 : 7).bg(BEZEL_HI).border_b(1).border_color(BEZEL_SHADE + "66")
          .child(div().size(isSpine ? 4 : 5).rounded(3).bg(LED_RED).border_1().border_color("#7a0e22"))
          .child(div().size(isSpine ? 4 : 5).rounded(3).bg(LED_RED).border_1().border_color("#7a0e22")))
        // Recessed dark phosphor screen well
        .child(v_flex().flex_1().min_h(0).mx(isSpine ? 4 : isSlim ? 6 : 8).mt(isSpine ? 3 : 5).rounded(4)
          .bg(SCREEN).border_2().border_color("#1b2c25")
          .child(v_flex().flex_1().min_h(0).px(isSpine ? 3 : isSlim ? 4 : 5).py(3).gap(2).overflow_y_scrollbar()
            .on_mouse_up("left", (_e, cx) => { this.pressed = null; cx.notify(); })
            .children(this.grouped(t, w, tier))))
        // Bottom bezel chin: classic Gen 1 red power LED on left + speaker grille vents on right
        .child(h_flex().h(isSpine ? 14 : isSlim ? 16 : 18).flex_none().px(isSpine ? 8 : isSlim ? 10 : 14).items_center().justify_between()
          .child(div().size(isSpine ? 7 : 9).rounded(5).bg(LED_RED).border_1().border_color("#6d0c1d")
            .child(div().size(2).mt(1.5).ml(1.5).rounded(2).bg("#ff99a8")))
          .child(v_flex().gap(2).items_end()
            .child(div().w(isSpine ? 12 : isSlim ? 16 : 22).h(1.5).rounded(1).bg(KEY))
            .child(div().w(isSpine ? 12 : isSlim ? 16 : 22).h(1.5).rounded(1).bg(KEY))
            .when(!isSpine, el => el.child(div().w(isSlim ? 16 : 22).h(1.5).rounded(1).bg(KEY))))));
  }
}
