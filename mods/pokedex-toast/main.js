// Notifications for the Kanto MK-I Pokedex layout. Ordinary notifications use a sleek dark-emerald
// Pokedex card with crimson hardware trim; wild encounters open a refined Gen 1 hardware arrival card
// (smooth pulse, Catch Now / Later actions — and the bottom-right Field HUD keeps the wild Pokemon
// accessible if you dismiss it for later).

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, openOverlay, run, playSound, shared, setShared } from "herdr";

const STRIPE = { error: "#ff4757", warning: "#ffc845", success: "#4ce68a", info: "#2cc8ff" };
const SPRITE = /^mods\/pokedex-agents\/pokemon\/\d+\.png$/;
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";
const C = {
  screenDeep: "#0e1a15",
  screen: "#14251e",
  panel: "#1c3329",
  raised: "#264437",
  line: "#2b4d3e",
  lcd: "#d6ecb6",
  ink: "#173026",
  cream: "#f8f2e4",
  creamSoft: "#f5c2ca",
  muted: "#9bb5a5",
  crimson: "#c41e3a",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  bezelHi: "#f8f4ea",
  lensRim: "#0c6ba3",
  lensGlint: "#e8fbff",
  gold: "#f0c75e",
  cyan: "#2cc8ff",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
  key: "#252a30",
  keyHi: "#3b424b",
  keyEdge: "#14171b",
};

const isEncounter = (p) => SPRITE.test(p.icon ?? "") && /^A wild /.test(p.title ?? "");
// Herdr's own "<agent> needs you" / "<agent> finished" notes: the Field HUD (pokedex-alerts) already shows
// those agents with their Pokemon and Jump / Peek / Pin, so the toast would only repeat it. Herdr still plays
// its sound.
const isAgentNote = (p) => / (needs you|finished)$/.test(p.title ?? "")
  && (!p.action?.name || /^(agent|pane|terminal)\./.test(p.action.name));

// The toasts on screen, as { overlay id: when it goes }, so the Field HUD (pokedex-alerts) can rise above
// them instead of hiding under them. Herdr keeps a toast about 8.5 s unless it sets its own timeout.
const TOASTS = "pokedex.toasts";
const TOAST_MS = 8500;
function track(id, until) {
  const now = Date.now();
  const next = Object.fromEntries(Object.entries(shared(TOASTS) ?? {}).filter(([, t]) => t > now));
  if (until) next[id] = until; else delete next[id];
  setShared(TOASTS, next);
}

export default class PokedexToast extends View {
  init(_props, cx) {
    const p = props() ?? {};
    if (isAgentNote(p)) { closeOverlay(p.overlay); return; }
    if (!isEncounter(p)) {
      track(p.overlay, Date.now() + (p.timeout ?? TOAST_MS));
      return;
    }
    if (!p.window) {
      openOverlay({
        mod: "pokedex-toast", kind: "window", key: "pokedex-wild", width: 452, height: 156,
        props: { title: p.title, body: p.body, icon: p.icon, action: p.action, timeout: p.timeout, window: true },
      });
      closeOverlay(p.overlay);
      return;
    }
    playSound("blocked");
    cx.timer.after(p.timeout ?? 12000, () => closeOverlay(props().overlay));
  }

  open(p) {
    if (isEncounter(p) || p.action?.args?.name === "pokedex-encounter") {
      setShared("pokedex.encounter.req", { seq: Date.now() });
      run("layout.select", { stack: "screen", child: "encounter-screen" });
    } else if (p.action?.name) {
      run(p.action.name, p.action.args ?? {});
    }
    track(p.overlay, 0);
    closeOverlay(p.overlay);
  }

  miniLens() {
    return div().size(18).flex_none().rounded(9).bg(C.crimsonDeep).p(1.5)
      .child(div().size_full().rounded(8).bg(C.bezelHi).p(1.5)
        .child(div().size_full().rounded(6).bg(C.lensRim).p(1)
          .child(div().relative().size_full().rounded(5).bg(C.cyan)
            .child(div().absolute().top(1).left(1).w(3.5).h(2).rounded(2).bg(C.lensGlint)))));
  }

  miniLed(color) {
    return div().size(6).flex_none().rounded(3).bg(C.crimsonDeep).p(1)
      .child(div().size_full().rounded(2).bg(color));
  }

  encounter(p) {
    const name = (p.title ?? "").replace(/^A wild /, "").replace(/ appeared!$/, "");
    return v_flex().id("toast").relative().size_full().rounded(10).bg(C.screenDeep)
      .border_2().border_color(C.crimson).overflow_hidden().font_family("Geist")
      // Crimson Gen 1 Pokédex top lid
      .child(v_flex().flex_none().bg(C.crimson).border_b(1.5).border_color(C.crimsonDeep)
        .child(div().h(1.5).w_full().bg(C.crimsonHi).opacity(0.75))
        .child(h_flex().h(30).px(10).gap(7).items_center()
          .child(this.miniLens())
          .child(h_flex().gap(3).items_center()
            .child(this.miniLed(C.ledRed))
            .child(this.miniLed(C.ledAmber))
            .child(this.miniLed(C.ledGreen)))
          .child(div().flex_1().font_family(PIXEL).text_size(12).text_color(C.cream).child("WILD ENCOUNTER DETECTED"))
          .child(div().id("wild-close").size(20).flex_none().flex().items_center().justify_center()
            .rounded(4).bg(C.key).border_1().border_color(C.keyEdge).cursor_pointer()
            .hover((s) => s.bg(C.ledRed))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click((_e, cx) => { cx.stop_propagation(); closeOverlay(p.overlay); })
            .child(svg("mods/pane/close.svg").size(10).text_color(C.cream)))))
      // Battle arrival card body
      .child(h_flex().flex_1().px(14).gap(14).items_center()
        // Backlit sage-LCD Pokeball battle ring with smooth breathing gold rim
        .child(div().relative().size(84).flex_none().rounded(42).bg(C.lcd)
          .border(2.5).border_color(C.gold).overflow_hidden()
          .flex().items_center().justify_center()
          .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(66).opacity(0.85))
          .child(image(p.icon).size(78).flex_none().loop("top", { from: 0, to: -4, period: 850 })))
        .child(v_flex().flex_1().min_w(0).gap(6)
          .child(v_flex().gap(2)
            .child(div().truncate().font_family(PIXEL).text_size(20).line_height("21px").text_color(C.cream)
              .child(`${name.toUpperCase()} APPEARED!`))
            .child(div().truncate().text_size(11.5).text_color(C.muted)
              .child(p.body ?? "Waiting in the tall grass.")))
          .child(h_flex().gap(8).items_center()
            .child(h_flex().id("wild-catch").h(26).px(10).gap(6).items_center().rounded(4)
              .bg(C.lcd).border_1().border_color("#9eb87e").border_b(2)
              .font_family(PIXEL).text_size(11).line_height("11px").text_color(C.ink).cursor_pointer()
              .hover(s => s.bg(C.cyan).border_color(C.cyan).text_color(C.ink))
              .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
              .on_click((_e, cx) => { cx.stop_propagation(); this.open(p); })
              .child(image(`${ART}/pokeball.svg`).size(13).flex_none())
              .child("CATCH NOW"))
            .child(h_flex().id("wild-later").h(26).px(10).items_center().justify_center().rounded(4)
              .bg("#182c24").border_1().border_color(C.line)
              .font_family(PIXEL).text_size(11).line_height("11px").text_color(C.cream).cursor_pointer()
              .hover(s => s.bg("#223d32").border_color(C.cyan).text_color(C.cream))
              .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
              .on_click((_e, cx) => { cx.stop_propagation(); closeOverlay(p.overlay); })
              .child("LATER")))));
  }

  render() {
    const p = props() ?? {};
    const stripe = STRIPE[p.level] ?? STRIPE.info;
    if (isAgentNote(p)) return div();
    if (isEncounter(p)) return this.encounter(p);
    const login = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    return h_flex()
      .id("toast")
      .size_full()
      .px(12)
      .gap(12)
      .items_center()
      .bg(C.screenDeep)
      .border_2()
      .border_color(C.crimson)
      .border_l(4)
      .rounded(8)
      .shadow_md()
      .font_family("Geist")
      .cursor_pointer()
      .hover((s) => s.bg(C.screen))
      .on_click(() => this.open(p))
      .child(div().size(40).flex_none().rounded(6).bg(C.lcd).border_1().border_color(C.crimsonDeep)
        .flex().items_center().justify_center().overflow_hidden()
        .child(p.icon ? image(p.icon).size(SPRITE.test(p.icon) ? 36 : 18).flex_none() : div().size(10).rounded(5).bg(stripe)))
      .child(
        v_flex()
          .flex_1()
          .gap(2)
          .overflow_hidden()
          .child(h_flex().min_w(0).gap(6).items_center()
            .child(div().size(7).flex_none().rounded(4).bg(stripe))
            .child(div().min_w(0).truncate().font_family(PIXEL).text_size(14).line_height("16px").text_color(C.cream)
              .child((login ? `${login[1]} needs a login: run` : p.title ?? "").toUpperCase())))
          .when(!login && Boolean(p.body), (el) => el.child(div().truncate().text_size(12).text_color(C.muted).child(p.body ?? "")))
          .when(Boolean(login), (el) => el.child(h_flex().gap(8).items_center()
            .child(div().flex_1().min_w(0).truncate().tooltip(command).text_size(12).text_color(C.muted).child(command))
            .child(div().id("toast-login-copy").flex_none().px(7).py(3).rounded(4).bg(C.lcd)
              .text_size(11.5).font_semibold().text_color(C.ink).cursor_pointer().hover(s => s.bg(C.cyan))
              .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); })
              .child(this.copied ? "Copied" : "Copy")))),
      );
  }
}
