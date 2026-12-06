import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  shared,
  props,
  closeOverlay,
  settings,
  run,
  playSound,
  checking,
  window as herdrWindow,
} from "herdr";
import {
  game,
  throwRate,
  nameOf,
  partyOf,
  projectLabel,
  progress,
  CAUGHT,
  ITEMS,
  BALLS,
  ENCOUNTER_MS,
  WILD_MAX,
} from "./game.js";
import { call } from "./server.js";
import {
  createBattleState,
  startIntro,
  startWeaken,
  startThrow,
  resolveThrowOutcome,
  startRunAway,
  resetToIdle,
  setDialogue,
  isAnimating,
  computeAimArc,
  sampleFrame,
} from "./battle-anim.js";
import {
  renderBattleArena,
  C,
  PIXEL,
  ART,
  typesOf,
  categoryOf,
} from "./battle-stage.js";

const SAY = {
  caught: (n) => `Gotcha! ${n} was caught! Added to your Kanto Pokedex.`,
  missed: (n, left) => `Oh no! ${n} broke free!${Number.isInteger(left) ? ` (${left} throw${left === 1 ? "" : "s"} left)` : ""}`,
  fled: (n) => `${n} fled into the tall grass!`,
  left: (n) => `You safely left ${n} in the tall grass.`,
  gone: () => "The wild Pokemon is gone.",
  empty: () => "No balls of that kind left.",
};

const BALL = {
  poke:  { id: "enc-throw-pokeball",  type: "pokeball",  name: "Poke Ball",       key: "1", icon: `${ART}/pokeball.svg`,  accent: C.crimsonHi },
  great: { id: "enc-throw-greatball", type: "greatball", name: ITEMS.great.name,  key: "2", icon: `${ART}/greatball.svg`, accent: C.cyan },
  ultra: { id: "enc-throw-ultraball", type: "ultraball", name: ITEMS.ultra.name,  key: "3", icon: `${ART}/ultraball.svg`, accent: C.gold },
};

const same = (a, b) => a && b && a.id === b.id && a.at === b.at;
const keyOf = (e) => (e ? `${e.id}:${e.at}` : null);

function timeLeft(at) {
  const ms = Math.max(0, ENCOUNTER_MS - (Date.now() - at));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m LEFT` : `${m}m LEFT`;
}

export default class PokedexEncounter extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.width = 1040;
    this.stageW = 0;
    this.stageH = 0;
    this.lastReqSeq = 0;
    this.pick = null;
    this.result = null;
    this.last = null;
    this.error = null;
    this.busy = false;
    this.hoveredBall = null;

    this.anim = createBattleState();
    this.animTimer = null;
    this.snap = null;
    this.activeKey = null;
    this.weakByKey = new Map();
    this.gotchaSoundSeq = 0;
    this.throwSeq = 0;

    if (checking()) return;
    if (!props()?.embedded) this.handle.focus();
  }

  close() {
    this.stopAnimTimer();
  }

  stopAnimTimer() {
    if (this.animTimer) {
      try { this.animTimer.cancel(); } catch {}
      this.animTimer = null;
    }
  }

  playSfx(path) {
    if (checking() || settings().sounds?.enabled === false) return;
    try { playSound(path); } catch {}
  }

  ensureAnimTimer(cx) {
    if (checking() || this.animTimer) return;
    if (herdrWindow()?.visible === false) return;
    if (!isAnimating(this.anim, Date.now())) return;

    this.animTimer = cx.timer.every(16, (tickCx) => {
      if (checking() || herdrWindow()?.visible === false) {
        this.stopAnimTimer();
        return;
      }
      const now = Date.now();
      const active = isAnimating(this.anim, now);
      if (!active) this.stopAnimTimer();
      tickCx.notify();
    });
  }

  closeScreen() {
    this.stopAnimTimer();
    const overlay = props()?.overlay;
    if (overlay) closeOverlay(overlay);
    else run("layout.select", { stack: "screen", child: "work-body" });
  }

  queue() {
    return game().wild.filter((e) => e.staying || Date.now() - e.at <= ENCOUNTER_MS);
  }

  makeSnapshot(e, g, caught, party, shiny, list, ballKey = "poke") {
    if (!e) return null;
    const lead = party[0] ?? null;
    const leadShiny = lead ? shiny.includes(lead.id) : false;
    const leadProg = lead ? progress(lead.xp).into : 0;
    const bag = g.bag ?? {};
    const free = ballKey === "poke" && (e.balls ?? 0) > 0;
    const rawAfter = free ? Math.max(0, (e.balls ?? 0) - 1) : (e.balls ?? 0);
    const ballsAfter = e.staying && rawAfter === 0 ? BALLS : rawAfter;
    const rate = throwRate(e, ballKey);
    const baseOdds = Math.round(throwRate(e, "poke") * 100);
    const isCaught = caught.includes(e.id);

    return {
      shown: { ...e },
      id: e.id,
      wildName: nameOf(e.id),
      name: nameOf(e.id),
      leadName: lead ? nameOf(lead.id) : "Your partner",
      types: typesOf(e.id),
      weak: e.weak ?? 0,
      weakCount: e.weak ?? 0,
      ballsLeft: e.balls ?? 0,
      ballsAfter,
      baseOdds,
      oddsPct: baseOdds,
      rate,
      list: list.map((w) => ({ ...w })),
      lead: lead ? { ...lead } : null,
      leadShiny,
      leadProg,
      isCaught,
      isNewEntry: !isCaught,
      isLegendary: Boolean(e.staying),
      isShinyWild: Boolean(e.shiny),
      bag: { ...bag },
      encounters: { ...(g.encounters ?? { seen: 0, caught: 0, fled: 0 }) },
      hasBagBalls: (bag.poke ?? 0) + (bag.great ?? 0) + (bag.ultra ?? 0) > 0,
    };
  }

  clearEnded(cx, nextEncounter, g, caught, party, shiny, list) {
    this.snap = null;
    this.result = null;
    this.last = null;
    this.error = null;
    this.hoveredBall = null;
    const now = Date.now();
    if (nextEncounter && !checking()) {
      const k = keyOf(nextEncounter);
      this.activeKey = k;
      this.weakByKey.set(k, nextEncounter.weak ?? 0);
      const nextSnap = this.makeSnapshot(nextEncounter, g, caught, party, shiny, list);
      startIntro(this.anim, nextSnap, now);
      this.ensureAnimTimer(cx);
    } else {
      this.activeKey = keyOf(nextEncounter);
      resetToIdle(this.anim, now);
      this.stopAnimTimer();
    }
    cx.notify();
  }

  radarBadge() {
    return div().size(26).flex_none().rounded(5).bg(C.surface).border_1().border_color(C.line)
      .flex().items_center().justify_center()
      .child(image(`${ART}/pokeball.svg`).size(16).flex_none());
  }

  section(label, right = null) {
    return h_flex().flex_none().gap(6).items_center()
      .child(div().size(5).rounded(3).bg(C.cyan).flex_none())
      .child(div().flex_none().font_family(PIXEL).text_size(12).text_color(C.lcd).child(label))
      .child(div().flex_1().h(1).bg(C.lineSoft))
      .when(Boolean(right), (el) => el.child(right));
  }

  radarSlots(list, e, ended, locked, g, caught, party, shiny) {
    return h_flex().w_full().gap(6).items_center()
      .children([0, 1, 2, 3, 4].map((i) => {
        const w = list[i];
        if (!w) {
          return v_flex().id(`wild-empty-${i}`).flex_1().h(58).rounded(6).gap(3)
            .bg(C.screen).border_1().border_color(C.lineSoft)
            .items_center().justify_center()
            .child(div().size(5).rounded(3).bg(C.lineSoft))
            .child(h_flex().gap(2).items_center()
              .child(div().w(4).h(2).rounded(1).bg(C.lineSoft))
              .child(div().w(4).h(2).rounded(1).bg(C.lineSoft)));
        }
        const active = !ended && same(w, e);
        const spritePath = `mods/pokedex-agents/pokemon/${w.shiny ? "shiny/" : ""}${w.id}.png`;
        return v_flex().id(`wild-${i}`).relative().flex_1().h(58).py(3).rounded(6)
          .bg(active ? C.raised : C.panel)
          .border(active ? 1.5 : 1).border_color(active ? C.cyan : C.line)
          .when(!active, (el) => el.opacity(0.78))
          .items_center().justify_between()
          .when(!locked, (el) => el.cursor_pointer()
            .hover((h) => h.bg(C.raised).border_color(C.cyan).opacity(1))
            .on_click((_ev, cx) => {
              this.pick = { id: w.id, at: w.at };
              this.clearEnded(cx, w, g, caught, party, shiny, list);
            }))
          .tooltip(`${nameOf(w.id)}${w.shiny ? " \u2605" : ""}${w.staying ? " \u00b7 legendary" : ""}${w.weak ? ` \u00b7 weakened \u00d7${w.weak}` : ""}`)
          .when(active, (el) => el.child(div().absolute().top(3).left(3).size(5).rounded(3).bg(C.cyan)))
          .child(image(spritePath).size(38))
          .child(div().font_family(PIXEL).text_size(8.5).line_height("9px").text_color(active ? C.lcd : C.muted)
            .child(`#${String(w.id).padStart(3, "0")}`))
          .when(Boolean(w.weak), (el) => el.child(div().absolute().top(3).right(3).size(6).rounded(3).bg(C.gold)));
      }));
  }

  ballCartridge(ballKey, count, rateFrac, onClick, primary, disabled, inFlight) {
    const meta = BALL[ballKey];
    const pct = Math.max(0, Math.min(100, Math.round(rateFrac * 100)));
    const unavailable = disabled || inFlight;

    if (disabled) {
      return h_flex().id(meta.id).w_full().overflow_hidden().rounded(6)
        .bg(C.screen).border_1().border_color(C.lineSoft).opacity(0.45)
        .child(div().w(3).h_full().bg(C.lineSoft).flex_none())
        .child(v_flex().flex_1().p(9).gap(6)
          .child(h_flex().gap(9).items_center()
            .child(div().size(34).flex_none().rounded(5).bg(C.surface).border_1().border_color(C.lineSoft)
              .flex().items_center().justify_center()
              .child(image(meta.icon).size(20).flex_none()))
            .child(v_flex().flex_1().min_w(0).gap(2)
              .child(h_flex().gap(5).items_center()
                .child(div().font_family(PIXEL).text_size(13).line_height("14px").text_color(C.muted).child(meta.name.toUpperCase()))
                .child(div().px(4).py(0.5).rounded(3).bg(C.surface).font_family(PIXEL).text_size(9.5).text_color(C.dim).child(`[${meta.key}]`)))
              .child(div().font_family(PIXEL).text_size(9.5).text_color(C.dim).child("OUT OF STOCK (\u00d70)")))
            .child(div().px(7).py(3).rounded(4).bg(C.surface).border_1().border_color(C.lineSoft)
              .font_family(PIXEL).text_size(13.5).line_height("14px").text_color(C.dim).child(`${pct}%`)))
          .child(div().h(4).w_full().rounded(2).bg(C.surface)));
    }

    return h_flex().id(meta.id).w_full().overflow_hidden().rounded(6)
      .bg(primary ? C.lcd : C.panel)
      .border_1().border_color(primary ? "#9eb87e" : meta.accent + "77").border_b(2)
      .when(inFlight, (el) => el.opacity(0.6))
      .when(!unavailable, (el) => el.cursor_pointer()
        .hover((h) => h.bg(primary ? C.lcdHi : C.raised).border_color(C.cyan))
        .on_hover((hovered, hoverCx) => {
          const next = hovered ? meta.type : (this.hoveredBall === meta.type ? null : this.hoveredBall);
          if (next !== this.hoveredBall) {
            this.hoveredBall = next;
            hoverCx.notify();
          }
        })
        .on_click(onClick))
      .child(div().w(3.5).h_full().bg(meta.accent).flex_none())
      .child(v_flex().flex_1().p(9).gap(6)
        .child(h_flex().gap(9).items_center()
          .child(div().size(34).flex_none().rounded(5)
            .bg(primary ? C.ink + "16" : C.screenDeep)
            .border_1().border_color(primary ? C.ink + "2a" : C.line)
            .flex().items_center().justify_center()
            .child(image(meta.icon).size(22).flex_none()))
          .child(v_flex().flex_1().min_w(0).gap(2)
            .child(h_flex().gap(5).items_center()
              .child(div().font_family(PIXEL).text_size(13).line_height("14px")
                .text_color(primary ? C.ink : C.cream).child(meta.name.toUpperCase()))
              .child(div().px(4).py(0.5).rounded(3)
                .bg(primary ? C.ink : C.screenDeep)
                .border_1().border_color(primary ? C.ink : C.line)
                .font_family(PIXEL).text_size(9.5)
                .text_color(primary ? C.lcd : C.muted).child(`[${meta.key}]`)))
            .child(h_flex().gap(6).items_center()
              .child(div().font_family(PIXEL).text_size(9.5).text_color(primary ? C.inkSoft : C.muted)
                .child(ballKey === "poke" ? "ENCOUNTER STOCK" : "FROM ITEM BAG"))
              .child(div().px(4).py(0.5).rounded(3).bg(primary ? C.ink + "18" : C.screenDeep)
                .font_family(PIXEL).text_size(10).text_color(primary ? C.ink : C.cream).child(`\u00d7${count}`))))
          .child(div().px(7).py(3).rounded(4).bg(primary ? C.ink : C.screenDeep)
            .border_1().border_color(primary ? C.ink : meta.accent + "66")
            .font_family(PIXEL).text_size(13.5).line_height("14px")
            .text_color(primary ? C.lcd : meta.accent).child(`${pct}%`)))
        .child(div().h(4).w_full().flex().items_center().rounded(2)
          .bg(primary ? C.ink + "24" : C.screenDeep).overflow_hidden()
          .child(div().h(4).rounded(2).bg(primary ? C.ink : meta.accent).w(`${Math.max(4, pct)}%`))));
  }

  actionButton(id, label, onClick, primary = true, disabled = false) {
    if (disabled) {
      return div().id(id).w_full().h(30).flex().items_center().justify_center().rounded(4)
        .bg(C.screen).border_1().border_color(C.lineSoft).opacity(0.55)
        .font_family(PIXEL).text_size(11.5).line_height("12px").text_color(C.gold)
        .child(label);
    }
    return div().id(id).w_full().h(30).flex().items_center().justify_center().rounded(4)
      .bg(primary ? C.lcd : C.panel).border_1().border_color(primary ? "#9eb87e" : C.line)
      .when(primary, (el) => el.border_b(2))
      .font_family(PIXEL).text_size(11.5).line_height("12px").text_color(primary ? C.ink : C.cream).cursor_pointer()
      .hover((h) => h.bg(primary ? C.cyan : C.raised).border_color(C.cyan).text_color(primary ? C.ink : C.cream))
      .on_click(onClick).child(label);
  }

  statTile(label, value, accent) {
    return v_flex().flex_1().min_w(0).overflow_hidden().rounded(5).bg(C.screen).border_1().border_color(C.line)
      .child(div().h(2).w_full().bg(accent))
      .child(v_flex().px(8).py(5).gap(1)
        .child(div().text_size(8.5).font_semibold().text_color(C.muted).child(label))
        .child(div().font_family(PIXEL).text_size(14).line_height("14px").text_color(C.cream).child(String(value))));
  }

  render(cx) {
    const now = Date.now();
    const overlay = props()?.overlay;
    const embedded = Boolean(props()?.embedded);
    if (embedded) {
      const req = shared("pokedex.encounter.req");
      if (req?.seq && req.seq !== this.lastReqSeq) {
        this.lastReqSeq = req.seq;
        this.snap = null;
        this.result = null;
        this.last = null;
        this.error = null;
        this.hoveredBall = null;
        this.activeKey = null;
        resetToIdle(this.anim, now);
        // Focus can't move during render: a timer runs it right after this frame.
        if (!checking()) cx.timer.after(0, () => this.handle.focus());
      }
    }

    const close = () => this.closeScreen();
    const g = game();
    const caught = shared(CAUGHT) ?? [];
    const party = partyOf(g);
    const shiny = g.shiny ?? [];
    const list = this.queue();
    const e = list.find((w) => same(w, this.pick)) ?? list[0] ?? null;
    const index = e ? list.findIndex((w) => same(w, e)) : -1;
    const bag = g.bag ?? {};

    // Reconcile settled transient animations cleanly back to idle (zero JS timers in idle)
    const animatingNow = isAnimating(this.anim, now);
    if (!animatingNow && !this.busy) {
      if (this.anim.phase === "intro" || this.anim.phase === "weaken") {
        resetToIdle(this.anim, now);
        this.stopAnimTimer();
      } else if (this.anim.phase === "throw" && this.anim.outcome === "missed") {
        const missedName = this.snap?.wildName ?? (e ? nameOf(e.id) : "Wild Pokemon");
        const remaining = e?.balls ?? this.snap?.ballsAfter;
        setDialogue(this.anim, SAY.missed(missedName, remaining), now - 10000);
        resetToIdle(this.anim, now);
        this.snap = null;
        this.stopAnimTimer();
      } else {
        this.stopAnimTimer();
      }
    }

    const ended = Boolean(this.result && !["missed", "empty"].includes(this.result) && (this.snap || this.last));
    const inThrowFlow = this.busy || (this.anim.phase === "throw" && animatingNow) || (this.anim.phase === "runaway" && animatingNow);

    // Track active wild encounter for intro choreography & live agent-finish weaken detection
    const liveKey = keyOf(e);
    if (!this.snap && !ended && e) {
      const liveWeak = e.weak ?? 0;
      if (liveKey !== this.activeKey) {
        this.activeKey = liveKey;
        this.weakByKey.set(liveKey, liveWeak);
        if (!checking()) {
          const introSnap = this.makeSnapshot(e, g, caught, party, shiny, list);
          startIntro(this.anim, introSnap, now);
          this.ensureAnimTimer(cx);
        }
      } else if (liveWeak > (this.weakByKey.get(liveKey) ?? 0)) {
        this.weakByKey.set(liveKey, liveWeak);
        if (!checking() && this.anim.phase === "idle") {
          const weakSnap = this.makeSnapshot(e, g, caught, party, shiny, list);
          startWeaken(this.anim, weakSnap, now);
          this.ensureAnimTimer(cx);
        }
      }
    } else if (!e && !this.snap && !ended) {
      this.activeKey = null;
    }

    // Use frozen snapshot while throw/climax is active so /ws never wipes the wild Pokemon mid-throw
    const displaySnap = this.snap;
    const shown = displaySnap?.shown ?? (ended ? this.last : e);
    const name = shown ? (displaySnap?.wildName ?? nameOf(shown.id)) : "";
    const wide = this.width >= 780;
    const stageW = this.stageW > 40 ? this.stageW : (wide ? 660 : 330);
    const stageH = this.stageH > 40 ? this.stageH : (wide ? 470 : 236);

    const frame = sampleFrame(this.anim, now, stageW, stageH, wide);

    // Ensure bounded 16ms timer runs ONLY while actively animating
    if (frame.active && !checking()) this.ensureAnimTimer(cx);
    else if (!frame.active) this.stopAnimTimer();

    // Subtle victory jingle when throw enters GOTCHA climax (once per catch)
    if (
      this.anim.phase === "throw"
      && this.anim.outcome === "caught"
      && (frame.subPhase === "gotcha" || frame.subPhase === "settled")
      && this.gotchaSoundSeq !== this.throwSeq
    ) {
      this.gotchaSoundSeq = this.throwSeq;
      this.playSfx("mods/pokedex-agents/sounds/badge.mp3");
    }

    const activeBag = displaySnap && inThrowFlow ? (displaySnap.bag ?? bag) : bag;
    const left = {
      poke: displaySnap && inThrowFlow ? displaySnap.ballsLeft : (e?.balls ?? 0),
      great: activeBag.great ?? 0,
      ultra: activeBag.ultra ?? 0,
    };
    const rate = (ball) => (displaySnap && inThrowFlow
      ? throwRate(displaySnap.shown, ball)
      : (e ? throwRate(e, ball) : (displaySnap ? throwRate(displaySnap.shown, ball) : 0)));
    const radarList = displaySnap && inThrowFlow ? displaySnap.list : list;
    const radarActive = displaySnap && inThrowFlow ? displaySnap.shown : e;

    const triggerThrow = (eventCx, ballKey) => {
      if (this.busy || inThrowFlow || ended || index < 0 || !e) return;
      if ((ballKey === "poke" ? (e.balls ?? 0) : (bag[ballKey] ?? 0)) < 1) return;

      const shotSnap = this.makeSnapshot(e, g, caught, party, shiny, list, ballKey);
      this.throwSeq += 1;
      this.snap = shotSnap;
      this.busy = true;
      this.last = { ...e };
      this.pick = null;
      this.error = null;
      this.result = null;
      this.hoveredBall = null;

      startThrow(this.anim, BALL[ballKey].type, shotSnap, Date.now());
      this.ensureAnimTimer(eventCx);
      eventCx.notify();

      eventCx.spawn(async (asyncCx) => {
        try {
          const r = await call("throwBall", ballKey, index);
          this.result = r;
          if (r === "missed" || r === "empty") {
            this.pick = { id: e.id, at: e.at };
            const fresh = this.queue().find((w) => same(w, e));
            if (fresh && this.snap) this.snap.ballsAfter = fresh.balls ?? this.snap.ballsAfter;
          }
          resolveThrowOutcome(this.anim, r, Date.now());
          if (r === "empty" || r === "gone") this.snap = null;
        } catch (error) {
          this.error = error.message;
          this.snap = null;
          resolveThrowOutcome(this.anim, "gone", Date.now());
          setDialogue(this.anim, error.message, Date.now());
        }
        this.busy = false;
        this.ensureAnimTimer(asyncCx);
        asyncCx.notify();
      });
    };

    const triggerRunAway = (eventCx) => {
      if (this.busy || inThrowFlow || ended || index < 0 || !e || e.staying) return;

      const runSnap = this.makeSnapshot(e, g, caught, party, shiny, list);
      this.snap = runSnap;
      this.busy = true;
      this.last = { ...e };
      this.pick = null;
      this.error = null;
      this.hoveredBall = null;

      startRunAway(this.anim, runSnap, Date.now());
      this.ensureAnimTimer(eventCx);
      eventCx.notify();

      eventCx.spawn(async (asyncCx) => {
        try {
          await call("runAway", index);
          this.result = "left";
        } catch (error) {
          this.error = error.message;
          this.snap = null;
          resetToIdle(this.anim, Date.now());
          setDialogue(this.anim, error.message, Date.now());
        }
        this.busy = false;
        this.ensureAnimTimer(asyncCx);
        asyncCx.notify();
      });
    };

    const statusText = this.error ? this.error
      : this.result === "missed" ? SAY.missed(name, e?.balls ?? displaySnap?.ballsAfter)
      : this.result ? SAY[this.result](name)
      : e ? `A wild ${name} appeared! Throw a Poke Ball to catch it.`
      : "No wild Pokemon in the tall grass right now.";

    const lead = displaySnap ? displaySnap.lead : (party[0] ?? null);
    const leadShiny = displaySnap ? displaySnap.leadShiny : (lead ? shiny.includes(lead.id) : false);
    const leadProg = displaySnap ? displaySnap.leadProg : (lead ? progress(lead.xp).into : 0);
    const showLiveBalls = displaySnap && this.anim.phase === "throw" && frame.subPhase === "breakout" && e
      ? (e.balls ?? displaySnap.ballsAfter)
      : (displaySnap ? displaySnap.ballsLeft : (e?.balls ?? 0));

    const aimArc = frame.phase === "idle" && !ended && !inThrowFlow && this.hoveredBall
      ? computeAimArc(this.hoveredBall, stageW, stageH, wide)
      : [];

    const arenaCtx = {
      frame,
      aimArc,
      shown,
      liveEncounter: e,
      ended: ended && !inThrowFlow,
      result: this.result,
      error: this.error,
      busy: this.busy,
      name,
      types: shown ? typesOf(shown.id) : ["NORMAL"],
      category: shown ? categoryOf(shown.id) : "",
      isCaught: displaySnap ? displaySnap.isCaught : (shown ? caught.includes(shown.id) : false),
      isNewEntry: displaySnap ? displaySnap.isNewEntry : (shown ? !caught.includes(shown.id) : false),
      isLegendary: Boolean(shown?.staying),
      isShinyWild: Boolean(shown?.shiny),
      lead,
      leadName: lead ? nameOf(lead.id) : "",
      leadShiny,
      leadProg,
      weakCount: displaySnap ? displaySnap.weakCount : (e?.weak ?? 0),
      ballsLeft: showLiveBalls,
      hasBagBalls: displaySnap ? displaySnap.hasBagBalls : ((bag.poke ?? 0) + (bag.great ?? 0) + (bag.ultra ?? 0) > 0),
      baseOdds: displaySnap ? displaySnap.baseOdds : (e ? Math.round(throwRate(e, "poke") * 100) : 0),
      statusText,
      wide,
      hoveredBall: this.hoveredBall,
      weakenPulse: frame.phase === "weaken" && frame.active,
      onStageResize: (size, sizeCx) => {
        const zoom = Number(settings().zoom) || 1;
        const nw = size.width / zoom;
        const nh = size.height / zoom;
        if (Math.abs(nw - this.stageW) > 0.5 || Math.abs(nh - this.stageH) > 0.5) {
          this.stageW = nw;
          this.stageH = nh;
          sizeCx.notify();
        }
      },
      onDialogueClick: (_ev, dlgCx) => {
        if (frame.dialogue && !frame.dialogue.complete) {
          this.anim.dialogueStartedAt = 0;
          dlgCx.notify();
        } else if (ended && !inThrowFlow && e) {
          this.clearEnded(dlgCx, e, g, caught, party, shiny, list);
        }
      },
    };

    const enc = displaySnap && inThrowFlow
      ? (displaySnap.encounters ?? g.encounters ?? { seen: 0, caught: 0, fled: 0 })
      : (g.encounters ?? { seen: 0, caught: 0, fled: 0 });
    const showEndedActions = ended && !inThrowFlow;
    const showBallDeck = Boolean(shown) && !showEndedActions;
    const isLegendaryTarget = Boolean(shown?.staying);

    const commandDeck = () => v_flex()
      .when(wide, (el) => el.w(336).flex_none().h_full())
      .when(!wide, (el) => el.w_full().flex_none())
      .p(14).gap(12).bg(C.surface).overflow_y_scrollbar()
      .child(this.section(`TALL GRASS RADAR  ${radarList.length}/${WILD_MAX}`))
      .child(this.radarSlots(radarList, radarActive, showEndedActions, inThrowFlow, g, caught, party, shiny))
      .child(this.section(showBallDeck ? "BALL BELT / THROW" : "ENCOUNTER STATUS"))
      .when(showBallDeck, (el) => el.child(v_flex().gap(7)
        .children(["poke", "great", "ultra"].map((ball) => this.ballCartridge(
          ball,
          left[ball],
          rate(ball),
          (_ev, clickCx) => triggerThrow(clickCx, ball),
          ball === "poke",
          left[ball] < 1,
          inThrowFlow,
        )))
        .child(this.actionButton(
          "enc-run-away",
          isLegendaryTarget ? "LEGENDARY WAITS" : "RUN AWAY  [R]",
          (_ev, clickCx) => triggerRunAway(clickCx),
          false,
          isLegendaryTarget || inThrowFlow,
        ))))
      .when(showEndedActions && Boolean(e), (el) => el.child(v_flex().gap(7)
        .child(this.actionButton(
          "enc-next",
          `NEXT: ${nameOf(e.id).toUpperCase()}  [ENTER]`,
          (_ev, nextCx) => this.clearEnded(nextCx, e, g, caught, party, shiny, list),
          true,
        ))
        .child(this.actionButton("enc-close", embedded ? "RETURN TO TERMINALS  [ESC]" : "CLOSE  [ESC]", close, false))))
      .when(!shown || (showEndedActions && !e), (el) => el.child(
        this.actionButton("enc-close", embedded ? "RETURN TO TERMINALS  [ESC]" : "CLOSE  [ESC]", close, true)
      ))
      .child(this.section("FIELD TELEMETRY"))
      .child(h_flex().gap(6)
        .child(this.statTile("SEEN", enc.seen ?? 0, C.cyan))
        .child(this.statTile("CAUGHT", enc.caught ?? 0, C.ledGreen))
        .child(this.statTile("FLED", enc.fled ?? 0, C.ledRed)))
      .when(Boolean(shown), (el) => el.child(v_flex().p(9).gap(4).rounded(6).bg(C.screen).border_1().border_color(C.line)
        .child(h_flex().items_center().justify_between()
          .child(div().font_family(PIXEL).text_size(11).text_color(C.lcd)
            .child(shown.staying ? "STAYS \u00b7 LEGENDARY" : timeLeft(shown.at)))
          .when(Boolean(shown.project), (p) => p.child(div().truncate().max_w(160).text_size(10.5).font_semibold().text_color(C.muted)
            .child(`@ ${projectLabel(shown.project)}`))))
        .child(div().text_size(10.5).text_color(C.muted)
          .child(showBallDeck
            ? "Keys: [1] Poke  [2] Great  [3] Ultra  [R] Run  [Esc] Back"
            : "Press [Enter] for next signal or [Esc] to return."))));

    return v_flex().id("pokedex-encounter").size_full().min_w(0).min_h(0).overflow_hidden()
      .bg(C.surface)
      .when(!embedded, (el) => el.border(1.5).border_color(C.frame).rounded(10).shadow_lg())
      .text_color(C.cream).font_family("Geist")
      .track_focus(this.handle)
      .on_mouse_down("left", () => this.handle.focus())
      .on_size_change((size, eventCx) => {
        const nextW = size.width / (Number(settings().zoom) || 1);
        if (Math.abs(nextW - this.width) > 0.5) {
          this.width = nextW;
          eventCx.notify();
        }
      })
      .on_key_down((ev, eventCx) => {
        if (ev.keystroke === "escape" && embedded) {
          close();
          eventCx.stop_propagation();
          return;
        }
        if (ev.keystroke === "1" && showBallDeck && !inThrowFlow && left.poke > 0) {
          triggerThrow(eventCx, "poke");
          eventCx.stop_propagation();
          return;
        }
        if (ev.keystroke === "2" && showBallDeck && !inThrowFlow && left.great > 0) {
          triggerThrow(eventCx, "great");
          eventCx.stop_propagation();
          return;
        }
        if (ev.keystroke === "3" && showBallDeck && !inThrowFlow && left.ultra > 0) {
          triggerThrow(eventCx, "ultra");
          eventCx.stop_propagation();
          return;
        }
        if (ev.keystroke === "r" && showBallDeck && !inThrowFlow && !isLegendaryTarget) {
          triggerRunAway(eventCx);
          eventCx.stop_propagation();
          return;
        }
        if (ev.keystroke === "enter") {
          if (showEndedActions && e) {
            this.clearEnded(eventCx, e, g, caught, party, shiny, list);
            eventCx.stop_propagation();
          } else if (!e && !inThrowFlow) {
            close();
            eventCx.stop_propagation();
          }
        }
      })
      // Native Silph OS Battle Visor Header
      .child(v_flex().flex_none().bg(C.header).border_b(1).border_color(C.lineSoft)
        .child(div().h(2).w_full().bg(radarList.length ? C.gold : C.cyan))
        .child(h_flex().min_h(40).px(wide ? 14 : 10).py(6).gap(8).items_center()
          .child(this.radarBadge())
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().truncate().font_family(PIXEL).text_size(wide ? 18 : 15).line_height(wide ? "18px" : "16px").text_color(C.cream).child("WILD ENCOUNTER"))
            .child(div().truncate().text_size(9.5).font_semibold().text_color(C.muted)
              .child(wide ? "SILPH OS / TALL GRASS RADAR \u00b7 KANTO SECTOR" : "TALL GRASS RADAR")))
          .child(h_flex().flex_none().h(26).px(wide ? 9 : 7).gap(5).items_center().rounded(4).bg(C.surface).border_1().border_color(C.line)
            .child(div().size(6).rounded(3).bg(radarList.length ? C.ledAmber : C.dim).flex_none())
            .child(div().font_family(PIXEL).text_size(wide ? 12 : 10.5).text_color(radarList.length ? C.ledAmber : C.muted)
              .child(wide ? `TALL GRASS ${radarList.length} / ${WILD_MAX}` : `${radarList.length}/${WILD_MAX}`)))
          .when(Boolean(overlay) || embedded, (el) => el.child(div().id("enc-x").size(26).flex_none().flex().items_center().justify_center()
            .rounded(4).bg(C.panel).border_1().border_color(C.line).cursor_pointer()
            .tooltip("Return to terminals (Esc)")
            .hover((h) => h.bg(C.crimson).border_color(C.crimsonHi)).on_click(close)
            .child(svg("mods/pane/close.svg").size(12).text_color(C.cream))))))
      // Seamless Widescreen Body (or stacked on narrow)
      .when(wide, (el) => el.child(div().flex().flex_row().items_stretch().flex_1().w_full().min_h(0).min_w(0)
        .child(renderBattleArena(arenaCtx))
        .child(commandDeck())))
      .when(!wide, (el) => el.child(v_flex().id("enc-narrow-scroll").flex_1().w_full().min_h(0).overflow_y_scrollbar()
        .child(renderBattleArena(arenaCtx))
        .child(commandDeck())));
  }
}
