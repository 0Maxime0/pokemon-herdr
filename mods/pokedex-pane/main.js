// Modified from Herdr's shipped mod (Apache License 2.0, see LICENSE): Kanto MK-I telemetry visor header.
// Shows the program's icon, project mascot, focused LED, program cartridge badge, normalized folder, git branch,
// live status pill, and hover split/zoom/close buttons.

import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, agents, shared, props, run, theme, home, hc } from "herdr";

const PX = "PxPlus IBM VGA 8x16";
const C = {
  screenDeep: "#0e1a15",
  screen: "#14251e",
  panel: "#1c3329",
  raised: "#264437",
  line: "#2b4d3e",
  lineDim: "#1f372d",
  lcd: "#d6ecb6",
  ink: "#173026",
  cream: "#f8f2e4",
  muted: "#9bb5a5",
  cyan: "#2cc8ff",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
  gold: "#f0c75e",
};
const BADGE = { working: "BUSY", blocked: "NEEDS YOU", done: "DONE", idle: "IDLE" };

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

function partner(pane) {
  const a = agents().find((x) => x.pane === pane);
  if (!a?.space_name) return null;
  const key = shared("pokedex.spaceKeys")?.[a.space] ?? (shared("pokedex.projects") ?? {})[a.space_name] ?? a.space_name;
  const id = (shared("pokedex.partners") ?? {})[(shared("pokedex.keys") ?? {})[key] ?? key];
  if (!Number.isInteger(id)) return null;
  const shiny = (shared("pokedex.game")?.shiny ?? []).includes(id);
  return div().relative().size(22).flex_none().rounded(4).bg(C.panel).border_1().border_color(shiny ? C.gold : C.line)
    .overflow_hidden().flex().items_center().justify_center()
    .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(id) ? "shiny/" : ""}${id}.png`).size(26).flex_none())
    .when(shiny, (el) => el.child(div().absolute().top(-2).right(0).text_size(9).font_bold().text_color(C.gold)
      .child("\u2726").loop("opacity", { from: 0.3, to: 1, period: 1400 })));
}

// Normalize both POSIX `/` and Windows `\` paths against the user's home folder.
function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  const normCwd = cwd.replace(/\\/g, "/");
  const normH = h.replace(/\\/g, "/").replace(/\/+$/, "");
  if (normCwd.toLowerCase() === normH.toLowerCase()) return "~";
  if (normCwd.toLowerCase().startsWith((normH + "/").toLowerCase())) {
    return "~" + normCwd.slice(normH.length);
  }
  return normCwd;
}

export default class Pane extends View {
  init() { this.hovered = false; }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  button(id, iconName, tip, command, args, danger = false) {
    return div()
      .id(id)
      .size(24)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .rounded(4)
      .border_1()
      .border_color(C.line)
      .bg("#182c24")
      .text_color(C.cream)
      .cursor_pointer()
      .tooltip(tip)
      .hover((s) => s.bg(danger ? C.ledRed : C.cyan).border_color(danger ? C.ledRed : C.cyan).text_color(danger ? "#ffffff" : C.ink))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        run(command, args);
      })
      .child(svg(`mods/pokedex-pane/${iconName}.svg`).size(12));
  }

  statusPill(st) {
    const label = BADGE[st] ?? st.toUpperCase();
    if (st === "working") {
      return h_flex().flex_none().h(20).px(7).gap(5).items_center().rounded(4)
        .bg("#0c2b36").border_1().border_color(C.cyan + "aa")
        .child(svg("mods/workspace-chrome/spinner.svg").size(10).flex_none().text_color(C.cyan).spin(900))
        .child(div().font_family(PX).text_size(12).line_height("12px").text_color(C.cyan).child(label));
    }
    if (st === "blocked") {
      return h_flex().flex_none().h(20).px(7).gap(5).items_center().rounded(4)
        .bg("#3d121d").border_1().border_color(C.ledRed)
        .loop("opacity", { from: 0.65, to: 1, period: 800 })
        .child(div().size(6).rounded(3).bg(C.ledAmber))
        .child(div().font_family(PX).text_size(12).line_height("12px").text_color(C.ledAmber).child(label));
    }
    if (st === "done") {
      return h_flex().flex_none().h(20).px(7).gap(4).items_center().rounded(4)
        .bg("#123322").border_1().border_color(C.ledGreen + "aa")
        .child(div().text_size(10).text_color(C.ledGreen).child("\u2726"))
        .child(div().font_family(PX).text_size(12).line_height("12px").text_color(C.ledGreen).child(label));
    }
    return h_flex().flex_none().h(20).px(7).gap(4).items_center().rounded(4)
      .bg(C.panel).border_1().border_color(C.lineDim)
      .child(div().size(5).rounded(3).border_1().border_color(C.muted))
      .child(div().font_family(PX).text_size(12).line_height("12px").text_color(C.muted).child(label));
  }

  render(cx) {
    const p = this.me();
    if (!p) return div();
    const name = ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    const pic = icon(p.program, 13, p.focused ? C.cyan : C.muted);
    const st = p.status;
    const pane = p.pane;
    const mascot = partner(pane);
    return h_flex()
      .id(`pane-head-${pane}`)
      .size_full()
      .px(10)
      .gap(8)
      .items_center()
      .bg(p.focused ? C.screen : C.screenDeep)
      .border_b(1.5)
      .border_color(p.focused ? C.line : C.lineDim)
      .font_family("Geist")
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click((_e, cx) => {
        const address = p.terminal;
        if (p.focused && st === "done" && address) cx.spawn(async () => {
          try {
            const t = JSON.parse((await hc(["get", address, "--json"])).stdout);
            if (t.status?.state === "done" && Number.isInteger(t.turn)) await hc(["label", address, `herdr.seen=${t.turn}`]);
          } catch {}
        });
        run("pane.focus", { pane });
      })
      // Focus jewel LED
      .child(div().size(7).flex_none().rounded(4).bg(p.focused ? C.cyan : C.line))
      .when(Boolean(mascot), (el) => el.child(mascot))
      .when(Boolean(pic), (el) => el.child(pic))
      // Program cartridge nameplate
      .child(h_flex().flex_none().max_w(220).h(20).px(6).items_center().rounded(3)
        .bg(p.focused ? C.lcd : C.panel).border_1().border_color(p.focused ? C.lcd : C.line)
        .child(div().min_w(0).truncate().font_family(PX).text_size(13).line_height("13px")
          .text_color(p.focused ? C.ink : C.lcd).child(name.toUpperCase())))
      // Clean normalized folder path
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(p.focused ? C.cream + "d4" : C.muted).child(folder(p.cwd)))
      // Git branch telemetry badge
      .when(Boolean(p.branch), el => el.child(h_flex().flex_none().max_w(180).h(20).px(7).items_center().rounded(4)
        .bg(C.screenDeep).border_1().border_color(C.line)
        .child(div().truncate().text_size(11).font_semibold().text_color(C.cyan).child(`\u2387 ${p.branch}`))))
      // Status telemetry pill
      .when(Boolean(st), el => el.child(this.statusPill(st)))
      // Hover controls
      .when(this.hovered, el => el
        .child(h_flex().flex_none().gap(4).items_center()
          .child(this.button(`ph-r-${pane}`, "split-right", "Split right", "pane.split", { direction: "right", pane }))
          .child(this.button(`ph-d-${pane}`, "split-down", "Split down", "pane.split", { direction: "down", pane }))
          .child(this.button(`ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", p.zoomed ? "Unzoom pane" : "Zoom pane", "pane.zoom", { pane }))
          .child(this.button(`ph-x-${pane}`, "close", "Close pane", "pane.close", { pane }, true))));
  }
}
