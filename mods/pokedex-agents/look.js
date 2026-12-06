// The Kanto MK-I look of the agents list, its tiles and its party popup: palette, type and small marks.
import { div, image, svg } from "gpui-kit";
import { h_flex } from "gpui-base";

// Kanto MK-I Gen 1 Pokedex palette
export const HOUSING = "#9c142b";
export const HOUSING_DARK = "#7a0e22";
export const EDGE = "#4d0815";
export const HOUSING_HI = "#e8475f";
export const KEY = "#252a30";
export const KEY_HOVER = "#333a43";
export const KEY_EDGE = "#14171b";
export const LCD = "#d6ecb6";
export const LCD_HI = "#e9f7d4";
export const LCD_STRIP = "#c0da9b";
export const SCREEN = "#173026";
export const SCREEN_DEEP = "#0e1a15";
export const SCREEN_PANEL = "#172b22";
export const SCREEN_RAISED = "#223f32";
export const SCREEN_LINE = "#29483b";
export const CYAN = "#2cc8ff";
export const CREAM = "#f8f2e4";
export const CREAM_SOFT = "#f5c2ca";
export const LED_RED = "#e02944";
export const LED_AMBER = "#ffc845";
export const LED_GREEN = "#4ce68a";
export const GOLD = "#f0c75e";
export const ART = "mods/pokedex-console/art";

export const INK = { soft: SCREEN + "b8", dim: SCREEN + "85", line: SCREEN + "55", wash: SCREEN + "14" };
export const LABEL = { soft: CREAM + "d4", line: CREAM + "40" };
export const PX = "PxPlus IBM VGA 8x16";

export const sprite = (id, size) => image(`mods/pokedex-agents/pokemon/${id}.png`).w(size).h(size).flex_none();
// Where a remote agent or sub-agent runs: the chip on its tile and on its party row.
export const machineChip = (machine, fill = SCREEN) => h_flex().flex_none().h(13).px(3).gap(2).items_center().rounded(3)
  .bg(fill).text_color(LCD)
  .child(svg("mods/pokedex-spaces/art/server.svg").size(9).flex_none())
  .child(div().max_w(42).truncate().text_size(8.5).font_bold().child(machine));

export function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// An agent's or sub-agent's status: a spinner while it works, NEEDS YOU (or ! when compact), a star when done.
export function statusMark(a, compact = false) {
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
