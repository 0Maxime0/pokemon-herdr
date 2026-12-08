import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, focused, props, run, spaces, shared, setShared, openOverlay, exec, theme, nextCommand, notify, window, layout, settings, checking, appHome } from "herdr";
import { game, trainerLevel, options, BADGES, CAUGHT, ALERTS, ENCOUNTER_MS, WILD_MAX, STREAK_NEED } from "./game.js";
import { call, streakNow, weekNow, rulesMismatch } from "./server.js";

function findNode(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const c of node.children ?? []) {
    const hit = findNode(c, id);
    if (hit) return hit;
  }
  return null;
}

function activeScreen() {
  const root = layout();
  return findNode(root?.root ?? root, "screen")?.active ?? "work-body";
}

function showWorkspaceScreen() {
  if (activeScreen() !== "work-body") run("layout.select", { stack: "screen", child: "work-body" });
}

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
// The daily recap (pokedex-trainer with {recap: day}): the last day with a finished turn, opened once on
// the first look of a new day, and any time with the `recap` command.
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const lastWorkDay = (today) => Object.keys(game().stats?.days ?? {}).filter((k) => k < today && game().stats.days[k].turns > 0).sort().pop() ?? null;
const openRecap = (day) => openOverlay({ mod: "pokedex-trainer", kind: "dialog", width: 520, height: 440, props: { recap: day } });
function dailyRecap() {
  const today = dayKey(new Date());
  if (window()?.visible === false || localStorage.getItem("recapChecked") === today) return;
  if (!game().stats?.days || !Object.keys(game().stats.days).length) return;
  localStorage.setItem("recapChecked", today);
  const day = lastWorkDay(today);
  if (!day || localStorage.getItem("recapShown") === day) return;
  localStorage.setItem("recapShown", day);
  openRecap(day);
}
// Debug: `spawn-wild` (any non-legendary) or `spawn-wild-N` puts a wild Pokemon in the tall grass and opens
// the encounter. The server refuses it unless it was started with POKEDEX_DEBUG=1.
const LEGENDS = [144, 145, 146, 150, 151];
function spawnWild(c) {
  let id = Number(c.slice("spawn-wild-".length));
  if (c === "spawn-wild") do id = 1 + Math.floor(Math.random() * 151); while (LEGENDS.includes(id));
  call("spawnWild", id)
    .then(() => { setShared("pokedex.encounter.req", { seq: Date.now() }); run("layout.select", { stack: "screen", child: "encounter-screen" }); })
    .catch((error) => notify({ title: "No wild Pokemon spawned", body: error.message, level: "error" }));
}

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
  keyHi: "#333a43",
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

// Agent provider quotas (quota.py), kept in shared state so the bar chip and its panel agree.
const QUOTA_KEY = "pokedex.quota";
const QUOTA_ICON = { claude: "icons/claude.svg", codex: "icons/codex.svg", agy: "icons/antigravity.svg" };
const quotaIcon = (id) => QUOTA_ICON[id.split("-")[0]];
const quotaState = () => shared(QUOTA_KEY) ?? { providers: [] };
const quotaColor = (used) => used >= 90 ? C.ledRed : used >= 70 ? C.ledAmber : C.ledGreen;
const titleCase = (s) => s ? s[0] + s.slice(1).toLowerCase() : "";
// Fetches all providers, or only `ids`, and merges them into shared state in their usual order.
// `busy` lists the providers being fetched, so each refresh button spins on its own.
async function fetchQuota(ids = []) {
  const want = ids.length ? ids : ["*", ...(quotaState().providers ?? []).map(q => q.id)];
  const busy = quotaState().busy;
  const running = Array.isArray(busy) ? busy : [];
  if (want.every(id => running.includes(id))) return;
  setShared(QUOTA_KEY, { ...quotaState(), busy: [...new Set([...running, ...want])] });
  let fresh = [];
  try {
    const r = await exec("python3", [`${appHome()}/mods/pokedex-console/quota.py`, ...ids], { timeout: 45000 });
    fresh = JSON.parse(r.stdout);
  } catch (e) {
    console.log("pokedex quota:", String(e));
  }
  const state = quotaState();
  const providers = ids.length || !fresh.length ? [...(state.providers ?? [])] : [];
  for (const p of fresh) {
    if (ids.length && !ids.includes(p.id)) continue;
    const at = providers.findIndex(q => q.id === p.id);
    const old = (state.providers ?? []).find(q => q.id === p.id);
    const next = p.error && old?.windows?.length ? { ...old, error: p.error } : { ...p, at: Date.now() };
    if (at >= 0) providers[at] = next; else providers.push(next);
  }
  const still = (Array.isArray(state.busy) ? state.busy : []).filter(id => !want.includes(id));
  setShared(QUOTA_KEY, { providers, busy: still });
}
// Spends one banked quota reset (Codex only), then refetches that provider.
async function consumeReset(id) {
  try {
    const r = await exec("python3", [`${appHome()}/mods/pokedex-console/quota.py`, "--consume", id], { timeout: 30000 });
    const res = JSON.parse(r.stdout);
    notify(res.ok ? { title: "Quota reset used", body: "Codex limits were reset.", level: "success" }
      : { title: "Quota reset failed", body: res.error, level: "error" });
  } catch (e) {
    notify({ title: "Quota reset failed", body: String(e), level: "error" });
  }
  await fetchQuota([id]);
}
function openQuotaPanel() {
  const list = quotaState().providers ?? [];
  const rows = list.reduce((n, q) => n + Math.max(1, q.windows.length), 0);
  const height = 28 + list.length * 40 + rows * 30 + Math.max(0, list.length - 1) * 17 + 52;
  openOverlay({ mod: "pokedex-console", kind: "popup", width: 460, height, props: { role: "quota" } });
}
function untilReset(ms) {
  if (!ms) return "";
  const s = Math.max(0, (ms - Date.now()) / 1000);
  if (s >= 86400) return `${Math.floor(s / 86400)}d ${Math.floor(s % 86400 / 3600)}h`;
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m`;
  return `${Math.ceil(s / 60)}m`;
}
function ago(ms) {
  const m = Math.floor((Date.now() - ms) / 60000);
  return !ms ? "never" : m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`;
}
const ART = "mods/pokedex-console/art";

export default class PokedexConsole extends View {
  init(_props, cx) {
    this.width = 308;
    if (props()?.role === "quota") cx.timer.every(30000, (cx) => cx.notify());
    if (props()?.role === "status") {
      if (!checking()) {
        cx.timer.every(120000, () => fetchQuota());
        cx.timer.every(30000, (cx) => cx.notify());
        fetchQuota();
      }
      if (!checking()) cx.timer.every(60000, () => dailyRecap());
    }
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (COMMANDS[c]) setOption(...COMMANDS[c]);
        else if (/^spawn-wild(-\d+)?$/.test(c)) { if (props()?.role === "status") spawnWild(c); }
        else if (c === "quota") { if (props()?.role === "status") openQuotaPanel(); }
        else if (c === "recap") {
          const day = props()?.role === "status" && lastWorkDay(dayKey(new Date()));
          if (day) openRecap(day);
          else if (props()?.role === "status") notify({ title: "No recap yet", body: "Finish an agent turn today and the recap shows it tomorrow.", level: "info" });
        }
        else console.log(`pokedex-console: unknown command ${c}`);
        cx.notify();
      }
    });
  }

  // The tall grass signal key and recessed hardware micro-switches (Alert, Hard mode).
  grassAndOptions(t) {
    const waiting = game().wild.filter((e) => Date.now() - e.at <= ENCOUNTER_MS).length;
    const o = options();
    const encActive = activeScreen() === "encounter-screen";
    const microSwitch = (id, tip, onClick, bg, pipColor, label, labelColor, value, valueColor) => h_flex()
      .id(id).flex_none().h(24).px(6).gap(5).items_center().rounded(3)
      .bg(bg).cursor_pointer().tooltip(tip)
      .hover(s => s.bg(C.screenPanel))
      .on_click(onClick)
      .child(div().w(2.5).h(10).rounded(1.5).bg(pipColor).flex_none())
      .child(div().font_family(PIXEL).text_size(11).line_height("11px").text_color(labelColor).child(label))
      .child(div().font_family(PIXEL).text_size(11).line_height("11px").text_color(valueColor).child(value));

    return h_flex().flex_none().gap(6).items_center()
      .when(waiting > 0, el => el.child(h_flex().id("status-grass").flex_none().h(28).px(8).gap(5).items_center().rounded(5)
        .bg(encActive ? C.lcdHi : C.lcd).border_1().border_color(encActive ? C.lensCore : C.crimsonDeep).border_b(2)
        .cursor_pointer().tooltip(encActive ? "Return to terminals" : "Wild Pokemon waiting: open the encounter")
        .hover(s => s.bg(C.lcdHi).border_color(C.lensCore))
        .on_click(() => {
          if (encActive) showWorkspaceScreen();
          else { setShared("pokedex.encounter.req", { seq: Date.now() }); run("layout.select", { stack: "screen", child: "encounter-screen" }); }
        })
        .when(encActive, el => el.child(div().size(5).rounded(3).bg(C.lensCore).flex_none()))
        .child(image(`${ART}/pokeball.svg`).size(12).flex_none().loop("opacity", { from: 0.65, to: 1, period: 900 }))
        .child(div().font_family(PIXEL).text_size(11.5).line_height("12px").text_color(C.ink).child(`GRASS ${waiting}/${WILD_MAX}`))))
      .child(h_flex().flex_none().h(28).p(2).gap(2).items_center().rounded(5).bg(C.crimsonDeep)
        .child(microSwitch(
          "status-alert",
          `New wild Pokemon alert ${ALERT_TIP[o.alert] ?? o.alert}. Click to change.`,
          () => setOption("alert", ALERTS[(ALERTS.indexOf(o.alert) + 1) % ALERTS.length]),
          C.screen,
          o.alert === "off" ? C.dim : C.lensCore,
          "ALERT",
          C.muted,
          String(o.alert).toUpperCase(),
          o.alert === "off" ? C.dim : C.lensCore,
        ))
        .child(microSwitch(
          "status-hard",
          o.hardMode ? "Hard mode: an agent left waiting 10 min makes its project's next task earn no XP. Click to turn off."
            : "Hard mode off: nothing faints; a fast answer gives that project's next task +25% XP. Click to turn on.",
          () => setOption("hardMode", !o.hardMode),
          o.hardMode ? "#2e1819" : C.screen,
          o.hardMode ? C.ledRed : C.dim,
          "HARD",
          o.hardMode ? C.ledAmber : C.muted,
          o.hardMode ? "ON" : "OFF",
          o.hardMode ? C.ledAmber : C.dim,
        )));
  }

  // Bar chip: per provider, its icon and its most used window with the time to its reset. Opens the panel.
  quotaChip() {
    const list = quotaState().providers ?? [];
    return h_flex().id("quota-chip").flex_none().h(28).px(8).gap(9).items_center().rounded(6)
      .bg(C.screenDeep).border_1().border_color(C.crimsonDeep).border_t(1.5)
      .cursor_pointer().tooltip("Agent quotas").hover(s => s.bg(C.screen).border_color(C.lensCore))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => openQuotaPanel())
      .when(list.length === 0, el => el.child(div().text_size(12).text_color(C.dim).child("Quotas\u2026")))
      .children(list.map(q => {
        const w = q.windows.reduce((a, b) => (b.used > (a?.used ?? -1) ? b : a), null);
        const dim = Boolean(q.error);
        return h_flex().flex_none().gap(4).items_center()
          .child(image(quotaIcon(q.id)).size(14).flex_none().opacity(dim ? 0.4 : 1))
          .child(div().text_size(12.5).font_family("Geist Mono").font_semibold()
            .text_color(dim || !w ? C.dim : quotaColor(w.used))
            .child(w ? `${w.used}%` : dim ? "off" : "\u2014"));
      }));
  }

  // Detail panel (popup): per provider, name, plan, freshness, then each window as label, bar with a
  // pace tick (how far into the window we are), percent used and time to reset.
  quotaPanel() {
    const { providers = [] } = quotaState();
    const busyList = Array.isArray(quotaState().busy) ? quotaState().busy : [];
    const busy = busyList.length > 0;
    const refreshBtn = (id, ids, size, tip) => h_flex().id(id).size(size).flex_none().items_center().justify_center().rounded(6)
      .cursor_pointer().tooltip(tip).hover(s => s.bg(C.screenPanel))
      .on_click(() => fetchQuota(ids))
      .child(div().text_size(size * 0.58).text_color(ids.some(i => busyList.includes(i)) || (!ids.length && busy) ? C.lensCore : C.muted)
        .when(ids.some(i => busyList.includes(i)) || (!ids.length && busy), el => el.loop("opacity", { from: 0.3, to: 1, period: 600 }))
        .child("\u21bb"));
    const row = (w, dim) => {
      const c = dim ? C.dim : quotaColor(w.used);
      const pace = w.span && w.resetsAt ? 1 - Math.max(0, Math.min(1, (w.resetsAt - Date.now()) / (w.span * 1000))) : null;
      return h_flex().h(30).gap(12).items_center()
        .child(div().w(112).flex_none().truncate().text_size(14).text_color(C.cream).child(w.label))
        .child(div().relative().flex_1().h(7).rounded(4).bg(C.screenPanel)
          .child(div().absolute().left(0).top(0).h_full().rounded(4).bg(c).w(`${Math.max(1.5, Math.min(100, w.used))}%`))
          .when(pace != null, el => el.child(div().absolute().top(-4).w(1.5).h(15).bg(C.muted).left(`${pace * 100}%`))))
        .child(div().w(44).flex_none().flex().justify_end().text_size(14).font_family("Geist Mono").font_semibold().text_color(c).child(`${w.used}%`))
        .child(div().w(62).flex_none().flex().justify_end().text_size(13).font_family("Geist Mono").text_color(C.muted).child(untilReset(w.resetsAt)));
    };
    const section = (q, i) => v_flex().gap(2)
      .when(i > 0, el => el.child(div().h(1).my(8).bg(C.screenLine)))
      .child(h_flex().h(36).gap(8).items_center()
        .child(image(quotaIcon(q.id)).size(17).flex_none().opacity(q.error ? 0.45 : 1))
        .child(div().id(`quota-name-${q.id}`).text_size(15.5).font_semibold().text_color(C.cream).child(q.name)
          .when(Boolean(q.email), el => el.tooltip(q.email)))
        .when(Boolean(q.plan), el => el.child(div().px(8).py(1).rounded(6).bg("#2a2350").text_size(12).text_color("#c9b8ff").child(titleCase(q.plan))))
        .child(div().flex_1())
        .when(q.resets != null, el => el.child(h_flex().id(`quota-resets-${q.id}`).px(7).py(1).gap(4).items_center().rounded(6)
          .bg(q.resets > 0 ? "#173a2a" : C.screenPanel)
          .tooltip(`${q.resets} quota reset${q.resets === 1 ? "" : "s"} available`)
          .child(div().text_size(12).text_color(q.resets > 0 ? C.ledGreen : C.dim).child(`${q.resets} reset${q.resets === 1 ? "" : "s"}`))))
        .when(q.resets != null, el => {
          const ready = q.resets > 0;
          const confirming = this.confirmReset?.id === q.id && Date.now() - this.confirmReset.at < 5000;
          return el.child(h_flex().id(`quota-use-reset-${q.id}`).h(22).px(8).items_center().rounded(6)
            .bg(confirming ? "#4a1d22" : ready ? "#1d3a52" : C.screenPanel)
            .border_1().border_color(confirming ? C.ledRed : ready ? C.lensCore : C.screenLine)
            .when(ready, b => b.cursor_pointer().hover(st => st.bg(confirming ? "#5e242a" : "#24486a")))
            .tooltip(ready ? (confirming ? "Click again to spend one reset now" : "Spend one banked reset to reset the Codex limits") : "No reset available")
            .on_click((_e, cx) => {
              if (!ready) return;
              if (confirming) { this.confirmReset = null; consumeReset(q.id); }
              else { this.confirmReset = { id: q.id, at: Date.now() }; cx.timer.after?.(5100, (cx) => cx.notify()); }
              cx.notify();
            })
            .child(div().text_size(12).font_semibold().text_color(confirming ? C.ledRed : ready ? C.lensCore : C.dim)
              .child(confirming ? "Confirm?" : "Use reset")));
        })
        .child(div().id(`quota-age-${q.id}`).min_w(0).flex_shrink(1).truncate().text_size(12.5).text_color(q.error ? C.ledAmber : C.dim)
          .when(Boolean(q.error), el => el.tooltip(q.error))
          .child(q.error ? `offline \u00b7 ${ago(q.at)}` : `updated ${ago(q.at)}`))
        .child(refreshBtn(`quota-refresh-${q.id}`, [q.id], 26, `Refresh ${q.name}`)))
      .when(q.windows.length === 0, el => el.child(div().h(30).flex().items_center().text_size(13).text_color(C.dim).child(q.error ?? "No limit reported")))
      .children(q.windows.map(w => row(w, Boolean(q.error))));
    return v_flex().size_full().px(20).pt(14).pb(10).bg(C.screenDeep).font_family("Geist")
      .child(v_flex().flex_1().children(providers.map(section)))
      .child(div().h(1).bg(C.screenLine).mb(8))
      .child(h_flex().h(32).gap(6).items_center()
        .child(div().text_size(12).text_color(C.dim).child("Claude \u00b7 Codex \u00b7 Antigravity"))
        .child(div().flex_1())
        .child(refreshBtn("quota-refresh", [], 30, "Refresh all")));
  }

  // Family A Hardware Keycap (inspired by the Gen 1 Pokedex D-pad / control buttons)
  hardwareButton(id, tip, action, child) {
    return h_flex().id(id).h(28).px(10).gap(5).flex_none().items_center().justify_center()
      .rounded(5).bg(C.key).border_1().border_color(C.keyEdge).border_b(2).shadow_sm()
      .text_color(C.cream).text_size(11).font_semibold()
      .cursor_pointer().tooltip(tip)
      .hover(s => s.bg(C.keyHi).border_color(C.lensCore))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(action)
      .child(child);
  }

  // Iconic Gen 1 Pokedex optical blue scanner dome with chrome/ivory ring, deep sapphire bowl, and glass speculars
  lens(outer, working) {
    const r = Math.round(outer / 2);
    const small = outer <= 44;
    return div().id("pokedex-sensor").relative().size(outer).flex_none()
      .rounded(r).bg(C.crimsonDeep).p(2.5).shadow_md().cursor_pointer()
      .tooltip("Open command palette")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => run("app.palette"))
      .hover(s => s.bg(C.lensCore))
      // Outer warm-ivory collar bezel
      .child(div().size_full().rounded(r - 2).bg(C.bezelHi).border_b(1.5).border_color(C.bezelShade).p(small ? 2.5 : 3.5)
        // Recessed deep sapphire lens housing
        .child(div().size_full().rounded(r - 5).bg(C.lensRim).border_1().border_color("#06456b").p(small ? 2 : 3)
          // Luminous cyan dome glass
          .child(div().relative().size_full().rounded(r - 7).bg(C.lensCore).border_1().border_color("#5ad7ff").overflow_hidden()
            // Subtle inner lower bounce reflection
            .child(div().absolute().bottom(1).right(2).size(small ? 8 : 13).rounded(8).bg("#8be7ff").opacity(0.48))
            // Primary upper-left crisp glass specular glint
            .child(div().absolute().top(small ? 2 : 3.5).left(small ? 3 : 4.5).w(small ? 8 : 12).h(small ? 4.5 : 6.5).rounded(6).bg(C.lensGlint))
            // Secondary pinpoint specular
            .when(!small, el => el.child(div().absolute().top(12).left(4).size(3.5).rounded(2).bg("#ffffff").opacity(0.85)))
            // Breathing scanner pulse while any agent is actively working
            .when(working, el => el.child(div().absolute().inset_0().rounded(r - 7).bg("#ffffff")
              .loop("opacity", { from: 0.02, to: 0.28, period: 1300 }))))));
  }

  // Iconic Gen 1 jewel status LED (Red / Amber / Green) inside a recessed dark socket with glass catchlight
  jewelLed(color, active, tip, pulse = false, size = 11) {
    return div().size(size).flex_none().rounded(Math.ceil(size / 2)).bg(C.crimsonDeep).p(1.5).tooltip(tip)
      .child(div().relative().size_full().rounded(Math.ceil(size / 2)).bg(active ? color : "#541120")
        .when(active && pulse, el => el.loop("opacity", { from: 0.45, to: 1, period: 750 }))
        .child(div().absolute().top(1).left(1).size(2).rounded(1).bg(active ? "#ffffff" : "#963346").opacity(active ? 0.9 : 0.45)));
  }

  brand(w, tier) {
    const all = agents();
    const working = all.some(a => a.status === "working");
    const blocked = all.some(a => a.status === "blocked");
    const done = all.some(a => a.status === "done");
    const win = window();
    const macLights = win?.platform === "macos" && win.titlebar === "none" && !win.fullscreen;
    const isSpine = tier === "spine";
    const isSlim = tier === "slim";
    const leftW = isSlim ? Math.max(34, Math.round(w * 0.34)) : Math.min(104, Math.round(w * 0.34));
    const signalLabel = blocked ? "ALERT" : working ? "ACTIVE" : done ? "READY" : "STANDBY";
    const signalColor = blocked ? C.ledAmber : working ? C.lensCore : done ? C.ledGreen : C.creamSoft;

    if (isSpine) {
      return v_flex().relative().size_full().bg(C.crimson).overflow_hidden()
        .child(div().h(1.5).w_full().flex_none().bg(C.crimsonHi).opacity(0.7))
        .child(v_flex().flex_1().px(6).pt(macLights ? 28 : 10).pb(8).gap(9).items_center().justify_center()
          .child(this.lens(42, working))
          .child(h_flex().gap(5).items_center().justify_center()
            .child(this.jewelLed(C.ledRed, blocked, blocked ? "Agents need your input" : "No blocked agents", true, 10))
            .child(this.jewelLed(C.ledAmber, working, working ? "Agents actively working" : "No working agents", true, 10))
            .child(this.jewelLed(C.ledGreen, true, done ? "Tasks completed · Herdr online" : "Herdr field system online", false, 10))))
        .child(div().h(3).w_full().flex_none().bg(C.crimsonDeep).border_b(1).border_color(C.crimsonHi));
    }

    return v_flex().relative().size_full().bg(C.crimson).overflow_hidden()
      // Subtle top lacquer catchlight
      .child(div().h(1.5).w_full().flex_none().bg(C.crimsonHi).opacity(0.7))
      // Main header body (clears macOS traffic lights when present)
      .child(h_flex().flex_1().px(isSlim ? 8 : 14).pt(macLights ? 28 : (isSlim ? 8 : 10)).pb(isSlim ? 6 : 10).gap(isSlim ? 8 : 12).items_center()
        .child(this.lens(isSlim ? 42 : 52, working))
        .child(v_flex().flex_1().min_w(0).gap(isSlim ? 3 : 4)
          // Top row: Gen 1 Red / Yellow / Green jewel LEDs + model stamp
          .child(h_flex().gap(isSlim ? 4 : 6).items_center()
            .child(this.jewelLed(C.ledRed, blocked, blocked ? "Agents need your input" : "No blocked agents", true, isSlim ? 9 : 11))
            .child(this.jewelLed(C.ledAmber, working, working ? "Agents actively working" : "No working agents", true, isSlim ? 9 : 11))
            .child(this.jewelLed(C.ledGreen, true, done ? "Tasks completed · Herdr online" : "Herdr field system online", false, isSlim ? 9 : 11))
            .child(div().flex_1())
            .when(!isSlim || w >= 175, el => el.child(h_flex().flex_none().h(15).px(5).items_center().justify_center()
              .rounded(3).bg(C.crimsonDark).border_1().border_color(C.crimsonDeep)
              .font_family(PIXEL).text_size(9).line_height("9px").text_color(C.creamSoft).child("MK-I"))))
          // Engraved POKEDEX wordmark & subtitle
          .child(v_flex().min_w(0).gap(2)
            .child(div().truncate().font_family(PIXEL).text_size(isSlim ? 16 : (w >= 260 ? 24 : 19)).line_height(isSlim ? "16px" : "22px")
              .text_color(C.cream).child("POKEDEX"))
            .when(!isSlim, el => el.child(h_flex().min_w(0).gap(5).items_center()
              .child(div().size(4).flex_none().rounded(2).bg(C.lensCore))
              .child(div().flex_1().min_w(0).truncate().text_size(9.5).font_semibold().text_color(C.creamSoft).child("KANTO AGENT CONTROL"))
              .when(w >= 260, el2 => el2.child(h_flex().flex_none().h(15).px(5).items_center().justify_center()
                .rounded(3).bg(C.crimsonDark).border_1().border_color(C.crimsonDeep)
                .font_family(PIXEL).text_size(9).line_height("9px").text_color(signalColor).child(signalLabel)))))
            .when(isSlim, el => el.child(div().truncate().text_size(8.5).font_semibold().text_color(C.creamSoft)
              .child(w >= 175 ? "KANTO CONTROL" : "MK-I"))))))
      // Iconic Gen 1 stepped diagonal top-lid contour seam (exact integer px alignment across slim & full widths)
      .child(h_flex().h(18).w_full().flex_none().items_stretch().overflow_hidden()
        .child(v_flex().w(leftW).h(18).flex_none()
          .child(div().h(13).w_full().bg(C.crimson))
          .child(div().h(3).w_full().bg(C.crimsonDeep))
          .child(div().h(2).w_full().bg(C.crimsonHi).opacity(0.75)))
        .child(image(`${ART}/visor-step.svg`).w(28).h(18).flex_none())
        .child(v_flex().flex_1().h(18)
          .child(div().h(1).w_full().bg(C.crimson))
          .child(div().h(3).w_full().bg(C.crimsonDeep))
          .child(div().h(2).w_full().bg(C.crimsonHi).opacity(0.75))
          .child(div().flex_1().w_full().bg("#9c142b"))));
  }

  // Cylindrical Gen 1 Pokedex hinge spine separating the left main chassis from the right screen flap
  hinge() {
    const knuckle = (topOffset, isBottom = false) => div().absolute().left(0).right(0).h(14)
      .when(!isBottom, el => el.top(topOffset))
      .when(isBottom, el => el.bottom(topOffset))
      .bg(C.crimsonDark).border_t(1.5).border_b(1.5).border_color(C.crimsonDeep)
      .child(div().w(2).h_full().ml(2).bg(C.crimsonHi).opacity(0.55))
      .child(div().absolute().top(5).left(1).right(1).h(1).bg(C.crimsonDeep).opacity(0.65));

    return div().id("pokedex-hinge").relative().size_full().flex().flex_row().overflow_hidden()
      .bg(C.crimsonMid).border_l(1).border_r(1).border_color(C.crimsonDeep)
      .child(div().w(2).h_full().bg(C.crimsonDeep).opacity(0.8))
      .child(div().w(2).h_full().bg(C.crimsonHi).opacity(0.72))
      .child(div().w(1.5).h_full().bg("#f2798b").opacity(0.45))
      .child(div().flex_1().h_full().bg(C.crimson))
      .child(div().w(2).h_full().bg(C.crimsonMid))
      .child(div().w(2.5).h_full().bg(C.crimsonDark))
      .child(div().w(2).h_full().bg(C.crimsonDeep).opacity(0.85))
      .child(knuckle(48, false))
      .child(div().absolute().top("50%").left(0).right(0).h(2).mt(-1).bg(C.crimsonDeep).opacity(0.5))
      .child(knuckle(44, true));
  }

  // The trainer cartridge strip: level, streak and badge sockets; opens the trainer card inside the main screen.
  // Pending actions (starter choice, New Pokedex explainer, waiting gift) pulse in crimson/gold until done.
  trainer(w, tier) {
    const g = game();
    const streak = streakNow(g);
    const active = activeScreen() === "trainer-screen";
    const isSpine = tier === "spine";
    const isSlim = tier === "slim";
    const earnedBadges = BADGES.filter(b => !b.rank && g.badges.includes(b.id)).length;
    const news = rulesMismatch() !== null ? "Sync rules: scripts/sync-game.sh"
      : !g.party.length ? "Choose your starter"
      : g.lifetime > 0 && !g.seen.includes("phase2") ? "New Pokedex: what changed"
      : g.gifts.pending.length ? "A gift is waiting" : null;
    const tip = `${news ? news + " \u00b7 " : ""}Trainer Lv ${trainerLevel(g)} \u00b7 ${(shared(CAUGHT) ?? []).length}/151 caught \u00b7 ${g.tasks} tasks \u00b7 ${active ? "return to terminals" : "open trainer card"}`;

    return h_flex().id("pokedex-trainer-open").flex_1().min_w(0).h(28).px(isSpine ? 4 : isSlim ? 6 : 8).gap(isSlim ? 5 : 6).items_center()
      .when(isSpine, el => el.justify_center())
      .rounded(5).bg(active ? C.lcdHi : C.lcd).border_1().border_color(active ? C.lensCore : C.crimsonDeep)
      .border_b(2).shadow_sm()
      .text_color(C.ink).text_size(11).cursor_pointer()
      .tooltip(tip)
      .hover(s => s.bg(C.lcdHi).border_color(C.lensCore))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => {
        if (active) {
          showWorkspaceScreen();
        } else {
          setShared("pokedex.trainer.req", { seq: Date.now() });
          run("layout.select", { stack: "screen", child: "trainer-screen" });
        }
      })
      .when(active, el => el.child(div().size(5).rounded(3).bg(C.lensCore).flex_none()))
      // Level badge pill
      .child(h_flex().flex_none().h(18).px(5).items_center().justify_center().rounded(3).bg(C.ink)
        .child(div().font_family(PIXEL).text_size(12).line_height("12px").text_color(C.lcd).child(`TR${trainerLevel(g)}`)))
      .when(isSpine && Boolean(news), el => el.child(div().flex_none().size(6).rounded(3).bg(C.crimson)
        .loop("opacity", { from: 0.35, to: 1, period: 800 })))
      .when(!isSpine && Boolean(news), el => el
        .child(div().size(6).flex_none().rounded(3).bg(C.crimson).loop("opacity", { from: 0.35, to: 1, period: 800 }))
        .when(w >= 165, el2 => el2.child(div().flex_1().min_w(0).truncate().font_semibold().text_color(C.crimsonDark).child(news))))
      .when(!isSpine && !news, el => el
        .child(h_flex().flex_none().gap(3).items_center()
          .child(svg(`${ART}/flame.svg`).size(11.5).flex_none().text_color(streak ? "#c43e25" : C.ink + "99"))
          .child(div().font_family(PIXEL).text_size(11).line_height("12px").text_color(streak ? "#b83b24" : C.ink + "b3")
            .child(streak ? `${streak}d` : `${weekNow(g)}/${STREAK_NEED}`)))
        .child(div().flex_1())
        .when(tier === "full" && w >= 285, el2 => el2.child(h_flex().flex_none().gap(2.5).items_center()
          .children(BADGES.filter(b => !b.rank).map(b => {
            const has = g.badges.includes(b.id);
            return div().size(14).flex_none().rounded(7)
              .bg(has ? C.ink : C.ink + "14")
              .border_1().border_color(has ? "#d9a83e" : C.ink + "2b")
              .flex().items_center().justify_center()
              .child(image(`mods/pokedex-trainer/badges/${b.id}.png`).size(10).flex_none()
                .when(!has, el3 => el3.opacity(0.20)));
          }))))
        .when(tier === "full" && w < 285, el2 => el2.child(div().flex_none().px(4).py(1).rounded(3).bg(C.ink + "18")
          .font_family(PIXEL).text_size(10).text_color(C.ink).child(`${earnedBadges}/8`))));
  }

  footer(w, tier) {
    const isSpine = tier === "spine";
    const showSettingsLabel = tier === "full" && w >= 255;
    return v_flex().size_full().min_w(0).bg(C.crimsonDark).border_t(2).border_color(C.crimsonDeep).overflow_hidden()
      .child(div().h(1).w_full().flex_none().bg(C.crimson).opacity(0.35))
      .child(h_flex().flex_1().min_w(0).px(isSpine ? 8 : tier === "slim" ? 8 : 12).gap(6).items_center()
        .when(isSpine, el => el.child(this.trainer(w, tier)))
        .when(!isSpine, el => el
          .child(this.trainer(w, tier))
          .child(this.hardwareButton("pokedex-settings", "Open Look settings",
            () => run("app.settings", { section: "look" }),
            showSettingsLabel
              ? h_flex().gap(5).items_center()
                  .child(svg(`${ART}/gear.svg`).size(12).flex_none().text_color(C.creamSoft))
                  .child(div().text_size(11).font_semibold().text_color(C.cream).child("Settings"))
              : svg(`${ART}/gear.svg`).size(13).flex_none().text_color(C.creamSoft))
            .when(!showSettingsLabel, b => b.w(28).px(0)))));
  }

  // Unified 44px Crimson Right-Flap Hardware Control Rail: recessed mini-LCD telemetry + switch bank + counter bay + amber LED
  status() {
    const all = agents();
    const t = theme();
    const counts = [
      ["blocked", "NEEDS", C.ledAmber], ["done", "DONE", C.ledGreen],
      ["working", "WORK", C.lensCore], ["idle", "IDLE", C.muted],
    ].map(([status, label, color]) => {
      const list = all.filter(a => a.status === status);
      const at = list.findIndex(a => a.address === focused()?.terminal);
      return { status, label, color, count: list.length, first: list[(at + 1) % list.length] };
    });
    const visibleCounts = counts.filter(c => c.count > 0);
    const blocked = all.some(a => a.status === "blocked");
    return v_flex().size_full().min_w(0).bg(C.crimsonDark).border_t(2).border_color(C.crimsonDeep).overflow_hidden()
      .child(div().h(1).w_full().flex_none().bg(C.crimson).opacity(0.35))
      .child(h_flex().flex_1().min_w(0).px(10).gap(6).items_center()
        // Recessed dark-phosphor mini-LCD readout: agent provider quotas and their resets
        .child(this.quotaChip())
        .child(div().flex_1().min_w(4))
        // Tactile Gen 1 hardware controls (Tall grass + recessed Alert/Hard switch bank)
        .child(this.grassAndOptions(t))
        // Recessed agent counter bay
        .when(visibleCounts.length > 0, el => el.child(h_flex().flex_none().h(28).p(2).gap(2).items_center().rounded(5).bg(C.crimsonDeep)
          .children(visibleCounts.map(c =>
            h_flex().id(`status-${c.status}`).flex_none().h(24).gap(4).items_center().px(7).rounded(3)
              .bg(c.status === "blocked" ? "#2d1a14" : C.screenDeep)
              .cursor_pointer().hover(s => s.bg(C.screenPanel))
              .tooltip(`Jump to ${c.first.program?.name ?? c.first.app ?? "agent"}`)
              .on_click(() => { showWorkspaceScreen(); run("agent.focus", { terminal: c.first.address }); })
              .child(div().size(5).rounded(3).bg(c.color)
                .when(c.status === "blocked" || c.status === "working", el => el.loop("opacity", { from: 0.4, to: 1, period: 900 })))
              .child(div().font_family(PIXEL).text_size(11).line_height("11px").text_color(c.color).child(`${c.label} ${c.count}`))))))
        // Gen 1 right-flap amber jewel indicator LED
        .child(div().size(11).flex_none().rounded(6).bg(C.crimsonDeep).p(1.5)
          .tooltip(blocked ? "Attention required" : "Pokedex right-flap display online")
          .child(div().relative().size_full().rounded(4.5).bg(C.ledAmber)
            .when(blocked, el => el.loop("opacity", { from: 0.45, to: 1, period: 750 }))
            .child(div().absolute().top(1).left(1).size(2).rounded(1).bg("#ffffff").opacity(0.9)))));
  }

  render() {
    const role = props()?.role ?? "brand";
    const root = layout();
    const sidebarPx = findNode(root?.root ?? root, "sidebar")?.size?.px;
    const w = Number.isFinite(sidebarPx) ? sidebarPx : (this.width / (Number(settings().zoom) || 1));
    const tier = w < 115 ? "spine" : w < 220 ? "slim" : "full";
    return div().id("pokedex-console").size_full().min_w(0).overflow_hidden()
      .font_family("Geist")
      .on_size_change((size, cx) => { this.width = size.width; cx.notify(); })
      .child(role === "quota" ? this.quotaPanel() : role === "hinge" ? this.hinge() : role === "status" ? this.status() : role === "footer" ? this.footer(w, tier) : this.brand(w, tier));
  }
}
