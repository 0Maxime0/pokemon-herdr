import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, run, openOverlay, theme, window, shared, layout, settings } from "herdr";

// Kanto MK-I Gen 1 Pokedex Tab Deck palette
const C = {
  crimson: "#b81933",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  crimsonHover: "#9e152c",
  key: "#252a30",
  keyHi: "#3b424b",
  keyEdge: "#14171b",
  ivory: "#f8f2e4",
  ivoryHover: "#ffffff",
  ivoryEdge: "#c9c0ae",
  lcd: "#d6ecb6",
  ink: "#173026",
  inkSoft: "#426354",
  cyan: "#2cc8ff",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
  creamSoft: "#f5c2ca",
};

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class Tabs extends View {
  init() {
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  render() {
    const t = theme();
    const space = spaces().find(p => p.active);
    const shown = space?.tabs ?? [];
    const active = shown.findIndex(tab => tab.active);
    const selected = shown[active]?.id;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const stop = (_e, cx) => cx.stop_propagation();
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    const screenNode = find(root?.root ?? root, "screen");
    const activeScreenId = screenNode?.active ?? "work-body";
    const inWorkspace = activeScreenId === "work-body";
    const ensureWorkspace = () => {
      if (!inWorkspace) run("layout.select", { stack: "screen", child: "work-body" });
    };

    // Tactile charcoal hardware icon button (+, window controls) — Family A MD
    const hardwareIconBtn = (id, label, action, danger = false, tip = null) => div().id(id)
      .size(28).flex_none().flex().items_center().justify_center().rounded(5)
      .bg(C.key).border_1().border_color(C.keyEdge).border_b(2).shadow_xs()
      .text_color(C.ivory).cursor_pointer()
      .when(Boolean(tip), el => el.tooltip(tip))
      .hover(s => s.bg(danger ? C.ledRed : C.keyHi).border_color(danger ? C.crimsonDeep : C.cyan).text_color("#ffffff"))
      .on_mouse_down("left", stop).on_click(action).child(label);

    const prefix = Boolean(shared("prefix.armed"));
    const item = (c, i) => {
      const program = panes().find(p => p.tab === c.id && p.program?.agent)?.program ?? panes().find(p => p.tab === c.id)?.program;
      const name = /^tb\d+$/.test(c.name) ? program?.name ?? "Terminal" : c.name;
      return v_flex().id(`tab-${c.id}`).h(34).flex_none().overflow_hidden().rounded(6)
        .when(i <= active, el => el.on_size_change((_size, cx) => { this.scroll.scroll_to_item(active); cx.notify(); }))
        .border_1().border_color(c.active ? (prefix ? C.cyan : C.crimsonDeep) : C.crimsonDeep)
        .border_b(c.active ? 2 : 1.5)
        .bg(c.active ? C.ivory : C.crimsonDark)
        .when(c.active, el => el.shadow_sm())
        .cursor_pointer()
        .hover(s => s.bg(c.active ? C.ivoryHover : C.crimsonHover).border_color(c.active ? (prefix ? C.cyan : C.crimsonDeep) : C.crimsonHi))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          ensureWorkspace();
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex(x => x.id === c.id) + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        // Top optical accent edge on active cartridge tab (softens when a full-screen Silph OS mode is showing)
        .child(div().h(2.5).w_full().flex_none().bg(c.active ? (prefix ? C.ledAmber : inWorkspace ? C.cyan : C.cyan + "66") : C.crimsonHi + "33"))
        .child(h_flex().flex_1().px(11).gap(7).items_center().text_size(12.5)
          .text_color(c.active ? C.ink : C.ivory)
          .when(Boolean(program?.icon), el => el.child(program.tint
            ? svg(program.icon).size(13).flex_none().text_color(c.active ? C.inkSoft : C.creamSoft)
            : image(program.icon).size(14).flex_none()))
          .child(div().max_w(170).truncate().when(c.active, el => el.font_semibold()).child(c.zoomed ? `${name} Z` : name))
          .when(c.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(c.active ? "#0d8cb8" : C.cyan).spin(900)))
          .when(c.status === "blocked" || c.status === "done", el => el.child(div().size(7).rounded(4).bg(c.status === "blocked" ? C.ledAmber : C.ledGreen)))
          .when(c.active, el => el.child(div().id(`close-${c.id}`).size(18).flex().items_center().justify_center().rounded(4)
            .text_color(C.inkSoft).hover(s => s.bg(C.crimson + "22").text_color(C.crimson))
            .on_mouse_down("left", stop)
            .on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); })
            .child(svg("mods/pane/close.svg").size(11)))));
    };

    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 10;
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    this.syncPanel(space, panel, body, enabled);

    // Tactile charcoal hardware panel buttons (FILES, CHANGES) — Family A MD
    const panelButton = (id, label, icon) => {
      const on = inWorkspace && panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(28).px(10).gap(6).flex_none().items_center().rounded(5)
        .text_size(11.5).font_semibold().cursor_pointer()
        .border_1().border_color(on ? C.cyan : C.keyEdge).border_b(2).shadow_xs()
        .bg(on ? C.ivory : C.key).text_color(on ? C.ink : C.ivory)
        .hover(s => s.bg(on ? C.ivoryHover : C.keyHi).border_color(C.cyan))
        .on_mouse_down("left", stop)
        .on_click(() => {
          ensureWorkspace();
          if (on) run("layout.hide", { id: "panel" });
          else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
        })
        .when(on, el => el.child(div().size(5).rounded(3).bg(C.cyan).flex_none()))
        .child(svg(icon).size(13).flex_none().text_color(on ? C.ink : C.creamSoft))
        .child(label.toUpperCase());
    };

    return v_flex().size_full().min_w(0).bg(C.crimson)
      // Top specular lacquer edge
      .child(div().h(1.5).w_full().flex_none().bg(C.crimsonHi).opacity(0.7))
      .child(h_flex().flex_1().min_w(0).px(10).pl(lightsPadding).gap(6).items_center()
        .border_b(2).border_color(C.crimsonDeep)
        .on_mouse_up("left", () => { this.pressed = null; })
        .on_scroll_wheel(e => { if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next"); })
        .child(h_flex().id("tab-scroll").flex_1().min_w(0).h_full().items_center().gap(5).overflow_x_scrollbar().track_scroll(this.scroll)
          .on_size_change((_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } })
          .children(shown.map(item)))
        .child(hardwareIconBtn("tab-new", div().text_size(15).font_semibold().child("+"),
          () => { ensureWorkspace(); openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 }); }, false, "New terminal or agent"))
        .when(enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
        .when(enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))
        .when(w?.buttons, el => el
          .child(div().w(1).h(18).mx(2).bg(C.crimsonDeep))
          .child(hardwareIconBtn("minimize", w.platform === "windows" ? svg("mods/pokedex-tabs/win-min.svg").size(15) : "\u2212", () => run("window.minimize"), false, "Minimize"))
          .child(hardwareIconBtn("maximize", w.platform === "windows" ? svg(`mods/pokedex-tabs/${w.maximized ? "win-restore" : "win-max"}.svg`).size(15) : "\u25a1", () => run("window.maximize"), false, w.maximized ? "Restore" : "Maximize"))
          .child(hardwareIconBtn("close-window", w.platform === "windows" ? svg("mods/pokedex-tabs/win-close.svg").size(15) : svg("mods/pane/close.svg").size(12), () => run("window.close"), true, "Close window"))));
  }
}
