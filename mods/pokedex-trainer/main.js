import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, setShared, props, closeOverlay, openOverlay, settings, run, checking } from "herdr";
import { call, shareOnX, questsNow, streakNow, weekNow, gymNow, syncState } from "./server.js";
import { game, BADGES, MEDALS, GYMS, ITEMS, CAUGHT, GIFTS, STARTERS, DAYCARE, PARTY_MAX, TIERS, TUTORIAL, STREAK_NEED, progress, partyOf, itemsFor, trainerLevel, nameOf } from "./game.js";
import { recapView } from "./recap.js";

// Silph OS integrated Indigo League Trainer License palette (native screen inside the Kanto MK-I Pokedex hardware)
const C = {
  surface: "#0c1713",
  screenDeep: "#0e1a15",
  header: "#13231d",
  velvet: "#08100d",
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
  goldDim: "#9c7d32",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
};
const TIER_COLOR = ["#d99455", "#cfd9d2", C.gold];
const STARTER_META = {
  1: { type: "GRASS", accent: "#4ce68a", bg: "#132c20" },
  4: { type: "FIRE", accent: "#ff6b4a", bg: "#2e1918" },
  7: { type: "WATER", accent: "#2cc8ff", bg: "#122733" },
};
const BALL_ICON = {
  poke: "mods/pokedex-console/art/pokeball.svg",
  great: "mods/pokedex-console/art/greatball.svg",
  ultra: "mods/pokedex-console/art/ultraball.svg",
};
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";

function leagueRank(g) {
  if (g.fame || g.badges.includes("champion")) return { title: "KANTO CHAMPION", color: C.gold };
  if (g.badges.includes("elite") || g.league) return { title: "ELITE CHALLENGER", color: "#c5a3ff" };
  const n = g.badges.filter(id => GYMS.some(x => x.id === id)).length;
  if (n >= 6) return { title: "ACE TRAINER", color: C.cyan };
  if (n >= 3) return { title: "GYM CHALLENGER", color: C.ledGreen };
  if (n >= 1) return { title: "FIELD TRAINER", color: C.lcd };
  return { title: "ROOKIE TRAINER", color: C.muted };
}

export default class PokedexTrainer extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    if (!props()?.embedded) this.handle.focus();
    this.width = 1080;
    this.message = "";
    this.lastReqSeq = 0;
    if (!props()?.recap && !checking()) {
      call("seen", "trainer").catch(() => {});
      if (!props()?.embedded) cx.spawn(() => syncState().catch(() => {}));
    }
  }

  closeScreen() {
    const overlay = props()?.overlay;
    if (overlay) closeOverlay(overlay);
    else run("layout.select", { stack: "screen", child: "work-body" });
  }

  openPartyPicker() {
    if (props()?.embedded) {
      setShared("pokedex.collection.req", { seq: Date.now(), mode: "party", returnTo: "trainer-screen" });
      run("layout.select", { stack: "screen", child: "collection-screen" });
    } else {
      openOverlay({ mod: "pokedex-collection", kind: "dialog", width: 1040, height: 680, props: { party: true } });
    }
  }

  share(cx) {
    this.message = "Opening X...";
    cx.spawn(async (cx) => {
      try { this.message = await shareOnX(); } catch (error) { this.message = `Share failed: ${error.message}`; }
      cx.notify();
    });
  }

  act(cx, action, ...args) {
    if (action === "setLead" && this.savingLead) return;
    if (action === "setLead") this.savingLead = true;
    this.message = "";
    cx.spawn(async (cx) => {
      try {
        await call(action, ...args);
        if (action === "setLead") await syncState();
      } catch (error) {
        this.message = error.message;
      } finally {
        if (action === "setLead") this.savingLead = false;
        cx.notify();
      }
    });
  }

  section(label, right) {
    return h_flex().flex_none().pt(2).gap(6).items_center()
      .child(div().size(5).rounded(3).bg(C.cyan).flex_none())
      .child(div().flex_none().font_family(PIXEL).text_size(12).text_color(C.lcd).child(label))
      .child(div().flex_1().h(1).bg(C.lineSoft))
      .when(Boolean(right), el => el.child(right));
  }

  softKey(id, label, tip, onClick) {
    return div().id(id).h(24).px(9).flex_none().flex().items_center().rounded(4)
      .bg(C.panel).border_1().border_color(C.line)
      .font_family(PIXEL).text_size(10.5).line_height("11px").text_color(C.cream)
      .cursor_pointer().tooltip(tip).hover(el => el.bg(C.raised).border_color(C.cyan)).on_click(onClick).child(label);
  }

  inlineKey(id, label, tip, onClick) {
    return div().id(id).h(20).px(6).flex_none().flex().items_center().rounded(3)
      .bg(C.panel).border_1().border_color(C.line)
      .font_family(PIXEL).text_size(9.5).line_height("10px").text_color(C.cream)
      .cursor_pointer().tooltip(tip).hover(el => el.bg(C.raised).border_color(C.cyan)).on_click(onClick).child(label);
  }

  button(id, label, tip, onClick, { h = 26, px = 9, textSize = 11 } = {}) {
    return div().id(id).h(h).px(px).flex_none().flex().items_center().rounded(4)
      .bg(C.lcd).border_1().border_color("#9eb87e").border_b(2).text_color(C.ink)
      .font_family(PIXEL).text_size(textSize).line_height(`${textSize}px`).cursor_pointer().tooltip(tip)
      .hover(el => el.bg(C.cyan).border_color(C.cyan).text_color(C.ink)).on_click(onClick).child(label);
  }

  bar(into, h = 5, fill = C.cyan, track = C.surface) {
    const pct = Math.max(0, Math.min(100, Math.round(into * 100)));
    return div().h(h).w_full().flex().items_center().rounded(3).bg(track).overflow_hidden()
      .child(div().h(h).rounded(3).bg(fill).w(`${pct}%`));
  }

  statCard(label, value, note, accent, iconSvg = null) {
    return v_flex().flex_1().min_w(0).overflow_hidden().rounded(5)
      .bg(C.screen).border_1().border_color(C.line)
      .child(div().h(2).w_full().bg(accent))
      .child(v_flex().px(7).py(4).gap(1)
        .child(h_flex().gap(3).items_center()
          .when(Boolean(iconSvg), el => el.child(svg(iconSvg).size(9.5).flex_none().text_color(accent)))
          .child(div().text_size(8.5).font_semibold().text_color(C.muted).child(label.toUpperCase())))
        .child(h_flex().min_w(0).gap(3).items_end()
          .child(div().flex_none().font_family(PIXEL).text_size(15).line_height("15px").text_color(C.cream).child(String(value)))
          .when(Boolean(note), el => el.child(div().min_w(0).truncate().text_size(9).text_color(C.muted).child(note)))));
  }

  // Hero Trainer Passport Card: Clean Optical Backlit Sage-LCD Lead Portrait + Level/XP/Stats
  passport(g, party, caught) {
    const tr = trainerLevel(g), lo = 40 * tr ** 2, hi = 40 * (tr + 1) ** 2;
    const xpFrac = Math.min(1, Math.max(0, (g.lifetime - lo) / (hi - lo)));
    const enc = g.encounters, lead = party[0];
    const freezes = g.streak.freezes ?? 0, streak = streakNow(g);
    const frozen = freezes ? ` / ${freezes}f` : "";
    const rank = leagueRank(g);

    return h_flex().flex_none().p(10).gap(12).items_center().rounded(8)
      .bg(C.panel).border_1().border_color(C.line)
      // Clean Optical Sage-LCD Lead Portrait Glass (no fake mini-device plastic bezel)
      .child(v_flex().w(90).h(92).flex_none().rounded(7).overflow_hidden()
        .bg(lead ? C.lcd : C.screen).border(1.5).border_color(lead ? C.gold : C.line)
        .child(div().relative().flex_1().w_full().flex().items_center().justify_center().overflow_hidden()
          .child(image(`${ART}/specimen-reticle.svg`).absolute().w(86).h(48).opacity(lead ? 0.5 : 0.25))
          .child(image(`${ART}/${lead ? "pokeball-watermark" : "pokeball-watermark-light"}.svg`).absolute().size(58).opacity(0.82))
          .when(Boolean(lead), el => el.child(div().absolute().bottom(5).w(58).h(10).rounded(5).bg(C.lcdShade)))
          .child(lead
            ? image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(lead.id) ? "shiny/" : ""}${lead.id}.png`).size(68).mb(4).loop("top", { from: 0, to: -3, period: 1000 })
            : image(`${ART}/pokeball.svg`).size(28).opacity(0.8)))
        .child(h_flex().h(17).w_full().px(4).items_center().justify_center()
          .bg(lead ? C.ink : C.surface)
          .child(div().truncate().font_family(PIXEL).text_size(9.5).text_color(lead ? C.lcd : C.muted)
            .child(lead ? `LV${lead.level} LEAD` : "NO LEAD"))))
      // Right: Trainer Level, Rank Seal, XP Bar, and 4 Telemetry Tiles
      .child(v_flex().flex_1().min_w(0).gap(6)
        .child(v_flex().gap(3.5)
          .child(h_flex().items_center().justify_between().gap(8)
            .child(div().font_family(PIXEL).text_size(20).line_height("20px").text_color(C.cream).child(`TRAINER LV ${tr}`))
            .child(div().px(6).py(1.5).rounded(4).bg(C.surface).border_1().border_color(rank.color + "77")
              .font_family(PIXEL).text_size(10).line_height("10px").text_color(rank.color).child(rank.title)))
          .child(this.bar(xpFrac, 5, C.lcd))
          .child(h_flex().items_center().justify_between().text_size(10).text_color(C.muted)
            .child(div().child(`${g.lifetime} / ${hi} XP`))
            .child(div().font_semibold().text_color(C.lcd).child(`${Math.round(xpFrac * 100)}% to Lv ${tr + 1}`))))
        .child(h_flex().gap(5)
          .child(this.statCard("Caught", `${caught.length}/151`, g.shiny.length ? `${g.shiny.length}\u2726` : null, C.lcd))
          .child(this.statCard("Tasks", g.tasks, g.subtasks ? `+${g.subtasks}` : null, C.cyan))
          .child(streak
            ? this.statCard("Streak", `${streak}d`, `best ${g.streak.best}${frozen}`, C.ledAmber, `${ART}/flame.svg`)
            : this.statCard("Streak", `${weekNow(g)}/${STREAK_NEED}`, `wk${frozen}`, C.ledAmber, `${ART}/flame.svg`))
          .child(this.statCard("Wild", `${enc.caught}/${enc.seen}`, enc.fled ? `${enc.fled}f` : null, C.ledGreen))));
  }

  pick(id, tip, onClick) {
    const meta = STARTER_META[id];
    const accent = meta?.accent ?? C.cyan;
    return v_flex().id(`pick-${id}`).relative().flex_1().min_w(0).overflow_hidden().rounded(7)
      .bg(C.screen).border_1().border_color(accent + "88")
      .cursor_pointer().tooltip(tip)
      .hover(el => el.bg(C.raised).border_color(accent))
      .on_click(onClick)
      .child(div().h(3).w_full().bg(accent))
      .child(v_flex().p(7).gap(4).items_center()
        .child(div().relative().w_full().h(64).rounded(5).bg(C.lcd).border_1().border_color(C.ink + "33")
          .flex().items_center().justify_center().overflow_hidden()
          .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(48).opacity(0.85))
          .child(image(`mods/pokedex-agents/pokemon/${id}.png`).size(58).loop("top", { from: 0, to: -3, period: 950 })))
        .child(div().font_family(PIXEL).text_size(13).text_color(C.cream).child(nameOf(id).toUpperCase()))
        .when(Boolean(meta), el => el.child(div().px(6).py(1).rounded(3).bg(meta.bg).border_1().border_color(accent + "66")
          .font_family(PIXEL).text_size(9.5).line_height("10px").text_color(accent).child(`#${String(id).padStart(3, "0")} / ${meta.type}`))));
  }

  panel(id, title, text, ...children) {
    return v_flex().id(id).flex_none().overflow_hidden().rounded(7)
      .bg(C.panel).border_1().border_color(C.line)
      .child(div().h(2.5).w_full().bg(C.cyan))
      .child(v_flex().p(8).gap(5)
        .child(h_flex().gap(8).items_center()
          .child(div().font_family(PIXEL).text_size(12.5).text_color(C.cyan).child(title))
          .when(Boolean(text), el => el.child(div().flex_1().min_w(0).truncate().text_size(10.5).text_color(C.muted).child(text))))
        .children(children));
  }

  explainer() {
    const steps = [
      "One party for everything: XP goes to your lead across all projects; Day Care gets 25%.",
      "Projects keep their Pokemon as mascots. Click any agent card's Pokemon to swap it.",
      "Trainer level grows with lifetime XP; gifts unlock at Lv 5, 10, 15, 20 and 30.",
    ];
    return this.panel("trainer-phase2", "NEW POKEDEX", null,
      ...steps.map((s, i) => h_flex().gap(8).items_start().text_size(11)
        .child(div().flex_none().px(5).rounded(3).bg(C.screen).font_family(PIXEL).text_size(11).text_color(C.lcd).child(`${i + 1}`))
        .child(div().flex_1().min_w(0).child(s))),
      h_flex().child(div().flex_1()).child(this.button("trainer-phase2-ok", "GOT IT", "Don't show this again",
        (_e, cx) => { this.act(cx, "seen", "phase2"); cx.notify(); }, { h: 30, px: 12, textSize: 11.5 })));
  }

  oak(g) {
    const done = g.tutorial.length;
    const total = TUTORIAL.length;
    return this.panel("trainer-oak", `PROFESSOR OAK  ${done}/${total}`,
      "Finish all 5 steps for 5 Poke Balls.",
      this.bar(done / total, 4, C.ledGreen),
      h_flex().flex_wrap().gap_x(5).gap_y(3.5)
        .children(TUTORIAL.map(t => {
          const ok = g.tutorial.includes(t.id);
          return h_flex().flex_grow(1).flex_basis(205).min_w(0).px(6).py(2.5).gap(6).items_center().rounded(4)
            .bg(C.screen).border_1().border_color(ok ? C.ledGreen + "44" : C.line + "66").text_size(10.5)
            .child(div().flex_none().size(12).rounded(3).bg(ok ? C.ledGreen : C.panel).flex().items_center().justify_center()
              .font_family(PIXEL).text_size(9.5).text_color(ok ? C.ink : C.muted).child(ok ? "\u2713" : "-"))
            .child(div().flex_1().min_w(0).truncate().text_color(ok ? C.muted : C.cream).child(t.goal));
        })));
  }

  starter(g) {
    return this.panel("trainer-starter", "CHOOSE YOUR STARTER",
      `Leads your party and earns all XP.${g.bank ? ` (${g.bank} XP banked)` : ""}`,
      h_flex().gap(8).children(STARTERS.map(id => this.pick(id, `Choose ${nameOf(id)}`,
        (_e, cx) => { this.act(cx, "chooseStarter", id); cx.notify(); }))));
  }

  gift(tr) {
    const ids = GIFTS.find(x => x.tr === tr)?.ids ?? [];
    return this.panel(`trainer-gift-${tr}`, `TRAINER LV ${tr} GIFT`, "Choose one to join your Pokedex.",
      h_flex().gap(8).children(ids.map(id => this.pick(id, `Take ${nameOf(id)}`,
        (_e, cx) => { this.act(cx, "claimGift", tr, id); cx.notify(); }))));
  }

  quest(q) {
    const tierCol = q.tier ? TIER_COLOR[q.tier - 1] : C.dim;
    const ratio = q.need > 0 ? Math.min(1, q.n / q.need) : (q.done ? 1 : 0);
    return v_flex().id(`quest-${q.id}`).px(9).py(6).gap(4).rounded(6)
      .bg(C.panel).border_1().border_color(q.done ? C.gold + "66" : C.line)
      .child(h_flex().gap(6).items_center().text_size(11.5)
        .child(div().h(16).px(5).flex_none().flex().items_center().rounded(3).bg(C.screen)
          .font_family(PIXEL).text_size(9.5).line_height("10px")
          .text_color(q.weekly ? C.cyan : C.muted).child(q.weekly ? "WEEK" : "DAY"))
        .child(div().h(16).px(5).flex_none().flex().items_center().rounded(3).bg(C.surface).border_1().border_color(tierCol + "77")
          .font_family(PIXEL).text_size(9.5).line_height("10px").text_color(tierCol)
          .child(q.tier ? TIERS[q.tier - 1].toUpperCase() : "OPEN"))
        .child(div().flex_1().min_w(0).truncate().font_semibold().text_color(q.done ? C.muted : C.cream).child(q.goal))
        .child(div().flex_none().font_family(PIXEL).text_size(12).text_color(q.done ? C.gold : C.lcd).child(`${q.n}/${q.need}`))
        .when(q.rerollable, el => el.child(this.inlineKey(`reroll-${q.id}`, "REROLL", "Swap for another quest (once a day)",
          (_e, cx) => { this.act(cx, "rerollQuest", q.id); cx.notify(); }))))
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1().child(this.bar(ratio, 4, q.done ? C.gold : (q.weekly ? C.cyan : C.lcd))))
        .when(!q.done, el => el.child(div().id(`quest-reward-${q.id}`).max_w(165).truncate().text_size(9.5).text_color(C.muted)
          .tooltip(`Next tier pays ${q.reward}`).child(q.reward))));
  }

  option(o, i) {
    const into = Math.min(...o.parts.map(p => p.n / p.need));
    return v_flex().id(`gym-option-${i}`).px(8).py(5).gap(3.5).rounded(5).bg(C.screen)
      .child(h_flex().gap(6).items_center().text_size(11)
        .when(i > 0, el => el.child(div().flex_none().font_family(PIXEL).text_size(9.5).text_color(C.cyan).child("OR")))
        .child(div().flex_1().min_w(0).truncate().text_color(o.done ? C.muted : C.cream).child(o.goal.charAt(0).toUpperCase() + o.goal.slice(1)))
        .child(div().flex_none().font_family(PIXEL).text_size(11).text_color(o.done ? C.gold : C.lcd)
          .child(o.parts.map(p => `${p.n}/${p.need}`).join(" + "))))
      .child(this.bar(into, 4, o.done ? C.gold : C.lcd));
  }

  gym(v) {
    const box = (accent) => v_flex().id("trainer-gym").flex_none().overflow_hidden().rounded(7)
      .bg(C.panel).border_1().border_color(accent + "66")
      .child(div().h(2.5).w_full().bg(accent));
    if (v.gym) {
      const x = v.gym;
      const gMeta = GYMS[x.index];
      return box(gMeta?.color ?? C.gold)
        .child(v_flex().p(8).gap(6)
          .child(h_flex().gap(8).items_center()
            .child(div().size(32).flex_none().rounded(16).bg(C.velvet).border_1().border_color((gMeta?.color ?? C.gold) + "88")
              .flex().items_center().justify_center()
              .child(image(`mods/pokedex-trainer/badges/${x.id}.png`).size(22).flex_none().opacity(0.8)))
            .child(v_flex().flex_1().min_w(0).gap(1)
              .child(div().truncate().font_family(PIXEL).text_size(13.5).text_color(C.cream)
                .child(`${x.leader.toUpperCase()} / ${x.name.toUpperCase()} BADGE`))
              .child(div().text_size(10).text_color(C.muted)
                .child(`Gym ${x.index + 1} of ${GYMS.length}${x.head ? " - Classic head start" : ""}`))))
          .children(x.options.map((o, i) => this.option(o, i))));
    }
    if (v.league) {
      const x = v.league;
      return box("#c5a3ff")
        .child(v_flex().p(8).gap(6)
          .child(h_flex().items_center().justify_between()
            .child(div().font_family(PIXEL).text_size(13.5).text_color(C.cream).child(`ELITE FOUR ${x.index + 1}/4 / ${x.leader.toUpperCase()}`))
            .child(div().text_size(10).text_color("#c5a3ff").child(x.waiting ? "From next Monday" : "This week only")))
          .children(x.options.map((o, i) => this.option(o, i))));
    }
    if (!v.fame) return null;
    return box(C.gold)
      .child(v_flex().p(8).gap(6)
        .child(h_flex().items_center().justify_between()
          .child(div().font_family(PIXEL).text_size(13.5).text_color(C.gold).child("HALL OF FAME"))
          .child(div().text_size(10).text_color(C.muted).child(`Champion since ${new Date(v.fame.at).toLocaleDateString()}`)))
        .child(h_flex().gap(6).children(v.fame.party.map(m => v_flex().id(`fame-${m.id}`).flex_none().p(4).items_center().rounded(5).bg(C.screen)
          .tooltip(`${nameOf(m.id)} Lv${m.level}${m.shiny ? " (shiny)" : ""}`)
          .child(image(`mods/pokedex-agents/pokemon/${m.shiny ? "shiny/" : ""}${m.id}.png`).size(36))
          .child(div().text_size(10).text_color(m.shiny ? C.gold : C.lcd).child(`Lv${m.level}`))))));
  }

  bag(g) {
    const item = (id, iconPath, color, label, countText, countColor, tip) => h_flex().id(id).flex_none().h(26).px(8).gap(5)
      .items_center().rounded(4).bg(C.screen).border_1().border_color(C.line)
      .when(Boolean(tip), el => el.tooltip(tip))
      .child(iconPath ? image(iconPath).size(13).flex_none() : div().size(8).rounded(4).bg(color))
      .when(Boolean(label), el => el.child(div().text_size(10.5).font_semibold().text_color(C.cream).child(label)))
      .child(div().font_family(PIXEL).text_size(11).line_height("11px").text_color(countColor).child(countText));
    const items = [
      ...(g.money > 0 ? [item("bag-money", null, C.gold, "PokeDollars", `${g.money}`, C.gold, "From Gold quests. The Poke Mart opens later.")] : []),
      ...(g.rested > 0 ? [item("bag-rested", null, C.cyan, "Rested", `${g.rested} XP \u00d72`, C.cyan, "Days away build it: XP counts double until spent.")] : []),
      ...Object.entries(ITEMS).filter(([k]) => g.bag[k] > 0).map(([k, it]) => item(`bag-${k}`, BALL_ICON[k] ?? null, it.color, it.name, `\u00d7${g.bag[k]}`, C.lcd)),
    ];
    return h_flex().flex_none().p(7).gap(6).flex_wrap().rounded(7).bg(C.panel).border_1().border_color(C.line)
      .when(!items.length, el => el.child(div().text_size(11).text_color(C.muted).child("Empty. Long tasks, active days and quests fill your bag.")))
      .children(items);
  }

  // Party Slot: Slot 1 (LEAD) shines in backlit sage-LCD with Gold crown bar; Slots 2-6 are sleek dark-emerald cartridges
  partySlot(m, i, g) {
    if (!m) {
      return h_flex().id(`party-empty-${i}`).flex_1().min_w(0).h(60).px(9).gap(8).items_center().rounded(6)
        .bg(C.screen).border_1().border_color(C.lineSoft).cursor_pointer()
        .tooltip("Add a caught Pokemon to your party")
        .hover(s => s.bg(C.panel).border_color(C.cyan + "88"))
        .on_click(() => this.openPartyPicker())
        .child(div().size(32).flex_none().rounded(16).bg(C.surface).border_1().border_color(C.lineSoft)
          .flex().items_center().justify_center()
          .child(image(`${ART}/pokeball.svg`).size(15).opacity(0.28)))
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(div().font_family(PIXEL).text_size(10.5).text_color(C.dim).child(`SLOT ${i + 1}`))
          .child(div().text_size(9.5).text_color(C.dim).child("Empty slot")))
        .child(div().h(20).px(6).flex_none().flex().items_center().rounded(3).bg(C.panel).border_1().border_color(C.line)
          .font_family(PIXEL).text_size(9.5).line_height("10px").text_color(C.cream).child("+ ADD"));
    }
    const { into } = progress(m.xp);
    const stones = itemsFor(m.id, g).filter(x => x.have > 0);
    const compactStones = stones.length > 1;
    const isLead = i === 0;
    const isShiny = g.shiny.includes(m.id);
    const stoneChip = ({ item, to, have }) => div().id(`use-${m.id}-${item}`).h(20).px(6).flex_none().flex().items_center().gap(3)
      .rounded(3).bg(C.panel).border_1().border_color(C.line)
      .font_family(PIXEL).text_size(9.5).line_height("10px").text_color(C.cream)
      .cursor_pointer().hover(el => el.bg(C.raised).border_color(C.cyan))
      .tooltip(`Use a ${ITEMS[item].name} (${have} in bag): evolve into ${nameOf(to)}`)
      .on_click((_e, cx) => { this.act(cx, "useItem", m.id, item); cx.notify(); })
      .child(div().size(6).rounded(3).bg(ITEMS[item].color))
      .child(compactStones ? "\u2192" : `\u2192 ${nameOf(to).toUpperCase()}`);

    if (isLead) {
      return v_flex().id(`party-${m.id}`).flex_1().min_w(0).h(60).overflow_hidden().rounded(6)
        .bg(C.lcd).border_1().border_color(C.gold).border_b(2)
        .child(div().h(3).w_full().flex_none().bg(C.gold))
        .child(h_flex().flex_1().w_full().px(8).gap(7).items_center()
          .child(div().relative().size(40).flex_none().rounded(6).bg(C.ink + "14").border_1().border_color(C.ink + "2a")
            .flex().items_center().justify_center().overflow_hidden()
            .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(32).opacity(0.85))
            .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(m.id) ? "shiny/" : ""}${m.id}.png`).size(40).flex_none().loop("top", { from: 0, to: -2, period: 1000 })))
          .child(v_flex().flex_1().min_w(0).gap(2)
            .child(h_flex().min_w(0).gap(5).items_center()
              .child(div().min_w(0).truncate().font_family(PIXEL).text_size(13.5).line_height("14px").text_color(C.ink).child(nameOf(m.id).toUpperCase()))
              .when(isShiny, el => el.child(div().flex_none().text_size(11).text_color("#a87b16").child("\u2726")))
              .child(div().flex_1())
              .child(div().flex_none().px(5).py(0.5).rounded(3).bg(C.ink).font_family(PIXEL).text_size(10.5).text_color(C.lcd).child(`Lv${m.level}`)))
            .child(this.bar(into, 4, C.ink, C.ink + "26"))
            .child(h_flex().gap(4).items_center().min_w(0)
              .child(div().min_w(0).truncate().px(4).py(0.5).rounded(3).bg(C.ink).font_family(PIXEL).text_size(9).text_color(C.gold)
                .child(stones.length ? "LEAD" : "LEAD / 100% XP"))
              .child(div().flex_1())
              .children(stones.map(stoneChip)))));
    }

    return v_flex().id(`party-${m.id}`).flex_1().min_w(0).h(60).overflow_hidden().rounded(6)
      .bg(C.panel).border_1().border_color(isShiny ? C.gold + "99" : C.line)
      .child(div().h(2).w_full().flex_none().bg(isShiny ? C.gold : C.line))
      .child(h_flex().flex_1().w_full().px(8).gap(7).items_center()
        .child(div().id(`lead-portrait-${m.id}`).size(38).flex_none().rounded(6).bg(C.screen).border_1().border_color(C.line + "88")
          .flex().items_center().justify_center().overflow_hidden()
          .cursor_pointer().tooltip(`Make ${nameOf(m.id)} your party lead`)
          .hover(el => el.border_color(C.cyan))
          .on_click((_e, cx) => this.act(cx, "setLead", m.id))
          .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(m.id) ? "shiny/" : ""}${m.id}.png`).size(38).flex_none()))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(h_flex().min_w(0).gap(5).items_center()
            .child(div().min_w(0).truncate().font_family(PIXEL).text_size(12.5).line_height("13px").text_color(C.cream).child(nameOf(m.id).toUpperCase()))
            .when(isShiny, el => el.child(div().flex_none().text_size(10.5).text_color(C.gold).child("\u2726")))
            .child(div().flex_1())
            .child(div().flex_none().px(4).rounded(3).bg(C.screen).font_family(PIXEL).text_size(10.5).text_color(C.lcd).child(`Lv${m.level}`)))
          .child(this.bar(into, 4, C.cyan))
          .child(h_flex().gap(4).items_center().min_w(0)
            .child(div().flex_1().min_w(0).truncate().text_size(9.5).text_color(C.muted)
              .child(stones.length ? "DAY CARE" : `DAY CARE ${Math.round(DAYCARE * 100)}%`))
            .children(stones.map(stoneChip))
            .child(this.inlineKey(`lead-${m.id}`, "LEAD", `Make ${nameOf(m.id)} your party lead`,
              (_e, cx) => { this.act(cx, "setLead", m.id); cx.notify(); })))));
  }

  partyGrid(party, g) {
    const rows = [];
    for (let i = 0; i < PARTY_MAX; i += 2) {
      rows.push(div().flex().flex_row().items_stretch().flex_none().gap(6)
        .child(this.partySlot(party[i] ?? null, i, g))
        .child(this.partySlot(party[i + 1] ?? null, i + 1, g)));
    }
    return rows;
  }

  // Museum Velvet Kanto Badge Case: 4x2 machined display sockets for the 8 Kanto Gym Badges + League Prestige strip
  badgeCase(g) {
    const gymBadges = BADGES.filter(b => !b.rank);
    const leagueRanks = BADGES.filter(b => b.rank);
    const earnedCount = gymBadges.filter(b => g.badges.includes(b.id)).length;

    const socket = (b) => {
      const earned = g.badges.includes(b.id);
      const gymMeta = GYMS.find(x => x.id === b.id);
      const accent = gymMeta?.color ?? C.gold;
      return v_flex().id(`badge-${b.id}`).flex_1().min_w(0).py(5).px(4).gap(2.5).items_center().rounded(6)
        .bg(earned ? "#14261e" : C.velvet).border_1().border_color(earned ? accent + "cc" : accent + "28")
        .tooltip(`${b.name} Badge (${b.leader}) - ${b.goal}`)
        .child(div().size(36).flex_none().rounded(18)
          .bg(earned ? "#1e382c" : "#0c1813").border_1().border_color(earned ? accent : accent + "40")
          .flex().items_center().justify_center()
          .child(image(`mods/pokedex-trainer/badges/${b.id}.png`).size(26).flex_none().when(!earned, el => el.opacity(0.24))))
        .child(div().max_w_full().truncate().font_family(PIXEL).text_size(9.5).text_color(earned ? C.cream : C.dim).child(b.name.toUpperCase()))
        .child(div().max_w_full().truncate().text_size(8).font_semibold().text_color(earned ? accent : C.dim + "aa").child((b.leader ?? "").toUpperCase()));
    };

    return v_flex().flex_none().overflow_hidden().rounded(8)
      .bg(C.velvet).border_1().border_color(C.goldDim + "88")
      .child(div().h(2).w_full().bg(C.gold).opacity(0.75))
      .child(v_flex().p(9).gap(6)
        .child(h_flex().items_center().justify_between()
          .child(div().font_family(PIXEL).text_size(11).text_color(C.gold).child("INDIGO LEAGUE BADGE DISPLAY"))
          .child(div().px(6).py(1).rounded(3).bg(C.screen).border_1().border_color(C.goldDim + "66")
            .font_family(PIXEL).text_size(10).text_color(earnedCount === 8 ? C.gold : C.lcd).child(`${earnedCount} / 8 EARNED`)))
        // 4 x 2 Velvet Display Grid
        .child(h_flex().gap(6).children(gymBadges.slice(0, 4).map(socket)))
        .child(h_flex().gap(6).children(gymBadges.slice(4, 8).map(socket)))
        // Elite Four & Champion Prestige Strip
        .child(h_flex().gap(6).pt(1)
          .children(leagueRanks.map(b => {
            const earned = g.badges.includes(b.id);
            return h_flex().id(`badge-${b.id}`).flex_1().h(26).px(8).gap(6).items_center().rounded(5)
              .bg(earned ? "#211c33" : C.screenDeep).border_1().border_color(earned ? b.color : "#1c3028")
              .tooltip(`${b.name} - ${b.goal}`)
              .child(div().size(16).flex_none().rounded(8).bg(b.color).when(!earned, el => el.opacity(0.28))
                .flex().items_center().justify_center().font_family(PIXEL).text_size(9.5).text_color(C.ink).child(b.name[0]))
              .child(div().flex_1().truncate().font_family(PIXEL).text_size(10.5).text_color(earned ? C.cream : C.dim).child(b.name.toUpperCase()))
              .child(div().text_size(9).font_semibold().text_color(earned ? b.color : C.dim).child(earned ? "UNLOCKED" : "LOCKED"));
          }))));
  }

  medals(g) {
    const chip = (id, color, label, tip) => h_flex().id(id).flex_none().px(7).py(3).gap(5).items_center().rounded(4)
      .bg(C.screen).border_1().border_color(C.line).text_size(10.5).tooltip(tip)
      .child(div().size(7).rounded(4).bg(color)).child(label);
    const classic = BADGES.filter(b => g.classic.includes(b.id));
    return h_flex().flex_none().p(7).gap(6).flex_wrap().rounded(6).bg(C.panel).border_1().border_color(C.line)
      .children([
        ...MEDALS.filter(m => g.medals.includes(m.id)).map(m => chip(`medal-${m.id}`, m.color, m.name, m.goal)),
        ...classic.map(b => chip(`classic-${b.id}`, b.color, `Classic ${b.name}`, "A badge from before the gyms: it gave its gym a head start")),
      ]);
  }

  render(cx) {
    const g = game();
    if (props()?.recap) {
      return div().id("pokedex-recap").size_full().track_focus(this.handle)
        .on_key_down((e, cx) => { if (e.keystroke === "escape") { this.closeScreen(); cx.stop_propagation(); } })
        .child(recapView(g, props().recap, () => this.closeScreen()));
    }
    const caught = shared(CAUGHT) ?? [];
    const party = partyOf(g);
    const overlay = props()?.overlay;
    const embedded = Boolean(props()?.embedded);
    const req = embedded ? shared("pokedex.trainer.req") : null;
    if (embedded && req?.seq && req.seq !== this.lastReqSeq) {
      this.lastReqSeq = req.seq;
      // Focus can't move during render: a timer runs it right after this frame.
      cx.timer.after(0, () => this.handle.focus());
      if (!checking()) cx.spawn(() => syncState().catch(() => {}));
    }
    const v = gymNow(g);
    const gymView = v.gym || v.league || v.fame ? v : null;
    const narrowModal = this.width < 820;

    const pct = Math.round((caught.length / 151) * 100);
    const serial = String(((g.tasks * 37) + (caught.length * 13) + 151) % 99999).padStart(5, "0");

    const openDexFor = (id) => {
      if (embedded) {
        setShared("pokedex.collection.req", { seq: Date.now(), mode: "inspect", pokemon: id, returnTo: "trainer-screen" });
        run("layout.select", { stack: "screen", child: "collection-screen" });
      } else {
        openOverlay({ mod: "pokedex-collection", kind: "dialog", width: 1040, height: 680, props: { pokemon: id } });
      }
    };

    const recentStrip = (prefix) => h_flex().flex_none().p(7).gap(6).items_center().overflow_hidden().rounded(7).bg(C.panel).border_1().border_color(C.line)
      .when(g.recent.length === 0, el => el.child(div().py(4).text_size(11).text_color(C.muted).child("Nothing caught yet.")))
      .children(g.recent.slice(0, 8).map(({ id }, i) => v_flex().id(`${prefix}-${i}-${id}`).w(62).py(4).px(3).flex_none().items_center().gap(1.5)
        .rounded(5).bg(C.screen).border_1().border_color(g.shiny.includes(id) ? C.gold : C.line)
        .cursor_pointer()
        .hover(s => s.bg(C.raised).border_color(g.shiny.includes(id) ? C.gold : C.cyan))
        .on_click(() => openDexFor(id))
        .tooltip(`#${String(id).padStart(3, "0")} ${nameOf(id)}${g.shiny.includes(id) ? " (shiny)" : ""} \u00b7 Inspect in Kanto Pokedex`)
        .child(image(`mods/pokedex-agents/pokemon/${(shared("pokedex.game")?.shiny ?? []).includes(id) ? "shiny/" : ""}${id}.png`).size(34))
        .child(div().max_w_full().truncate().text_size(9).font_semibold().text_color(g.shiny.includes(id) ? C.gold : C.cream)
          .child(nameOf(id)))
        .child(div().font_family(PIXEL).text_size(8.5).line_height("9px").text_color(g.shiny.includes(id) ? C.gold : C.muted)
          .child(`#${String(id).padStart(3, "0")}`))));

    const buildLeftColumn = () => v_flex().id("trainer-left-scroll").flex_1().h_full().min_w(0).min_h(0)
      .p(12).gap(8).bg(C.screenDeep).border_r(1).border_color(C.lineSoft).overflow_y_scrollbar()
      .child(this.passport(g, party, caught))
      .when(g.lifetime > 0 && !g.seen.includes("phase2"), el => el.child(this.explainer()))
      .when(party.length === 0, el => el.child(this.starter(g)))
      .children(g.gifts.pending.map(t => this.gift(t)))
      .when(Array.isArray(g.tutorial), el => el.child(this.oak(g)))
      .child(this.section("FIELD QUESTS"))
      .child(v_flex().flex_none().gap(5).children(questsNow(g).map(q => this.quest(q))))
      .when(Boolean(gymView), el => el
        .child(this.section(gymView.gym ? "GYM CHALLENGE" : gymView.league ? "ELITE FOUR" : "HALL OF FAME"))
        .child(this.gym(gymView)))
      .child(this.section("ITEM BAG"))
      .child(this.bag(g));

    const buildRightColumn = () => v_flex().id("trainer-right-scroll").flex_1().h_full().min_w(0).min_h(0)
      .p(12).gap(8).bg(C.surface).overflow_y_scrollbar()
      .child(this.section(`BATTLE PARTY  ${party.length}/${PARTY_MAX}`, this.softKey("trainer-party-edit", "CHANGE PARTY",
        "Add catches to your party or take them out",
        () => this.openPartyPicker())))
      .child(v_flex().flex_none().gap(6).children(this.partyGrid(party, g)))
      .child(this.section("KANTO BADGE CASE"))
      .child(this.badgeCase(g))
      .when(g.medals.length + g.classic.length > 0, el => el.child(this.medals(g)))
      .child(this.section("RECENT CAPTURES"))
      .child(recentStrip("recent"));

    return v_flex().id("pokedex-trainer").size_full().overflow_hidden()
      .bg(C.surface)
      .when(!embedded, el => el.border(1.5).border_color(C.frame).rounded(10).shadow_lg())
      .text_color(C.cream).font_family("Geist")
      .on_size_change((size, cx) => { this.width = size.width / (Number(settings().zoom) || 1); cx.notify(); })
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.keystroke === "escape" && embedded) {
          this.closeScreen();
          cx.stop_propagation();
          return;
        }
        if (e.keystroke !== "s") return;
        this.share(cx);
        cx.stop_propagation();
        cx.notify();
      })
      // 1. Native Silph OS Visor Header (integrated inside the Pokedex screen)
      .child(v_flex().flex_none().bg(C.header).border_b(1).border_color(C.lineSoft)
        .child(div().h(2).w_full().bg(C.cyan))
        .child(h_flex().h(40).px(14).gap(8).items_center()
          .child(div().size(26).flex_none().rounded(5).bg(C.surface).border_1().border_color(C.goldDim + "99")
            .flex().items_center().justify_center()
            .child(image(`${ART}/pokeball.svg`).size(16).flex_none()))
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().truncate().font_family(PIXEL).text_size(18).line_height("18px").text_color(C.cream).child("KANTO TRAINER LICENSE"))
            .child(div().text_size(9.5).font_semibold().text_color(C.muted).child(`INDIGO LEAGUE / ID NO. ${serial}`)))
          .child(h_flex().flex_none().h(26).px(9).gap(6).items_center().rounded(4).bg(C.surface).border_1().border_color(C.line)
            .child(div().size(6).rounded(3).bg(caught.length === 151 ? C.gold : C.cyan).flex_none())
            .child(div().font_family(PIXEL).text_size(12).text_color(C.cream).child(`${caught.length} / 151`))
            .child(div().text_size(10.5).font_semibold().text_color(C.lcd).child(`${pct}%`)))
          .when(Boolean(this.message), el => el.child(div().flex_none().text_size(11).text_color(C.muted).child(this.message)))
          .child(this.button("trainer-share", "SHARE ON X", "Post your progress on X (S)", (_e, cx) => { this.share(cx); cx.notify(); }))
          .when(Boolean(overlay) || embedded, el => el.child(div().id("trainer-close").size(26).flex_none().flex().items_center().justify_center()
            .rounded(4).bg(C.panel).border_1().border_color(C.line).cursor_pointer()
            .tooltip("Return to terminals (Esc)")
            .hover(el => el.bg(C.crimson).border_color(C.crimsonHi))
            .on_click(() => this.closeScreen())
            .child(svg("mods/pane/close.svg").size(12).text_color(C.cream))))))
      // 2. Unified Two-Column Silph OS Passport Body (stacks smoothly below 820px)
      .when(!narrowModal, el => el.child(div().flex().flex_row().items_stretch().flex_1().w_full().min_h(0).min_w(0)
        .child(buildLeftColumn())
        .child(buildRightColumn())))
      .when(narrowModal, el => el.child(v_flex().id("trainer-narrow-scroll").flex_1().w_full().min_h(0).overflow_y_scrollbar().p(12).gap(8).bg(C.screenDeep)
        .child(this.passport(g, party, caught))
        .when(g.lifetime > 0 && !g.seen.includes("phase2"), el => el.child(this.explainer()))
        .when(party.length === 0, el => el.child(this.starter(g)))
        .children(g.gifts.pending.map(t => this.gift(t)))
        .when(Array.isArray(g.tutorial), el => el.child(this.oak(g)))
        .child(this.section(`BATTLE PARTY  ${party.length}/${PARTY_MAX}`, this.softKey("trainer-party-edit-narrow", "CHANGE PARTY",
          "Add catches to your party or take them out",
          () => this.openPartyPicker())))
        .child(v_flex().flex_none().gap(6).children(this.partyGrid(party, g)))
        .child(this.section("KANTO BADGE CASE"))
        .child(this.badgeCase(g))
        .when(g.medals.length + g.classic.length > 0, el => el.child(this.medals(g)))
        .child(this.section("FIELD QUESTS"))
        .child(v_flex().flex_none().gap(5).children(questsNow(g).map(q => this.quest(q))))
        .when(Boolean(gymView), el => el
          .child(this.section(gymView.gym ? "GYM CHALLENGE" : gymView.league ? "ELITE FOUR" : "HALL OF FAME"))
          .child(this.gym(gymView)))
        .child(this.section("ITEM BAG"))
        .child(this.bag(g))
        .child(this.section("RECENT CAPTURES"))
        .child(recentStrip("recent-narrow"))));
  }
}
