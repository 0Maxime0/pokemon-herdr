// An agent's party: its sub-agents, from OmO's task store (omo.js) and from hc (terminals with a `parent`),
// drawn as rows under its card and in the party popup.
import { div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, terminals, props, closeOverlay, shared } from "herdr";
import { nameOf } from "./game.js";
import { OMO, speciesOf } from "./omo.js";
import { LANES, laneOf, laneName, laneSpecies, withLanes } from "./lanes.js";
import { openEntry, entryShown } from "./screens.js";
import { SCREEN, SCREEN_DEEP, SCREEN_PANEL, SCREEN_RAISED, SCREEN_LINE, HOUSING, LCD, LCD_HI, CYAN, CREAM, LED_RED, INK, LABEL, PX, ART, sprite, machineChip, duration, statusMark } from "./look.js";

export const FAINT = 0.4; // a fainted sprite's opacity, as on its Pokedex entry
// OmO sub-agents (see omo.js): each shows as the Pokemon of its role, out of its Poke Ball.
export const partyOf = (a) => shared(OMO)?.[a.address] ?? [];
export const PARTY_STATUS = { running: "working", blocked: "blocked", completed: "done", failed: "fainted", cancelled: "fainted", lost: "fainted", killed: "fainted", error: "fainted" };
export const partyStatus = (c) => PARTY_STATUS[c.status] ?? "idle";
export const partyWord = (c) => {
  if (c.lost) return "LOST";
  const w = ({ working: "WORKING", blocked: "NEEDS YOU", done: "DONE", fainted: "FAINTED" })[partyStatus(c)] ?? (c.status === "queued" ? "QUEUED" : c.status === "interrupted" ? "STOPPED" : "WAITING");
  return c.kind ? `${w} (${c.kind})` : w;
};

// Sub-agents an agent started with `hc run`, whatever the harness (agy, Claude Code, Codex, OmO...):
// Herdr knows them as terminals with a `parent`. They join the party beside OmO's own task children.
// Their status is their own OSC 7501 report: the state word, plus kind/msg/title/progress in `report`.
// A herdr-neon-ulw lane (see lanes.js) is named after its run and is the Pokemon of its role. One the
// core lost stays in the party, fainted; whatever a lane started stays with its run.
export const HC_STATUS = { working: "running", blocked: "blocked", done: "completed", error: "failed" };
export const LOST_NOTE = "The core lost it (a reboot, a restart or a signal). REVIVE it from its Pokedex entry.";
export function hcParty(all, addr, listed, lanes, level = 0, run = null) {
  return all.filter((k) => k.parent === addr && (k.state === "live" || lanes[k.address]?.lost)).flatMap((k) => {
    const lane = laneOf(k);
    const lost = Boolean(lanes[k.address]?.lost);
    const program = k.template || k.program?.key || null;
    const species = laneSpecies(lane?.role) ?? speciesOf(program);
    const state = listed.get(k.address) ?? k.status;
    const r = (lost ? null : k.report) ?? {};
    const member = { id: k.address, terminal: k.address, name: lane ? laneName(lane) : k.name || k.template || k.program?.name || k.address,
      role: lane?.role ?? program, species, speciesName: nameOf(species), status: lost ? "failed" : HC_STATUS[state] ?? "idle",
      kind: !lost && state === "blocked" ? r.kind ?? null : null, progress: r.progress ?? null,
      summary: lost ? LOST_NOTE : [r.title, r.msg].filter(Boolean).join(" \u00b7 ") || null, done: false, level,
      lane, run: lane?.slug ?? run, lost, machine: k.address.includes("/") ? k.address.split("/")[0] : null };
    return [member, ...hcParty(all, k.address, listed, lanes, level + 1, member.run)];
  });
}
// The lanes terminals() can't describe (see lanes.js), read once per render and merged into its rows.
export const laneRows = (all) => {
  const lanes = shared(LANES) ?? {};
  return { lanes, rows: withLanes(all, lanes) };
};
export const crewOf = (a, crew, listed) => [...hcParty(crew.rows, a.address, listed, crew.lanes), ...partyOf(a)];

export function partyMark(c) {
  if (c.lost) {
    return div().flex_none().px(5).h(16).rounded(3).bg(LED_RED)
      .text_size(10).font_bold().text_color(CREAM).flex().items_center().child("LOST");
  }
  const s = partyStatus(c);
  if (s === "working") return statusMark({ status: "working" });
  if (s === "fainted") {
    return div().size(16).flex_none().rounded(8).bg(SCREEN).flex().items_center().justify_center()
      .text_size(10).font_bold().text_color(LED_RED).child("\u00d7");
  }
  return statusMark({ status: s }, true);
}

export function partyRow(c, trainer, lines, dark = false, name = c.name) {
  const s = partyStatus(c);
  const now = Date.now();
  const when = c.startedAt ? duration((c.endedAt ?? now) - c.startedAt) : null;
  return h_flex()
    .pl(dark ? 0 : 10)
    .h(26)
    .flex_none()
    .items_center()
    .children(lines.map((l) => div().self_start().mt(-5).w(9).h(18).mr(4).flex_none()
      .when(Boolean(l), (el) => el.border_l(1.5).border_color(dark ? SCREEN_LINE : LABEL.line))
      .when(l === "\u2514" || l === "\u251c", (el) => el.border_b(1.5).rounded_bl(6))))
    .child(h_flex()
      .id(`omo-${c.id}`)
      .flex_1()
      .min_w(0)
      .h(24)
      .pl(4)
      .pr(6)
      .gap(5)
      .items_center()
      .bg(dark ? SCREEN_PANEL : LCD)
      .border(1.5)
      .border_color(entryShown(c) ? CYAN : s === "blocked" || c.lost ? LED_RED : dark ? SCREEN_LINE : SCREEN)
      .rounded(4)
      .text_size(11.5)
      .cursor_pointer()
      .opacity(s === "fainted" && !c.lost ? 0.7 : 1)
      .tooltip(`${c.lane ? `${c.name}\n` : ""}${c.speciesName} \u00b7 ${c.role ?? "sub-agent"} \u00b7 ${partyWord(c)}${c.model ? ` \u00b7 ${c.model}` : ""}${c.machine ? ` \u00b7 on ${c.machine}` : ""}${c.summary ? `\n${c.summary}` : ""}\nClick for its Pokedex entry`)
      .hover((el) => el.bg(dark ? SCREEN_RAISED : LCD_HI).border_color(CYAN))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        if (props()?.party) closeOverlay(props().overlay);
        openEntry(c, trainer);
      })
      .child(image(`${ART}/pokeball.svg`).size(10).flex_none().opacity(s === "fainted" ? 0.5 : 1))
      .child(div().relative().flex_none().child(sprite(c.species, 20).opacity(c.lost ? FAINT : 1))
        .when(s === "working", (el) => el.loop("top", { from: 0, to: -2, period: 900 })))
      .child(div().flex_1().min_w(0).truncate().text_color(dark ? (c.lost ? CREAM + "99" : CREAM) : c.lost ? INK.dim : INK.soft).child(name))
      .when(Boolean(c.machine), (el) => el.child(machineChip(c.machine, dark ? SCREEN_DEEP : SCREEN)))
      .when(Boolean(when), (el) => el.child(div().flex_none().text_size(10).text_color(dark ? "#a8bfb0" : INK.dim).child(when)))
      .child(partyMark(c)));
}

export function partyLines(list) {
  // Whether the branch at depth d goes on below row i: a later row at d before the tree climbs above d.
  const goesOn = (i, d) => {
    for (const n of list.slice(i + 1)) {
      if (n.level < d) return false;
      if (n.level === d) return true;
    }
    return false;
  };
  return list.map((c, i) => {
    const lead = Array.from({ length: c.level }, (_, d) => (goesOn(i, d) ? "\u2502" : ""));
    return [...lead, goesOn(i, c.level) ? "\u251c" : "\u2514"];
  });
}

// A run's header in the party list: its lanes follow, and it turns red while one of them is lost.
export function runHeader(slug, members) {
  const lost = members.filter((c) => c.lost).length;
  return h_flex().h(22).px(6).gap(6).flex_none().items_center()
    .child(div().size(5).rounded(3).flex_none().bg(lost ? LED_RED : CYAN))
    .child(div().flex_none().max_w(180).truncate().font_family(PX).text_size(12).line_height("12px").text_color(LCD)
      .child(`RUN \u00b7 ${slug.toUpperCase()}`))
    .child(div().flex_1().min_w(8).h(1).bg(SCREEN_LINE))
    .child(div().flex_none().font_family(PX).text_size(11).line_height("11px").text_color(lost ? LED_RED : LCD)
      .child(lost ? `${lost} LOST` : String(members.length)));
}

export function partyMenu() {
  const trainer = props().party;
  const a = agents().find((x) => x.address === trainer);
  const list = a ? crewOf(a, laneRows(terminals()), new Map(agents().map((x) => [x.address, x.status]))) : [];
  // herdr-neon-ulw lanes come under their run's header, by their lane name; everyone else keeps the tree.
  const rows = (members, name) => {
    const top = Math.min(...members.map((c) => c.level));
    const lines = partyLines(members.map((c) => ({ level: c.level - top })));
    return members.map((c, i) => partyRow(c, trainer, lines[i].slice(1), true, name(c)));
  };
  const runs = [...new Set(list.map((c) => c.run).filter(Boolean))];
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
    .child(h_flex().px(8).pt(4).pb(4).gap(6).items_center()
      .child(image(`${ART}/pokeball.svg`).size(12).flex_none())
      .child(div().flex_1().min_w(0).truncate().font_family(PX).text_size(12).text_color(CYAN)
        .child(`PARTY \u00b7 ${(a?.space_name || "AGENT").toUpperCase()}`))
      .child(div().flex_none().font_family(PX).text_size(11).text_color(LCD).child(String(list.length))))
    .when(!list.length, (el) => el.child(div().px(8).py(6).text_size(11.5).text_color("#a8bfb0").child("Every sub-agent is back in its Poke Ball.")))
    .child(v_flex().id("party-list").flex_1().min_h(Math.min(280, list.length * 28 + new Set(list.map((c) => c.run).filter(Boolean)).size * 24)).px(2).gap(2).overflow_y_scrollbar()
      .children(rows(list.filter((c) => !c.run), (c) => c.name))
      .children(runs.flatMap((slug) => {
        const members = list.filter((c) => c.run === slug);
        return [runHeader(slug, members), ...rows(members, (c) => (c.lane ? laneName(c.lane, true) : c.name))];
      })));
}
