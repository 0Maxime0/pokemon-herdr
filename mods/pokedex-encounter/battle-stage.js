import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { BALLS } from "./game.js";
import { idleProfile } from "./battle-anim.js";
import {
  renderBackdropVector,
  renderAimAndTrail,
  renderCaptureBeam,
  renderPokeballVector,
  renderBattleVfx,
} from "./pokeball-gfx.js";

// Silph OS + Gen 1 Handheld Battle Arena palette
export const C = {
  crimson: "#c41e3a",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  key: "#252a30",
  keyHi: "#3b424b",
  keyEdge: "#14171b",
  surface: "#0c1713",
  header: "#13231d",
  screenDeep: "#0e1a15",
  screen: "#13221c",
  panel: "#182c24",
  raised: "#223d32",
  line: "#2b4d3e",
  lineSoft: "#1e362c",
  frame: "#356352",
  lcd: "#d6ecb6",
  lcdHi: "#eaf7d5",
  lcdMid: "#c7e0a3",
  lcdShade: "#b2cf8c",
  ink: "#173026",
  inkSoft: "#315244",
  cream: "#f8f2e4",
  cyan: "#2cc8ff",
  muted: "#96b0a0",
  dim: "#658072",
  gold: "#f0c75e",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
};

export const PIXEL = "PxPlus IBM VGA 8x16";
export const ART = "mods/pokedex-console/art";

// Gen 1 elemental types and species categories (local to pokedex-encounter)
export const TYPE_STYLE = {
  GRASS:    { bg: "#1c4028", border: "#4ce68a", text: "#7ff2ab" },
  POISON:   { bg: "#311c42", border: "#b975f0", text: "#d7adff" },
  FIRE:     { bg: "#421d18", border: "#ff6b4a", text: "#ff9e85" },
  FLYING:   { bg: "#212e47", border: "#7cb4ff", text: "#b0d4ff" },
  WATER:    { bg: "#133145", border: "#2cc8ff", text: "#85e0ff" },
  BUG:      { bg: "#2d3b17", border: "#a3d944", text: "#c9f07a" },
  NORMAL:   { bg: "#2e322e", border: "#b8bfae", text: "#dde3d5" },
  ELECTRIC: { bg: "#3d3312", border: "#ffc845", text: "#ffe082" },
  GROUND:   { bg: "#3b2c1a", border: "#d9a55b", text: "#f0c98d" },
  FIGHTING: { bg: "#421c1f", border: "#e05a5a", text: "#ff9999" },
  PSYCHIC:  { bg: "#421831", border: "#ff66aa", text: "#ffa3cc" },
  ROCK:     { bg: "#332c20", border: "#bda873", text: "#dfd0a6" },
  ICE:      { bg: "#143840", border: "#6be8f2", text: "#b3f7fc" },
  GHOST:    { bg: "#271c3d", border: "#9a7af0", text: "#c5b0ff" },
  DRAGON:   { bg: "#1f244d", border: "#7885ff", text: "#b3bcff" },
};

const RAW_TYPES = [
  "",
  "GRASS/POISON","GRASS/POISON","GRASS/POISON","FIRE","FIRE","FIRE/FLYING","WATER","WATER","WATER",
  "BUG","BUG","BUG/FLYING","BUG/POISON","BUG/POISON","BUG/POISON","NORMAL/FLYING","NORMAL/FLYING","NORMAL/FLYING","NORMAL",
  "NORMAL","NORMAL/FLYING","NORMAL/FLYING","POISON","POISON","ELECTRIC","ELECTRIC","GROUND","GROUND","POISON",
  "POISON","POISON/GROUND","POISON","POISON","POISON/GROUND","NORMAL","NORMAL","FIRE","FIRE","NORMAL",
  "NORMAL","POISON/FLYING","POISON/FLYING","GRASS/POISON","GRASS/POISON","GRASS/POISON","BUG/GRASS","BUG/GRASS","BUG/POISON","BUG/POISON",
  "GROUND","GROUND","NORMAL","NORMAL","WATER","WATER","FIGHTING","FIGHTING","FIRE","FIRE",
  "WATER","WATER","WATER/FIGHTING","PSYCHIC","PSYCHIC","PSYCHIC","FIGHTING","FIGHTING","FIGHTING","GRASS/POISON",
  "GRASS/POISON","GRASS/POISON","WATER/POISON","WATER/POISON","ROCK/GROUND","ROCK/GROUND","ROCK/GROUND","FIRE","FIRE","WATER/PSYCHIC",
  "WATER/PSYCHIC","ELECTRIC","ELECTRIC","NORMAL/FLYING","NORMAL/FLYING","NORMAL/FLYING","WATER","WATER/ICE","POISON","POISON",
  "WATER","WATER/ICE","GHOST/POISON","GHOST/POISON","GHOST/POISON","ROCK/GROUND","PSYCHIC","PSYCHIC","WATER","WATER",
  "ELECTRIC","ELECTRIC","GRASS/PSYCHIC","GRASS/PSYCHIC","GROUND","GROUND","FIGHTING","FIGHTING","NORMAL","POISON",
  "POISON","GROUND/ROCK","GROUND/ROCK","NORMAL","GRASS","NORMAL","WATER","WATER","WATER","WATER",
  "WATER","WATER/PSYCHIC","PSYCHIC","BUG/FLYING","ICE/PSYCHIC","ELECTRIC","FIRE","BUG","NORMAL","WATER",
  "WATER/FLYING","WATER/ICE","NORMAL","NORMAL","WATER","ELECTRIC","FIRE","NORMAL","ROCK/WATER","ROCK/WATER",
  "ROCK/WATER","ROCK/WATER","ROCK/FLYING","NORMAL","ICE/FLYING","ELECTRIC/FLYING","FIRE/FLYING","DRAGON","DRAGON","DRAGON/FLYING",
  "PSYCHIC","PSYCHIC",
];

const RAW_CAT = [
  "",
  "Seed","Seed","Seed","Lizard","Flame","Flame","Tiny Turtle","Turtle","Shellfish",
  "Worm","Cocoon","Butterfly","Hairy Bug","Cocoon","Poison Bee","Tiny Bird","Bird","Bird","Rat",
  "Rat","Tiny Bird","Beak","Snake","Cobra","Mouse","Mouse","Mouse","Mouse","Poison Pin",
  "Poison Pin","Drill","Poison Pin","Poison Pin","Drill","Fairy","Fairy","Fox","Fox","Balloon",
  "Balloon","Bat","Bat","Weed","Weed","Flower","Mushroom","Mushroom","Insect","Poison Moth",
  "Mole","Mole","Scratch Cat","Classy Cat","Duck","Duck","Pig Monkey","Pig Monkey","Puppy","Legendary",
  "Tadpole","Tadpole","Tadpole","Psi","Psi","Psi","Superpower","Superpower","Superpower","Flower",
  "Flycatcher","Flycatcher","Jellyfish","Jellyfish","Rock","Rock","Megaton","Fire Horse","Fire Horse","Dopey",
  "Hermit Crab","Magnet","Magnet","Wild Duck","Twin Bird","Triple Bird","Sea Lion","Sea Lion","Sludge","Sludge",
  "Bivalve","Bivalve","Gas","Gas","Shadow","Rock Snake","Hypnosis","Hypnosis","River Crab","Pincer",
  "Ball","Ball","Egg","Coconut","Lonely","Bone Keeper","Kicking","Punching","Licking","Poison Gas",
  "Poison Gas","Spikes","Drill","Egg","Vine","Parent","Dragon","Dragon","Goldfish","Goldfish",
  "Star Shape","Mysterious","Barrier","Mantis","Human Shape","Electric","Spitfire","Stag Beetle","Wild Bull","Fish",
  "Atrocious","Transport","Transform","Evolution","Bubble Jet","Lightning","Flame","Virtual","Spiral","Spiral",
  "Shellfish","Shellfish","Fossil","Sleeping","Freeze","Electric","Flame","Dragon","Dragon","Dragon",
  "Genetic","New Species",
];

export const typesOf = (id) => (RAW_TYPES[id] ? RAW_TYPES[id].split("/") : ["NORMAL"]);
export const categoryOf = (id) => (RAW_CAT[id] ? `${RAW_CAT[id].toUpperCase()} POKEMON` : "KANTO SPECIMEN");

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function typePill(typeName) {
  const st = TYPE_STYLE[typeName] ?? TYPE_STYLE.NORMAL;
  return div().flex_none().px(6).py(1).rounded(3)
    .bg(st.bg).border_1().border_color(st.border + "cc")
    .font_family(PIXEL).text_size(9.5).line_height("10px")
    .text_color(st.text).child(typeName);
}

// L1: 3-tier perspective elliptical turf pad with crisp sage rims + dynamic grounded shadow
function renderTurfPad(anchor, pad, spritePose, isIdle, shadowId, idlePeriodMs) {
  const cx = Math.round(anchor.x);
  const cy = Math.round(anchor.y);
  const w = Math.round(pad.w);
  const h = Math.round(pad.h);

  const midW = Math.round(w * 0.84);
  const midH = Math.round(h * 0.72);
  const coreW = Math.round(w * 0.64);
  const coreH = Math.round(h * 0.50);

  const visible = spritePose?.visible !== false && (spritePose?.opacity ?? 1) > 0.04;
  const spriteDy = spritePose?.dy ?? 0;
  const spriteDx = spritePose?.dx ?? 0;
  const spriteScale = spritePose?.scale ?? 1;
  const spriteOpacity = spritePose?.opacity ?? 1;

  // Ground shadow narrows & softens as sprite rises above the pad
  const lift = Math.max(0, -spriteDy);
  const liftFactor = clamp(1 - lift / 96, 0.42, 1.0);
  const scaleFactor = clamp(spriteScale, 0.14, 1.2);
  const sw = Math.max(12, Math.round(w * 0.46 * liftFactor * scaleFactor));
  const sh = Math.max(5, Math.round(h * 0.34 * liftFactor * scaleFactor));
  const baseShadowAlpha = clamp(0.32 * liftFactor * Math.min(1, scaleFactor) * spriteOpacity, 0.05, 0.36);

  const shadowEl = visible
    ? div()
        .id(shadowId)
        .absolute()
        .left(Math.round(cx + spriteDx * 0.85 - sw / 2))
        .top(Math.round(cy - sh / 2 + 1))
        .w(sw).h(sh).rounded_full()
        .bg(C.ink)
        .when(isIdle, (el) => el.loop("opacity", {
          from: baseShadowAlpha,
          to: Math.max(0.10, baseShadowAlpha * 0.66),
          period: Math.max(120, Math.round(idlePeriodMs || 1000)),
          easing: "ease-in-out",
        }))
        .when(!isIdle, (el) => el.opacity(baseShadowAlpha))
    : null;

  return div().absolute().inset_0().size_full()
    // Tier 1: outer sage turf rim
    .child(
      div().absolute().left(Math.round(cx - w / 2)).top(Math.round(cy - h / 2))
        .w(w).h(h).rounded_full()
        .bg("#9ebf76").border(2).border_color("#17302648")
        .flex().items_center().justify_center()
        // Tier 2: sunlit upper highlight ring
        .child(
          div().w(midW).h(midH).rounded_full().bg("#b5d390")
            .border_t(1.5).border_color("#eaf7d588")
            .flex().items_center().justify_center()
            // Tier 3: deep turf core
            .child(div().w(coreW).h(coreH).rounded_full().bg("#8db165"))
        )
    )
    .when(Boolean(shadowEl), (el) => el.child(shadowEl));
}

// Legendary golden radial aura (zero JS timers, native .loop opacity)
function renderLegendaryAura(cx, cy, baseSize) {
  const outer = Math.round(baseSize * 0.72);
  const inner = Math.round(baseSize * 0.48);
  const core = Math.round(baseSize * 0.28);
  return div().absolute()
    .left(Math.round(cx - outer / 2))
    .top(Math.round(cy - outer / 2))
    .w(outer).h(outer)
    .flex().items_center().justify_center()
    .child(
      div().id("enc-legendary-aura-outer").absolute().inset_0().size_full().rounded_full()
        .bg("#f0c75e").border(2).border_color("#ffe899")
        .loop("opacity", { from: 0.12, to: 0.34, period: 1700, easing: "ease-in-out" })
    )
    .child(
      div().id("enc-legendary-aura-inner").w(inner).h(inner).rounded_full()
        .bg("#fff1b8").border(1.5).border_color("#f0c75e")
        .loop("opacity", { from: 0.18, to: 0.44, period: 1200, easing: "ease-in-out" })
    )
    .child(
      div().id("enc-legendary-aura-core").absolute().w(core).h(core).rounded_full()
        .bg("#ffffff")
        .loop("opacity", { from: 0.08, to: 0.28, period: 950, easing: "ease-in-out" })
    );
}

// Twinkling golden 4-point sparkles for shiny Pokemon (native .loop opacity + pixel ink shadow for crisp LCD contrast)
function renderShinySparkles(prefix, cx, cy, baseSize) {
  const r = Math.round(baseSize * 0.30);
  const points = [
    { dx: -r, dy: -Math.round(r * 0.65), size: 16, period: 760, glyph: "\u2726" },
    { dx: Math.round(r * 0.92), dy: -Math.round(r * 0.50), size: 14, period: 940, glyph: "\u2727" },
    { dx: -Math.round(r * 0.78), dy: Math.round(r * 0.55), size: 13, period: 1120, glyph: "\u2727" },
    { dx: Math.round(r * 0.84), dy: Math.round(r * 0.42), size: 16, period: 840, glyph: "\u2726" },
  ];
  return div().absolute().inset_0().size_full()
    .children(points.map((p, idx) =>
      div().id(`${prefix}-sparkle-${idx}`).absolute()
        .left(Math.round(cx + p.dx - p.size / 2))
        .top(Math.round(cy + p.dy - p.size / 2))
        .w(p.size + 4).h(p.size + 4)
        .loop("opacity", { from: 0.22, to: 1.0, period: p.period, easing: "ease-in-out" })
        // Subtle 1px dark-ink pixel shadow + warm amber halo so gold pops on light sage LCD
        .child(
          div().absolute().left(1).top(1)
            .font_family(PIXEL).text_size(p.size).line_height(`${p.size}px`)
            .text_color("#173026cc").child(p.glyph)
        )
        .child(
          div().absolute().left(0).top(0)
            .font_family(PIXEL).text_size(p.size).line_height(`${p.size}px`)
            .text_color("#e69500").child(p.glyph)
        )
    ));
}

// Organic radial flash overlay on wild Pokemon (hits, weaken recoil, capture-beam absorption)
function renderSpriteFlash(cx, cy, drawSize, color, alpha) {
  const a = clamp(alpha ?? 0, 0, 1);
  if (a <= 0.01) return null;
  const outer = Math.max(18, Math.round(drawSize * 0.52));
  const inner = Math.max(12, Math.round(drawSize * 0.32));
  const tint = color || "#ffffff";
  return div().absolute()
    .left(Math.round(cx - outer / 2))
    .top(Math.round(cy - outer / 2))
    .w(outer).h(outer)
    .flex().items_center().justify_center()
    .child(div().absolute().inset_0().size_full().rounded_full().bg(tint).opacity(a * 0.58))
    .child(div().w(inner).h(inner).rounded_full().bg("#ffffff").opacity(a * 0.85));
}

// L5: Top-Left Wild Status Plate (Gen 1 left+bottom ink bracket + animated Catch gauge)
function renderWildPlate(ctx) {
  const {
    shown, liveEncounter, name, types, category,
    isCaught, isLegendary, isShinyWild,
    weakCount, baseOdds, weakenPulse, wide,
  } = ctx;

  const oddsColor = baseOdds >= 75 ? "#1d8f4e" : baseOdds >= 45 ? "#c97b14" : "#c41e3a";
  const plateW = wide ? 284 : 188;
  const fillPct = clamp(baseOdds, 6, 100);

  return v_flex().id("enc-wild-plate").absolute()
    .top(wide ? 12 : 8).left(wide ? 12 : 8)
    .w(plateW).px(wide ? 11 : 8).py(wide ? 8 : 6).gap(wide ? 5 : 3)
    .bg(C.lcdMid + "f2")
    .border_l(3.5).border_b(3.5).border_color(C.ink).rounded_bl(4)
    .shadow_xs()
    // Row 1: Species name + status badges + dex #
    .child(h_flex().gap(5).items_center().justify_between()
      .child(h_flex().gap(5).items_center().min_w(0)
        .child(div().truncate().font_family(PIXEL).text_size(wide ? 18 : 13.5).line_height(wide ? "18px" : "14px")
          .text_color(C.ink).child(`WILD ${name.toUpperCase()}`))
        .when(isShinyWild, (el) => el.child(
          div().flex_none().px(4).py(1).rounded(3).bg(C.ink).border_1().border_color(C.gold)
            .font_family(PIXEL).text_size(9).line_height("9px").text_color(C.gold).child("\u2605")
        ))
        .when(!isCaught, (el) => el.child(
          div().flex_none().px(4).py(1).rounded(3).bg(C.crimson)
            .font_family(PIXEL).text_size(9).line_height("9px").text_color(C.cream).child("NEW!")
        ))
        .when(isCaught, (el) => el.child(image(`${ART}/pokeball.svg`).size(12).flex_none())))
      .child(h_flex().gap(3).items_center().flex_none()
        .when(isLegendary && wide, (el) => el.child(
          div().px(4).py(1).rounded(3).bg(C.ink)
            .font_family(PIXEL).text_size(9).line_height("10px").text_color(C.gold).child("LEGENDARY")
        ))
        .child(div().px(5).py(1).rounded(3).bg(C.ink)
          .font_family(PIXEL).text_size(wide ? 10.5 : 9.5).line_height("10px")
          .text_color(C.lcd).child(`#${String(shown.id).padStart(3, "0")}`))))
    // Row 2: Gen 1 elemental type chips + species category
    .child(h_flex().gap(4).items_center().flex_wrap()
      .children(types.map(typePill))
      .when(isLegendary && !wide, (el) => el.child(
        div().px(4).py(1).rounded(3).bg(C.ink)
          .font_family(PIXEL).text_size(8.5).line_height("9px").text_color(C.gold).child("LEGEND")
      ))
      .when(wide, (el) => el.child(
        div().truncate().font_family(PIXEL).text_size(9.5).text_color(C.inkSoft).child(category)
      )))
    // Row 3: Animated Catch Readiness Gauge
    .child(h_flex().gap(6).items_center()
      .child(div().font_family(PIXEL).text_size(wide ? 10 : 9).text_color(C.ink).child("CATCH"))
      .child(
        div().relative().flex_1().h(wide ? 11 : 9).p(1.5).rounded(3).bg(C.ink)
          .child(
            div().relative().size_full().rounded(1.5).bg(C.inkSoft).overflow_hidden()
              .child(
                div().id("enc-catch-fill").h_full().rounded(1.5)
                  .bg(weakenPulse ? C.lcdHi : oddsColor)
                  .w(`${liveEncounter || shown ? fillPct : 0}%`)
                  .transition("width", { duration: 420, easing: "ease-out" })
              )
              // Tactile Gen 1 gauge segment ticks
              .child(div().absolute().top(0).bottom(0).left("33%").w(1.5).bg(C.ink).opacity(0.45))
              .child(div().absolute().top(0).bottom(0).left("66%").w(1.5).bg(C.ink).opacity(0.45))
          )
      )
      .child(div().flex_none().font_family(PIXEL).text_size(wide ? 11.5 : 10)
        .text_color(weakenPulse ? C.crimson : C.ink)
        .child(liveEncounter || shown ? `${baseOdds}%` : "---")))
    // Row 4: Weakening readout & registered status
    .child(h_flex().items_center().justify_between().text_size(wide ? 9.5 : 8.5).font_semibold().text_color(C.inkSoft)
      .child(div().truncate().child(
        weakCount > 0
          ? `WEAKENED \u00d7${weakCount} (+${weakCount * 25}% ODDS)`
          : (wide ? "FINISH AGENT TASKS TO WEAKEN" : "FINISH TASKS TO WEAKEN")
      ))
      .when(isCaught && wide, (el) => el.child(div().flex_none().child("REGISTERED"))));
}

// L5: Bottom-Right Lead Status Plate (Gen 1 right+bottom bracket + Low-Throws Tension Pulse)
function renderLeadPlate(ctx) {
  const {
    lead, leadName, leadShiny, leadProg,
    ballsLeft, hasBagBalls, isLegendary, ended, wide,
  } = ctx;

  const lowThrows = !ended && !isLegendary && ballsLeft === 1 && !hasBagBalls;
  const plateW = wide ? 256 : 168;

  return v_flex().id("enc-lead-plate").absolute()
    .bottom(wide ? 12 : 8).right(wide ? 12 : 8)
    .w(plateW).px(wide ? 11 : 8).py(wide ? 7 : 5).gap(wide ? 4 : 3)
    .bg(lowThrows ? "#ecd6c4f2" : C.lcdMid + "f2")
    .border_r(3.5).border_b(3.5)
    .border_color(lowThrows ? C.crimson : C.ink)
    .rounded_br(4)
    .shadow_xs()
    // Low-throws pulsing crimson warning rim (native GPUI .loop, zero JS timers)
    .when(lowThrows, (el) => el.child(
      div().id("enc-low-throws-pulse").absolute().inset_0().rounded_br(4)
        .border(2).border_color(C.ledRed)
        .loop("opacity", { from: 0.20, to: 0.95, period: 620, easing: "ease-in-out" })
    ))
    // Row 1: Lead species & level badge
    .child(h_flex().gap(6).items_center().justify_between()
      .child(h_flex().gap(4).items_center().min_w(0)
        .child(div().truncate().font_family(PIXEL).text_size(wide ? 12.5 : 10.5).text_color(C.ink)
          .child(lead ? `LEAD \u00b7 ${leadName.toUpperCase()}` : "TRAINER READY"))
        .when(leadShiny, (el) => el.child(
          div().flex_none().font_family(PIXEL).text_size(10).text_color("#c98b14").child("\u2605")
        )))
      .when(Boolean(lead), (el) => el.child(
        div().flex_none().px(5).py(0.5).rounded(2).bg(C.ink)
          .font_family(PIXEL).text_size(wide ? 10 : 9).text_color(C.lcd).child(`LV${lead.level}`)
      )))
    // Row 2: XP bar
    .when(Boolean(lead), (el) => el.child(
      div().h(3.5).w_full().rounded(2).bg(C.ink + "24").overflow_hidden()
        .child(div().h_full().rounded(2).bg(C.ink).w(`${Math.max(4, Math.round(leadProg * 100))}%`))
    ))
    // Row 3: Pokeball throw pips
    .child(h_flex().gap(6).items_center().justify_between()
      .child(div().font_family(PIXEL).text_size(wide ? 10 : 8.5)
        .text_color(lowThrows ? C.crimson : C.inkSoft)
        .child(lowThrows ? "LAST THROW!" : "THROWS LEFT"))
      .child(h_flex().gap(4).items_center()
        .children(Array.from({ length: BALLS }, (_, n) => {
          const spent = n >= ballsLeft;
          const pulsingLast = lowThrows && n === 0;
          return div().id(`enc-throw-pip-${n}`).relative().size(wide ? 14 : 12).flex_none()
            .flex().items_center().justify_center()
            .when(pulsingLast, (el) => el.loop("opacity", { from: 0.35, to: 1.0, period: 540, easing: "ease-in-out" }))
            .child(
              image(`${ART}/pokeball.svg`).size(wide ? 13 : 11).flex_none()
                .when(spent, (el) => el.opacity(0.22))
            );
        }))));
}

// L5: Floating Climax Callout Banner (positioned prominently without overlapping plates or Pokeball)
function renderClimaxBanner(banner, layout, stageW, stageH, wide, isNewEntry) {
  if (!banner?.visible || (banner.opacity ?? 0) <= 0.02 || !banner.text) return null;

  const tone = banner.tone || "gold";
  const palette = {
    gold:    { bg: C.ink, border: C.gold, text: C.gold, subBg: C.cyan, subText: C.ink },
    gotcha:  { bg: C.ink, border: C.gold, text: C.gold, subBg: C.cyan, subText: C.ink },
    amber:   { bg: C.ink, border: C.ledAmber, text: C.ledAmber, subBg: C.ledGreen, subText: C.ink },
    green:   { bg: C.ink, border: C.ledGreen, text: C.ledGreen, subBg: C.lcd, subText: C.ink },
    weaken:  { bg: C.ink, border: C.ledGreen, text: C.ledGreen, subBg: C.lcd, subText: C.ink },
    crimson: { bg: C.crimsonDeep, border: C.ledRed, text: C.cream, subBg: C.crimson, subText: C.cream },
    danger:  { bg: C.crimsonDeep, border: C.ledRed, text: C.cream, subBg: C.crimson, subText: C.cream },
    missed:  { bg: C.crimsonDeep, border: C.ledRed, text: C.cream, subBg: C.crimson, subText: C.cream },
    fled:    { bg: C.crimsonDeep, border: C.ledRed, text: C.cream, subBg: C.crimson, subText: C.cream },
    cyan:    { bg: C.ink, border: C.cyan, text: C.lcdHi, subBg: C.raised, subText: C.cyan },
  }[tone] ?? { bg: C.ink, border: C.gold, text: C.gold, subBg: C.cyan, subText: C.ink };

  const subtext = banner.subtext || ((tone === "gold" || tone === "gotcha") && isNewEntry ? "NEW KANTO DEX ENTRY!" : "");
  const opacity = clamp(banner.opacity ?? 1, 0, 1);
  const dy = Math.round(banner.dy ?? 0);

  // Wide: anchor cleanly in the upper-right sky above the wild/ball (clear of the top-left wild plate!)
  // Narrow: float in the clear mid-band below the wild/ball and above the bottom edge.
  const bannerBox = v_flex().id("enc-climax-banner")
    .items_center().gap(3)
    .px(wide ? 14 : 10).py(wide ? 7 : 5)
    .rounded(6).bg(palette.bg)
    .border(2).border_color(palette.border)
    .shadow_md().opacity(opacity)
    .child(
      div().font_family(PIXEL)
        .text_size(wide ? 17 : 13).line_height(wide ? "18px" : "14px")
        .text_color(palette.text)
        .child(banner.text)
    )
    .when(Boolean(subtext), (el) => el.child(
      div().px(6).py(1.5).rounded(3).bg(palette.subBg)
        .font_family(PIXEL).text_size(wide ? 10 : 8.5).line_height("10px")
        .text_color(palette.subText)
        .child(subtext)
    ));

  if (wide) {
    const clearLeft = 304;
    const availW = Math.max(200, stageW - clearLeft - 12);
    const topPos = clamp(16 + dy, 6, Math.max(16, Math.round(layout.wildAnchor.y - 128)));
    return div().absolute().left(clearLeft).top(topPos).w(availW)
      .flex().items_center().justify_center()
      .child(bannerBox);
  }

  const narrowTop = clamp(Math.round(stageH * 0.56) + dy, 88, Math.max(96, stageH - 126));
  return div().absolute().left(8).right(8).top(narrowTop)
    .flex().items_center().justify_center()
    .child(bannerBox);
}

// L6: Classic Gen 1 Double-Bordered Typewriter Dialogue Box
function renderDialogueBox(ctx) {
  const { frame, statusText, error, result, busy, wide, onDialogueClick } = ctx;
  const visibleText = frame?.dialogue?.visibleText || statusText || "";
  const complete = frame?.dialogue ? Boolean(frame.dialogue.complete) : true;
  const isDanger = Boolean(error) || result === "fled";

  return div().id("enc-dialogue-box").relative().flex_none()
    .mx(wide ? 10 : 8).mb(wide ? 10 : 8).p(3).rounded(6).bg(C.ink)
    .when(Boolean(onDialogueClick), (el) => el.cursor_pointer().on_click(onDialogueClick))
    .child(
      h_flex().h(wide ? 56 : 48).px(wide ? 14 : 10).gap(10).items_center().rounded(4)
        .bg(C.lcdHi).border_1().border_color(C.ink)
        .child(
          div().flex_1().min_w(0).font_family(PIXEL)
            .text_size(wide ? 14.5 : 12).line_height(wide ? "18px" : "15px")
            .text_color(isDanger ? C.crimsonDark : C.ink)
            .child(visibleText)
        )
        .when(busy, (el) => el.child(
          svg("mods/workspace-chrome/spinner.svg").size(16).flex_none().text_color(C.ink).spin(900)
        ))
        .when(!busy && complete, (el) => el.child(
          div().id("enc-dlg-arrow").relative().flex_none()
            .font_family(PIXEL).text_size(13).text_color(C.crimson)
            .loop("top", { from: 0, to: 3, period: 750, easing: "ease-in-out" })
            .child("\u25bc")
        ))
        .when(!busy && !complete, (el) => el.child(
          div().id("enc-dlg-typing").flex_none().w(7).h(12).rounded(1).bg(C.ink).opacity(0.65)
        ))
    );
}

// Empty tall-grass radar state
function renderEmptyArena(wide) {
  return v_flex()
    .when(wide, (el) => el.flex_1().h_full().min_w(0).min_h(0).p(14).border_r(1).border_color(C.lineSoft))
    .when(!wide, (el) => el.flex_none().w_full().h(260).p(10))
    .bg(C.screenDeep)
    .child(
      v_flex().flex_1().w_full().items_center().justify_center().gap(10).p(20)
        .rounded(8).bg(C.screen).border(1.5).border_color(C.line)
        .child(
          div().size(72).rounded_full().bg(C.panel).border_1().border_color(C.line)
            .flex().items_center().justify_center()
            .child(image(`${ART}/pokeball.svg`).size(38).opacity(0.75))
        )
        .child(div().font_family(PIXEL).text_size(wide ? 20 : 15).text_color(C.cream).child("NO WILD SIGNALS DETECTED"))
        .child(div().text_size(wide ? 12 : 11).text_color(C.muted)
          .child("Finished agent tasks have a 15% chance to draw a wild Pokemon into the tall grass for 24h."))
    );
}

// Main 7-Layer Battle Arena Renderer
export function renderBattleArena(ctx) {
  const {
    frame, aimArc, shown, ended, types,
    isLegendary, isShinyWild, lead, leadShiny,
    hoveredBall, wide, onStageResize,
  } = ctx;

  if (!shown) return renderEmptyArena(wide);

  const layout = frame.layout;
  const stageW = layout.stageW;
  const stageH = layout.stageH;
  const isIdle = frame.phase === "idle" && !ended;
  const shakeDx = Math.round(frame.arenaShake?.dx ?? 0);
  const shakeDy = Math.round(frame.arenaShake?.dy ?? 0);

  // Idle motion profiles (zero JS timers)
  const wildIdle = idleProfile(types);
  const leadIdlePeriod = 1250;
  const leadIdleAmp = wide ? 4 : 3;

  // Wild sprite geometry anchored tightly onto wild turf pad (exact match to battle-anim.js wildCenterY)
  const wildPose = frame.wild ?? { dx: 0, dy: 0, scale: 1, opacity: 1, flashColor: null, flashAlpha: 0, visible: true };
  const wildScale = clamp(wildPose.scale ?? 1, 0.04, 1.4);
  const wildDraw = Math.max(8, Math.round(layout.wildSize * wildScale));
  const wildCenterX = layout.wildAnchor.x + (wildPose.dx ?? 0);
  const wildCenterY = layout.wildAnchor.y - layout.wildSize * (wide ? 0.26 : 0.24) + (wildPose.dy ?? 0);
  const wildLeft = Math.round(wildCenterX - wildDraw / 2);
  const wildTop = Math.round(wildCenterY - wildDraw / 2);
  const wildOpacity = clamp(wildPose.opacity ?? 1, 0, 1);
  const showWild = wildPose.visible !== false && wildOpacity > 0.01;
  const wildSpritePath = `mods/pokedex-agents/pokemon/${isShinyWild ? "shiny/" : ""}${shown.id}.png`;

  // Lead sprite geometry anchored tightly onto lead turf pad (exact match to battle-anim.js p0 shoulder height)
  const leadPose = frame.lead ?? { dx: 0, dy: 0, scale: 1, opacity: 1, visible: true };
  const leadScale = clamp(leadPose.scale ?? 1, 0.05, 1.3);
  const leadDraw = Math.max(8, Math.round(layout.leadSize * leadScale));
  const hoverLeanX = isIdle && hoveredBall ? (wide ? 7 : 4) : 0;
  const leadCenterX = layout.leadAnchor.x + (leadPose.dx ?? 0) + hoverLeanX;
  const leadCenterY = layout.leadAnchor.y - layout.leadSize * (wide ? 0.28 : 0.26) + (leadPose.dy ?? 0);
  const leadLeft = Math.round(leadCenterX - leadDraw / 2);
  const leadTop = Math.round(leadCenterY - leadDraw / 2);
  const leadOpacity = clamp(leadPose.opacity ?? 1, 0, 1);
  const showLead = Boolean(lead) && leadPose.visible !== false && leadOpacity > 0.01;
  const leadSpritePath = lead ? `mods/pokedex-agents/pokemon/${leadShiny ? "shiny/" : ""}${lead.id}.png` : "";

  // Vector layers from pokeball-gfx.js (each returns Element | null)
  const backdropVec = renderBackdropVector(stageW, stageH, wide, frame.vfx?.reticle ?? null);
  const effectiveAimArc = (frame.aimArc && frame.aimArc.length > 0)
    ? frame.aimArc
    : (isIdle && hoveredBall && aimArc ? aimArc : []);
  const aimAndTrailEl = renderAimAndTrail(effectiveAimArc, frame.trail ?? [], stageW, stageH);
  const captureBeamEl = renderCaptureBeam(frame.beam, stageW, stageH);
  const pokeballEl = renderPokeballVector(frame.ball, stageW, stageH);
  const battleVfxEl = renderBattleVfx(frame.vfx, stageW, stageH);

  const wildFlashEl = showWild ? renderSpriteFlash(wildCenterX, wildCenterY, wildDraw, wildPose.flashColor, wildPose.flashAlpha) : null;
  const bannerEl = renderClimaxBanner(frame.banner, layout, stageW, stageH, wide, ctx.isNewEntry);

  const stageContainer = div().id("enc-arena-stage").relative().w_full().overflow_hidden().bg(C.lcd)
    .when(wide, (el) => el.flex_1().min_h(320))
    .when(!wide, (el) => el.flex_none().h(236))
    .on_size_change(onStageResize)
    // Shaking inner coordinate frame (exact child paint order L0 -> L5)
    .child(
      div().absolute().left(shakeDx).top(shakeDy).size_full()
        // === L0: Sage LCD Backdrop + Vector Horizon Grass & Silph OS Reticle ===
        .child(image(`${ART}/battle-backdrop.svg`).absolute().inset_0().size_full())
        .when(Boolean(backdropVec), (el) => el.child(backdropVec))

        // === L1: 3-Tier Perspective Turf Pads + Dynamic Grounded Shadows ===
        .child(renderTurfPad(
          layout.wildAnchor, layout.wildPad, wildPose,
          isIdle, "enc-wild-shadow", wildIdle.periodMs
        ))
        .when(Boolean(lead), (el) => el.child(renderTurfPad(
          layout.leadAnchor, layout.leadPad, leadPose,
          isIdle, "enc-lead-shadow", leadIdlePeriod
        )))

        // === L2: Commanding Hero-Scale Pokemon Sprites + Auras, Sparkles & Hit Flashes ===
        // Legendary pulsing golden aura behind wild sprite
        .when(isLegendary && showWild && wildScale > 0.35, (el) =>
          el.child(renderLegendaryAura(wildCenterX, wildCenterY, layout.wildSize))
        )
        // Wild Pokemon sprite
        .when(showWild, (el) => el.child(
          div().absolute().left(wildLeft).top(wildTop).w(wildDraw).h(wildDraw).opacity(wildOpacity)
            .child(
              div()
                .id(isIdle ? "enc-wild-sprite" : "enc-wild-sprite-act")
                .relative().size_full()
                .when(isIdle, (sp) => sp.loop("top", {
                  from: 0,
                  to: -(wildIdle.amplitudePx ?? 6),
                  period: Math.max(120, Math.round(wildIdle.periodMs ?? 1100)),
                  easing: "ease-in-out",
                }))
                .child(image(wildSpritePath).size(wildDraw).flex_none())
            )
        ))
        // Shiny wild sparkles
        .when(isShinyWild && showWild && wildScale > 0.35, (el) =>
          el.child(renderShinySparkles("enc-wild", wildCenterX, wildCenterY, layout.wildSize))
        )
        // Wild hit / capture beam flash
        .when(Boolean(wildFlashEl), (el) => el.child(wildFlashEl))

        // Lead Pokemon sprite
        .when(showLead, (el) => el.child(
          div().id("enc-lead-pos").absolute()
            .left(leadLeft).top(leadTop).w(leadDraw).h(leadDraw)
            .opacity(leadOpacity)
            .when(isIdle, (el2) => el2.transition("left", { duration: 180, easing: "ease-out" }))
            .child(
              div()
                .id(isIdle ? "enc-lead-sprite" : "enc-lead-sprite-act")
                .relative().size_full()
                .when(isIdle, (sp) => sp.loop("top", {
                  from: 0,
                  to: -leadIdleAmp,
                  period: leadIdlePeriod,
                  easing: "ease-in-out",
                }))
                .child(image(leadSpritePath).size(leadDraw).flex_none())
            )
        ))
        // Shiny lead sparkles
        .when(leadShiny && showLead && leadScale > 0.35, (el) =>
          el.child(renderShinySparkles("enc-lead", leadCenterX, leadCenterY, layout.leadSize))
        )

        // === L3: Aim-Preview Arc, Flying Trail & Capture Beam ===
        .when(Boolean(aimAndTrailEl), (el) => el.child(aimAndTrailEl))
        .when(Boolean(captureBeamEl), (el) => el.child(captureBeamEl))

        // === L4: Rotatable Hinged Vector Pokeball & Battle VFX ===
        .when(Boolean(pokeballEl), (el) => el.child(pokeballEl))
        .when(Boolean(battleVfxEl), (el) => el.child(battleVfxEl))

        // === L5: Gen 1 Tactical HUD Plates & Floating Climax Banner ===
        .child(renderWildPlate(ctx))
        .child(renderLeadPlate(ctx))
        .when(Boolean(bannerEl), (el) => el.child(bannerEl))
    );

  return v_flex()
    .when(wide, (el) => el.flex_1().h_full().min_w(0).min_h(0).p(14).border_r(1).border_color(C.lineSoft))
    .when(!wide, (el) => el.flex_none().w_full().p(10))
    .bg(C.screenDeep)
    .child(
      v_flex().relative()
        .when(wide, (el) => el.flex_1().min_h(0))
        .w_full().rounded(8).overflow_hidden()
        .bg(C.lcd).border(2).border_color(C.line).shadow_sm()
        .child(stageContainer)
        // === L6: Classic Gen 1 Double-Bordered Typewriter Dialogue Box ===
        .child(renderDialogueBox(ctx))
    );
}
