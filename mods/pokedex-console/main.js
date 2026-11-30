import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, focused, props, run, spaces, shared, openOverlay, exec, theme, nextCommand, notify, window } from "herdr";
import { game, trainerLevel, options, BADGES, CAUGHT, ALERTS, ENCOUNTER_MS, WILD_MAX, STREAK_NEED } from "./game.js";
import { call, streakNow, weekNow, rulesMismatch } from "./server.js";

// Game options, as commands (keys.json, the palette, herdr-app do): pokedex-console.alert-off,
// .alert-on, .alert-smart, .hard-mode-on, .hard-mode-off. Each sets a fixed value, so the several
// shown copies of this mod can all run it.
const COMMANDS = {
  "alert-off": ["alert", "off"], "alert-on": ["alert", "on"], "alert-smart": ["alert", "smart"],
  "hard-mode-on": ["hardMode", true], "hard-mode-off": ["hardMode", false],
};
const ALERT_TIP = {
  off: "never", on: "always", smart: "only while no agent is working",
};
const setOption = (key, value) => call("setOption", key, value)
  .catch((error) => notify({ title: "Pokedex option not saved", body: error.message, level: "error" }));

// Kanto MK-I Gen 1 Pokedex hardware palette
const C = {
  crimson: "#c41e3a",
  crimsonMid: "#a81730",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  crimsonGlow: "#ff8596",
  bezel: "#e6e0d0",
  bezelHi: "#f8f4ea",
  bezelShade: "#b5ae9e",
  key: "#252a30",
  keyHi: "#3b424b",
  keyEdge: "#14171b",
  screenDeep: "#0e1a15",
  screen: "#13221c",
  screenPanel: "#1b3228",
  screenLine: "#29483b",
  lcd: "#d6ecb6",
  lcdHi: "#eaf7d5",
  lcdShade: "#9eb87e",
  ink: "#173026",
  lensCore: "#2cc8ff",
  lensRim: "#0c6ba3",
  lensMid: "#1ca2e6",
  lensGlint: "#e8fbff",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
  cream: "#f8f2e4",
  creamSoft: "#f5c2ca",
  muted: "#96b0a0",
  dim: "#658072",
};
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";

export default class PokedexConsole extends View {
  init(_props, cx) {
    this.width = 308;
    this.git = null;
    if (props()?.role === "status") {
      cx.timer.every(5000, (cx) => this.refreshGit(cx));
      this.refreshGit(cx);
    }
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (COMMANDS[c]) setOption(...COMMANDS[c]);
        else console.log(`pokedex-console: unknown command ${c}`);
        cx.notify();
      }
    });
  }

  // The tall grass count, and the two options. Clicking the alert chip cycles off, on, smart;
  // clicking hard mode toggles it.
  grassAndOptions(t) {
    const waiting = game().wild.filter((e) => Date.now() - e.at <= ENCOUNTER_MS).length;
    const o = options();
    const chip = (id, tip, onClick, child, active = false) => h_flex().id(id).flex_none().h(22).gap(5).items_center().px(7).rounded(4)
      .bg(active ? "#2d2412" : C.screenPanel).border_1().border_color(active ? C.ledAmber + "88" : C.screenLine)
      .cursor_pointer().hover(s => s.bg(active ? "#3d3118" : "#244033").border_color(active ? C.ledAmber : C.lensCore + "80"))
      .tooltip(tip).on_click(onClick).child(child);
    return h_flex().flex_none().gap(6).items_center()
      .when(waiting > 0, el => el.child(chip("status-grass", "Wild Pokemon waiting: open the encounter",
        () => run("mod.open", { name: "pokedex-encounter" }),
        h_flex().gap(5).items_center()
          .child(image(`${ART}/pokeball.svg`).size(12).flex_none().loop("opacity", { from: 0.65, to: 1, period: 900 }))
          .child(div().font_semibold().text_color(C.ledAmber).child(`Tall grass ${waiting}/${WILD_MAX}`)), true)))
      .child(chip("status-alert", `New wild Pokemon alert ${ALERT_TIP[o.alert] ?? o.alert}. Click to change.`,
        () => setOption("alert", ALERTS[(ALERTS.indexOf(o.alert) + 1) % ALERTS.length]),
        h_flex().gap(4).items_center()
          .child(div().size(5).rounded(3).bg(o.alert === "off" ? C.dim : C.lensCore))
          .child(div().text_color(C.muted).child("Alert"))
          .child(div().font_semibold().text_color(C.cream).child(o.alert))))
      .child(chip("status-hard", o.hardMode ? "Hard mode: an agent left waiting 10 min makes its project's next task earn no XP. Click to turn off."
        : "Hard mode off: nothing faints; a fast answer gives that project's next task +25% XP. Click to turn on.",
        () => setOption("hardMode", !o.hardMode),
        h_flex().gap(4).items_center()
          .child(div().size(5).rounded(3).bg(o.hardMode ? C.ledRed : C.dim))
          .child(div().text_color(o.hardMode ? C.ledAmber : C.muted).child("Hard"))
          .child(div().font_semibold().text_color(o.hardMode ? C.ledAmber : C.cream).child(o.hardMode ? "on" : "off")), o.hardMode));
  }

  // Ahead/behind and uncommitted count for the focused terminal's folder.
  refreshGit(cx) {
    const cwd = focused()?.cwd;
    const machine = spaces().find(s => s.active)?.machine ?? undefined;
    if (!cwd) { this.git = null; cx.notify(); return; }
    cx.spawn(async (cx) => {
      try {
        const r = await exec("git", ["status", "--porcelain=v2", "--branch"], { cwd, on: machine, timeout: 4000 });
        if (r.code !== 0) { this.git = null; cx.notify(); return; }
        const ab = r.stdout.match(/^# branch\.ab \+(\d+) -(\d+)/m);
        const dirty = r.stdout.split("\n").filter(l => l && !l.startsWith("#")).length;
        this.git = { ahead: ab ? +ab[1] : 0, behind: ab ? +ab[2] : 0, dirty };
      } catch (e) {
        console.log("pokedex status git:", String(e));
        this.git = null;
      }
      cx.notify();
    });
  }

  // Tactile charcoal hardware button (inspired by the Gen 1 Pokedex D-pad / control buttons)
  hardwareButton(id, tip, action, child) {
    return h_flex().id(id).h(30).px(10).gap(5).flex_none().items_center().justify_center()
      .rounded(6).bg(C.key).border_1().border_color(C.keyEdge)
      .border_t(1.5).border_b(2).shadow_sm()
      .text_color(C.cream).text_size(11).font_semibold()
      .cursor_pointer().tooltip(tip)
      .hover(s => s.bg(C.keyHi).border_color(C.lensCore + "99"))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(action)
      .child(child);
  }

  // Iconic Gen 1 Pokedex optical blue scanner dome with chrome/ivory ring, deep sapphire bowl, and glass speculars
  lens(compact, working) {
    const outer = compact ? 36 : 52;
    const r = Math.round(outer / 2);
    return div().id("pokedex-sensor").relative().size(outer).flex_none()
      .rounded(r).bg(C.crimsonDeep).p(2.5).shadow_md().cursor_pointer()
      .tooltip("Open command palette")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => run("app.palette"))
      .hover(s => s.bg(C.lensCore))
      // Outer warm-ivory collar bezel
      .child(div().size_full().rounded(r - 2).bg(C.bezelHi).border_b(1.5).border_color(C.bezelShade).p(compact ? 2.5 : 3.5)
        // Recessed deep sapphire lens housing
        .child(div().size_full().rounded(r - 5).bg(C.lensRim).p(compact ? 2 : 3)
          // Luminous cyan dome glass
          .child(div().relative().size_full().rounded(r - 7).bg(C.lensCore).overflow_hidden()
            // Subtle inner lower bounce reflection
            .child(div().absolute().bottom(1).right(2).size(compact ? 7 : 12).rounded(8).bg("#8be7ff").opacity(0.45))
            // Primary upper-left crisp glass specular glint
            .child(div().absolute().top(compact ? 2 : 4).left(compact ? 3 : 5).w(compact ? 6 : 11).h(compact ? 4 : 7).rounded(6).bg(C.lensGlint))
            // Secondary pinpoint specular
            .when(!compact, el => el.child(div().absolute().top(12).left(4).size(3.5).rounded(2).bg("#ffffff").opacity(0.8)))
            // Breathing scanner pulse while any agent is actively working
            .when(working, el => el.child(div().absolute().inset_0().rounded(r - 7).bg("#ffffff")
              .loop("opacity", { from: 0.02, to: 0.28, period: 1300 }))))));
  }

  // Iconic Gen 1 jewel status LED (Red / Amber / Green) inside a recessed dark socket with glass catchlight
  jewelLed(color, active, tip, pulse = false) {
    return div().size(11).flex_none().rounded(6).bg(C.crimsonDeep).p(1.5).tooltip(tip)
      .child(div().relative().size_full().rounded(5).bg(active ? color : "#541120")
        .when(active && pulse, el => el.loop("opacity", { from: 0.45, to: 1, period: 750 }))
        .child(div().absolute().top(1).left(1.5).size(2.5).rounded(2).bg(active ? "#ffffff" : "#963346").opacity(active ? 0.9 : 0.45)));
  }

  brand(compact) {
    const all = agents();
    const working = all.some(a => a.status === "working");
    const blocked = all.some(a => a.status === "blocked");
    const done = all.some(a => a.status === "done");
    const w = window();
    const macLights = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen;
    return v_flex().relative().size_full().bg(C.crimson).overflow_hidden()
      // Subtle top lacquer catchlight
      .child(div().h(1.5).w_full().flex_none().bg(C.crimsonHi).opacity(0.7))
      // Main header body (clears macOS traffic lights when present)
      .child(h_flex().flex_1().px(compact ? 8 : 14).pt(macLights ? 28 : (compact ? 6 : 10)).pb(compact ? 6 : 10).gap(12).items_center()
        .when(compact, el => el.justify_center())
        .child(this.lens(compact, working))
        .when(!compact, el => el.child(v_flex().flex_1().min_w(0).gap(4)
          // Top row: the iconic Gen 1 Red / Yellow / Green jewel LEDs + model stamp
          .child(h_flex().gap(6).items_center()
            .child(this.jewelLed(C.ledRed, blocked, blocked ? "Agents need your input" : "No blocked agents", true))
            .child(this.jewelLed(C.ledAmber, working, working ? "Agents actively working" : "No working agents", true))
            .child(this.jewelLed(C.ledGreen, true, done ? "Tasks completed · Herdr online" : "Herdr field system online", false))
            .child(div().flex_1())
            .child(div().px(5).py(1).rounded(3).bg(C.crimsonDark).border_1().border_color(C.crimsonDeep)
              .font_family(PIXEL).text_size(10).line_height("10px").text_color(C.creamSoft).child("MK-I")))
          // Engraved POKEDEX wordmark & subtitle
          .child(v_flex().gap(1)
            .child(div().font_family(PIXEL).text_size(24).line_height("22px").text_color(C.cream).child("POKEDEX"))
            .child(h_flex().gap(5).items_center()
              .child(div().size(4).rounded(2).bg(C.lensCore))
              .child(div().text_size(9.5).font_semibold().text_color(C.creamSoft).child("KANTO AGENT CONTROL")))))))
      // Iconic Gen 1 stepped diagonal top-lid contour seam (responsive across all sidebar widths)
      .when(!compact, el => el.child(h_flex().h(18).w_full().flex_none().items_stretch().overflow_hidden()
        .child(v_flex().w(104).h(18).flex_none()
          .child(div().h(13.5).w_full().bg(C.crimson))
          .child(div().h(3).w_full().bg(C.crimsonDeep))
          .child(div().h(1.5).w_full().bg(C.crimsonHi).opacity(0.75)))
        .child(image(`${ART}/visor-step.svg`).w(28).h(18).flex_none())
        .child(v_flex().flex_1().h(18)
          .child(div().h(1.5).w_full().bg(C.crimson))
          .child(div().h(3).w_full().bg(C.crimsonDeep))
          .child(div().h(1.5).w_full().bg(C.crimsonHi).opacity(0.75))
          .child(div().flex_1().w_full().bg("#9c142b")))))
      .when(compact, el => el.child(div().h(3).w_full().flex_none().bg(C.crimsonDeep).border_b(1).border_color(C.crimsonHi)));
  }

  // The trainer cartridge strip: level, streak and badge sockets; opens the trainer card.
  // Pending actions (starter choice, New Pokedex explainer, waiting gift) pulse in crimson/gold until done.
  trainer(compact) {
    const g = game();
    const streak = streakNow(g);
    const news = rulesMismatch() !== null ? "Sync rules: scripts/sync-game.sh"
      : !g.party.length ? "Choose your starter"
      : g.lifetime > 0 && !g.seen.includes("phase2") ? "New Pokedex: what changed"
      : g.gifts.pending.length ? "A gift is waiting" : null;
    const tip = `${news ? news + " \u00b7 " : ""}Trainer Lv ${trainerLevel(g)} \u00b7 ${(shared(CAUGHT) ?? []).length}/151 caught \u00b7 ${g.tasks} tasks \u00b7 open trainer card`;

    // Outer recessed casing bezel around the backlit LCD cartridge
    return h_flex().id("pokedex-trainer-open").flex_1().min_w(0).h(30).px(compact ? 5 : 8).gap(6).items_center()
      .rounded(6).bg(C.lcd).border_1().border_color(C.crimsonDeep)
      .border_t(1.5).border_b(2).shadow_sm()
      .text_color(C.ink).text_size(11).cursor_pointer()
      .tooltip(tip)
      .hover(s => s.bg(C.lcdHi).border_color(C.lensCore))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => openOverlay({ mod: "pokedex-trainer", kind: "dialog", width: 1080, height: 680 }))
      // Level badge pill
      .child(h_flex().flex_none().h(18).px(5).items_center().justify_center().rounded(3).bg(C.ink)
        .child(div().font_family(PIXEL).text_size(12).line_height("12px").text_color(C.lcd).child(`TR${trainerLevel(g)}`)))
      .when(compact && Boolean(news), el => el.child(div().flex_none().size(6).rounded(3).bg(C.crimson)
        .loop("opacity", { from: 0.35, to: 1, period: 800 })))
      .when(!compact && Boolean(news), el => el
        .child(div().size(6).flex_none().rounded(3).bg(C.crimson).loop("opacity", { from: 0.35, to: 1, period: 800 }))
        .child(div().flex_1().min_w(0).truncate().font_semibold().text_color(C.crimsonDark).child(news)))
      .when(!compact && !news, el => el
        .child(div().flex_none().font_semibold().text_color(streak ? "#b83b24" : C.ink + "99")
          .child(streak ? `\u2668${streak}` : `\u2668${weekNow(g)}/${STREAK_NEED}`))
        .child(div().flex_1())
        .child(h_flex().flex_none().gap(2).items_center()
          .children(BADGES.filter(b => !b.rank).map(b =>
            div().size(15).flex_none().rounded(3).bg(g.badges.includes(b.id) ? C.ink + "1f" : C.ink + "0d")
              .flex().items_center().justify_center()
              .child(image(`mods/pokedex-trainer/badges/${b.id}.png`).size(12).flex_none()
                .when(!g.badges.includes(b.id), el => el.opacity(0.22)))))));
  }

  footer(compact) {
    return h_flex().size_full().px(compact ? 8 : 12).py(8).gap(8).items_center()
      .bg(C.crimsonDark).border_t(2).border_color(C.crimsonDeep)
      .when(compact, el => el.child(this.trainer(true)))
      .when(!compact, el => el
        .child(this.trainer(false))
        .child(this.hardwareButton("pokedex-settings", "Open Look settings",
          () => run("app.settings", { section: "look" }),
          h_flex().gap(5).items_center()
            .child(svg(`${ART}/gear.svg`).size(12).flex_none().text_color(C.creamSoft))
            .child(div().text_size(11).font_semibold().text_color(C.cream).child("Settings")))));
  }

  status() {
    const all = agents();
    const space = spaces().find(s => s.active);
    const current = all.find(a => a.address === focused()?.terminal);
    const t = theme();
    const counts = [
      ["blocked", "Needs you", C.ledAmber], ["done", "Done", C.ledGreen],
      ["working", "Working", C.lensCore], ["idle", "Idle", C.muted],
    ].map(([status, label, color]) => {
      const list = all.filter(a => a.status === status);
      const at = list.findIndex(a => a.address === focused()?.terminal);
      return { status, label, color, count: list.length, first: list[(at + 1) % list.length] };
    });
    const branch = spaces().find(s => s.active)?.branch;
    const g = this.git;
    return h_flex().size_full().px(10).gap(8).items_center().min_w(0).overflow_hidden()
      .bg(C.screenDeep).border_t(1.5).border_color(C.screenLine).text_size(11).text_color(C.muted)
      // Active space telemetry pill (shrinkable so narrow windows keep rightmost agent jump pills visible)
      .child(h_flex().min_w(0).h(22).px(7).gap(6).items_center().rounded(4)
        .bg(C.screenPanel).border_1().border_color(C.screenLine)
        .child(div().size(6).rounded(3).bg(C.lensCore).flex_none())
        .child(div().min_w(0).max_w(160).truncate().font_semibold().text_color(C.cream).child(space?.name ?? "Herdr"))
        .when(Boolean(current), el => el
          .child(div().w(1).h(10).flex_none().bg(C.screenLine))
          .child(div().min_w(0).max_w(100).truncate().font_family(PIXEL).text_size(12).line_height("12px")
            .text_color(C.lcd).child((current.program?.name ?? current.app ?? "").toUpperCase()))))
      // Git branch & dirty/ahead/behind telemetry (shrinkable)
      .when(Boolean(branch), el => el.child(h_flex().min_w(0).h(22).px(7).gap(5).items_center().rounded(4)
        .bg(C.screen).border_1().border_color(C.screenLine)
        .child(div().min_w(0).max_w(130).truncate().text_color(C.lensCore).child(`\u2387 ${branch}`))
        .when(Boolean(g?.ahead), el => el.child(div().flex_none().font_semibold().text_color(C.ledGreen).child(`\u2191${g.ahead}`)))
        .when(Boolean(g?.behind), el => el.child(div().flex_none().font_semibold().text_color(C.ledAmber).child(`\u2193${g.behind}`)))
        .when(Boolean(g?.dirty), el => el.child(div().flex_none().font_semibold().text_color(C.cream).child(`\u25cf${g.dirty}`)))))
      .child(div().flex_1().min_w(4))
      // Game controls (Tall grass, Alert, Hard mode)
      .child(this.grassAndOptions(t))
      // Agent state jump pills
      .child(h_flex().flex_none().gap(5).items_center()
        .children(counts.filter(c => c.count > 0).map(c =>
          h_flex().id(`status-${c.status}`).flex_none().h(22).gap(5).items_center().px(7).rounded(4)
            .bg(C.screen).border_1().border_color(c.status === "blocked" ? C.ledAmber + "88" : C.screenLine)
            .cursor_pointer().hover(s => s.bg(C.screenPanel).border_color(c.color))
            .tooltip(`Jump to ${c.first.program?.name ?? c.first.app ?? "agent"}`)
            .on_click(() => run("agent.focus", { terminal: c.first.address }))
            .child(div().size(6).rounded(3).bg(c.color)
              .when(c.status === "blocked" || c.status === "working", el => el.loop("opacity", { from: 0.4, to: 1, period: 900 })))
            .child(div().font_semibold().text_color(c.color).child(`${c.label} ${c.count}`)))));
  }

  render() {
    const role = props()?.role ?? "brand";
    const compact = this.width < 160;
    return div().id("pokedex-console").size_full().min_w(0)
      .font_family("Geist")
      .on_size_change((size, cx) => { this.width = size.width; cx.notify(); })
      .child(role === "status" ? this.status() : role === "footer" ? this.footer(compact) : this.brand(compact));
  }
}
