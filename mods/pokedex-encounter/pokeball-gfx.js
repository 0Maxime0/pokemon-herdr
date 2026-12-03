import { div, PathBuilder, Background } from "gpui-kit";
import { BALL_PALETTE } from "./battle-anim.js";

// IMPORTANT: Never `import { window } from "herdr"` in this file — it would
// shadow the ambient GPUI global `window.paint_path(path, background)`.

const TAU = Math.PI * 2;
const INK = "#17251f";
const LCD_INK = "#173026";
const CREAM = "#f5efe2";

const FALLBACK_PALETTE = {
  pokeball: {
    name: "Poke Ball",
    top: "#e02944",
    bottom: CREAM,
    band: INK,
    button: "#f8f5ec",
    accent: "#e02944",
    glow: "#ff5468",
    stripe: "#e02944",
    shade: "#a8182e",
    highlight: "#ff8597",
    buttonInner: "#d3ddd6",
  },
  greatball: {
    name: "Great Ball",
    top: "#2c7be5",
    bottom: CREAM,
    band: INK,
    button: "#f8f5ec",
    accent: "#e02944",
    glow: "#60a5fa",
    stripe: "#e02944",
    shade: "#1b55a8",
    highlight: "#84bcff",
    buttonInner: "#9bc7ff",
  },
  ultraball: {
    name: "Ultra Ball",
    top: "#2b3038",
    bottom: CREAM,
    band: INK,
    button: "#f8f5ec",
    accent: "#f4c44e",
    glow: "#f4c44e",
    stripe: "#f4c44e",
    shade: "#181c22",
    highlight: "#5b6473",
    buttonInner: "#f4c44e",
  },
};

function isFiniteNum(v) {
  return typeof v === "number" && Number.isFinite(v);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampAlpha(a) {
  return isFiniteNum(a) ? clamp(a, 0, 1) : 0;
}

function normalizeBallType(ballType) {
  if (ballType === "great" || ballType === "greatball") return "greatball";
  if (ballType === "ultra" || ballType === "ultraball") return "ultraball";
  return "pokeball";
}

function paletteFor(ballType) {
  const key = normalizeBallType(ballType);
  const base = FALLBACK_PALETTE[key];
  const ext = BALL_PALETTE && BALL_PALETTE[key];
  if (!ext) return base;
  return {
    ...base,
    ...ext,
    top: ext.top || base.top,
    bottom: ext.bottom || base.bottom,
    band: ext.band || base.band,
    button: ext.button || base.button,
    accent: ext.accent || base.accent,
    glow: ext.glow || base.glow,
    stripe: ext.stripe || base.stripe,
  };
}

// Normalizes #rgb / #rrggbb / #rrggbbaa and multiplies alpha cleanly into #rrggbbaa.
function withAlpha(color, alpha, fallback = LCD_INK) {
  const a = clampAlpha(alpha);
  let hex = typeof color === "string" && color.startsWith("#") ? color.slice(1) : fallback.slice(1);
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  let baseAlpha = 1;
  if (hex.length === 8) {
    const parsed = parseInt(hex.slice(6, 8), 16);
    if (Number.isFinite(parsed)) baseAlpha = parsed / 255;
    hex = hex.slice(0, 6);
  }
  if (hex.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(hex)) {
    hex = fallback.slice(1, 7);
    baseAlpha = 1;
  }
  const aa = Math.round(clamp(a * baseAlpha, 0, 1) * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${hex}${aa}`;
}

function validPoints(pts, minCount) {
  if (!Array.isArray(pts) || pts.length < minCount) return false;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!p || !isFiniteNum(p[0]) || !isFiniteNum(p[1])) return false;
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  return (maxX - minX) > 0.05 || (maxY - minY) > 0.05;
}

function canPaint() {
  return typeof window !== "undefined" && typeof window.paint_path === "function";
}

function paintFill(pts, bgOrColor, alpha = 1) {
  if (!canPaint()) return null;
  if (typeof bgOrColor === "string") {
    if (clampAlpha(alpha) <= 0.01) return null;
  } else if (!bgOrColor) {
    return null;
  }
  if (!validPoints(pts, 3)) return null;
  const pb = PathBuilder.fill();
  pb.move_to(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    pb.line_to(pts[i][0], pts[i][1]);
  }
  pb.close();
  const bg = typeof bgOrColor === "string" ? Background.solid(withAlpha(bgOrColor, alpha)) : bgOrColor;
  return window.paint_path(pb.build(), bg).absolute().inset_0().size_full();
}

function paintStroke(pts, width, color, alpha = 1, closed = false, dash = null) {
  if (!canPaint()) return null;
  const a = clampAlpha(alpha);
  if (a <= 0.01 || !isFiniteNum(width) || width <= 0.1) return null;
  if (!validPoints(pts, 2)) return null;
  const pb = PathBuilder.stroke(width);
  if (Array.isArray(dash) && dash.length >= 2) {
    pb.dash_array(dash);
  }
  pb.move_to(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    pb.line_to(pts[i][0], pts[i][1]);
  }
  if (closed) pb.close();
  return window.paint_path(pb.build(), Background.solid(withAlpha(color, a))).absolute().inset_0().size_full();
}

function layerGroup(layers) {
  const valid = [];
  for (let i = 0; i < layers.length; i++) {
    if (layers[i]) valid.push(layers[i]);
  }
  if (!valid.length) return null;
  if (valid.length === 1) return valid[0];
  let box = div().absolute().inset_0().size_full();
  for (let i = 0; i < valid.length; i++) {
    box = box.child(valid[i]);
  }
  return box;
}

function circlePoints(cx, cy, rx, ry, segments = 24, startAngle = 0, endAngle = TAU) {
  const pts = [];
  const full = Math.abs(endAngle - startAngle) >= TAU - 1e-4;
  const count = full ? segments : segments + 1;
  for (let i = 0; i < count; i++) {
    const t = full ? i / segments : i / segments;
    const a = startAngle + (endAngle - startAngle) * t;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

function star4Points(cx, cy, r, rotRad = 0, innerRatio = 0.34) {
  const pts = [];
  const inner = r * innerRatio;
  for (let i = 0; i < 8; i++) {
    const a = rotRad + (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : inner;
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  return pts;
}

function taperedLineQuad(x1, y1, x2, y2, halfW) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (!isFiniteNum(len) || len < 0.5) return null;
  const nx = (-dy / len) * halfW;
  const ny = (dx / len) * halfW;
  const mx = x1 + dx * 0.45;
  const my = y1 + dy * 0.45;
  return [
    [x1, y1],
    [mx + nx, my + ny],
    [x2, y2],
    [mx - nx, my - ny],
  ];
}

// ============================================================================
// 1. ATMOSPHERIC BACKDROP + TALL GRASS RIDGE + SILPH OS TACTICAL RETICLE
// ============================================================================

export function renderBackdropVector(stageW, stageH, wide, reticle) {
  if (!isFiniteNum(stageW) || !isFiniteNum(stageH) || stageW <= 4 || stageH <= 4) {
    return null;
  }

  const layers = [];
  const horizonY = stageH * (wide ? 0.505 : 0.49);

  // Distant atmospheric sage mountain/hill silhouette ridge
  const hillPts = [
    [0, horizonY + 8],
    [0, horizonY - stageH * 0.035],
    [stageW * 0.11, horizonY - stageH * 0.095],
    [stageW * 0.24, horizonY - stageH * 0.048],
    [stageW * 0.38, horizonY - stageH * 0.078],
    [stageW * 0.52, horizonY - stageH * 0.028],
    [stageW * 0.67, horizonY - stageH * 0.088],
    [stageW * 0.82, horizonY - stageH * 0.052],
    [stageW * 0.93, horizonY - stageH * 0.072],
    [stageW, horizonY - stageH * 0.032],
    [stageW, horizonY + 8],
  ];
  layers.push(paintFill(hillPts, "#b9d792", 0.48));

  // Layered swaying-feel tall grass tufts along the horizon
  const tuftClusters = wide
    ? [0.05, 0.13, 0.22, 0.34, 0.46, 0.84, 0.93]
    : [0.08, 0.22, 0.42, 0.86, 0.95];

  const bladeScale = wide ? 1 : 0.72;
  for (let i = 0; i < tuftClusters.length; i++) {
    const bx = stageW * tuftClusters[i];
    const by = horizonY + 2;
    const lean = (i % 2 === 0 ? 1 : -1) * 4.5 * bladeScale;
    const h1 = (18 + (i % 3) * 5) * bladeScale;
    const h2 = (14 + ((i + 1) % 3) * 4) * bladeScale;

    // Back softer sage grass cluster (3 blades)
    layers.push(paintFill([
      [bx - 12 * bladeScale, by + 2],
      [bx - 16 * bladeScale + lean, by - h2],
      [bx - 6 * bladeScale, by - 3 * bladeScale],
      [bx - 2 * bladeScale + lean * 1.2, by - h1],
      [bx + 4 * bladeScale, by - 2 * bladeScale],
      [bx + 12 * bladeScale + lean * 0.9, by - h2 * 0.92],
      [bx + 14 * bladeScale, by + 2],
    ], "#a1c476", 0.68));

    // Crisp foreground accent blade
    layers.push(paintFill([
      [bx - 5 * bladeScale, by + 3],
      [bx - 3 * bladeScale + lean * 1.4, by - h1 * 0.82],
      [bx + 2 * bladeScale, by + 3],
    ], "#87ad5c", 0.62));
  }

  // Subtle crisp horizon field divider
  layers.push(paintStroke(
    [[0, horizonY + 2], [stageW, horizonY + 2]],
    1.5,
    "#96b86e",
    0.55
  ));

  // Subtle Silph OS tactical reticle behind the wild platform
  if (reticle && isFiniteNum(reticle.x) && isFiniteNum(reticle.y) && isFiniteNum(reticle.r)) {
    const rAlpha = clampAlpha(reticle.alpha ?? 0.24);
    const pulse = clamp(isFiniteNum(reticle.lockPulse) ? reticle.lockPulse : 0, 0, 1);
    const baseR = reticle.r;
    if (rAlpha > 0.01 && baseR > 4) {
      const rx = reticle.x;
      const ry = reticle.y;
      const rot = isFiniteNum(reticle.rotRad) ? reticle.rotRad : 0;
      const tight = 1 - pulse * 0.14;
      const R = baseR * tight;
      const retColor = pulse > 0.35 ? "#c41e3a" : LCD_INK;
      // Normalize reticle.alpha (typically 0.14..0.90) to a refined Silph OS subtlety
      const baseVis = clamp(rAlpha * 0.36 + pulse * 0.28, 0, 0.72);

      // Soft rotating radar sweep wedge
      const sweepPts = [[rx, ry]];
      const sweepSpan = 0.58;
      for (let s = 0; s <= 10; s++) {
        const a = rot + (sweepSpan * s) / 10;
        sweepPts.push([rx + Math.cos(a) * (R * 0.96), ry + Math.sin(a) * (R * 0.96)]);
      }
      layers.push(paintFill(sweepPts, retColor, baseVis * 0.26));

      // 4 segmented outer ring arcs rotated by rotRad
      for (let q = 0; q < 4; q++) {
        const a0 = rot + q * (Math.PI / 2) + 0.16;
        const a1 = rot + (q + 1) * (Math.PI / 2) - 0.16;
        const arcPts = circlePoints(rx, ry, R, R, 12, a0, a1);
        layers.push(paintStroke(arcPts, 1.5 + pulse * 0.8, retColor, baseVis * 0.88));
      }

      // Inner fine lock ring
      const innerPts = circlePoints(rx, ry, R * 0.72, R * 0.72, 32);
      layers.push(paintStroke(innerPts, 1, retColor, baseVis * 0.5, true));

      // 4 tightening tactical corner L-brackets
      const bSpan = R * 0.92;
      const bArm = Math.max(8, R * 0.24);
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      for (let c = 0; c < 4; c++) {
        const sx = corners[c][0];
        const sy = corners[c][1];
        const cx = rx + sx * bSpan;
        const cy = ry + sy * bSpan;
        layers.push(paintStroke([
          [cx - sx * bArm, cy],
          [cx, cy],
          [cx, cy - sy * bArm],
        ], 2 + pulse * 0.8, retColor, clamp(baseVis * 1.15, 0, 0.82)));
      }

      // 4 cardinal crosshair ticks
      const tickIn = R * 1.05;
      const tickOut = R * 1.2;
      for (let d = 0; d < 4; d++) {
        const a = d * (Math.PI / 2);
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        layers.push(paintStroke([
          [rx + cos * tickIn, ry + sin * tickIn],
          [rx + cos * tickOut, ry + sin * tickOut],
        ], 1.5, retColor, baseVis * 0.85));
      }
    }
  }

  return layerGroup(layers);
}

// ============================================================================
// 2. HOVER AIM-PREVIEW PARABOLIC ARC & FLYING POKEBALL GLOW TRAIL
// ============================================================================

export function renderAimAndTrail(aimArc, trail, stageW, stageH) {
  if (!isFiniteNum(stageW) || !isFiniteNum(stageH) || stageW <= 4 || stageH <= 4) {
    return null;
  }

  const layers = [];

  // Hover Aim-Preview Parabolic Dotted Arc
  if (Array.isArray(aimArc) && aimArc.length > 0) {
    const validAim = [];
    for (let i = 0; i < aimArc.length; i++) {
      const pt = aimArc[i];
      if (!pt || !isFiniteNum(pt.x) || !isFiniteNum(pt.y)) continue;
      const a = clampAlpha(pt.alpha);
      const r = isFiniteNum(pt.r) ? pt.r : 3;
      if (a <= 0.01 || r <= 0.5) continue;
      validAim.push({ x: pt.x, y: pt.y, r, alpha: a, color: pt.color || "#e02944" });
    }

    if (validAim.length >= 2) {
      const guidePts = validAim.map((p) => [p.x, p.y]);
      const midColor = validAim[Math.floor(validAim.length / 2)].color;
      const guideAlpha = validAim[Math.floor(validAim.length / 2)].alpha * 0.42;
      layers.push(paintStroke(guidePts, 1.5, midColor, guideAlpha, false, [4, 7]));
    }

    for (let i = 0; i < validAim.length; i++) {
      const p = validAim[i];
      // Soft outer halo
      layers.push(paintFill(circlePoints(p.x, p.y, p.r * 1.8, p.r * 1.8, 12), p.color, p.alpha * 0.28));
      // Crisp dark rim for contrast on sage LCD
      layers.push(paintFill(circlePoints(p.x, p.y, p.r + 0.8, p.r + 0.8, 12), LCD_INK, p.alpha * 0.42));
      // Accent dot core
      layers.push(paintFill(circlePoints(p.x, p.y, p.r, p.r, 12), p.color, p.alpha * 0.92));
    }

    // Subtle target lock ring at the final aim point
    if (validAim.length > 0) {
      const last = validAim[validAim.length - 1];
      const ringR = Math.max(9, last.r * 3.2);
      layers.push(paintStroke(circlePoints(last.x, last.y, ringR, ringR, 20), 1.6, last.color, last.alpha * 0.72, true));
    }
  }

  // Flying Pokeball Trail (smooth tapered glowing dots + diamond sparkles)
  if (Array.isArray(trail) && trail.length > 0) {
    const validTrail = [];
    for (let i = 0; i < trail.length; i++) {
      const pt = trail[i];
      if (!pt || !isFiniteNum(pt.x) || !isFiniteNum(pt.y)) continue;
      const a = clampAlpha(pt.alpha);
      const r = isFiniteNum(pt.r) ? pt.r : 3;
      if (a <= 0.01 || r <= 0.5) continue;
      validTrail.push({ x: pt.x, y: pt.y, r, alpha: a, color: pt.color || "#ff5468" });
    }

    // Soft tapered wake segments connecting consecutive trail points
    for (let i = 1; i < validTrail.length; i++) {
      const prev = validTrail[i - 1];
      const curr = validTrail[i];
      const quad = taperedLineQuad(prev.x, prev.y, curr.x, curr.y, Math.max(1.2, (prev.r + curr.r) * 0.42));
      if (quad) {
        layers.push(paintFill(quad, curr.color, Math.min(prev.alpha, curr.alpha) * 0.34));
      }
    }

    // Glowing trail orbs + alternating 4-point diamond sparkles
    for (let i = 0; i < validTrail.length; i++) {
      const p = validTrail[i];
      // Soft outer bloom
      layers.push(paintFill(circlePoints(p.x, p.y, p.r * 1.95, p.r * 1.95, 14), p.color, p.alpha * 0.26));
      // Main glowing orb
      layers.push(paintFill(circlePoints(p.x, p.y, p.r, p.r, 14), p.color, p.alpha * 0.86));
      // White-hot center core on brighter leading particles
      if (p.r >= 1.8) {
        layers.push(paintFill(circlePoints(p.x, p.y, p.r * 0.48, p.r * 0.48, 10), "#ffffff", p.alpha * 0.78));
      }
      // Crisp 4-point diamond sparkle on alternate wake dots
      if (i % 2 === 1 && p.r >= 2.0) {
        const sparkR = p.r * 1.55;
        const rot = (i * 0.65) % (Math.PI / 2);
        layers.push(paintFill(star4Points(p.x, p.y, sparkR * 1.12, rot, 0.28), LCD_INK, p.alpha * 0.36));
        layers.push(paintFill(star4Points(p.x, p.y, sparkR, rot, 0.28), "#fff8e1", p.alpha * 0.92));
      }
    }
  }

  return layerGroup(layers);
}

// ============================================================================
// 3. CONICAL CAPTURE BEAM (OPEN BALL MOUTH -> WILD POKEMON)
// ============================================================================

export function renderCaptureBeam(beam, stageW, stageH) {
  if (!beam || !beam.visible) return null;
  if (!isFiniteNum(stageW) || !isFiniteNum(stageH) || stageW <= 4 || stageH <= 4) return null;

  const alpha = clampAlpha(beam.alpha);
  if (alpha <= 0.01) return null;

  const ox = beam.originX;
  const oy = beam.originY;
  const tx = beam.targetX;
  const ty = beam.targetY;
  if (!isFiniteNum(ox) || !isFiniteNum(oy) || !isFiniteNum(tx) || !isFiniteNum(ty)) return null;

  const dx = tx - ox;
  const dy = ty - oy;
  const len = Math.hypot(dx, dy);
  if (!isFiniteNum(len) || len < 2) return null;

  const spread = isFiniteNum(beam.spread) && beam.spread > 4 ? beam.spread : 58;
  const beamColor = beam.color || "#ff3b5c";

  const nx = -dy / len;
  const ny = dx / len;
  const mouthW = clamp(spread * 0.1, 4, 12);
  const baseW = Math.max(12, spread * 0.56);

  // Linear gradient angle pointing along beam direction (degrees)
  const gradAngle = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;

  const layers = [];

  // 1. Wide translucent outer crimson glow cone
  const outerCone = [
    [ox + nx * (mouthW * 1.4), oy + ny * (mouthW * 1.4)],
    [tx + nx * (baseW * 1.28), ty + ny * (baseW * 1.28)],
    [tx - nx * (baseW * 1.28), ty - ny * (baseW * 1.28)],
    [ox - nx * (mouthW * 1.4), oy - ny * (mouthW * 1.4)],
  ];
  layers.push(paintFill(
    outerCone,
    Background.linear_gradient(
      gradAngle,
      withAlpha(beamColor, alpha * 0.56),
      withAlpha(beamColor, alpha * 0.12)
    )
  ));

  // 2. Absorption light pool ellipse around the wild Pokemon
  layers.push(paintFill(
    circlePoints(tx, ty, baseW * 1.05, Math.max(8, baseW * 0.34), 28),
    beamColor,
    alpha * 0.34
  ));
  layers.push(paintFill(
    circlePoints(tx, ty, baseW * 0.62, Math.max(5, baseW * 0.2), 24),
    "#fff2f5",
    alpha * 0.45
  ));

  // 3. Main conical capture beam (white-crimson mouth -> translucent crimson base)
  const mainCone = [
    [ox + nx * mouthW, oy + ny * mouthW],
    [tx + nx * baseW, ty + ny * baseW],
    [tx - nx * baseW, ty - ny * baseW],
    [ox - nx * mouthW, oy - ny * mouthW],
  ];
  layers.push(paintFill(
    mainCone,
    Background.linear_gradient(
      gradAngle,
      withAlpha("#fff4f6", alpha * 0.86),
      withAlpha(beamColor, alpha * 0.36)
    )
  ));

  // 4. White-hot inner energy core cone
  const coreCone = [
    [ox + nx * (mouthW * 0.52), oy + ny * (mouthW * 0.52)],
    [tx + nx * (baseW * 0.4), ty + ny * (baseW * 0.4)],
    [tx - nx * (baseW * 0.4), ty - ny * (baseW * 0.4)],
    [ox - nx * (mouthW * 0.52), oy - ny * (mouthW * 0.52)],
  ];
  layers.push(paintFill(
    coreCone,
    Background.linear_gradient(
      gradAngle,
      withAlpha("#ffffff", alpha * 0.92),
      withAlpha("#ffd4dc", alpha * 0.25)
    )
  ));

  // 5. Crisp internal energy stream lines being pulled toward the ball
  const streamOffsets = [-0.52, 0, 0.52];
  for (let i = 0; i < streamOffsets.length; i++) {
    const k = streamOffsets[i];
    const p0 = [ox + nx * (mouthW * 0.5 * k), oy + ny * (mouthW * 0.5 * k)];
    const p1 = [tx + nx * (baseW * 0.68 * k), ty + ny * (baseW * 0.68 * k)];
    layers.push(paintStroke([p0, p1], i === 1 ? 2.2 : 1.4, "#ffffff", alpha * (i === 1 ? 0.85 : 0.6)));
  }

  // 6. Blazing white-crimson energy orb at the open ball mouth
  const orbR = Math.max(6, mouthW * 1.65);
  layers.push(paintFill(circlePoints(ox, oy, orbR * 1.45, orbR * 1.45, 18), beamColor, alpha * 0.52));
  layers.push(paintFill(circlePoints(ox, oy, orbR, orbR, 18), "#ffffff", alpha * 0.92));

  return layerGroup(layers);
}

// ============================================================================
// 4. TRUE ROTATABLE & HINGED VECTOR POKEBALL (POKE / GREAT / ULTRA)
// ============================================================================

function makeTransform(cx, cy, cosA, sinA, hingeX, hingeY, tiltRad, shiftY) {
  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);
  return function toWorld(lx, ly) {
    let x = lx;
    let y = ly;
    if (tiltRad !== 0 || shiftY !== 0) {
      const dx = x - hingeX;
      const dy = y - hingeY;
      x = hingeX + dx * cosT - dy * sinT;
      y = hingeY + dx * sinT + dy * cosT + shiftY;
    }
    return [cx + x * cosA - y * sinA, cy + x * sinA + y * cosA];
  };
}

function mapPts(pts, fn) {
  const out = new Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    out[i] = fn(pts[i][0], pts[i][1]);
  }
  return out;
}

function semicircleLocal(r, isTop, segments = 24) {
  const pts = [];
  const start = isTop ? Math.PI : 0;
  const end = isTop ? TAU : Math.PI;
  for (let i = 0; i <= segments; i++) {
    const a = start + ((end - start) * i) / segments;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

function crescentLocal(outerR, innerR, startA, endA, shiftX, shiftY, segments = 14) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const a = startA + ((endA - startA) * i) / segments;
    pts.push([Math.cos(a) * outerR, Math.sin(a) * outerR]);
  }
  for (let i = segments; i >= 0; i--) {
    const a = startA + ((endA - startA) * i) / segments;
    pts.push([shiftX + Math.cos(a) * innerR, shiftY + Math.sin(a) * innerR]);
  }
  return pts;
}

// Clipped vertical bar under the top dome arc (for Ultra Ball H-band legs)
function domeVerticalBandLocal(r, xLeft, xRight, yBottom, steps = 8) {
  const r2 = r * r;
  const clampX = (x) => clamp(x, -r * 0.98, r * 0.98);
  const xl = clampX(xLeft);
  const xr = clampX(xRight);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const x = xl + ((xr - xl) * i) / steps;
    const y = -Math.sqrt(Math.max(0, r2 - x * x));
    pts.push([x, Math.min(y, yBottom)]);
  }
  pts.push([xr, yBottom]);
  pts.push([xl, yBottom]);
  return pts;
}

export function renderPokeballVector(ball, stageW, stageH) {
  if (!ball || !ball.visible) return null;
  if (!isFiniteNum(stageW) || !isFiniteNum(stageH) || stageW <= 4 || stageH <= 4) return null;

  const opacity = clampAlpha(ball.opacity ?? 1);
  const r = ball.radius;
  const cx = ball.x;
  const cy = ball.y;
  if (opacity <= 0.01 || !isFiniteNum(r) || r <= 0.5 || !isFiniteNum(cx) || !isFiniteNum(cy)) {
    return null;
  }

  const ballKey = normalizeBallType(ball.ballType);
  const pal = paletteFor(ballKey);
  const angleRad = isFiniteNum(ball.angleRad) ? ball.angleRad : 0;
  const open = clamp(isFiniteNum(ball.openAmount) ? ball.openAmount : 0, 0, 1);
  const glow = clamp(isFiniteNum(ball.glowAlpha) ? ball.glowAlpha : 0, 0, 1);
  const locked = Boolean(ball.locked);

  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);

  const inkW = clamp(r * 0.095, 1.4, 3.0);
  const bandHalf = Math.max(1.4, r * 0.115);
  const hingeX = -r * 0.78;

  const baseToWorld = makeTransform(cx, cy, cosA, sinA, 0, 0, 0, 0);
  const topToWorld = open > 0.015
    ? makeTransform(cx, cy, cosA, sinA, hingeX, 0, -open * 0.52, -open * r * 0.24)
    : baseToWorld;
  const botToWorld = open > 0.015
    ? makeTransform(cx, cy, cosA, sinA, hingeX, 0, open * 0.16, open * r * 0.14)
    : baseToWorld;

  const layers = [];

  // 1. Soft grounded oval shadow underneath the Pokeball
  const shadowScale = isFiniteNum(ball.shadowScale) ? clamp(ball.shadowScale, 0, 2) : 0;
  if (isFiniteNum(ball.shadowY) && shadowScale > 0.02) {
    const sy = ball.shadowY;
    const srx = r * 1.24 * shadowScale;
    const sry = Math.max(2, r * 0.34 * shadowScale);
    layers.push(paintFill(circlePoints(cx, sy, srx, sry, 22), LCD_INK, 0.16 * opacity));
    layers.push(paintFill(circlePoints(cx, sy, srx * 0.68, sry * 0.66, 20), LCD_INK, 0.28 * opacity));
  }

  // 2. Open-state interior cavity & blazing seam glow (drawn between lower & upper shells)
  // Draw lower shell first so the bright energy radiates cleanly out of the open seam!
  const botInk = mapPts(semicircleLocal(r + inkW, false, 24), botToWorld);
  const botDome = mapPts(semicircleLocal(r, false, 24), botToWorld);
  const botShade = mapPts(
    crescentLocal(r * 0.99, r * 0.84, 0.1 * Math.PI, 0.88 * Math.PI, -r * 0.1, -r * 0.12, 14),
    botToWorld
  );
  const botLip = mapPts(
    [
      [-r - inkW * 0.5, -0.5],
      [r + inkW * 0.5, -0.5],
      [r + inkW * 0.5, bandHalf],
      [-r - inkW * 0.5, bandHalf],
    ],
    botToWorld
  );

  // When closed, paint full crisp outer ink circle behind both domes so silhouette has zero seams
  if (open <= 0.015) {
    layers.push(paintFill(mapPts(circlePoints(0, 0, r + inkW, r + inkW, 32), baseToWorld), pal.band, opacity));
  } else {
    layers.push(paintFill(botInk, pal.band, opacity));
  }

  layers.push(paintFill(botDome, pal.bottom, opacity));
  layers.push(paintFill(botShade, "#d5cebf", 0.58 * opacity));
  layers.push(paintFill(botLip, pal.band, opacity));

  // Luminous interior seam when hinged open
  if (open > 0.025) {
    // Dark inner bowl rim on lower shell
    layers.push(paintFill(
      mapPts(circlePoints(0, 0, r * 0.94, Math.max(1.5, r * 0.24 * open), 20), botToWorld),
      pal.band,
      0.86 * opacity
    ));
    // Radiant energy bloom bursting out from the hinged seam
    const seamGlowRx = r * (0.96 + 0.36 * open);
    const seamGlowRy = Math.max(2, r * (0.38 + 0.34 * open));
    layers.push(paintFill(
      mapPts(circlePoints(r * 0.14, -r * 0.06, seamGlowRx, seamGlowRy, 22), baseToWorld),
      pal.glow,
      open * 0.62 * opacity
    ));
    layers.push(paintFill(
      mapPts(circlePoints(r * 0.12, -r * 0.04, r * 0.78, Math.max(2, r * 0.34 * open), 20), baseToWorld),
      "#fff7f9",
      open * 0.94 * opacity
    ));
  }

  // 3. Top Dome Shell (rotates & hinges open cleanly)
  if (open > 0.015) {
    layers.push(paintFill(mapPts(semicircleLocal(r + inkW, true, 24), topToWorld), pal.band, opacity));
  }
  layers.push(paintFill(mapPts(semicircleLocal(r, true, 24), topToWorld), pal.top, opacity));

  // Subtle spherical upper-right shading crescent on top dome
  layers.push(paintFill(
    mapPts(
      crescentLocal(r * 0.99, r * 0.84, 1.56 * Math.PI, 1.98 * Math.PI, -r * 0.14, r * 0.08, 12),
      topToWorld
    ),
    pal.shade,
    0.36 * opacity
  ));

  // 4. Authentic Ball-Type Markings on Upper Dome
  if (ballKey === "greatball") {
    // Twin angled crimson fins hugging the blue upper dome shoulders
    const leftFin = [
      [Math.cos(1.09 * Math.PI) * r * 0.97, Math.sin(1.09 * Math.PI) * r * 0.97],
      [Math.cos(1.2 * Math.PI) * r * 0.97, Math.sin(1.2 * Math.PI) * r * 0.97],
      [Math.cos(1.31 * Math.PI) * r * 0.97, Math.sin(1.31 * Math.PI) * r * 0.97],
      [-r * 0.24, -r * 0.34],
      [-r * 0.38, -r * 0.18],
    ];
    const rightFin = [
      [Math.cos(1.91 * Math.PI) * r * 0.97, Math.sin(1.91 * Math.PI) * r * 0.97],
      [Math.cos(1.8 * Math.PI) * r * 0.97, Math.sin(1.8 * Math.PI) * r * 0.97],
      [Math.cos(1.69 * Math.PI) * r * 0.97, Math.sin(1.69 * Math.PI) * r * 0.97],
      [r * 0.24, -r * 0.34],
      [r * 0.38, -r * 0.18],
    ];
    layers.push(paintFill(mapPts(leftFin, topToWorld), pal.stripe, opacity));
    layers.push(paintFill(mapPts(rightFin, topToWorld), pal.stripe, opacity));
    // Crisp dark edge accent along inner edge of the fins
    layers.push(paintStroke(mapPts([leftFin[2], leftFin[3], leftFin[4]], topToWorld), Math.max(1, r * 0.045), pal.band, 0.55 * opacity));
    layers.push(paintStroke(mapPts([rightFin[2], rightFin[3], rightFin[4]], topToWorld), Math.max(1, r * 0.045), pal.band, 0.55 * opacity));
  } else if (ballKey === "ultraball") {
    // Authentic golden H-band stripes hugging the charcoal dome curve
    const leftLeg = domeVerticalBandLocal(r * 0.97, -r * 0.58, -r * 0.31, -bandHalf * 0.8, 8);
    const rightLeg = domeVerticalBandLocal(r * 0.97, r * 0.31, r * 0.58, -bandHalf * 0.8, 8);
    const crossBar = [
      [-r * 0.34, -r * 0.44],
      [r * 0.34, -r * 0.44],
      [r * 0.34, -r * 0.21],
      [-r * 0.34, -r * 0.21],
    ];
    layers.push(paintFill(mapPts(leftLeg, topToWorld), pal.stripe, opacity));
    layers.push(paintFill(mapPts(rightLeg, topToWorld), pal.stripe, opacity));
    layers.push(paintFill(mapPts(crossBar, topToWorld), pal.stripe, opacity));
    // Subtle sunlit gold sheen on left leg
    const goldGlint = domeVerticalBandLocal(r * 0.93, -r * 0.52, -r * 0.41, -r * 0.45, 5);
    layers.push(paintFill(mapPts(goldGlint, topToWorld), "#fef08a", 0.48 * opacity));
  }

  // 5. Crescent Specular Highlight on upper-left dome
  const specAlpha = (ballKey === "ultraball" ? 0.26 : 0.46) * opacity;
  const specCrescent = crescentLocal(r * 0.84, r * 0.66, 1.12 * Math.PI, 1.44 * Math.PI, r * 0.14, r * 0.12, 12);
  layers.push(paintFill(mapPts(specCrescent, topToWorld), "#ffffff", specAlpha));
  layers.push(paintFill(
    mapPts(circlePoints(-r * 0.45, -r * 0.47, r * 0.11, r * 0.08, 12), topToWorld),
    "#ffffff",
    (ballKey === "ultraball" ? 0.48 : 0.78) * opacity
  ));

  // Upper equator ink band
  const topLip = mapPts(
    [
      [-r - inkW * 0.5, -bandHalf],
      [r + inkW * 0.5, -bandHalf],
      [r + inkW * 0.5, 0.5],
      [-r - inkW * 0.5, 0.5],
    ],
    topToWorld
  );
  layers.push(paintFill(topLip, pal.band, opacity));

  // Subtle dark capture-lock glaze when ball is locked (GOTCHA!)
  if (locked && open <= 0.05) {
    layers.push(paintFill(mapPts(circlePoints(0, 0, r, r, 28), baseToWorld), LCD_INK, 0.2 * opacity));
  }

  // 6. Center Clasp & Interactive Status Button
  const claspToWorld = open > 0.015 ? topToWorld : baseToWorld;
  const claspY = open > 0.015 ? -bandHalf * 0.35 : 0;

  // Outer ink clasp ring
  layers.push(paintFill(mapPts(circlePoints(0, claspY, r * 0.34, r * 0.34, 22), claspToWorld), pal.band, opacity));

  // Button collar (shifts to warm gold rim when locked)
  layers.push(paintFill(
    mapPts(circlePoints(0, claspY, r * 0.225, r * 0.225, 20), claspToWorld),
    locked ? "#fde68a" : pal.button,
    opacity
  ));

  if (locked) {
    // Locked capture state: emerald-gold center button + subtle lock aura ring
    layers.push(paintStroke(
      mapPts(circlePoints(0, claspY, r * 0.45, r * 0.45, 24), claspToWorld),
      Math.max(1.4, r * 0.07),
      "#34d399",
      0.62 * opacity,
      true
    ));
    layers.push(paintFill(
      mapPts(circlePoints(0, claspY, r * 0.15, r * 0.15, 16), claspToWorld),
      "#2ea043",
      opacity
    ));
    layers.push(paintFill(
      mapPts(circlePoints(0, claspY, r * 0.075, r * 0.075, 12), claspToWorld),
      "#fef08a",
      opacity
    ));
  } else if (glow > 0.02) {
    // Suspense wobble crimson/gold pulse glow
    const haloR = r * (0.4 + 0.22 * glow);
    layers.push(paintFill(
      mapPts(circlePoints(0, claspY, haloR, haloR, 20), claspToWorld),
      "#ff3b5c",
      glow * 0.5 * opacity
    ));
    layers.push(paintFill(
      mapPts(circlePoints(0, claspY, r * 0.175, r * 0.175, 16), claspToWorld),
      "#ff3b5c",
      clamp(0.45 + glow * 0.55, 0, 1) * opacity
    ));
    layers.push(paintFill(
      mapPts(circlePoints(0, claspY, r * 0.085, r * 0.085, 12), claspToWorld),
      "#fff1f3",
      glow * 0.92 * opacity
    ));
  } else {
    // Clean default inner button detail
    layers.push(paintFill(
      mapPts(circlePoints(0, claspY, r * 0.12, r * 0.12, 16), claspToWorld),
      pal.buttonInner,
      opacity
    ));
  }

  return layerGroup(layers);
}

// ============================================================================
// 5. BATTLE VFX (SHOCKWAVES, STARBURST RAYS, DUST PUFFS, STARS, TICKS, LINES)
// ============================================================================

export function renderBattleVfx(vfx, stageW, stageH) {
  if (!vfx || typeof vfx !== "object") return null;
  if (!isFiniteNum(stageW) || !isFiniteNum(stageH) || stageW <= 4 || stageH <= 4) return null;

  const layers = [];

  // 1. Dynamic Action Speed Lines (drawn behind impacts & bursts)
  if (Array.isArray(vfx.speedLines)) {
    for (let i = 0; i < vfx.speedLines.length; i++) {
      const s = vfx.speedLines[i];
      if (!s || !isFiniteNum(s.x1) || !isFiniteNum(s.y1) || !isFiniteNum(s.x2) || !isFiniteNum(s.y2)) continue;
      const a = clampAlpha(s.alpha);
      const w = isFiniteNum(s.width) ? s.width : 2;
      if (a <= 0.01 || w <= 0.1) continue;
      const quad = taperedLineQuad(s.x1, s.y1, s.x2, s.y2, Math.max(0.8, w * 0.6));
      if (quad) {
        layers.push(paintFill(quad, s.color || LCD_INK, a));
      }
    }
  }

  // 2. Soft Multi-Lobe Dust Puff Clouds (landing, bounce, dash)
  if (Array.isArray(vfx.dustPuffs)) {
    for (let i = 0; i < vfx.dustPuffs.length; i++) {
      const p = vfx.dustPuffs[i];
      if (!p || !isFiniteNum(p.x) || !isFiniteNum(p.y) || !isFiniteNum(p.r)) continue;
      const a = clampAlpha(p.alpha);
      if (a <= 0.01 || p.r <= 0.5) continue;
      const col = p.color || "#eef7df";
      // Subtle sage underside shadow so puff pops on light sage turf
      layers.push(paintFill(circlePoints(p.x, p.y + p.r * 0.16, p.r * 1.04, p.r * 0.72, 16), "#85ab5b", a * 0.44));
      // Main puff + flanking cloud lobes
      layers.push(paintFill(circlePoints(p.x - p.r * 0.52, p.y + p.r * 0.08, p.r * 0.62, p.r * 0.54, 14), col, a * 0.82));
      layers.push(paintFill(circlePoints(p.x + p.r * 0.52, p.y + p.r * 0.06, p.r * 0.58, p.r * 0.5, 14), col, a * 0.82));
      layers.push(paintFill(circlePoints(p.x, p.y - p.r * 0.04, p.r * 0.88, p.r * 0.72, 16), col, a * 0.94));
    }
  }

  // 3. Shockwave Rings (impact, bounce, lock click, breakout)
  if (Array.isArray(vfx.shockwaves)) {
    for (let i = 0; i < vfx.shockwaves.length; i++) {
      const sw = vfx.shockwaves[i];
      if (!sw || !isFiniteNum(sw.x) || !isFiniteNum(sw.y) || !isFiniteNum(sw.r)) continue;
      const a = clampAlpha(sw.alpha);
      const swW = isFiniteNum(sw.strokeWidth) ? sw.strokeWidth : 2.5;
      if (a <= 0.01 || sw.r <= 0.5 || swW <= 0.1) continue;
      const col = sw.color || "#ffffff";
      const segs = sw.r > 48 ? 36 : 28;
      // Subtle dark ink halo behind bright white rings so they pop on sage LCD
      if (col.toLowerCase() === "#ffffff" || col.toLowerCase() === "#fff") {
        layers.push(paintStroke(circlePoints(sw.x, sw.y, sw.r, sw.r, segs), swW + 1.8, LCD_INK, a * 0.34, true));
      }
      layers.push(paintStroke(circlePoints(sw.x, sw.y, sw.r, sw.r, segs), swW, col, a, true));
      // Crisp inner echo ring on expanding impacts
      if (sw.r > 18) {
        layers.push(paintStroke(circlePoints(sw.x, sw.y, sw.r * 0.8, sw.r * 0.8, segs), Math.max(1, swW * 0.5), col, a * 0.46, true));
      }
    }
  }

  // 4. Impact / Breakout Starburst Rays
  if (Array.isArray(vfx.rays)) {
    for (let i = 0; i < vfx.rays.length; i++) {
      const burst = vfx.rays[i];
      if (!burst || !isFiniteNum(burst.x) || !isFiniteNum(burst.y)) continue;
      const a = clampAlpha(burst.alpha);
      const count = isFiniteNum(burst.count) ? Math.floor(burst.count) : 0;
      const innerR = isFiniteNum(burst.innerR) ? Math.max(0, burst.innerR) : 8;
      const outerR = isFiniteNum(burst.outerR) ? burst.outerR : 0;
      const swW = isFiniteNum(burst.strokeWidth) ? burst.strokeWidth : 2.5;
      if (a <= 0.01 || count < 1 || outerR <= innerR + 0.5 || swW <= 0.1) continue;

      const col = burst.color || "#fff7cc";
      const offset = isFiniteNum(burst.angleOffset) ? burst.angleOffset : 0;
      const halfW = Math.max(1.2, swW * 0.65);

      for (let k = 0; k < count; k++) {
        const ang = offset + (TAU * k) / count;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const x0 = burst.x + cos * innerR;
        const y0 = burst.y + sin * innerR;
        const x1 = burst.x + cos * outerR;
        const y1 = burst.y + sin * outerR;
        const midR = innerR + (outerR - innerR) * 0.28;
        const mx = burst.x + cos * midR;
        const my = burst.y + sin * midR;
        const px = -sin * halfW;
        const py = cos * halfW;

        const spike = [
          [x0, y0],
          [mx + px, my + py],
          [x1, y1],
          [mx - px, my - py],
        ];
        // Subtle ink outline for bright comic-burst pop on light sage
        layers.push(paintStroke(spike, 1.1, LCD_INK, a * 0.42, true));
        layers.push(paintFill(spike, col, a));
      }
    }
  }

  // 5. Tension Wobble Ticks (`\ | /` around wobbling Pokeball)
  if (Array.isArray(vfx.wobbleTicks)) {
    for (let i = 0; i < vfx.wobbleTicks.length; i++) {
      const t = vfx.wobbleTicks[i];
      if (!t || !isFiniteNum(t.x) || !isFiniteNum(t.y) || !isFiniteNum(t.len)) continue;
      const a = clampAlpha(t.alpha);
      if (a <= 0.01 || t.len <= 1) continue;
      const ang = isFiniteNum(t.angleRad) ? t.angleRad : -Math.PI / 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const x1 = t.x;
      const y1 = t.y;
      const x2 = t.x + cos * t.len;
      const y2 = t.y + sin * t.len;
      const col = t.color || LCD_INK;

      // Tapered ink accent tick with crisp comic outline
      const outerQuad = taperedLineQuad(x1, y1, x2, y2, 2.2);
      if (outerQuad) {
        layers.push(paintFill(outerQuad, LCD_INK, a * 0.9));
      }
      if (col.toLowerCase() !== LCD_INK) {
        const innerQuad = taperedLineQuad(x1, y1, x2, y2, 1.2);
        if (innerQuad) layers.push(paintFill(innerQuad, col, a));
      }
    }
  }

  // 6. Crisp 4-Point Golden GOTCHA Stars & Shiny Sparkles
  if (Array.isArray(vfx.stars)) {
    for (let i = 0; i < vfx.stars.length; i++) {
      const st = vfx.stars[i];
      if (!st || !isFiniteNum(st.x) || !isFiniteNum(st.y) || !isFiniteNum(st.r)) continue;
      const a = clampAlpha(st.alpha);
      if (a <= 0.01 || st.r <= 0.5) continue;
      const rot = isFiniteNum(st.rotRad) ? st.rotRad : 0;
      const col = st.color || "#f4c44e";

      // Soft warm glow halo behind the star
      layers.push(paintFill(circlePoints(st.x, st.y, st.r * 1.45, st.r * 1.45, 14), col, a * 0.28));
      // Crisp dark ink silhouette so golden stars pop sharply on sage LCD
      layers.push(paintFill(star4Points(st.x, st.y, st.r * 1.15, rot, 0.36), INK, a * 0.72));
      // Vibrant golden 4-point star body
      layers.push(paintFill(star4Points(st.x, st.y, st.r, rot, 0.34), col, a));
      // Bright white-gold core sparkle
      if (st.r >= 3) {
        layers.push(paintFill(star4Points(st.x, st.y, st.r * 0.46, rot, 0.32), "#fffbeb", a * 0.94));
      }
    }
  }

  return layerGroup(layers);
}
