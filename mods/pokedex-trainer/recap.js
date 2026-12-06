// The daily recap: the last day the person worked, opened once on the first look of a new day by
// pokedex-agents (props {recap: "YYYY-MM-DD"}). Reads that day's private stats from the local save
// (g.stats.days), its catches from the Pokedex entries (g.dex) and the streak as the server sees it.
import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared } from "herdr";
import { streakNow } from "./server.js";
import { nameOf, partyOf, progress } from "./game.js";

const C = {
  surface: "#0c1713", header: "#13231d", screen: "#13221c", panel: "#182c24", line: "#2b4d3e", lineSoft: "#1e362c",
  frame: "#356352", crimson: "#c41e3a", crimsonHi: "#e8475f", lcd: "#d6ecb6", ink: "#173026", cream: "#f8f2e4",
  cyan: "#2cc8ff", muted: "#90ab9c", gold: "#f0c75e", green: "#4ce68a",
};
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";
const MAX_CATCHES = 6;

export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Spelled out by hand: Herdr's JavaScript ignores toLocaleDateString's options.
const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const spelled = (key) => { const [y, m, d] = key.split("-").map(Number); return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d} ${MONTHS[m - 1]}`; };
// PokeAPI sprites carry a wide transparent margin: draw them larger than their box and let it crop.
const art = (id, shiny, box) => div().size(box).flex_none().overflow_hidden().flex().items_center().justify_center()
  .child(image(`mods/pokedex-agents/pokemon/${shiny ? "shiny/" : ""}${id}.png`).size(Math.round(box * 1.6)).flex_none());

function hours(ms) {
  const m = Math.round((ms ?? 0) / 60000);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}

// The last day before today with a finished turn, or null.
export function recapDay(g, today = dayKey(new Date())) {
  return Object.keys(g.stats?.days ?? {}).filter((k) => k < today && g.stats.days[k].turns > 0).sort().pop() ?? null;
}

const stat = (label, value, color = C.cream) => v_flex().flex_1().min_w(0).py(7).px(8).gap(3).rounded(6)
  .bg(C.panel).border_1().border_color(C.line)
  .child(div().font_family(PIXEL).text_size(19).line_height("19px").text_color(color).child(String(value)))
  .child(div().truncate().text_size(10).font_semibold().text_color(C.muted).child(label));

export function recapView(g, key, close) {
  const d = { turns: 0, ms: 0, xp: 0, seen: 0, caught: 0, fled: 0, quests: 0, silver: 0, gold: 0, commit: 0, green: 0, merged: 0, ...g.stats?.days?.[key] };
  const shiny = shared("pokedex.game")?.shiny ?? [];
  const caught = Object.entries(g.dex ?? {}).filter(([, e]) => e?.at && dayKey(new Date(e.at)) === key).map(([id]) => Number(id));
  const lead = partyOf(g)[0];
  const streak = streakNow(g);
  const results = [d.commit && `${d.commit} commit${d.commit > 1 ? "s" : ""}`, d.green && `${d.green} green run${d.green > 1 ? "s" : ""}`,
    d.merged && `${d.merged} merge${d.merged > 1 ? "s" : ""}`].filter(Boolean).join(" \u00b7 ");
  const wild = [`${d.seen} seen`, `${d.caught} caught`, d.fled && `${d.fled} fled`].filter(Boolean).join(" \u00b7 ");

  return v_flex().size_full().overflow_hidden().bg(C.surface).border(1.5).border_color(C.frame).rounded(10).shadow_lg()
    .text_color(C.cream).font_family("Geist")
    .child(div().h(2).w_full().flex_none().bg(C.cyan))
    .child(h_flex().h(44).px(14).gap(8).flex_none().items_center().bg(C.header).border_b(1).border_color(C.lineSoft)
      .child(image(`${ART}/pokeball.svg`).size(16).flex_none())
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(div().truncate().font_family(PIXEL).text_size(17).line_height("17px").child("TRAINER'S LOG"))
        .child(div().truncate().text_size(10).font_semibold().text_color(C.muted).child(spelled(key))))
      .child(div().id("recap-close").size(26).flex_none().flex().items_center().justify_center().rounded(4)
        .bg(C.panel).border_1().border_color(C.line).cursor_pointer().tooltip("Close (Esc)")
        .hover((el) => el.bg(C.crimson).border_color(C.crimsonHi))
        .on_click(close)
        .child(svg("mods/pane/close.svg").size(12).text_color(C.cream))))
    .child(v_flex().id("recap-body").flex_1().min_h(0).p(12).gap(8).overflow_y_scrollbar()
      .child(h_flex().flex_none().gap(6)
        .child(stat("TURNS", d.turns))
        .child(stat("AT WORK", hours(d.ms)))
        .child(stat("XP EARNED", d.xp, C.gold))
        .child(stat("QUESTS", d.quests, d.gold ? C.gold : C.cream)))
      .child(h_flex().flex_none().gap(6)
        .child(stat("STREAK", `${streak}D`, streak > 0 ? C.green : C.muted))
        .child(stat("WILD", wild || "none", C.lcd)))
      .when(Boolean(results), (el) => el.child(div().flex_none().px(2).text_size(11.5).text_color(C.lcd).child(results)))
      .when(Boolean(lead), (el) => {
        const { into } = progress(lead.xp);
        return el.child(h_flex().flex_none().p(8).gap(10).items_center().rounded(6).bg(C.panel).border_1().border_color(C.line)
          .child(art(lead.id, shiny.includes(lead.id), 48))
          .child(v_flex().flex_1().min_w(0).gap(4)
            .child(h_flex().gap(6).items_center()
              .child(div().font_family(PIXEL).text_size(13).child(nameOf(lead.id).toUpperCase()))
              .child(div().text_size(11).text_color(C.muted).child(`LEAD \u00b7 Lv${lead.level}`)))
            .child(div().h(5).w_full().rounded(3).bg(C.screen).overflow_hidden()
              .child(div().h_full().rounded(3).bg(C.cyan).w(`${Math.round(into * 100)}%`)))));
      })
      .child(div().flex_none().font_family(PIXEL).text_size(12).text_color(C.lcd).child(caught.length ? "NEW IN THE POKEDEX" : "NO NEW CATCHES"))
      .when(caught.length > 0, (el) => el.child(h_flex().flex_none().gap(6).children(caught.slice(0, MAX_CATCHES).map((id) =>
        v_flex().w(58).py(4).flex_none().items_center().gap(1).rounded(5).bg(C.screen).border_1().border_color(shiny.includes(id) ? C.gold : C.line)
          .child(art(id, shiny.includes(id), 40))
          .child(div().max_w_full().truncate().text_size(9).font_semibold().child(nameOf(id)))))
        .when(caught.length > MAX_CATCHES, (row) => row.child(div().text_size(11).text_color(C.muted).child(`+${caught.length - MAX_CATCHES}`))))));
}
