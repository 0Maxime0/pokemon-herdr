import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, closeOverlay } from "herdr";
import { game, throwRate, nameOf, ITEMS, ENCOUNTER_MS, WILD_MAX } from "./game.js";
import { call } from "./server.js";

// Kanto MK-I Wild Battle Arena palette
const C = {
  crimson: "#c41e3a",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  bezelHi: "#f8f4ea",
  key: "#252a30",
  keyHi: "#3b424b",
  keyEdge: "#14171b",
  screenDeep: "#0e1a15",
  screen: "#13221c",
  panel: "#192e25",
  raised: "#234033",
  line: "#2b4d3e",
  lcd: "#d6ecb6",
  lcdShade: "#b5d191",
  ink: "#173026",
  cream: "#f8f2e4",
  creamSoft: "#f5c2ca",
  cyan: "#2cc8ff",
  lensRim: "#0c6ba3",
  lensGlint: "#e8fbff",
  muted: "#96b0a0",
  dim: "#658072",
  gold: "#f0c75e",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
};
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";

const SAY = {
  caught: (n) => `Gotcha! ${n} was caught!`,
  missed: (n) => `Oh no! ${n} broke free!`,
  fled: (n) => `${n} fled into the tall grass!`,
  left: (n) => `You left ${n} in the grass.`,
  gone: () => "The wild Pokemon is gone.",
  empty: () => "No balls of that kind left.",
};
const BALL = {
  poke: { name: "Poke Ball", icon: `${ART}/pokeball.svg`, accent: C.crimsonHi },
  great: { name: ITEMS.great.name, icon: `${ART}/greatball.svg`, accent: C.cyan },
  ultra: { name: ITEMS.ultra.name, icon: `${ART}/ultraball.svg`, accent: C.gold },
};
const same = (a, b) => a && b && a.id === b.id && a.at === b.at;

export default class PokedexEncounter extends View {
  init() {
    this.pick = null;
    this.result = null;
    this.last = null;
  }

  queue() {
    return game().wild.filter((e) => e.staying || Date.now() - e.at <= ENCOUNTER_MS);
  }

  miniLens() {
    return div().size(24).flex_none().rounded(12).bg(C.crimsonDeep).p(2)
      .child(div().size_full().rounded(10).bg(C.bezelHi).p(1.5)
        .child(div().size_full().rounded(8).bg(C.lensRim).p(1.5)
          .child(div().relative().size_full().rounded(7).bg(C.cyan)
            .child(div().absolute().top(1.5).left(2).w(4.5).h(3).rounded(3).bg(C.lensGlint)))));
  }

  ballButton(id, ballKey, count, odds, onClick, primary, disabled = false) {
    const meta = BALL[ballKey];
    if (disabled) {
      return h_flex().id(id).w_full().h(36).px(10).gap(8).items_center().rounded(6)
        .bg(C.screen).border_1().border_color(C.line + "55").opacity(0.45)
        .child(image(meta.icon).size(18).flex_none())
        .child(div().flex_1().text_size(12).text_color(C.muted).child(`${meta.name} \u00d70`))
        .child(div().text_size(11).text_color(C.dim).child(odds));
    }
    return h_flex().id(id).w_full().h(36).px(10).gap(8).items_center().rounded(6)
      .bg(primary ? C.lcd : C.panel).border_1().border_color(primary ? C.lcd : meta.accent + "77")
      .border_b(2).cursor_pointer()
      .hover(el => el.bg(primary ? C.cyan : C.raised).border_color(C.cyan))
      .on_click(onClick)
      .child(image(meta.icon).size(19).flex_none())
      .child(div().flex_1().text_size(12.5).font_semibold().text_color(primary ? C.ink : C.cream).child(meta.name))
      .child(div().px(5).py(1).rounded(3).bg(primary ? C.ink + "1f" : C.screenDeep)
        .font_family(PIXEL).text_size(11).text_color(primary ? C.ink : C.cream).child(`\u00d7${count}`))
      .child(div().px(6).py(1).rounded(3).bg(primary ? C.ink : C.screenDeep)
        .font_family(PIXEL).text_size(11).text_color(primary ? C.lcd : meta.accent).child(odds));
  }

  actionButton(id, label, onClick, primary = true) {
    return div().id(id).w_full().h(36).flex().items_center().justify_center().rounded(6)
      .bg(primary ? C.lcd : C.panel).border_1().border_color(primary ? C.lcd : C.line).border_b(2)
      .text_color(primary ? C.ink : C.cream).text_size(13).font_semibold().cursor_pointer()
      .hover(el => el.bg(primary ? C.cyan : C.raised).border_color(C.cyan)).on_click(onClick).child(label);
  }

  link(id, label, onClick) {
    return div().id(id).h(26).px(12).flex().items_center().justify_center().rounded(5)
      .text_size(11.5).text_color(C.muted).cursor_pointer()
      .hover(el => el.bg(C.panel).text_color(C.cream)).on_click(onClick).child(label);
  }

  grass(list, e) {
    return h_flex().w_full().gap(6).justify_center()
      .children(list.map((w, i) => {
        const active = same(w, e);
        return div().id(`wild-${i}`).relative().size(48).flex_none().flex().items_center().justify_center()
          .rounded(6).bg(active ? C.raised : C.panel)
          .border_1().border_color(active ? C.cyan : C.line)
          .when(!active, el => el.opacity(0.65)).cursor_pointer()
          .hover(el => el.bg(C.raised).border_color(C.cyan).opacity(1))
          .tooltip(`${nameOf(w.id)}${w.weak ? ` \u00b7 weakened x${w.weak}` : ""}`)
          .on_click((_ev, cx) => { this.pick = { id: w.id, at: w.at }; this.result = null; this.error = null; cx.notify(); })
          .child(image(`mods/pokedex-agents/pokemon/${w.id}.png`).size(42))
          .when(Boolean(w.weak), el => el.child(div().absolute().top(2).right(2).size(6).rounded(3).bg(C.gold)));
      }));
  }

  render() {
    const overlay = props()?.overlay;
    const close = () => overlay && closeOverlay(overlay);
    const list = this.queue();
    const e = list.find((w) => same(w, this.pick)) ?? list[0] ?? null;
    const index = e ? list.findIndex((w) => same(w, e)) : -1;
    const ended = this.result && !["missed", "empty"].includes(this.result) && this.last;
    const shown = ended ? this.last : e;
    const name = shown ? nameOf(shown.id) : "";
    const bag = game().bag;
    const left = { poke: e?.balls ?? 0, great: bag.great ?? 0, ultra: bag.ultra ?? 0 };
    const odds = (ball) => e ? `${Math.round(throwRate(e, ball) * 100)}%` : "";
    const act = (action, ...args) => (_ev, cx) => {
      if (this.busy || index < 0) return;
      this.busy = true;
      this.last = e;
      this.pick = null;
      cx.spawn(async (cx) => {
        try {
          const r = await call(action, ...args, index);
          this.result = action === "runAway" ? "left" : r;
          if (r === "missed" || r === "empty") this.pick = { id: e.id, at: e.at };
          this.error = null;
        } catch (error) { this.error = error.message; }
        this.busy = false;
        cx.notify();
      });
    };
    const status = this.error ? this.error
      : this.result ? SAY[this.result](name)
      : e ? `Base catch rate ${odds("poke")} with a Poke Ball` : "";

    return v_flex().id("pokedex-encounter").size_full().overflow_hidden()
      .bg(C.screenDeep).border(3).border_color(C.crimson).rounded(10)
      .text_color(C.cream).font_family("Geist")
      // Crimson Hardware Top Lid
      .child(v_flex().flex_none().bg(C.crimson).border_b(2).border_color(C.crimsonDeep)
        .child(div().h(1.5).w_full().bg(C.crimsonHi).opacity(0.75))
        .child(h_flex().h(40).px(12).gap(8).items_center()
          .child(this.miniLens())
          .child(div().flex_1().font_family(PIXEL).text_size(16).text_color(C.cream).child("WILD ENCOUNTER"))
          .child(div().px(6).py(2).rounded(4).bg(C.crimsonDark).border_1().border_color(C.crimsonDeep)
            .font_family(PIXEL).text_size(11).text_color(list.length ? C.ledAmber : C.creamSoft).child(`${list.length}/${WILD_MAX}`))
          .when(Boolean(overlay), el => el.child(div().id("enc-x").size(24).flex().items_center().justify_center()
            .rounded(4).bg(C.key).border_1().border_color(C.keyEdge).cursor_pointer()
            .hover(el => el.bg(C.ledRed)).on_click(close)
            .child(svg("mods/pane/close.svg").size(11).text_color(C.cream))))))
      // Battle Arena Body
      .child(v_flex().flex_1().min_h(0).p(12).gap(8).items_center()
        .when(list.length > 1, el => el.child(this.grass(list, ended ? null : e)))
        // Classic Battle Arena Screen
        .when(Boolean(shown), el => el.child(v_flex().w_full().p(10).gap(5).items_center().rounded(8)
          .bg(C.lcd).border_2().border_color(C.line).shadow_sm()
          .child(h_flex().w_full().items_center().justify_between()
            .child(div().font_family(PIXEL).text_size(16).text_color(C.ink).child(`WILD ${name.toUpperCase()}`))
            .child(div().px(5).py(1).rounded(3).bg(C.ink).font_family(PIXEL).text_size(11).text_color(C.lcd)
              .child(`#${String(shown.id).padStart(3, "0")}`)))
          // Arena stage with ground pad + bobbing Pokemon
          .child(div().relative().w_full().h(102).flex().items_center().justify_center().overflow_hidden()
            .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(88).opacity(0.9))
            .child(div().absolute().bottom(8).w(140).h(24).rounded(12).bg(C.lcdShade).border_1().border_color(C.ink + "33"))
            .child(image(`mods/pokedex-agents/pokemon/${shown.id}.png`).size(92).mb(6)
              .when(this.result === "caught" && Boolean(ended), el => el.opacity(0.3))
              .when(!ended, el => el.loop("top", { from: 0, to: -4, period: 850 }))))
          // Weakening charge meter
          .when(Boolean(e) && !ended, el => el.child(h_flex().w_full().items_center().justify_between().pt(2)
            .child(div().text_size(10.5).font_semibold().text_color(C.ink + "bb")
              .child(e.weak ? `WEAKENED \u00d7${e.weak} (+${e.weak * 25}% ODDS)` : "FINISH AGENT TASKS TO WEAKEN"))
            .child(h_flex().gap(3)
              .children([1, 2, 3].map(n => div().w(14).h(5).rounded(2)
                .bg((e.weak ?? 0) >= n ? C.crimson : C.ink + "24"))))))))
        // Empty tall grass state
        .when(!shown, el => el.child(v_flex().flex_1().w_full().items_center().justify_center().gap(10).p(16)
          .rounded(8).bg(C.panel).border_1().border_color(C.line)
          .child(div().size(64).rounded(32).bg(C.screen).border_1().border_color(C.line).flex().items_center().justify_center()
            .child(image(`${ART}/pokeball.svg`).size(34).opacity(0.75)))
          .child(div().font_family(PIXEL).text_size(18).text_color(C.cream).child("NOTHING IN THE GRASS"))
          .child(div().text_size(12).text_color(C.muted).child("Finished agent tasks have a 15% chance to draw a wild Pokemon here for 24h."))))
        // Battle status readout box
        .when(Boolean(status), el => el.child(h_flex().w_full().px(10).py(7).rounded(6).bg(C.panel).border_1().border_color(
          this.result === "caught" ? C.ledGreen : this.error ? C.ledRed : C.line)
          .child(div().flex_1().text_size(12).font_semibold()
            .text_color(this.result === "caught" ? C.ledGreen : this.error ? C.ledRed : C.cream).child(status))))
        .when(Boolean(shown), el => el.child(div().flex_1()))
        // Throw buttons / Next / Close
        .child(v_flex().w_full().gap(6)
          .when(Boolean(e) && !ended, el => el
            .children(["poke", "great", "ultra"].map((ball) => this.ballButton(`enc-${ball}`, ball,
              left[ball], odds(ball), act("throwBall", ball), ball === "poke", left[ball] < 1)))
            .child(this.link("enc-run", "Run away", act("runAway"))))
          .when(Boolean(ended) && Boolean(e), el => el.child(this.actionButton("enc-next", `Next: ${nameOf(e.id)}`,
            (_ev, cx) => { this.result = null; this.last = null; cx.notify(); }, true)))
          .when(!e || Boolean(ended), el => el.child(this.actionButton("enc-close", "Close", close, !e)))));
  }
}
