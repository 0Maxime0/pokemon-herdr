// Go to a tab, space, or agent — Kanto MK-I Quick-Jump Scanner.
// Type to filter, ↑/↓ and Enter to jump, ctrl+d to close a tab, Esc to leave.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { agents, spaces, terminals, run, hc, theme, settings, props, closeOverlay, shared, setShared, home, exec, layout } from "herdr";

function findNode(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const c of node.children ?? []) {
    const hit = findNode(c, id);
    if (hit) return hit;
  }
  return null;
}

function ensureWorkspaceScreen() {
  const root = layout();
  if ((findNode(root?.root ?? root, "screen")?.active ?? "work-body") !== "work-body") {
    run("layout.select", { stack: "screen", child: "work-body" });
  }
}

const MARK = { ansi6: "#2cc8ff", ansi3: "#f08a4b", ansi4: "#5b8def", ansi5: "#9b7cf6", ansi2: "#4ce68a", ansi1: "#e85d8a" };
const PROJECT_COLORS = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];

const C = {
  crimson: "#c41e3a",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  bezelHi: "#f8f4ea",
  key: "#252a30",
  keyEdge: "#14171b",
  screenDeep: "#0e1a15",
  screen: "#13221c",
  panel: "#192e25",
  raised: "#234033",
  line: "#2b4d3e",
  lcd: "#d6ecb6",
  ink: "#173026",
  cream: "#f8f2e4",
  creamSoft: "#f5c2ca",
  cyan: "#2cc8ff",
  lensRim: "#0c6ba3",
  lensGlint: "#e8fbff",
  muted: "#96b0a0",
  dim: "#658072",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
};
const PIXEL = "PxPlus IBM VGA 8x16";

function spaceColors() {
  const ids = new Set(spaces().map((p) => p.id));
  const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
  let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
  for (const p of spaces()) {
    if (kept[p.id] || p.name === "~") continue;
    const uses = (c) => Object.values(kept).filter((v) => v === c).length;
    kept[p.id] = PROJECT_COLORS.reduce((best, c) => (uses(c) < uses(best) ? c : best));
    changed = true;
  }
  if (changed) setShared("space.colors", kept);
  return kept;
}

function partnerOf(w) {
  const key = shared("pokedex.spaceKeys")?.[w.id] ?? shared("pokedex.projects")?.[w.name] ?? w.name;
  const id = shared("pokedex.partners")?.[shared("pokedex.keys")?.[key] ?? key];
  return Number.isInteger(id) && id >= 1 && id <= 151 ? id : null;
}

function spaceColor(t, p) {
  if (p.name === "~") return t.dim;
  const c = spaceColors()[p.id] ?? PROJECT_COLORS[0];
  return c.startsWith("#") ? c : (MARK[c] ?? t[c]);
}

export default class Picker extends View {
  init(_props, cx) {
    this.filter = "";
    this.input = InputState.new({ placeholder: "Go to a tab, space or agent\u2026" });
    this.zoxide = { query: "", dirs: [] };
    this.input.on("change", (_e, cx) => {
      this.filter = this.input.value();
      this.askZoxide(cx);
      this.at = this.filter ? Math.max(0, this.rows().filter(r => r.kind !== "head").findIndex(r => r.kind === "ctx")) : 0;
      cx.notify();
    });
    this.input.on("submit", (_e, cx) => this.go(this.rows().filter(r => r.kind !== "head")[this.at], cx));
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    this.at = null;
    this.scroll = 0;
    this.showEarlier = false;
    this.machines = [];
    this.handle = cx.focus_handle();
    cx.spawn(async (cx) => {
      try {
        const r = await hc(["machine", "ls", "--json"]);
        if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => m.state === "connected" && !m.temporary).map((m) => m.name);
      } catch {}
      cx.notify();
    });
  }

  close() {
    closeOverlay(props().overlay);
  }

  askZoxide(cx) {
    const query = this.filter.trim();
    if (!query || /^(~(\/|$)|\/)/.test(query)) {
      this.zoxide = { query, dirs: [] };
      return;
    }
    cx.spawn(async (cx) => {
      let dirs = [];
      try {
        const r = await exec("zoxide", ["query", "--list", "--", ...query.split(/\s+/)], { timeout: 3000 });
        if (r.code === 0) dirs = r.stdout.split("\n").filter(Boolean).slice(0, 5);
      } catch (error) {
        console.log(`pokedex-picker: zoxide unavailable, new spaces use the typed name: ${error}`);
      }
      if (this.filter.trim() !== query) return;
      this.zoxide = { query, dirs };
      cx.notify();
    });
  }

  rows() {
    const f = this.filter.toLowerCase();
    const all = agents();
    const live = terminals().filter((x) => x.state === "live");
    const teamOf = (addrs) => {
      let n = 0;
      const walk = (a) => live.filter((x) => x.parent === a).forEach((k) => (n++, walk(k.address)));
      addrs.forEach(walk);
      return n;
    };
    const groups = spaces().map((w) => {
      const ctxs = w.tabs
        .map((ctx) => {
          const mine = all.filter((a) => a.tab === ctx.id);
          return { w, ctx, mine, team: teamOf(mine.map((a) => a.address)) };
        })
        .filter((c) => !f || [w.name, c.ctx.name, ...c.mine.map((a) => a.program?.name ?? "")].join(" ").toLowerCase().includes(f));
      return { w, ctxs };
    });
    const busy = groups.filter((p) => p.w.status && p.ctxs.length);
    const quiet = groups.filter((p) => !p.w.status && p.ctxs.length);
    busy.sort((a, b) => (b.w.status === "blocked") - (a.w.status === "blocked"));
    const out = [];
    const typed = this.filter.trim();
    if (typed && !groups.some((p) => p.ctxs.length)) {
      const dirs = this.zoxide.query === typed ? this.zoxide.dirs : [];
      if (dirs.length) for (const dir of dirs) out.push({ kind: "create", text: dir });
      else out.push({ kind: "create", text: typed });
    }
    const add = (p) => {
      for (const c of p.ctxs) out.push({ kind: "ctx", ...c });
    };
    busy.forEach(add);
    if (quiet.length) {
      out.push({ kind: "earlier", count: quiet.length });
      if (this.showEarlier || f) quiet.forEach(add);
    }
    out.push({ kind: "new" });
    out.push({ kind: "space", machine: null });
    for (const m of this.machines) out.push({ kind: "space", machine: m });
    return out;
  }

  go(r, cx) {
    if (!r) return;
    if (r.kind === "earlier") {
      this.at = this.rows().filter(r => r.kind !== "head").findIndex(r => r.kind === "earlier");
      this.showEarlier = !this.showEarlier;
      this.input.focus();
      cx.notify();
      return;
    }
    this.close();
    ensureWorkspaceScreen();
    if (r.kind === "create") {
      const path = /^(~(\/|$)|\/)/.test(r.text);
      run("space.new", path ? { folder: r.text.replace(/^~/, home()) } : { name: r.text });
      return;
    }
    if (r.kind === "ctx") run("tab.select", { id: r.ctx.id });
    else if (r.kind === "new") run("tab.new");
    else if (r.kind === "space") run("space.new", { machine: r.machine ?? "" });
  }

  glyph(t, st) {
    if (st === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(C.cyan).spin(900);
    return h_flex().size(12).flex_none().items_center().justify_center()
      .text_size(12).line_height("12px")
      .text_color(st === "blocked" ? C.ledAmber : st === "done" ? C.ledGreen : C.dim)
      .child(st === "idle" ? "\u25cb" : st ? "\u25cf" : "\u00b7");
  }

  miniLens() {
    return div().size(22).flex_none().rounded(11).bg(C.crimsonDeep).p(1.5)
      .child(div().size_full().rounded(9).bg(C.bezelHi).p(1.5)
        .child(div().size_full().rounded(8).bg(C.lensRim).p(1.5)
          .child(div().relative().size_full().rounded(6).bg(C.cyan)
            .child(div().absolute().top(1).left(1.5).w(4).h(2.5).rounded(2).bg(C.lensGlint)))));
  }

  keyChip(label) {
    return h_flex().h(18).px(5).flex_none().items_center().justify_center().rounded(3)
      .bg(C.crimsonDark).border_1().border_color(C.crimsonDeep)
      .font_family(PIXEL).text_size(9.5).line_height("10px").text_color(C.creamSoft).child(label);
  }

  render() {
    const t = { ...theme(), popover: C.screenDeep, background: C.panel, hover: C.raised, border: C.line,
      foreground: C.cream, muted: C.muted, dim: C.dim, accent: C.cyan };
    const rows = this.rows();
    const pickable = rows.filter((r) => r.kind !== "head");
    if (this.at === null) this.at = Math.max(0, pickable.findIndex((r) => r.kind === "ctx" && r.w.active && r.ctx.active));
    this.at = Math.min(this.at, pickable.length - 1);
    const sel = pickable[this.at];

    const H = { head: 29, earlier: 35, new: 36, ctx: 34, space: 32, create: 34 };
    const tops = [];
    let y = 0;
    rows.forEach((r) => { tops.push(y); y += H[r.kind] ?? 32; });
    const total = y;
    const height = Math.min(340, this.listHeight ?? 340);
    const fixed = total > height;
    const maxScroll = Math.max(0, total - height);
    this.scroll = Math.max(0, Math.min(this.scroll, maxScroll));
    const si = rows.indexOf(sel);
    if (si >= 0) {
      if (tops[si] < this.scroll) this.scroll = tops[si];
      if (tops[si] + (H[sel.kind] ?? 32) > this.scroll + height) this.scroll = tops[si] + (H[sel.kind] ?? 32) - height;
    }
    const place = (el, i) =>
      fixed
        ? el.absolute().left(0).right(0).top(tops[i] - this.scroll).bottom(height - (tops[i] + (H[rows[i].kind] ?? 32) - this.scroll))
        : el;
    const visible = (i) => !fixed || (tops[i] + (H[rows[i].kind] ?? 32) > this.scroll && tops[i] < this.scroll + height);

    const row = (r) => {
      if (r.kind === "head") {
        return h_flex().px(10).pt(10).pb(3).gap(8).items_center().text_size(11).font_semibold().text_color(t.dim)
          .child(partnerOf(r.w)
            ? div().size(18).flex_none().overflow_hidden().flex().items_center().justify_center()
              .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(partnerOf(r.w)) ? "shiny/" : ""}${partnerOf(r.w)}.png`).size(24).flex_none())
            : h_flex().size(18).rounded(5).bg(spaceColor(t, r.w)).items_center().justify_center().text_size(10.5).font_bold().text_color("#ffffff").child([...r.w.name][0]?.toUpperCase() ?? "?"))
          .child(r.w.name);
      }
      if (r.kind === "earlier") {
        return h_flex().id("pk-earlier").mt(6).px(10).py(6).border_t(1).border_color(C.line)
          .text_size(12).text_color(C.muted).cursor_pointer().rounded(5)
          .when(r === sel, (el) => el.bg(C.raised).text_color(C.cream))
          .hover((s) => s.bg(C.raised).text_color(C.cream))
          .on_click((_e, cx) => this.go(r, cx))
          .child(`earlier: ${r.count} quiet space${r.count > 1 ? "s" : ""} ${this.showEarlier ? "\u25b4" : "\u25be"}`);
      }
      const on = r === sel;
      if (r.kind === "create") {
        const path = /^(~(\/|$)|\/)/.test(r.text);
        const shown = path && r.text.startsWith(home()) ? `~${r.text.slice(home().length)}` : r.text;
        return h_flex().id(`pk-create-${r.text}`).mx(2).px(10).h(34).items_center().rounded(6).gap(8).cursor_pointer()
          .border_l(3).border_color(on ? C.cyan : C.screenDeep)
          .when(on, (el) => el.bg(C.raised))
          .hover((s) => s.bg(C.raised))
          .on_click(() => this.go(r))
          .child(h_flex().size(12).flex_none().items_center().justify_center().font_bold().text_color(C.cyan).child("+"))
          .child(div().flex_none().text_color(C.muted).child(path ? "new space in" : "new space"))
          .child(div().flex_1().min_w(0).truncate().font_semibold().text_color(C.cream).child(shown))
          .when(on, (el) => el.child(div().px(5).py(1).rounded(3).bg(C.screen).text_size(10.5).text_color(C.lcd).child("Enter")));
      }
      if (r.kind === "new" || r.kind === "space") {
        const label = r.kind === "new" ? "new tab" : r.machine ? `new space on ${r.machine}` : "new space";
        return h_flex().id(r.kind === "new" ? "pk-new" : `pk-space-${r.machine ?? "here"}`)
          .mx(2).when(r.kind === "new", (el) => el.mt(4)).px(10).h(32).items_center().rounded(6).gap(8)
          .text_color(C.muted).cursor_pointer()
          .border_l(3).border_color(on ? C.cyan : C.screenDeep)
          .when(on, (el) => el.bg(C.raised).text_color(C.cream))
          .hover((s) => s.bg(C.raised).text_color(C.cream))
          .on_click(() => this.go(r))
          .child(h_flex().size(12).flex_none().items_center().justify_center().text_color(C.cyan).child("+"))
          .child(label);
      }
      const who = r.mine.map((a) => a.program?.name ?? "agent").join(" \u00b7 ");
      const here = r.w.active && r.ctx.active;
      const pet = partnerOf(r.w);
      return h_flex().id(`pk-${r.ctx.id}`).mx(2).px(10).h(34).rounded(6).gap(9).items_center().cursor_pointer()
        .border_l(3).border_color(on ? C.cyan : C.screenDeep)
        .when(on, (el) => el.bg("#1d382c"))
        .hover((s) => s.bg("#1d382c"))
        .on_click(() => this.go(r))
        .child(this.glyph(t, r.ctx.status))
        .child(pet
          ? div().size(24).flex_none().rounded(4).bg(C.panel).border_1().border_color(C.line).overflow_hidden().flex().items_center().justify_center()
            .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(pet) ? "shiny/" : ""}${pet}.png`).size(30).flex_none())
          : h_flex().size(20).mx(2).flex_none().rounded(5).bg(spaceColor(t, r.w)).items_center().justify_center().text_size(10.5).font_bold().text_color("#ffffff").child([...r.w.name][0]?.toUpperCase() ?? "?"))
        .child(div().flex_none().max_w(210).truncate().font_semibold().text_color(C.cream).child(r.w.name))
        .child(div().flex_1().min_w(0).truncate().text_color(here ? C.lcd : C.muted).when(here, (d) => d.font_semibold()).child(r.ctx.name))
        .when(r.ctx.status === "blocked", (el) => el.child(div().px(6).py(1).rounded(4).bg("#3d121d").border_1().border_color(C.ledRed).text_size(10.5).font_semibold().text_color(C.ledAmber).child("needs you")))
        .when(r.ctx.status === "done", (el) => el.child(div().px(6).py(1).rounded(4).bg("#123322").border_1().border_color(C.ledGreen + "88").text_size(10.5).font_semibold().text_color(C.ledGreen).child("finished")))
        .child(div().text_size(11).text_color(C.dim).child(who + (r.team ? `  +${r.team}` : "")));
    };

    return v_flex().id("picker").track_focus(this.handle).w_full().min_h(0).overflow_hidden()
      .bg(C.screenDeep).border(3).border_color(C.crimson).rounded(10).text_size(13).font_family("Geist")
      .on_key_down((e, cx) => {
        const k = e.key;
        if (k === "escape") return this.close();
        if (k === "down") this.at = (this.at + 1) % pickable.length;
        else if (k === "up") this.at = (this.at + pickable.length - 1) % pickable.length;
        else if (k === "d" && e.modifiers.control) {
          if (sel?.kind === "ctx") {
            this.close();
            run("tab.close", { id: sel.ctx.id });
          }
        } else return;
        cx.stop_propagation();
        cx.notify();
      })
      // Crimson Hardware Top Lid
      .child(v_flex().flex_none().bg(C.crimson).border_b(2).border_color(C.crimsonDeep)
        .child(div().h(1.5).w_full().bg(C.crimsonHi).opacity(0.75))
        .child(h_flex().h(38).px(12).gap(8).items_center()
          .child(this.miniLens())
          .child(div().flex_1().font_family(PIXEL).text_size(17).text_color(C.cream).child("QUICK SCAN / GO TO"))
          .child(h_flex().gap(4).items_center()
            .child(this.keyChip("\u2191\u2193"))
            .child(this.keyChip("ENTER"))
            .child(this.keyChip("^D")))
          .child(h_flex().id("picker-esc").h(22).px(7).flex_none().items_center().justify_center().rounded(5)
            .bg(C.key).border_1().border_color(C.keyEdge).border_b(2)
            .font_family(PIXEL).text_size(10).line_height("10px").text_color(C.cream).cursor_pointer()
            .hover((s) => s.bg(C.ledRed).border_color(C.crimsonDeep).text_color("#ffffff"))
            .on_click(() => this.close()).child("ESC"))))
      // Search & results
      .child(v_flex().p(12).gap(10)
        .child(h_flex().h(36).flex_none().px(10).gap(8).items_center().rounded(6)
          .bg(C.panel).border_1().border_color(C.line)
          .child(svg("mods/workspace-chrome/search.svg").size(15).text_color(C.cyan))
          .child(Input.new(this.input).flex_1().h_full().text_size(13).text_color(C.cream)))
        .child(v_flex().id("pk-list")
          .on_size_change((size, cx) => {
            this.listHeight = size.height / settings().zoom;
            cx.notify();
          })
          .h(Math.min(340, total))
          .min_h(0)
          .when(fixed, (el) =>
            el.overflow_hidden().on_scroll_wheel((e, cx) => {
              this.scroll = Math.max(0, Math.min(this.scroll - e.delta.y, maxScroll));
              while (this.at < pickable.length - 1 && tops[rows.indexOf(pickable[this.at])] < this.scroll) this.at++;
              while (this.at > 0 && tops[rows.indexOf(pickable[this.at])] + (H[pickable[this.at].kind] ?? 32) > this.scroll + height) this.at--;
              cx.notify();
            }))
          .children(rows.map((r, i) => (visible(i) ? place(row(r), i) : null)).filter(Boolean))));
  }
}
