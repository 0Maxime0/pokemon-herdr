import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { shared, props, closeOverlay, nextCommand, settings, run } from "herdr";
import { POKEMON } from "./pokemon.js";
import { game, nameOf, projectLabel, PARTY_MAX, levelOf, progress } from "./game.js";
import { call, shareOnX, syncState } from "./server.js";
import { TYPE_STYLE, LEGENDARY_HINT, typesOf, primaryTypeStyle, categoryOf, chainOf } from "./meta.js";

const CAUGHT = "pokedex.caught";
// Silph OS integrated display palette (native screen inside the Kanto MK-I Pokedex hardware)
const C = {
  surface: "#0c1713",
  screenDeep: "#0e1a15",
  header: "#13231d",
  screen: "#13221c",
  panel: "#182c24",
  raised: "#223d32",
  line: "#2b4d3e",
  lineSoft: "#1e362c",
  frame: "#356352",
  crimson: "#c41e3a",
  crimsonHi: "#e8475f",
  lcd: "#d6ecb6",
  lcdHi: "#eaf7d5",
  lcdShade: "#b5d191",
  ink: "#173026",
  cream: "#f8f2e4",
  cyan: "#2cc8ff",
  muted: "#90ab9c",
  dim: "#5e7a6c",
  gold: "#f0c75e",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
};
const CELL_W = 104, CELL_H = 104;
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";
const isGen1 = id => Number.isInteger(id) && id >= 1 && id <= 151;

export default class PokedexCollection extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    const selected = props()?.pokemon;
    this.query = isGen1(selected) ? String(selected) : "";
    this.project = props()?.project ?? null;
    this.partner = props()?.partner ?? null;
    this.label = props()?.label ?? this.project;
    this.partyMode = !this.project && Boolean(props()?.party);
    this.picking = Boolean(this.project) || this.partyMode;
    this.returnTo = "work-body";
    this.lastReqSeq = 0;
    this.applyingReq = false;
    // filterMode: "all" | "caught" | "missing"
    this.filterMode = this.picking ? "caught" : "all";
    const initialCaught = shared(CAUGHT) ?? [];
    this.picked = isGen1(selected) ? selected
      : isGen1(this.partner) ? this.partner
      : initialCaught[0] ?? 1;
    this.width = 1040;
    this.error = "";
    this.input = InputState.new({
      placeholder: "Search name, #001\u2013151, or type (fire, water...)",
      value: this.query,
    });
    this.input.on("change", (_event, cx) => {
      if (this.applyingReq) return;
      this.query = this.input.value();
      this.error = "";
      this.syncPick();
      cx.notify();
    });
    if (!props()?.embedded) this.input.focus();
    cx.spawn(async cx => {
      for (;;) {
        await this.command(await nextCommand());
        cx.notify();
      }
    });
  }

  closeScreen() {
    const overlay = props()?.overlay;
    if (overlay) closeOverlay(overlay);
    else run("layout.select", { stack: "screen", child: this.returnTo || "work-body" });
  }

  applyReq(req) {
    if (!req?.seq || req.seq === this.lastReqSeq) return false;
    this.lastReqSeq = req.seq;
    this.project = req.project ?? null;
    this.partner = req.partner ?? null;
    this.label = req.label ?? this.project;
    this.partyMode = !this.project && (req.mode === "party" || Boolean(req.party));
    this.picking = Boolean(this.project) || this.partyMode;
    this.returnTo = req.returnTo ?? "work-body";
    this.filterMode = this.picking ? "caught" : "all";
    const selected = req.pokemon;
    const initialCaught = this.caught();
    this.query = isGen1(selected) ? String(selected) : "";
    this.applyingReq = true;
    this.input.set_value(this.query);
    this.applyingReq = false;
    this.error = "";
    this.message = "";
    this.picked = isGen1(selected) ? selected
      : isGen1(this.partner) ? this.partner
      : initialCaught[0] ?? 1;
    return true;
  }

  caught() {
    return shared(CAUGHT) ?? [];
  }

  setCaught(id, caught) {
    if (!isGen1(id)) {
      this.error = "Choose a Pokemon number from 001 to 151.";
      return;
    }
    this.error = "";
    const current = this.caught();
    if (current.includes(id) === caught) return;
    return call(caught ? "catch" : "release", id).catch((error) => { this.error = error.message; });
  }

  syncPick() {
    const matches = this.visible();
    if (matches.length && !matches.some(p => p.id === this.picked)) {
      this.picked = matches[0].id;
    }
  }

  command(command) {
    switch (command) {
      case "focus":
        this.error = "";
        this.input.focus();
        return;
      case "show-all":
        this.error = "";
        this.filterMode = "all";
        this.syncPick();
        return;
      case "show-caught":
        this.error = "";
        this.filterMode = "caught";
        this.syncPick();
        return;
      default: {
        if (command.startsWith("search-")) {
          this.error = "";
          this.query = command.slice(7);
          this.input.set_value(this.query);
          this.syncPick();
          return;
        }
        const match = /^(catch|release)-(\d+)$/.exec(command);
        if (!match) {
          this.error = "Use release-<number>, or catch-<number> (debug server only), from 001 to 151.";
          return;
        }
        return this.setCaught(Number(match[2]), match[1] === "catch");
      }
    }
  }

  visible() {
    const query = this.query.trim().toLowerCase().replace(/^#/, "");
    const number = /^\d+$/.test(query) ? Number(query) : null;
    const caught = this.caught();
    const mode = this.picking ? "caught" : this.filterMode;
    return POKEMON.filter(p => {
      const isCaught = caught.includes(p.id);
      if (mode === "caught" && !isCaught) return false;
      if (mode === "missing" && isCaught) return false;
      if (!query) return true;
      if (number !== null) return p.id === number;
      if (p.name.toLowerCase().includes(query)) return true;
      return query.length >= 2 && typesOf(p.id).some(t => t.toLowerCase().startsWith(query));
    });
  }

  typePill(typeName, small = false, clickable = false) {
    const st = TYPE_STYLE[typeName] ?? TYPE_STYLE.NORMAL;
    return div().flex_none().px(small ? 5 : 8).py(small ? 1 : 2).rounded(4)
      .bg(st.bg).border_1().border_color(st.border + "bb")
      .font_family(PIXEL).text_size(small ? 9.5 : 11).line_height(small ? "10px" : "11px")
      .text_color(st.text)
      .when(clickable, el => el.cursor_pointer().tooltip(`Filter catalog by ${typeName} type`)
        .hover(s => s.border_color(C.cyan))
        .on_click((_e, cx) => {
          this.query = typeName.toLowerCase();
          this.input.set_value(this.query);
          this.error = "";
          this.syncPick();
          cx.notify();
        }))
      .child(typeName);
  }

  segment(id, label, active, onClick) {
    return div().id(id).h_full().px(9).flex_none().flex().items_center().rounded(4)
      .bg(active ? C.lcd : C.screen).text_color(active ? C.ink : C.muted)
      .font_family(PIXEL).text_size(11).line_height("11px")
      .cursor_pointer().when(!active, el => el.hover(el => el.bg(C.raised).text_color(C.cream))).on_click(onClick).child(label);
  }

  button(id, label, tip, onClick, { h = 30, px = 11, textSize = 11.5 } = {}) {
    return div().id(id).h(h).px(px).flex_none().flex().items_center().rounded(4)
      .bg(C.lcd).border_1().border_color("#9eb87e").border_b(2).text_color(C.ink)
      .font_family(PIXEL).text_size(textSize).line_height(`${textSize}px`).cursor_pointer().when(Boolean(tip), el => el.tooltip(tip))
      .hover(el => el.bg(C.cyan).border_color(C.cyan).text_color(C.ink)).on_click(onClick).child(label);
  }

  navKey(id, label, onClick, disabled = false) {
    return div().id(id).flex_1().h(28).flex().items_center().justify_center().rounded(4)
      .bg(disabled ? C.screen : C.panel).border_1().border_color(disabled ? C.lineSoft : C.line)
      .font_family(PIXEL).text_size(11).line_height("11px")
      .text_color(disabled ? C.dim : C.cream)
      .when(!disabled, el => el.cursor_pointer().hover(s => s.bg(C.raised).border_color(C.cyan)).on_click(onClick))
      .child(label);
  }

  share(cx) {
    this.message = "Opening X...";
    cx.spawn(async (cx) => {
      try { this.message = await shareOnX(); } catch (error) { this.message = `Share failed: ${error.message}`; }
      cx.notify();
    });
  }

  choose(id, cx) {
    if (this.saving) return;
    this.saving = true;
    this.error = "";
    const project = this.project;
    const request = this.lastReqSeq;
    cx.spawn(async (cx) => {
      try {
        await call("setPartner", project, id);
        await syncState();
        if (this.lastReqSeq === request) this.closeScreen();
      } catch (error) {
        this.error = error.message;
      } finally {
        this.saving = false;
        cx.notify();
      }
    });
  }

  toggleParty(id, cx) {
    if (this.saving) return;
    const adding = !game().party.includes(id);
    this.saving = true;
    this.error = "";
    cx.spawn(async (cx) => {
      try {
        const state = await syncState();
        const party = state["pokedex.game"]?.party ?? [];
        if (party.includes(id) === adding) return;
        const next = adding ? [...party, id] : party.filter(member => member !== id);
        if (!next.length) throw new Error("Your party needs at least one Pokemon.");
        if (next.length > PARTY_MAX) throw new Error(`A party holds ${PARTY_MAX}. Take one out first.`);
        await call("setParty", next);
        await syncState();
      } catch (error) {
        this.error = error.message;
      } finally {
        this.saving = false;
        cx.notify();
      }
    });
  }

  // Left Specimen Inspector Pane: Integrated Optical LCD Viewport + Gen 1 Spec Sheet
  inspectorPane(id, caught, shiny, g, matches) {
    const isCaught = caught.includes(id);
    const isShiny = shiny.includes(id);
    const types = typesOf(id);
    const chain = chainOf(id);
    const entry = g.dex?.[id];
    const xp = g.pokemon?.[id] ?? 0;
    const prog = progress(xp);
    const lv = xp > 0 ? levelOf(xp) : (isCaught ? 1 : null);
    const inParty = g.party.indexOf(id);
    const isMascot = Boolean(this.project) && id === this.partner;
    const isEeveeBranch = chain.length === 4 && chain[0].id === 133;

    const howMap = {
      wild: "Caught in the wild",
      evolved: "Evolved in your party",
      met: "Met when an agent opened",
      starter: "Chosen as your starter",
      gift: "Received as a trainer gift",
      partner: "Project partner",
    };
    const captureLine = isCaught
      ? (entry
        ? [howMap[entry.how] ?? "Registered", new Date(entry.at).toLocaleDateString(), entry.project ? `in ${projectLabel(entry.project)}` : ""].filter(Boolean).join(" / ")
        : "Registered before field logs began")
      : (LEGENDARY_HINT[id] ?? "Unregistered specimen. Encounter in tall grass or evolve an earlier form.");

    const selfStepIdx = chain.findIndex(s => s.id === id);
    const preStep = selfStepIdx > 0 ? (isEeveeBranch ? chain[0] : chain[selfStepIdx - 1]) : null;
    const scannerSignal = LEGENDARY_HINT[id]
      ? "LEGENDARY MILESTONE"
      : preStep
        ? `EVOLVE ${nameOf(preStep.id).toUpperCase()} (${chain[selfStepIdx].via})`
        : "TALL GRASS WILD SIGNAL";

    const idx = matches.findIndex(p => p.id === id);
    const canStep = matches.length > 1;
    let prevId = null;
    let nextId = null;
    if (canStep) {
      if (idx >= 0) {
        prevId = idx > 0 ? matches[idx - 1].id : matches[matches.length - 1].id;
        nextId = idx < matches.length - 1 ? matches[idx + 1].id : matches[0].id;
      } else {
        const before = matches.filter(p => p.id < id);
        const after = matches.filter(p => p.id > id);
        prevId = before.length ? before[before.length - 1].id : matches[matches.length - 1].id;
        nextId = after.length ? after[0].id : matches[0].id;
      }
    }

    const evoNode = (step, w, spriteSize) => {
      const active = step.id === id;
      const own = caught.includes(step.id);
      return v_flex().id(`evo-${step.id}`).flex_none().w(w).py(3).px(2).items_center().rounded(5)
        .bg(active ? C.raised : C.panel).border_1().border_color(active ? C.cyan : C.line + "88")
        .cursor_pointer().tooltip(`#${String(step.id).padStart(3, "0")} ${nameOf(step.id)}`)
        .hover(s => s.bg(C.raised).border_color(C.cyan))
        .on_click((_e, cx) => { this.picked = step.id; cx.notify(); })
        .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(step.id) ? "shiny/" : ""}${step.id}.png`).size(spriteSize).when(!own, el => el.opacity(0.35)))
        .child(div().max_w_full().truncate().text_size(8.5).text_color(active ? C.lcd : own ? C.cream : C.dim).child(nameOf(step.id)));
    };

    const evoBlock = isEeveeBranch
      ? v_flex().p(5).gap(3).items_center().rounded(6).bg(C.screen).border_1().border_color(C.line)
          .child(evoNode(chain[0], 68, 26))
          .child(h_flex().w_full().gap(4).justify_center()
            .children(chain.slice(1).map(branch => v_flex().flex_1().min_w(0).items_center().gap(1)
              .child(div().text_size(8).font_semibold().text_color(C.cyan).child(`\u2193 ${branch.via}`))
              .child(evoNode(branch, 68, 26)))))
      : chain.length === 1
        ? h_flex().p(7).gap(9).items_center().rounded(6).bg(C.screen).border_1().border_color(C.line)
            .child(evoNode(chain[0], 56, 32))
            .child(v_flex().flex_1().min_w(0).gap(1)
              .child(div().font_family(PIXEL).text_size(10.5).text_color(C.lcd).child("STANDALONE SPECIES"))
              .child(div().text_size(10).text_color(C.muted).child("Does not evolve in Gen I Kanto.")))
        : h_flex().p(6).gap(4).items_center().justify_center().rounded(6)
            .bg(C.screen).border_1().border_color(C.line)
            .children(chain.flatMap((step, i) => {
              const out = [];
              if (i > 0) {
                out.push(v_flex().flex_none().items_center().gap(1)
                  .child(div().text_size(9).text_color(C.dim).child("\u2192"))
                  .when(Boolean(step.via), el => el.child(div().text_size(8).font_semibold().text_color(C.cyan).child(step.via))));
              }
              out.push(evoNode(step, 62, 34));
              return out;
            }));

    return v_flex().w(304).flex_none().h_full().p(12).gap(10)
      .bg(C.screenDeep).border_r(1).border_color(C.lineSoft)
      // 1. Clean Optical Specimen Viewport (Backlit Sage-LCD when caught, Deep Radar when unseen)
      .child(v_flex().w_full().h(192).flex_none().rounded(8).overflow_hidden()
        .bg(isCaught ? C.lcd : C.screen)
        .border(1.5).border_color(isShiny ? C.gold : isCaught ? C.lcdShade : C.line)
        // Top LCD telemetry strip
        .child(h_flex().h(24).px(9).items_center().justify_between()
          .bg(isCaught ? C.ink + "14" : C.surface)
          .child(div().font_family(PIXEL).text_size(12.5).text_color(isCaught ? C.ink : C.muted)
            .child(`NO.${String(id).padStart(3, "0")}`))
          .child(h_flex().gap(4).items_center()
            .when(isShiny, el => el.child(div().px(5).py(0.5).rounded(3).bg(C.ink)
              .font_family(PIXEL).text_size(10).text_color(C.gold).child("\u2726 SHINY")))
            .when(isCaught && !isShiny, el => el.child(h_flex().gap(4).items_center()
              .child(image(`${ART}/pokeball.svg`).size(12).flex_none())
              .child(div().font_family(PIXEL).text_size(10.5).text_color(C.ink).child(lv ? `LV${lv}` : "CAUGHT"))))
            .when(!isCaught, el => el.child(div().font_family(PIXEL).text_size(10).text_color(C.dim).child("UNSEEN")))))
        // Center Pokemon stage with watermark & ground pad
        .child(div().relative().flex_1().w_full().flex().items_center().justify_center().overflow_hidden()
          .child(image(`${ART}/specimen-reticle.svg`).absolute().w(268).h(136).opacity(isCaught ? 0.65 : 0.35))
          .child(image(`${ART}/${isCaught ? "pokeball-watermark" : "pokeball-watermark-light"}.svg`).absolute().size(104).opacity(isCaught ? 0.85 : 0.7))
          .child(div().absolute().bottom(18).w(134).h(16).rounded(8)
            .bg(isCaught ? C.lcdShade : C.panel).border_1().border_color(isCaught ? C.ink + "2a" : C.line))
          .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(id) ? "shiny/" : ""}${id}.png`).size(112).mb(14)
            .when(!isCaught, el => el.opacity(0.32))
            .when(isCaught, el => el.loop("top", { from: 0, to: -4, period: 1050 }))))
        // Primary elemental type hairline
        .child(div().h(2).w_full().flex_none().bg(primaryTypeStyle(id).bar).opacity(isCaught ? 0.9 : 0.45))
        // Bottom classification strip
        .child(h_flex().h(22).px(8).items_center().justify_center()
          .bg(isCaught ? C.ink : C.surface)
          .child(div().truncate().font_family(PIXEL).text_size(10.5).text_color(isCaught ? C.lcd : C.muted)
            .child(categoryOf(id)))))
      // 2. Scrollable Spec Sheet Area
      .child(v_flex().id("collection-inspector-scroll").flex_1().min_h(0).gap(9).overflow_y_scrollbar()
        // Species name & elemental types
        .child(v_flex().flex_none().gap(5)
          .child(h_flex().items_center().justify_between().gap(6)
            .child(div().truncate().font_family(PIXEL).text_size(19).line_height("19px").text_color(C.cream)
              .child(nameOf(id).toUpperCase()))
            .when(inParty >= 0, el => el.child(div().px(6).py(1).rounded(3)
              .bg(inParty === 0 ? C.gold : C.panel).border_1().border_color(inParty === 0 ? C.gold : C.line)
              .font_family(PIXEL).text_size(10).text_color(inParty === 0 ? C.ink : C.lcd)
              .child(inParty === 0 ? "LEAD" : "PARTY"))))
          .child(h_flex().gap(5).items_center().children(types.map(t => this.typePill(t, false, true)))))
        // Evolution lineage
        .child(v_flex().flex_none().gap(4)
          .child(h_flex().gap(5).items_center()
            .child(div().size(4.5).rounded(3).bg(C.cyan))
            .child(div().font_family(PIXEL).text_size(10.5).text_color(C.muted).child("EVOLUTION LINE")))
          .child(evoBlock))
        // Field Log
        .child(v_flex().flex_none().gap(4)
          .child(h_flex().gap(5).items_center()
            .child(div().size(4.5).rounded(3).bg(isCaught ? C.ledGreen : C.dim))
            .child(div().font_family(PIXEL).text_size(10.5).text_color(C.muted).child("FIELD LOG")))
          .child(div().p(8).rounded(6).bg(C.screen).border_1().border_color(C.line)
            .text_size(11).line_height("15px").text_color(isCaught ? C.cream : C.muted).child(captureLine)))
        // Training Data (caught) or Scanner Signal (unseen)
        .child(v_flex().flex_none().gap(4)
          .child(h_flex().gap(5).items_center()
            .child(div().size(4.5).rounded(3).bg(isCaught ? C.lcd : C.ledAmber))
            .child(div().font_family(PIXEL).text_size(10.5).text_color(C.muted)
              .child(isCaught ? "TRAINING DATA" : "SCANNER SIGNAL")))
          .when(isCaught, el => el.child(v_flex().p(8).gap(5).rounded(6).bg(C.screen).border_1().border_color(C.line)
            .child(h_flex().items_center().justify_between()
              .child(div().font_family(PIXEL).text_size(11).text_color(C.lcd).child(`LV ${lv}`))
              .child(div().text_size(10).font_semibold().text_color(inParty === 0 ? C.gold : inParty > 0 ? C.cyan : C.muted)
                .child(inParty === 0 ? "PARTY LEAD / 100% XP" : inParty > 0 ? "DAY CARE / 25% XP" : "IN PC STORAGE")))
            .child(div().h(5).w_full().flex().items_center().rounded(3).bg(C.surface).overflow_hidden()
              .child(div().h(5).rounded(3).bg(inParty === 0 ? C.gold : C.cyan).w(`${Math.max(4, Math.round(prog.into * 100))}%`)))
            .child(h_flex().items_center().justify_between().text_size(9.5).text_color(C.muted)
              .child(div().child(`${xp} TOTAL XP`))
              .child(div().child(lv >= 100 ? "MAX LEVEL" : `${Math.round(prog.into * 100)}% TO LV ${lv + 1}`)))))
          .when(!isCaught, el => el.child(h_flex().p(8).gap(7).items_center().rounded(6).bg(C.screen).border_1().border_color(C.line)
            .child(div().size(7).flex_none().rounded(4).bg(LEGENDARY_HINT[id] ? C.gold : C.ledAmber))
            .child(div().flex_1().min_w(0).truncate().font_family(PIXEL).text_size(10).text_color(C.cream).child(scannerSignal)))))
        // Picker primary CTA
        .when(Boolean(this.project) && isCaught && !isMascot, el => el.child(
          this.button("inspect-choose-mascot", `SET ${nameOf(id).toUpperCase()} AS MASCOT`, null, (_e, cx) => this.choose(id, cx)).w_full().justify_center()))
        .when(this.partyMode && isCaught, el => el.child(
          this.button("inspect-toggle-party", inParty >= 0 ? `REMOVE ${nameOf(id).toUpperCase()} FROM PARTY` : `ADD ${nameOf(id).toUpperCase()} TO PARTY`, null,
            (_e, cx) => { this.toggleParty(id, cx); cx.notify(); }).w_full().justify_center())))
      // 3. Integrated Screen Prev / Next Controls
      .child(h_flex().flex_none().gap(8).items_center().pt(2)
        .child(this.navKey("dex-prev", "\u25c0 PREV", (_e, cx) => { if (prevId) { this.picked = prevId; cx.notify(); } }, !canStep))
        .child(this.navKey("dex-next", "NEXT \u25b6", (_e, cx) => { if (nextId) { this.picked = nextId; cx.notify(); } }, !canStep)));
  }

  card(p, caught, shiny, g) {
    const isCaught = caught.includes(p.id);
    const gold = shiny.includes(p.id);
    const mascot = Boolean(this.project) && p.id === this.partner;
    const slot = this.partyMode ? g.party.indexOf(p.id) : -1;
    const tag = mascot ? "MASCOT" : slot === 0 ? "LEAD" : slot > 0 ? "PARTY" : null;
    const inspected = this.picked === p.id;
    const typeStyle = primaryTypeStyle(p.id);
    const borderCol = inspected ? C.cyan : gold ? C.gold : mascot ? C.crimsonHi : isCaught ? C.line : C.lineSoft;

    return v_flex().id(`pokemon-${p.id}`).relative().flex_1().min_w(0).h(CELL_H).overflow_hidden().rounded(6)
      .bg(isCaught ? (inspected || tag ? C.raised : "#1a3329") : (inspected ? "#172a22" : C.screen))
      .border(inspected ? 1.5 : 1).border_color(borderCol)
      .cursor_pointer()
      .hover(s => s.bg(isCaught ? C.raised : "#1a2f25").border_color(gold ? C.gold : C.cyan))
      .on_click((_e, cx) => {
        this.picked = p.id;
        if (Boolean(this.project) && isCaught && !mascot) this.choose(p.id, cx);
        else if (this.partyMode && isCaught) this.toggleParty(p.id, cx);
        cx.notify();
      })
      .child(div().h(2.5).w_full().bg(inspected ? C.cyan : gold ? C.gold : isCaught ? typeStyle.bar : C.lineSoft))
      .child(v_flex().flex_1().px(5).py(4).gap(1).items_center()
        .child(h_flex().w_full().h(12).justify_between().items_center()
          .child(div().font_family(PIXEL).text_size(10).text_color(isCaught ? C.lcd : C.dim).child(`#${String(p.id).padStart(3, "0")}`))
          .when(Boolean(tag), el => el.child(div().px(3).rounded(2).bg(C.screenDeep).text_size(8.5).font_bold().text_color(mascot ? C.crimsonHi : C.gold).child(tag)))
          .when(!tag && gold, el => el.child(div().text_size(10).text_color(C.gold).child("\u2726")))
          .when(!tag && !gold && isCaught, el => el.child(image(`${ART}/pokeball.svg`).size(10.5).flex_none())))
        .child(div().relative().size(52).flex().items_center().justify_center()
          .when(isCaught, el => el.child(image(`${ART}/pokeball-watermark-light.svg`).absolute().size(42).opacity(0.92)))
          .child(image(`mods/pokedex-agents/pokemon/${gold ? "shiny/" : ""}${p.id}.png`).size(50).flex_none().when(!isCaught, el => el.opacity(0.30))))
        .child(div().max_w_full().truncate().text_size(11).text_color(isCaught ? C.cream : C.dim)
          .when(isCaught, el => el.font_semibold()).child(p.name)));
  }

  render(cx) {
    const embedded = Boolean(props()?.embedded);
    if (embedded && this.applyReq(shared("pokedex.collection.req"))) {
      cx.spawn(async () => { this.input.focus(); });
    }
    const g = game();
    const caught = this.caught();
    const shiny = g.shiny;
    const matches = this.visible();
    const compactWidth = this.width < 760;
    const gridAreaW = compactWidth ? this.width - 36 : this.width - 336;
    const columns = Math.max(2, Math.min(6, Math.floor(gridAreaW / CELL_W)));
    const filtered = this.filterMode !== "all" || this.picking || this.query.trim() !== "";
    const pct = Math.round((caught.length / 151) * 100);
    const activeId = isGen1(this.picked) ? this.picked : (matches[0]?.id ?? 1);
    const statusHint = this.project
      ? "Click a caught Pokemon to assign it as mascot."
      : this.partyMode
        ? "Click a caught Pokemon to add or remove it from your party."
        : compactWidth
          ? "Showing matching Kanto species."
          : "Click any specimen to inspect it on the left display.";
    const allCompleteMissing = !this.picking && this.filterMode === "missing" && caught.length === 151 && !this.query.trim();

    const rows = [];
    for (let i = 0; i < matches.length; i += columns) {
      const cells = matches.slice(i, i + columns);
      rows.push(h_flex().h(CELL_H).flex_none().gap(6)
        .children(cells.map(p => this.card(p, caught, shiny, g)))
        .children(Array.from({ length: columns - cells.length }, () => div().flex_1().min_w(0))));
    }

    return v_flex().id("pokedex-collection").size_full().min_w(0).min_h(0).overflow_hidden()
      .bg(C.surface)
      .when(!embedded, el => el.border(1.5).border_color(C.frame).rounded(10).shadow_lg())
      .text_color(C.cream).font_family("Geist")
      .track_focus(this.handle)
      .on_size_change((size, cx) => {
        this.width = size.width / (Number(settings().zoom) || 1);
        cx.notify();
      })
      .on_key_down((e, cx) => {
        if (e.keystroke === "escape" && embedded) {
          this.closeScreen();
          cx.stop_propagation();
          return;
        }
        if (this.picking || e.keystroke !== "ctrl-s") return;
        this.share(cx);
        cx.stop_propagation();
        cx.notify();
      })
      // 1. Native Silph OS Visor Header (integrated inside the Pokedex screen)
      .child(v_flex().flex_none().bg(C.header)
        .child(div().h(2).w_full().bg(C.cyan))
        .child(h_flex().h(40).px(14).gap(8).items_center()
          .child(div().size(26).flex_none().rounded(5).bg(C.surface).border_1().border_color(C.line)
            .flex().items_center().justify_center()
            .child(image(`${ART}/pokeball.svg`).size(16).flex_none()))
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().truncate().font_family(PIXEL).text_size(18).line_height("18px").text_color(C.cream)
              .child(this.project ? `CHOOSE MASCOT / ${String(this.label).toUpperCase()}` : this.partyMode ? "CHOOSE YOUR PARTY" : "KANTO POKEDEX"))
            .child(div().text_size(9.5).font_semibold().text_color(C.muted)
              .child("SILPH OS ENCYCLOPEDIA / GEN I #001\u2013151")))
          .child(h_flex().flex_none().h(26).px(9).gap(6).items_center().rounded(4).bg(C.surface).border_1().border_color(C.line)
            .child(div().size(6).rounded(3).bg(caught.length === 151 ? C.gold : C.cyan).flex_none())
            .child(div().font_family(PIXEL).text_size(12).text_color(C.cream).child(`${caught.length} / 151`))
            .child(div().text_size(10.5).font_semibold().text_color(C.lcd).child(`${pct}%`)))
          .when(!this.picking && Boolean(this.message), el => el.child(div().flex_none().text_size(11).text_color(C.muted).child(this.message)))
          .when(!this.picking, el => el.child(this.button("collection-share", "SHARE ON X", "Post your progress on X (Ctrl-S)",
            (_e, cx) => { this.share(cx); cx.notify(); }, { h: 26, px: 9, textSize: 11 })))
          .when(embedded && this.returnTo === "trainer-screen", el => el.child(div().id("collection-back").h(26).px(9).flex_none().flex().items_center().rounded(4)
            .bg(C.panel).border_1().border_color(C.line).font_family(PIXEL).text_size(11).line_height("11px").text_color(C.cream)
            .cursor_pointer().tooltip("Return to Trainer License (Esc)")
            .hover(s => s.bg(C.raised).border_color(C.cyan))
            .on_click(() => this.closeScreen())
            .child("\u2190 TRAINER")))
          .when((Boolean(props()?.overlay) || embedded) && !(embedded && this.returnTo === "trainer-screen"), el => el.child(div().id("collection-close").size(26)
            .flex_none().flex().items_center().justify_center().rounded(4)
            .bg(C.panel).border_1().border_color(C.line).cursor_pointer()
            .tooltip("Return to terminals (Esc)")
            .hover(el => el.bg(C.crimson).border_color(C.crimsonHi))
            .on_click(() => this.closeScreen())
            .child(svg("mods/pane/close.svg").size(12).text_color(C.cream)))))
        // Full-width subtle completion progress hairline
        .child(div().h(2).w_full().flex_none().flex().items_center().bg(C.lineSoft)
          .child(div().h(2).bg(caught.length === 151 ? C.gold : C.cyan).w(`${Math.max(caught.length > 0 ? 2 : 0, (caught.length / 151) * 100)}%`))))
      // 2. Seamless Split-Screen Body (Left Specimen Display + Right 151 Catalog)
      .child(div().flex().flex_row().items_stretch().flex_1().w_full().min_h(0).min_w(0)
        .when(!compactWidth, el => el.child(this.inspectorPane(activeId, caught, shiny, g, matches)))
        .child(v_flex().flex_1().h_full().min_w(0).min_h(0).p(12).gap(9).bg(C.surface)
          .when(this.picking, el => el.child(div().flex_none().px(10).py(6).rounded(5).bg(C.panel).border_1().border_color(C.line)
            .text_size(11.5).text_color(C.muted)
            .child(this.project
              ? "Click a caught Pokemon to set it as this project's mascot. Mascots are cosmetic; XP goes to your party lead."
              : `Click a caught Pokemon to add or remove it from your party (up to ${PARTY_MAX}). Lead earns 100% XP; Day Care gets 25%.`)))
          // Search & Filter Controls
          .child(h_flex().h(34).flex_none().gap(8).items_center()
            .child(h_flex().flex_1().min_w(0).h_full().px(10).gap(8).items_center().rounded(6)
              .bg(C.screen).border_1().border_color(C.line)
              .on_key_down((e, cx) => {
                if (e.keystroke === "escape" && embedded) {
                  this.closeScreen();
                  cx.stop_propagation();
                }
              })
              .child(svg("mods/workspace-chrome/search.svg").size(14).flex_none().text_color(C.cyan))
              .child(Input.new(this.input).flex_1().min_w(0).h_full().text_size(12.5).text_color(C.cream))
              .when(Boolean(this.query), el => el.child(div().id("collection-clear-search").size(20).flex_none()
                .flex().items_center().justify_center().rounded(4).bg(C.panel).border_1().border_color(C.line)
                .cursor_pointer().tooltip("Clear search").text_color(C.muted)
                .hover(s => s.bg(C.raised).border_color(C.cyan).text_color(C.cream))
                .on_click((_e, cx) => {
                  this.query = "";
                  this.input.set_value("");
                  this.error = "";
                  this.syncPick();
                  cx.notify();
                })
                .child(svg("mods/pane/close.svg").size(10)))))
            .when(!this.picking, el => el.child(h_flex().h_full().flex_none().p(3).gap(3).rounded(6)
              .bg(C.screen).border_1().border_color(C.line)
              .child(this.segment("collection-all", "ALL 151", this.filterMode === "all", (_e, cx) => { this.filterMode = "all"; this.error = ""; this.syncPick(); cx.notify(); }))
              .child(this.segment("collection-caught", `CAUGHT (${caught.length})`, this.filterMode === "caught", (_e, cx) => { this.filterMode = "caught"; this.error = ""; this.syncPick(); cx.notify(); }))
              .child(this.segment("collection-missing", "MISSING", this.filterMode === "missing", (_e, cx) => { this.filterMode = "missing"; this.error = ""; this.syncPick(); cx.notify(); })))))
          // Priority Error Banner
          .when(Boolean(this.error), el => el.child(h_flex().flex_none().px(10).py(5).gap(8).items_center().rounded(5)
            .bg("#3d121d").border_1().border_color(C.ledRed).tooltip(this.error)
            .child(div().flex_1().min_w(0).truncate().text_size(11.5).font_semibold().text_color("#ffb9b1").child(this.error))))
          // Filter status bar
          .when(filtered && !this.error, el => el.child(h_flex().h(15).flex_none().items_center().justify_between().text_size(11).text_color(C.muted)
            .child(div().truncate().child(statusHint))
            .child(div().flex_none().font_semibold().text_color(C.lcd).child(`${matches.length} shown`))))
          // 151 Specimen Grid
          .child(v_flex().id("collection-grid").flex_1().min_h(0).gap(6).pr(2)
            .overflow_y_scrollbar()
            .children(rows)
            .when(matches.length === 0, el => el.child(v_flex().flex_1().items_center()
              .justify_center().gap(8).py(30)
              .child(image(`${ART}/pokeball.svg`).size(34).opacity(0.7))
              .child(div().font_family(PIXEL).text_size(16).text_color(allCompleteMissing ? C.gold : C.cream)
                .child(allCompleteMissing ? "KANTO POKEDEX COMPLETE!" : (this.filterMode === "caught" || this.picking) && caught.length === 0 ? "NO CATCHES YET" : "NO POKEMON FOUND"))
              .child(div().text_size(12).text_color(C.muted)
                .child(allCompleteMissing ? "All 151 Gen I species are registered in your Pokedex." : "Search by name, #001\u2013151, or type (e.g. fire, water, psychic)."))
              .when(!this.picking || Boolean(this.query.trim()), el => el.child(
                this.button("collection-reset-filter", this.picking ? "CLEAR SEARCH" : "SHOW ALL 151", null,
                  (_event, cx) => {
                    this.query = "";
                    this.input.set_value("");
                    this.error = "";
                    if (!this.picking) this.filterMode = "all";
                    this.syncPick();
                    cx.notify();
                  }))))))));
  }
}
