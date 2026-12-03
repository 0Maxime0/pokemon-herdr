// Pure battle animation math, easing, layout proportions, and choreography state machine
// for pokedex-encounter. Zero gpui-kit / herdr imports (unit-testable with plain JS / Bun).

export const BALL_PALETTE = {
  pokeball: {
    name: "Poke Ball",
    top: "#e02944",
    bottom: "#f5efe2",
    band: "#17251f",
    button: "#f8f5ec",
    accent: "#e8475f",
    glow: "#ff5e73",
    stripe: "#ff7386",
  },
  greatball: {
    name: "Great Ball",
    top: "#2c7be5",
    bottom: "#f5efe2",
    band: "#17251f",
    button: "#f8f5ec",
    accent: "#2cc8ff",
    glow: "#6bd8ff",
    stripe: "#e02944",
  },
  ultraball: {
    name: "Ultra Ball",
    top: "#2b3038",
    bottom: "#f5efe2",
    band: "#17251f",
    button: "#f8f5ec",
    accent: "#f0c75e",
    glow: "#ffe082",
    stripe: "#f4c44e",
  },
};

export function normalizeBallType(ballType) {
  if (ballType === "great" || ballType === "greatball") return "greatball";
  if (ballType === "ultra" || ballType === "ultraball") return "ultraball";
  return "pokeball";
}

// --- Math & Easing ---
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;

const easeOutCubic = (t) => 1 - (1 - clamp01(t)) ** 3;
const easeInCubic = (t) => clamp01(t) ** 3;
const easeInOutQuad = (t) => {
  const u = clamp01(t);
  return u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
};
const easeOutExpo = (t) => {
  const u = clamp01(t);
  return u >= 1 ? 1 : 1 - 2 ** (-10 * u);
};
const easeOutBack = (t, s = 1.4) => {
  const u = clamp01(t) - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};
const easeInBack = (t, s = 1.4) => {
  const u = clamp01(t);
  return (s + 1) * u * u * u - s * u * u;
};
const quadBezier = (p0, pc, p2, t) => {
  const u = clamp01(t);
  const inv = 1 - u;
  return {
    x: inv * inv * p0.x + 2 * inv * u * pc.x + u * u * p2.x,
    y: inv * inv * p0.y + 2 * inv * u * pc.y + u * u * p2.y,
  };
};

// --- Type-Aware Idle Profile (drives zero-JS-timer native GPUI .loop("top", ...)) ---
const FLOATER_TYPES = new Set(["FLYING", "GHOST", "PSYCHIC", "DRAGON"]);
const HOP_TYPES = new Set(["ELECTRIC", "BUG", "FIGHTING", "NORMAL"]);
const BOUNCE_TYPES = new Set(["FIRE", "WATER"]);

export function idleProfile(types) {
  const list = Array.isArray(types)
    ? types
    : typeof types === "string"
      ? types.split("/")
      : [];
  const upper = list.map((t) => String(t).toUpperCase());
  if (upper.some((t) => FLOATER_TYPES.has(t))) {
    return { periodMs: 1700, amplitudePx: 10, style: "float" };
  }
  if (upper.some((t) => HOP_TYPES.has(t))) {
    return { periodMs: 920, amplitudePx: 8, style: "hop" };
  }
  if (upper.some((t) => BOUNCE_TYPES.has(t))) {
    return { periodMs: 1180, amplitudePx: 7, style: "bounce" };
  }
  return { periodMs: 1550, amplitudePx: 5, style: "breathe" };
}

// --- Stage Layout Proportions ---
export function computeLayout(stageW, stageH, wide = true) {
  const isWide = Boolean(wide);
  const W = Math.max(200, Number.isFinite(stageW) && stageW > 0 ? stageW : isWide ? 660 : 330);
  const H = Math.max(180, Number.isFinite(stageH) && stageH > 0 ? stageH : isWide ? 470 : 275);

  const wildSize = isWide
    ? Math.round(clamp(Math.min(W * 0.46, H * 0.66), 256, 336) / 2) * 2
    : Math.round(clamp(Math.min(W * 0.52, H * 0.62), 156, 192) / 2) * 2;
  const leadSize = isWide
    ? Math.round(clamp(Math.min(W * 0.38, H * 0.56), 216, 276) / 2) * 2
    : Math.round(clamp(Math.min(W * 0.40, H * 0.50), 124, 150) / 2) * 2;

  const wildPad = isWide
    ? { w: Math.round(clamp(W * 0.42, 220, 300)), h: Math.round(clamp(H * 0.125, 48, 62)) }
    : { w: Math.round(clamp(W * 0.46, 136, 168)), h: 28 };
  const leadPad = isWide
    ? { w: Math.round(clamp(W * 0.44, 232, 316)), h: Math.round(clamp(H * 0.135, 52, 66)) }
    : { w: Math.round(clamp(W * 0.46, 140, 174)), h: 30 };

  const wildAnchor = {
    x: Math.round(W * (isWide ? 0.72 : 0.70)),
    y: Math.round(H * (isWide ? 0.48 : 0.47)),
  };
  const leadAnchor = {
    x: Math.round(W * (isWide ? 0.25 : 0.27)),
    y: Math.round(H * (isWide ? 0.87 : 0.86)),
  };

  return {
    stageW: W,
    stageH: H,
    wide: isWide,
    wildAnchor,
    leadAnchor,
    wildSize,
    leadSize,
    wildPad,
    leadPad,
  };
}

function throwArcPoints(layout) {
  const { stageW: W, stageH: H, wildAnchor, leadAnchor, wildSize, leadSize, wide } = layout;
  const p0 = {
    x: leadAnchor.x + leadSize * (wide ? 0.14 : 0.16),
    y: leadAnchor.y - leadSize * (wide ? 0.28 : 0.26),
  };
  const p2 = {
    x: wildAnchor.x,
    y: wildAnchor.y - wildSize * (wide ? 0.26 : 0.24),
  };
  const pc = {
    x: (p0.x + p2.x) * 0.5 - W * 0.04,
    y: Math.max(wide ? 26 : 16, Math.min(p0.y, p2.y) - H * 0.30),
  };
  return { p0, pc, p2 };
}

// --- Hover Aim Preview Arc (dotted parabolic curve from lead toward wild) ---
export function computeAimArc(ballType, stageW, stageH, wide = true) {
  if (!ballType) return [];
  const bt = normalizeBallType(ballType);
  const pal = BALL_PALETTE[bt];
  const layout = computeLayout(stageW, stageH, wide);
  const { p0, pc, p2 } = throwArcPoints(layout);
  const count = wide ? 15 : 11;
  const pts = [];
  for (let i = 1; i < count; i++) {
    const u = i / count;
    const pos = quadBezier(p0, pc, p2, u);
    const bell = Math.sin(u * Math.PI);
    pts.push({
      x: pos.x,
      y: pos.y,
      r: lerp(wide ? 2.4 : 1.8, wide ? 4.4 : 3.2, bell),
      alpha: lerp(0.14, 0.42, bell),
      color: pal.accent,
    });
  }
  return pts;
}

// --- Timing Constants (ms) ---
const INTRO_DUR = 950;
const WEAKEN_DUR = 920;
const RUNAWAY_DUR = 560;

const T_WINDUP_END = 160;
const T_ARC_END = 660;
const T_IMPACT_END = 780;
const T_BEAM_END = 1160;
const T_SNAP_END = 1260;
const T_DROP_END = 1500;
const T_BOUNCE1_END = 1700;
const T_BOUNCE2_END = 1830;
const T_SETTLE_END = 1880;

const SHAKE_PAUSE_MS = 240;
const SHAKE_WOBBLE_MS = 350;
const SHAKE_CYCLE_MS = SHAKE_PAUSE_MS + SHAKE_WOBBLE_MS; // 590ms per shake

const GOTCHA_DUR = 980;
const BREAKOUT_DUR = 740;
const FLED_DUR = 1080;

const CHAR_MS = 18;

// --- State Lifecycle ---
export function createBattleState() {
  return {
    phase: "idle", // "idle" | "intro" | "weaken" | "throw" | "runaway"
    startedAt: 0,
    snapshot: null,
    ballType: "pokeball",
    outcome: null, // null | "caught" | "missed" | "fled" | "gone" | "empty"
    resolvedAt: null,
    shakes: 3,
    shakeStartMs: T_SETTLE_END,
    dialogueText: "",
    dialogueStartedAt: 0,
  };
}

function wildLabel(snapshot) {
  return snapshot?.wildName || snapshot?.name || "Wild Pokemon";
}

function leadLabel(snapshot) {
  return snapshot?.leadName || "Your partner";
}

function setDialogueInternal(state, text, now) {
  const next = String(text ?? "");
  if (state.dialogueText !== next) {
    state.dialogueText = next;
    state.dialogueStartedAt = now;
  }
}

export function setDialogue(state, text, now = Date.now()) {
  setDialogueInternal(state, text, now);
  return state;
}

export function startIntro(state, snapshot, now = Date.now()) {
  state.phase = "intro";
  state.startedAt = now;
  state.snapshot = snapshot ?? state.snapshot;
  state.outcome = null;
  state.resolvedAt = null;
  state.shakeStartMs = T_SETTLE_END;
  const name = wildLabel(state.snapshot);
  setDialogueInternal(state, `A wild ${name} appeared! Throw a Poke Ball to catch it.`, now);
  return state;
}

export function startWeaken(state, snapshot, now = Date.now()) {
  state.phase = "weaken";
  state.startedAt = now;
  state.snapshot = snapshot ?? state.snapshot;
  state.outcome = null;
  state.resolvedAt = null;
  const name = wildLabel(state.snapshot);
  const lead = leadLabel(state.snapshot);
  const pct = state.snapshot?.oddsPct;
  const msg = Number.isFinite(pct)
    ? `${lead} weakened wild ${name}! Catch odds rose to ${pct}%!`
    : `${lead} weakened wild ${name}! Catch odds rose!`;
  setDialogueInternal(state, msg, now);
  return state;
}

export function startThrow(state, ballType, snapshot, now = Date.now()) {
  const bt = normalizeBallType(ballType);
  state.phase = "throw";
  state.startedAt = now;
  state.snapshot = snapshot ?? state.snapshot;
  state.ballType = bt;
  state.outcome = null;
  state.resolvedAt = null;
  state.shakes = 3;
  state.shakeStartMs = T_SETTLE_END;
  const ballName = BALL_PALETTE[bt].name;
  const article = /^[AEIOU]/i.test(ballName) ? "an" : "a";
  setDialogueInternal(state, `You threw ${article} ${ballName}!`, now);
  return state;
}

export function resolveThrowOutcome(state, outcome, now = Date.now()) {
  state.outcome = outcome;
  state.resolvedAt = now;

  if (outcome === "empty" || outcome === "gone") {
    state.phase = "idle";
    const msg = outcome === "empty" ? "No balls of that kind left." : "The wild Pokemon is gone.";
    setDialogueInternal(state, msg, now);
    return state;
  }

  if (outcome === "caught") {
    state.shakes = 3;
  } else if (outcome === "fled") {
    state.shakes = 2;
  } else {
    // "missed": high odds produce thrilling 2-shake near-misses; otherwise 1 or 2 deterministically
    const rate = state.snapshot?.rate ?? state.snapshot?.throwRate ?? 0;
    const seed = (Math.floor(now) ^ ((state.snapshot?.id ?? 1) * 31)) & 3;
    state.shakes = rate >= 0.65 ? 2 : seed === 0 ? 1 : 2;
  }

  // If the server took longer than T_SETTLE_END, anchor shakes cleanly from current elapsed time
  const elapsed = Math.max(0, now - state.startedAt);
  if (elapsed > T_SETTLE_END) {
    state.shakeStartMs = elapsed;
  } else {
    state.shakeStartMs = T_SETTLE_END;
  }
  return state;
}

export function startRunAway(state, snapshot, now = Date.now()) {
  state.phase = "runaway";
  state.startedAt = now;
  state.snapshot = snapshot ?? state.snapshot;
  state.outcome = "left";
  state.resolvedAt = now;
  setDialogueInternal(state, `You safely left ${wildLabel(state.snapshot)} in the tall grass.`, now);
  return state;
}

export function resetToIdle(state, now = Date.now()) {
  state.phase = "idle";
  state.startedAt = now;
  state.outcome = null;
  state.resolvedAt = null;
  state.shakeStartMs = T_SETTLE_END;
  return state;
}

function throwTimeline(state) {
  const shakeStart = state.shakeStartMs ?? T_SETTLE_END;
  const shakesDur = (state.shakes ?? 3) * SHAKE_CYCLE_MS;
  const climaxStart = shakeStart + shakesDur;
  let climaxDur = GOTCHA_DUR;
  if (state.outcome === "missed") climaxDur = BREAKOUT_DUR;
  else if (state.outcome === "fled") climaxDur = FLED_DUR;
  return { shakeStart, shakesDur, climaxStart, climaxEnd: climaxStart + climaxDur };
}

function sampleDialogue(text, startedAt, now, instant = false) {
  const full = String(text ?? "");
  if (!full) return { visibleText: "", complete: true };
  if (instant) return { visibleText: full, complete: true };
  const elapsed = Math.max(0, now - startedAt);
  const chars = Math.min(full.length, Math.max(1, Math.floor(elapsed / CHAR_MS) + 1));
  return {
    visibleText: full.slice(0, chars),
    complete: chars >= full.length,
  };
}

export function isAnimating(state, now = Date.now()) {
  const elapsed = Math.max(0, now - state.startedAt);
  const dlg = sampleDialogue(state.dialogueText, state.dialogueStartedAt, now);

  if (state.phase === "idle") {
    return !dlg.complete;
  }
  if (state.phase === "intro") {
    return elapsed < INTRO_DUR || !dlg.complete;
  }
  if (state.phase === "weaken") {
    return elapsed < WEAKEN_DUR || !dlg.complete;
  }
  if (state.phase === "runaway") {
    return elapsed < RUNAWAY_DUR || !dlg.complete;
  }
  if (state.phase === "throw") {
    if (!state.outcome) return true;
    const tl = throwTimeline(state);
    if (elapsed < tl.climaxEnd) return true;
    // Also let climax typewriter finish cleanly
    const climaxText = climaxDialogueText(state);
    const climaxDlg = sampleDialogue(climaxText, state.startedAt + tl.climaxStart, now);
    return !climaxDlg.complete;
  }
  return false;
}

function climaxDialogueText(state) {
  const name = wildLabel(state.snapshot);
  if (state.outcome === "caught") {
    return `Gotcha! ${name} was caught! Added to your Kanto Pokedex.`;
  }
  if (state.outcome === "fled") {
    return `${name} fled into the tall grass!`;
  }
  if (state.outcome === "missed") {
    const left = state.snapshot?.ballsAfter ?? state.snapshot?.ballsLeftAfter;
    const suffix = Number.isInteger(left) ? ` (${left} throw${left === 1 ? "" : "s"} left)` : "";
    return `Oh no! ${name} broke free!${suffix}`;
  }
  return state.dialogueText;
}

// --- VFX Builders ---
function makeSpeedLines(W, H, alpha, color = "#173026") {
  if (alpha <= 0.01) return [];
  const cx = W * 0.5;
  const cy = H * 0.5;
  const maxR = Math.hypot(W, H) * 0.56;
  const count = 14;
  const lines = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * TAU + 0.14;
    const inner = maxR * (0.64 + (i % 3) * 0.06);
    const outer = maxR * 1.02;
    lines.push({
      x1: cx + Math.cos(ang) * inner,
      y1: cy + Math.sin(ang) * inner,
      x2: cx + Math.cos(ang) * outer,
      y2: cy + Math.sin(ang) * outer,
      alpha: alpha * (0.7 + (i % 2) * 0.3),
      color,
      width: i % 2 === 0 ? 2.5 : 1.5,
    });
  }
  return lines;
}

function pushBounceDust(dustPuffs, shockwaves, cx, cy, u, scale = 1) {
  if (u <= 0 || u >= 1) return;
  const fade = 1 - easeOutCubic(u);
  const spread = (14 + 34 * easeOutCubic(u)) * scale;
  const rise = (4 + 14 * easeOutCubic(u)) * scale;
  const baseR = (7 + 9 * easeOutCubic(u)) * scale;

  const dirs = [-1, -0.45, 0.45, 1];
  for (let i = 0; i < dirs.length; i++) {
    const d = dirs[i];
    dustPuffs.push({
      x: cx + d * spread,
      y: cy - rise * (0.55 + Math.abs(d) * 0.55),
      r: baseR * (0.7 + (i % 2) * 0.35),
      alpha: fade * 0.55,
      color: i % 2 === 0 ? "#eaf7d5" : "#9ec077",
    });
  }
  shockwaves.push({
    x: cx,
    y: cy,
    r: (10 + 38 * easeOutCubic(u)) * scale,
    strokeWidth: Math.max(1, 2.5 * fade),
    alpha: fade * 0.45,
    color: "#173026",
  });
}

// --- Main Frame Sampler ---
export function sampleFrame(state, now = Date.now(), stageW = 660, stageH = 470, wide = true) {
  const layout = computeLayout(stageW, stageH, wide);
  const { stageW: W, stageH: H, wildAnchor, leadAnchor, wildSize, leadSize } = layout;
  const elapsed = Math.max(0, now - (state.startedAt || 0));
  const active = isAnimating(state, now);

  const bt = normalizeBallType(state.ballType);
  const pal = BALL_PALETTE[bt];
  const baseBallR = wide ? 21 : 14;
  const wildCenterY = wildAnchor.y - wildSize * (wide ? 0.26 : 0.24);
  const groundY = wildAnchor.y + (wide ? 4 : 2);

  // Default rest frame
  let subPhase = state.phase === "idle" ? "idle" : state.phase;
  let arenaShake = { dx: 0, dy: 0 };
  const wild = { dx: 0, dy: 0, scale: 1, opacity: 1, flashColor: "#ffffff", flashAlpha: 0, visible: true };
  const lead = { dx: 0, dy: 0, scale: 1, opacity: 1, visible: true };
  const ball = {
    visible: false,
    ballType: bt,
    x: leadAnchor.x,
    y: leadAnchor.y,
    radius: baseBallR,
    angleRad: 0,
    openAmount: 0,
    glowAlpha: 0,
    locked: false,
    opacity: 1,
    shadowScale: 1,
    shadowY: groundY + baseBallR * 0.88,
  };
  const trail = [];
  const aimArc = [];
  const beam = {
    visible: false,
    originX: wildAnchor.x,
    originY: wildCenterY - (wide ? 66 : 42),
    targetX: wildAnchor.x,
    targetY: wildCenterY,
    spread: wide ? 86 : 54,
    alpha: 0,
    color: pal.glow,
  };
  const shockwaves = [];
  const rays = [];
  const dustPuffs = [];
  const stars = [];
  const wobbleTicks = [];
  let speedLines = [];
  const reticle = {
    x: wildAnchor.x,
    y: wildCenterY,
    r: wide ? 96 : 58,
    rotRad: 0,
    alpha: 0.72,
    lockPulse: 0,
  };
  const banner = { visible: false, text: "", subtext: "", tone: "gold", scale: 1, opacity: 0, dy: 0 };
  let dialogue = sampleDialogue(state.dialogueText, state.dialogueStartedAt, now);

  // =========================================================================
  // PHASE: INTRO (0 -> 950ms)
  // =========================================================================
  if (state.phase === "intro") {
    if (elapsed < 260) {
      subPhase = "rustle";
      const u = clamp01(elapsed / 260);
      speedLines = makeSpeedLines(W, H, (1 - u) * 0.22, "#173026");
    }

    // Wild slide-in (120 -> 520ms)
    if (elapsed < 120) {
      wild.dx = wide ? 170 : 100;
      wild.opacity = 0;
      reticle.r = (wide ? 96 : 58) * 1.4;
      reticle.alpha = 0.2;
    } else if (elapsed < 520) {
      subPhase = "slide_in";
      const u = clamp01((elapsed - 120) / 400);
      const e = easeOutBack(u, 1.25);
      wild.dx = lerp(wide ? 170 : 100, 0, e);
      wild.opacity = clamp01(u * 2.2);
      reticle.r = lerp((wide ? 96 : 58) * 1.38, wide ? 96 : 58, easeOutCubic(u));
      reticle.rotRad = lerp(-0.45, 0, easeOutCubic(u));
      reticle.alpha = lerp(0.25, 0.9, u);
      reticle.lockPulse = u > 0.7 ? Math.sin(((u - 0.7) / 0.3) * Math.PI) : 0;
    } else if (elapsed < 820) {
      // Wild cry double-hop + sound waves
      subPhase = "cry";
      const u = clamp01((elapsed - 520) / 300);
      const hop = Math.abs(Math.sin(u * Math.PI * 2));
      wild.dy = -hop * (wide ? 16 : 10);
      wild.flashColor = "#ffffff";
      wild.flashAlpha = hop * 0.38;
      reticle.lockPulse = (1 - u) * 0.65;
      // 3 expanding cry sound wave rings
      for (let k = 0; k < 3; k++) {
        const wu = clamp01((u - k * 0.16) / 0.68);
        if (wu > 0 && wu < 1) {
          shockwaves.push({
            x: wildAnchor.x,
            y: wildCenterY,
            r: lerp(wide ? 28 : 18, wide ? 118 : 72, easeOutCubic(wu)),
            strokeWidth: Math.max(1.2, 3 * (1 - wu)),
            alpha: (1 - wu) * 0.45,
            color: "#173026",
          });
        }
      }
    } else {
      subPhase = elapsed < INTRO_DUR ? "settle" : "settled";
    }

    // Lead send-out bounce (220 -> 620ms)
    if (elapsed < 220) {
      lead.dx = wide ? -135 : -82;
      lead.opacity = 0;
    } else if (elapsed < 620) {
      const u = clamp01((elapsed - 220) / 400);
      lead.dx = lerp(wide ? -135 : -82, 0, easeOutBack(u, 1.15));
      lead.dy = -Math.sin(u * Math.PI) * (wide ? 26 : 16);
      lead.opacity = clamp01(u * 2.5);
    }
    if (elapsed >= 560 && elapsed < 820) {
      pushBounceDust(dustPuffs, shockwaves, leadAnchor.x, leadAnchor.y + 2, (elapsed - 560) / 260, wide ? 0.9 : 0.6);
    }
  }

  // =========================================================================
  // PHASE: WEAKEN (live agent task complete while open, 0 -> 920ms)
  // =========================================================================
  else if (state.phase === "weaken") {
    const lungeX = wide ? 64 : 38;
    const lungeY = wide ? -28 : -16;

    if (elapsed < 220) {
      subPhase = "lunge";
      const u = easeInOutQuad(elapsed / 220);
      lead.dx = lungeX * u;
      lead.dy = lungeY * u;
      speedLines = makeSpeedLines(W, H, u * 0.28, "#173026");
    } else if (elapsed < 460) {
      subPhase = "impact";
      const u = easeOutCubic((elapsed - 220) / 240);
      lead.dx = lerp(lungeX, 0, u);
      lead.dy = lerp(lungeY, 0, u);
    } else {
      subPhase = elapsed < WEAKEN_DUR ? "recoil" : "settled";
    }

    // Impact slash & burst (200 -> 460ms)
    if (elapsed >= 200 && elapsed < 460) {
      const u = clamp01((elapsed - 200) / 260);
      const fade = 1 - easeOutCubic(u);
      shockwaves.push({
        x: wildAnchor.x,
        y: wildCenterY,
        r: lerp(14, wide ? 86 : 54, easeOutExpo(u)),
        strokeWidth: Math.max(1.5, 4.5 * fade),
        alpha: fade * 0.85,
        color: "#f0c75e",
      });
      rays.push({
        x: wildAnchor.x,
        y: wildCenterY,
        innerR: lerp(8, wide ? 34 : 20, u),
        outerR: lerp(wide ? 36 : 22, wide ? 96 : 60, easeOutExpo(u)),
        count: 8,
        angleOffset: 0.35 + u * 0.4,
        alpha: fade * 0.9,
        color: "#ffffff",
        strokeWidth: 3.5,
      });
      if (elapsed < 340) {
        const su = (elapsed - 200) / 140;
        const amp = (1 - su) * (wide ? 4.5 : 3);
        arenaShake = {
          dx: Math.sin(su * TAU * 3) * amp,
          dy: Math.cos(su * TAU * 2) * amp * 0.6,
        };
      }
    }

    // Wild hit-flash & recoil shake (210 -> 580ms)
    if (elapsed >= 210 && elapsed < 580) {
      const u = clamp01((elapsed - 210) / 370);
      const decay = Math.exp(-3.6 * u);
      wild.dx = Math.sin(u * TAU * 3.5) * (wide ? 22 : 13) * decay;
      wild.dy = -Math.sin(u * Math.PI) * (wide ? 10 : 6);
      // Classic Gen 1 3-pulse hit flash
      const blink = Math.floor(u * 6) % 2 === 0;
      wild.opacity = blink ? 0.35 : 1;
      wild.flashColor = "#ffffff";
      wild.flashAlpha = blink ? 0.85 : 0.25 * (1 - u);
      reticle.lockPulse = (1 - u) * 0.9;
    }

    // Floating WEAKENED banner (340 -> 900ms)
    if (elapsed >= 340 && elapsed < 900) {
      const u = clamp01((elapsed - 340) / 560);
      const weakN = state.snapshot?.weak ?? 1;
      banner.visible = true;
      banner.text = `WEAKENED ×${weakN}!`;
      banner.subtext = "+25% CATCH ODDS";
      banner.tone = "amber";
      banner.scale = u < 0.25 ? easeOutBack(u / 0.25, 1.3) : 1;
      banner.opacity = u < 0.15 ? u / 0.15 : u > 0.72 ? 1 - (u - 0.72) / 0.28 : 1;
      banner.dy = -easeOutCubic(u) * (wide ? 28 : 18);
    }
  }

  // =========================================================================
  // PHASE: RUN AWAY (0 -> 560ms)
  // =========================================================================
  else if (state.phase === "runaway") {
    const u = clamp01(elapsed / RUNAWAY_DUR);
    subPhase = u < 1 ? "runaway" : "settled";
    lead.dx = -easeInCubic(u) * (wide ? 110 : 68);
    lead.dy = -Math.sin(u * Math.PI * 2) * (wide ? 6 : 4) * (1 - u);
    lead.opacity = lerp(1, 0.18, easeOutCubic(u));
    wild.opacity = lerp(1, 0.28, easeOutCubic(u));
    wild.dy = easeOutCubic(u) * (wide ? 12 : 8);
    if (u < 0.8) {
      pushBounceDust(dustPuffs, shockwaves, leadAnchor.x + 10, leadAnchor.y, u / 0.8, wide ? 1.0 : 0.65);
    }
  }

  // =========================================================================
  // PHASE: POKEBALL THROW (full 5-stage Nintendo choreography)
  // =========================================================================
  else if (state.phase === "throw") {
    const { p0, pc, p2 } = throwArcPoints(layout);
    const hoverX = wildAnchor.x;
    const hoverY = Math.max(wide ? 52 : 34, wildCenterY - (wide ? 78 : 48));
    const groundX = wildAnchor.x + (wide ? 6 : 4);
    const tl = throwTimeline(state);

    // -----------------------------------------------------------------------
    // 1A. WIND-UP (0 -> 160ms)
    // -----------------------------------------------------------------------
    if (elapsed < T_WINDUP_END) {
      subPhase = "windup";
      const u = clamp01(elapsed / T_WINDUP_END);
      lead.dx = -easeInBack(u, 1.2) * (wide ? 16 : 10);
      lead.dy = -Math.sin(u * Math.PI) * (wide ? 9 : 6);
      ball.visible = true;
      ball.x = p0.x + lead.dx * 0.6;
      ball.y = p0.y + lead.dy * 0.6;
      ball.radius = baseBallR * lerp(0.45, 1.0, easeOutBack(u, 1.3));
      ball.angleRad = -0.35 * u;
      ball.shadowScale = 0;
      reticle.lockPulse = u * 0.8;
      shockwaves.push({
        x: ball.x,
        y: ball.y,
        r: lerp(6, baseBallR * 1.9, easeOutCubic(u)),
        strokeWidth: 2,
        alpha: (1 - u) * 0.65,
        color: "#ffffff",
      });
      speedLines = makeSpeedLines(W, H, u * 0.16, "#173026");
    }

    // -----------------------------------------------------------------------
    // 1B. PARABOLIC TOSS ARC (160 -> 660ms)
    // -----------------------------------------------------------------------
    else if (elapsed < T_ARC_END) {
      subPhase = "arc";
      const rawU = clamp01((elapsed - T_WINDUP_END) / (T_ARC_END - T_WINDUP_END));
      const u = easeInOutQuad(rawU);
      const pos = quadBezier(p0, pc, p2, u);

      // Lead follow-through forward lean
      const follow = Math.sin(clamp01(rawU * 2.2) * Math.PI);
      lead.dx = follow * (wide ? 18 : 11);
      lead.dy = -follow * (wide ? 6 : 4);

      ball.visible = true;
      ball.x = pos.x;
      ball.y = pos.y;
      // Perspective swell at high apex
      const apexBoost = Math.sin(u * Math.PI);
      ball.radius = baseBallR * (1.0 + apexBoost * 0.24 - u * 0.06);
      ball.angleRad = rawU * 3.5 * TAU;
      ball.glowAlpha = 0.2 + apexBoost * 0.25;
      ball.shadowScale = clamp(0.35 - apexBoost * 0.18, 0.15, 0.45);
      ball.shadowY = lerp(leadAnchor.y, groundY, u) + baseBallR * 0.7;

      // Tapered glowing trail dots + offset sparkles
      const trailSteps = 12;
      for (let i = 1; i <= trailSteps; i++) {
        const tu = u - i * 0.028;
        if (tu <= 0) break;
        const tp = quadBezier(p0, pc, p2, tu);
        const fade = 1 - i / (trailSteps + 1);
        trail.push({
          x: tp.x,
          y: tp.y,
          r: Math.max(2, ball.radius * 0.34 * fade),
          alpha: fade * 0.65,
          color: i % 3 === 0 ? "#ffffff" : pal.glow,
        });
        if (i % 2 === 0 && fade > 0.25) {
          const jitter = (i % 4 === 0 ? 1 : -1) * (6 + i * 1.2);
          stars.push({
            x: tp.x + jitter * 0.6,
            y: tp.y + jitter,
            r: (wide ? 5.5 : 3.8) * fade,
            rotRad: rawU * 4 + i,
            alpha: fade * 0.75,
            color: i % 4 === 0 ? "#ffffff" : pal.accent,
          });
        }
      }

      reticle.r = lerp(wide ? 96 : 58, wide ? 76 : 46, u);
      reticle.rotRad = rawU * 1.4;
      reticle.lockPulse = 0.4 + apexBoost * 0.5;
      speedLines = makeSpeedLines(W, H, (1 - Math.abs(rawU - 0.5) * 2) * 0.2, "#173026");
    }

    // -----------------------------------------------------------------------
    // 2. IMPACT FLASH, OPEN HINGE & CAPTURE BEAM (660 -> 1260ms)
    // -----------------------------------------------------------------------
    else if (elapsed < T_SNAP_END) {
      subPhase = "capture";
      ball.visible = true;
      reticle.alpha = 0.35;

      if (elapsed < T_IMPACT_END) {
        // 660 -> 780ms: impact burst + ball rebounds up to hover & hinges open
        const u = clamp01((elapsed - T_ARC_END) / (T_IMPACT_END - T_ARC_END));
        const e = easeOutExpo(u);
        ball.x = lerp(p2.x, hoverX, e);
        ball.y = lerp(p2.y, hoverY, e);
        ball.angleRad = lerp(0.5, 0, e);
        ball.openAmount = easeOutCubic(u);
        ball.glowAlpha = 0.95;
        ball.shadowScale = lerp(0.55, 0.32, e);

        // Arena impact shake
        const amp = (1 - u) * (wide ? 5.5 : 3.5);
        arenaShake = {
          dx: Math.sin(u * TAU * 3) * amp,
          dy: Math.cos(u * TAU * 2.5) * amp * 0.7,
        };

        // White impact flash on Wild + dual shockwave + rays
        wild.flashColor = "#ffffff";
        wild.flashAlpha = 1 - u * 0.3;
        shockwaves.push({
          x: p2.x,
          y: p2.y,
          r: lerp(12, wide ? 92 : 58, e),
          strokeWidth: Math.max(1.5, 5 * (1 - u)),
          alpha: (1 - u) * 0.92,
          color: "#ffffff",
        });
        shockwaves.push({
          x: p2.x,
          y: p2.y,
          r: lerp(8, wide ? 64 : 40, e),
          strokeWidth: Math.max(1.2, 3.5 * (1 - u)),
          alpha: (1 - u) * 0.8,
          color: pal.glow,
        });
        rays.push({
          x: p2.x,
          y: p2.y,
          innerR: lerp(10, wide ? 36 : 22, u),
          outerR: lerp(wide ? 32 : 20, wide ? 110 : 68, e),
          count: 10,
          angleOffset: u * 0.5,
          alpha: (1 - u) * 0.95,
          color: "#ffffff",
          strokeWidth: 3.2,
        });
        speedLines = makeSpeedLines(W, H, (1 - u) * 0.32, "#173026");
      } else if (elapsed < T_BEAM_END) {
        // 780 -> 1160ms: capture beam sucks Wild up into open Pokeball
        const u = clamp01((elapsed - T_IMPACT_END) / (T_BEAM_END - T_IMPACT_END));
        const pull = easeInCubic(u);
        ball.x = hoverX;
        ball.y = hoverY + Math.sin(u * TAU * 2) * 2.5;
        ball.openAmount = 1;
        ball.glowAlpha = 0.75 + Math.sin(u * TAU * 4) * 0.25;
        ball.shadowScale = 0.34;

        // Capture beam cone
        beam.visible = true;
        beam.originX = ball.x;
        beam.originY = ball.y + baseBallR * 0.25;
        beam.targetX = wildAnchor.x;
        beam.targetY = lerp(wildAnchor.y - wildSize * 0.14, hoverY + 12, pull * 0.75);
        beam.spread = lerp(wide ? 112 : 70, wide ? 18 : 12, pull);
        beam.alpha = Math.sin(u * Math.PI) * 0.85 + 0.15;
        beam.color = pal.glow;

        // Wild Pokemon flashes crimson/white, shrinks down to 0.06, rises into ball!
        wild.scale = lerp(1.0, 0.06, pull);
        wild.dy = lerp(0, hoverY - wildCenterY, pull);
        wild.opacity = u > 0.88 ? lerp(1, 0, (u - 0.88) / 0.12) : 1;
        wild.flashColor = u < 0.35 ? "#ffffff" : pal.glow;
        wild.flashAlpha = 0.78 + Math.sin(u * TAU * 5) * 0.2;

        // Swirl sparkles pulled into ball
        for (let k = 0; k < 5; k++) {
          const su = (u + k * 0.2) % 1;
          const ang = su * TAU * 2 + k;
          const rad = lerp(wide ? 54 : 34, 4, su);
          stars.push({
            x: wildAnchor.x + Math.cos(ang) * rad,
            y: lerp(wildCenterY + 20, ball.y + 4, su),
            r: (wide ? 6 : 4) * (1 - su * 0.6),
            rotRad: ang,
            alpha: Math.sin(su * Math.PI) * 0.9,
            color: k % 2 === 0 ? "#ffffff" : pal.glow,
          });
        }
      } else {
        // 1160 -> 1260ms: ball snaps shut with bright glint
        const u = clamp01((elapsed - T_BEAM_END) / (T_SNAP_END - T_BEAM_END));
        ball.x = hoverX;
        ball.y = hoverY;
        ball.openAmount = 1 - easeOutCubic(u);
        ball.glowAlpha = 1 - u * 0.6;
        ball.shadowScale = 0.35;
        wild.visible = false;
        wild.opacity = 0;
        wild.scale = 0.05;

        shockwaves.push({
          x: ball.x,
          y: ball.y,
          r: lerp(baseBallR * 0.8, baseBallR * 2.4, easeOutCubic(u)),
          strokeWidth: Math.max(1.2, 3 * (1 - u)),
          alpha: (1 - u) * 0.85,
          color: "#ffffff",
        });
      }
    }

    // -----------------------------------------------------------------------
    // 3. GRAVITY DROP & 3 DAMPED BOUNCES (1260 -> 1880ms)
    // -----------------------------------------------------------------------
    else if (elapsed < T_SETTLE_END) {
      subPhase = "drop";
      wild.visible = false;
      wild.opacity = 0;
      ball.visible = true;
      reticle.alpha = 0.22;

      const h1 = wide ? 58 : 34;
      const h2 = wide ? 23 : 14;
      const h3 = wide ? 7 : 4;
      let y = groundY;
      let rollFrac = 0;

      if (elapsed < T_DROP_END) {
        const u = clamp01((elapsed - T_SNAP_END) / (T_DROP_END - T_SNAP_END));
        y = lerp(hoverY, groundY, u * u);
        rollFrac = 0;
      } else if (elapsed < T_BOUNCE1_END) {
        const u = clamp01((elapsed - T_DROP_END) / (T_BOUNCE1_END - T_DROP_END));
        y = groundY - 4 * h1 * u * (1 - u);
        rollFrac = lerp(0, 0.55, u);
      } else if (elapsed < T_BOUNCE2_END) {
        const u = clamp01((elapsed - T_BOUNCE1_END) / (T_BOUNCE2_END - T_BOUNCE1_END));
        y = groundY - 4 * h2 * u * (1 - u);
        rollFrac = lerp(0.55, 0.88, u);
      } else {
        const u = clamp01((elapsed - T_BOUNCE2_END) / (T_SETTLE_END - T_BOUNCE2_END));
        y = groundY - 4 * h3 * u * (1 - u);
        rollFrac = lerp(0.88, 1.0, u);
      }

      ball.x = lerp(hoverX, groundX, rollFrac);
      ball.y = y;
      ball.angleRad = rollFrac * 0.9;
      ball.glowAlpha = 0.15;
      const heightAbove = Math.max(0, groundY - y);
      ball.shadowScale = clamp(1 - heightAbove / (wide ? 140 : 90), 0.34, 1.0);
      ball.shadowY = groundY + baseBallR * 0.88;

      // Dust puffs on each ground bounce!
      if (elapsed >= T_DROP_END && elapsed < T_DROP_END + 240) {
        pushBounceDust(dustPuffs, shockwaves, lerp(hoverX, groundX, 0.05), groundY + baseBallR * 0.75, (elapsed - T_DROP_END) / 240, wide ? 1.05 : 0.7);
      }
      if (elapsed >= T_BOUNCE1_END && elapsed < T_BOUNCE1_END + 190) {
        pushBounceDust(dustPuffs, shockwaves, lerp(hoverX, groundX, 0.55), groundY + baseBallR * 0.75, (elapsed - T_BOUNCE1_END) / 190, wide ? 0.65 : 0.45);
      }
      if (elapsed >= T_BOUNCE2_END && elapsed < T_BOUNCE2_END + 140) {
        pushBounceDust(dustPuffs, shockwaves, lerp(hoverX, groundX, 0.88), groundY + baseBallR * 0.75, (elapsed - T_BOUNCE2_END) / 140, wide ? 0.4 : 0.3);
      }
    }

    // -----------------------------------------------------------------------
    // 4. SUSPENSEFUL 1-2-3 SHAKES (or waiting tremble if server is slow)
    // -----------------------------------------------------------------------
    else if (!state.outcome || elapsed < tl.climaxStart) {
      subPhase = "shake";
      wild.visible = false;
      wild.opacity = 0;
      ball.visible = true;
      reticle.alpha = 0.18;

      const rel = Math.max(0, elapsed - tl.shakeStart);
      const shakeIdx = Math.floor(rel / SHAKE_CYCLE_MS);
      const inCycle = rel % SHAKE_CYCLE_MS;
      const dots = ".".repeat((shakeIdx % 3) + 1);
      dialogue = { visibleText: `${dots}`, complete: false };

      ball.x = groundX;
      ball.y = groundY;
      ball.shadowScale = 1.0;
      ball.shadowY = groundY + baseBallR * 0.88;

      if (inCycle >= SHAKE_PAUSE_MS) {
        const u = clamp01((inCycle - SHAKE_PAUSE_MS) / SHAKE_WOBBLE_MS);
        const dir = shakeIdx % 2 === 0 ? -1 : 1;
        const maxAngle = shakeIdx === 0 ? 0.48 : shakeIdx === 1 ? 0.40 : 0.33;
        const env = Math.exp(-1.15 * u);
        const ang = dir * maxAngle * Math.sin(u * TAU) * env;
        ball.angleRad = ang;
        ball.x = groundX + Math.sin(ang) * baseBallR * 0.65;
        ball.y = groundY - Math.abs(Math.sin(ang)) * 3.5;
        ball.glowAlpha = clamp01(Math.sin(u * Math.PI) * 0.95);

        // Crisp \ | / tension wobble ticks popping out on the tilted side!
        if (u > 0.08 && u < 0.72) {
          const tu = clamp01((u - 0.08) / 0.64);
          const tickAlpha = Math.sin(tu * Math.PI) * 0.92;
          const side = dir;
          const baseAng = side < 0 ? -Math.PI * 0.78 : -Math.PI * 0.22;
          const offsets = [-0.34, 0, 0.34];
          for (let k = 0; k < 3; k++) {
            const a = baseAng + offsets[k];
            const dist = baseBallR * (1.35 + tu * 0.42);
            wobbleTicks.push({
              x: ball.x + Math.cos(a) * dist,
              y: ball.y + Math.sin(a) * dist,
              angleRad: a,
              len: (wide ? 11 : 7) * (k === 1 ? 1.2 : 0.9),
              alpha: tickAlpha,
              color: "#173026",
            });
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // 5A. GOTCHA! CLIMAX (caught)
    // -----------------------------------------------------------------------
    else if (state.outcome === "caught") {
      const cu = clamp01((elapsed - tl.climaxStart) / GOTCHA_DUR);
      subPhase = cu < 1 ? "gotcha" : "settled";
      wild.visible = false;
      wild.opacity = 0;
      reticle.alpha = 0.14;

      ball.visible = true;
      ball.x = groundX;
      ball.y = groundY;
      ball.angleRad = 0;
      ball.locked = true;
      ball.glowAlpha = cu < 0.22 ? lerp(1.0, 0.45, cu / 0.22) : 0.38;
      ball.shadowScale = 1.0;
      ball.shadowY = groundY + baseBallR * 0.88;

      // Click lock shockwave + rays (0 -> 28%)
      if (cu < 0.3) {
        const lu = cu / 0.3;
        shockwaves.push({
          x: ball.x,
          y: ball.y,
          r: lerp(baseBallR * 0.9, wide ? 84 : 52, easeOutExpo(lu)),
          strokeWidth: Math.max(1.5, 4 * (1 - lu)),
          alpha: (1 - lu) * 0.9,
          color: "#f0c75e",
        });
        rays.push({
          x: ball.x,
          y: ball.y,
          innerR: lerp(baseBallR, wide ? 36 : 22, lu),
          outerR: lerp(baseBallR * 1.4, wide ? 96 : 60, easeOutExpo(lu)),
          count: 8,
          angleOffset: lu * 0.4,
          alpha: (1 - lu) * 0.85,
          color: "#fff8d6",
          strokeWidth: 2.8,
        });
        speedLines = makeSpeedLines(W, H, (1 - lu) * 0.26, "#f0c75e");
      }

      // 10 golden 4-point stars + 6 sparkles erupting upward in ballistic arcs!
      if (cu < 0.98) {
        const starCount = 12;
        const grav = wide ? 260 : 170;
        for (let i = 0; i < starCount; i++) {
          const delay = (i % 4) * 0.035;
          const su = clamp01((cu - delay) / (0.86 - delay));
          if (su <= 0 || su >= 1) continue;
          const spreadFrac = (i / (starCount - 1)) * 2 - 1; // -1 .. +1
          const vx = spreadFrac * (wide ? 118 : 74) + (i % 2 === 0 ? 8 : -8);
          const vy = -(wide ? 135 : 88) - (i % 3) * (wide ? 32 : 20);
          const tSec = su * 0.92;
          const fade = su < 0.15 ? su / 0.15 : 1 - easeInCubic((su - 0.15) / 0.85);
          stars.push({
            x: ball.x + vx * tSec,
            y: ball.y - baseBallR * 0.4 + vy * tSec + 0.5 * grav * tSec * tSec,
            r: (wide ? 10 : 7) * (i % 3 === 0 ? 1.15 : 0.82) * (0.65 + fade * 0.35),
            rotRad: su * 4.5 + i * 0.7,
            alpha: fade * 0.98,
            color: i % 4 === 0 ? "#ffffff" : i % 3 === 0 ? "#4ce68a" : "#f0c75e",
          });
        }
      }

      // Celebratory banner springs in and stays settled!
      const bu = clamp01((cu - 0.14) / 0.36);
      const isNew = Boolean(state.snapshot?.isNewEntry);
      banner.visible = bu > 0;
      banner.text = "★ GOTCHA! ★";
      banner.subtext = isNew ? "NEW KANTO DEX ENTRY!" : `${wildLabel(state.snapshot).toUpperCase()} CAUGHT!`;
      banner.tone = "gold";
      banner.scale = bu > 0 ? easeOutBack(bu, 1.35) : 0.5;
      banner.opacity = clamp01(bu * 1.8);
      banner.dy = lerp(14, 0, easeOutCubic(bu));

      dialogue = sampleDialogue(climaxDialogueText(state), state.startedAt + tl.climaxStart, now);
    }

    // -----------------------------------------------------------------------
    // 5B. BREAKOUT (missed -> returns cleanly to idle rest pose at end)
    // -----------------------------------------------------------------------
    else if (state.outcome === "missed") {
      const cu = clamp01((elapsed - tl.climaxStart) / BREAKOUT_DUR);
      subPhase = cu < 1 ? "breakout" : "settled";
      dialogue = sampleDialogue(climaxDialogueText(state), state.startedAt + tl.climaxStart, now);

      if (cu < 1) {
        // Ball snaps open & fades
        ball.visible = cu < 0.42;
        ball.x = groundX;
        ball.y = groundY;
        ball.openAmount = 1;
        ball.glowAlpha = Math.max(0, 1 - cu * 2.5);
        ball.opacity = clamp01(1 - (cu - 0.15) / 0.27);
        ball.shadowScale = ball.opacity;

        // Blinding white burst + rays (0 -> 34%)
        if (cu < 0.36) {
          const bu = cu / 0.36;
          shockwaves.push({
            x: groundX,
            y: groundY,
            r: lerp(14, wide ? 105 : 64, easeOutExpo(bu)),
            strokeWidth: Math.max(1.5, 5 * (1 - bu)),
            alpha: (1 - bu) * 0.95,
            color: "#ffffff",
          });
          rays.push({
            x: groundX,
            y: groundY,
            innerR: lerp(8, wide ? 36 : 22, bu),
            outerR: lerp(wide ? 32 : 20, wide ? 112 : 70, easeOutExpo(bu)),
            count: 10,
            angleOffset: 0.2 + bu * 0.4,
            alpha: (1 - bu) * 0.92,
            color: "#ffffff",
            strokeWidth: 3.4,
          });
          const amp = (1 - bu) * (wide ? 4.5 : 3);
          arenaShake = { dx: Math.sin(bu * TAU * 3) * amp, dy: 0 };
        }

        // Wild pops back out (10% -> 56%) then angry recoil shake (56% -> 100%)
        if (cu < 0.10) {
          wild.visible = false;
          wild.opacity = 0;
        } else if (cu < 0.56) {
          const pu = (cu - 0.10) / 0.46;
          wild.visible = true;
          wild.scale = lerp(0.14, 1.0, easeOutBack(pu, 1.35));
          wild.dy = lerp(groundY - wildCenterY, 0, easeOutCubic(pu));
          wild.opacity = clamp01(pu * 2.4);
          wild.flashColor = "#ffffff";
          wild.flashAlpha = Math.max(0, 1 - pu * 1.4);
        } else {
          const au = (cu - 0.56) / 0.44;
          wild.visible = true;
          wild.scale = 1;
          wild.dx = Math.sin(au * TAU * 3) * (wide ? 11 : 7) * (1 - au);
          wild.dy = -Math.abs(Math.sin(au * TAU * 1.5)) * (wide ? 6 : 4) * (1 - au);
          wild.flashColor = "#ff4757";
          wild.flashAlpha = (1 - au) * 0.25;
        }

        // Brief BROKE FREE flash pill (fades out cleanly before settle)
        if (cu > 0.15 && cu < 0.92) {
          const bf = (cu - 0.15) / 0.77;
          const left = state.snapshot?.ballsAfter ?? state.snapshot?.ballsLeftAfter;
          banner.visible = true;
          banner.text = "BROKE FREE!";
          banner.subtext = Number.isInteger(left) ? `${left} THROW${left === 1 ? "" : "S"} LEFT` : "";
          banner.tone = "crimson";
          banner.scale = bf < 0.22 ? easeOutBack(bf / 0.22, 1.2) : 1;
          banner.opacity = bf < 0.15 ? bf / 0.15 : bf > 0.72 ? 1 - (bf - 0.72) / 0.28 : 1;
          banner.dy = -bf * (wide ? 14 : 9);
        }
      } else {
        // Settled back cleanly at rest
        ball.visible = false;
        wild.visible = true;
        wild.scale = 1;
        wild.opacity = 1;
      }
    }

    // -----------------------------------------------------------------------
    // 5C. BREAKOUT -> FLED (fled offscreen right with dust clouds)
    // -----------------------------------------------------------------------
    else if (state.outcome === "fled") {
      const cu = clamp01((elapsed - tl.climaxStart) / FLED_DUR);
      subPhase = cu < 1 ? "fled" : "settled";
      dialogue = sampleDialogue(climaxDialogueText(state), state.startedAt + tl.climaxStart, now);

      // Breakout pop (0 -> 36%)
      if (cu < 0.36) {
        const bu = cu / 0.36;
        ball.visible = cu < 0.24;
        ball.x = groundX;
        ball.y = groundY;
        ball.openAmount = 1;
        ball.opacity = clamp01(1 - cu / 0.24);
        ball.shadowScale = ball.opacity;
        shockwaves.push({
          x: groundX,
          y: groundY,
          r: lerp(14, wide ? 96 : 60, easeOutExpo(bu)),
          strokeWidth: Math.max(1.5, 4.5 * (1 - bu)),
          alpha: (1 - bu) * 0.9,
          color: "#ffffff",
        });
        rays.push({
          x: groundX,
          y: groundY,
          innerR: lerp(8, wide ? 34 : 20, bu),
          outerR: lerp(wide ? 30 : 18, wide ? 100 : 62, easeOutExpo(bu)),
          count: 8,
          angleOffset: bu * 0.3,
          alpha: (1 - bu) * 0.85,
          color: "#ffffff",
          strokeWidth: 3,
        });
        wild.visible = bu > 0.18;
        const pu = clamp01((bu - 0.18) / 0.82);
        wild.scale = lerp(0.18, 1.0, easeOutBack(pu, 1.3));
        wild.dy = lerp(groundY - wildCenterY, 0, easeOutCubic(pu));
        wild.opacity = clamp01(pu * 2.5);
        wild.flashColor = "#ffffff";
        wild.flashAlpha = Math.max(0, 1 - pu * 1.4);
      } else if (cu < 0.94) {
        // Hop & dash right offscreen leaving billowing dust clouds!
        const fu = clamp01((cu - 0.36) / 0.58);
        ball.visible = false;
        wild.visible = fu < 0.95;
        wild.dx = easeInCubic(fu) * (W * 0.45);
        wild.dy = -Math.sin(clamp01(fu * 2.4) * Math.PI) * (wide ? 24 : 15);
        wild.opacity = clamp01(1 - Math.max(0, (fu - 0.35) / 0.6));
        pushBounceDust(dustPuffs, shockwaves, wildAnchor.x, wildAnchor.y + 2, fu, wide ? 1.25 : 0.8);
        speedLines = makeSpeedLines(W, H, Math.sin(fu * Math.PI) * 0.24, "#c41e3a");
      } else {
        ball.visible = false;
        wild.visible = false;
        wild.opacity = 0;
      }

      // Settled GOT AWAY banner
      const bnu = clamp01((cu - 0.55) / 0.32);
      banner.visible = bnu > 0;
      banner.text = "GOT AWAY!";
      banner.subtext = `${wildLabel(state.snapshot).toUpperCase()} FLED!`;
      banner.tone = "crimson";
      banner.scale = bnu > 0 ? easeOutBack(bnu, 1.25) : 0.6;
      banner.opacity = clamp01(bnu * 1.8);
      banner.dy = lerp(12, 0, easeOutCubic(bnu));
    }
  }

  return {
    phase: state.phase,
    subPhase,
    active,
    arenaShake,
    layout,
    wild,
    lead,
    ball,
    trail,
    aimArc,
    beam,
    vfx: {
      shockwaves,
      rays,
      dustPuffs,
      stars,
      wobbleTicks,
      speedLines,
      reticle,
    },
    banner,
    dialogue,
  };
}
