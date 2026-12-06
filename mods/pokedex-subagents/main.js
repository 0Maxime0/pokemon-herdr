// An OmO sub-agent's Pokedex entry, drawn inside the Pokedex screen (the layout's `subagent-screen`, props:
// embedded) like the trainer card and the Kanto Dex. The agents deck asks for one with shared REQ
// ({ seq, task, trainer, returnTo }) and selects the screen, so there is only ever one entry and the next
// pick replaces it. It reads the sub-agent as pokedex-agents publishes it (shared "pokedex.omo", see
// pokedex-agents/omo.js), follows the child's own session transcript as a field log, and talks to the
// child through omo-link.js: SAY sends a message (a steer while it works, a prompt when it waits), STOP
// ends its turn. A sub-agent started with `hc run` (any harness) comes with REQ.member instead: its field log
// is its terminal's screen (`hc read`), SAY types into it (`hc send`) and STOP presses its stop key
// (`hc interrupt`). A herdr-neon-ulw lane comes with REQ.member.lane; shared "pokedex.lanes" (see
// pokedex-agents/lanes.js) tells about the ones terminals() can't describe. A lane the core lost stays
// readable here, fainted, with REVIVE: the skill's own `herdr-orch.mjs relaunch` for that lane.
import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { shared, setShared, run, exec, hc, appHome, home, writeTextFile, checking, agents, terminals, settings } from "herdr";
import { unlink } from "fs/promises";
import { TranscriptLog, LOG_ITEMS, oneLine } from "./fieldlog.js";

// Mods can't import each other: keep OMO, LANES, DONE and duration() in step with pokedex-agents (omo.js, lanes.js, main.js).
const OMO = "pokedex.omo";
// terminal -> { slug, lane, root, parent, machine, live, lost, report, ... }.
const LANES = "pokedex.lanes";
const orchScript = () => `${home()}/.gemini/config/skills/herdr-neon-ulw/scripts/herdr-orch.mjs`;
// A relaunch can wait on an agent booting.
const REVIVE_TIMEOUT_MS = 180000;
// How long a revived lane is taken as back while pokedex-agents' last answer still calls it lost: it asks
// again every 10 s.
const REVIVED_MS = 20000;
const REQ = "pokedex.subagent.req";
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";
const C = {
  surface: "#0c1713",
  screenDeep: "#0e1a15",
  header: "#13231d",
  screen: "#13221c",
  panel: "#182c24",
  raised: "#223d32",
  line: "#2b4d3e",
  lineSoft: "#1e362c",
  crimson: "#c41e3a",
  crimsonHi: "#e8475f",
  lcd: "#d6ecb6",
  lcdShade: "#b5d191",
  ink: "#173026",
  cream: "#f8f2e4",
  cyan: "#2cc8ff",
  muted: "#90ab9c",
  dim: "#5e7a6c",
  red: "#ff4757",
  amber: "#ffc845",
  green: "#4ce68a",
};
const STATUS = {
  running: ["WORKING", C.amber],
  queued: ["QUEUED", C.muted],
  blocked: ["NEEDS YOU", C.red],
  interrupted: ["STOPPED", C.amber], // after STOP: alive, a SAY starts it again
  completed: ["DONE", C.green],
  failed: ["FAINTED", C.red],
  cancelled: ["FAINTED", C.red],
  lost: ["FAINTED", C.red],
  killed: ["FAINTED", C.red],
  error: ["FAINTED", C.red],
};
const DONE = new Set(["completed", "failed", "cancelled", "lost", "killed", "error"]);
// A terminal sub-agent's plain Herdr status, in the task-record words STATUS knows.
const TERM_STATUS = { working: "running", blocked: "blocked", done: "completed", error: "failed" };
const SCREEN_LINES = 60;
const COMPACT = 760;

function duration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}


// Why herdr-orch refused a relaunch, in the words the entry shows; other codes are shown as they came.
const REVIVE_REFUSED = {
  SESSION_ISOLATION: "Can't revive it from here: it worked in the shared repo checkout, where resuming its last session could pick up another lane's. Its orchestrator has to relaunch it with an explicit session (herdr-orch relaunch --cmd).",
  RELAUNCH_PENDING: "A relaunch of this lane is already under way: wait for it to report.",
  NOT_LOST: "It isn't lost any more: nothing to revive.",
  NO_RESUME: "Its agent has no known resume command: its orchestrator has to relaunch it with herdr-orch relaunch --cmd.",
};

// herdr-orch answers with one JSON line: on stdout, or on stderr when it fails.
const answerOf = (r) => { try { return JSON.parse((r.code === 0 ? r.stdout : r.stderr).trim().split("\n").pop()); } catch { return null; } };

// A terminal sub-agent's field log: the tail of its screen, as `hc read` prints it.
function screenLog(text) {
  const lines = text.replace(/\s+$/, "").split("\n").map((l) => l.replace(/\s+$/, ""));
  return { items: lines.slice(-LOG_ITEMS).map((t) => ({ kind: "line", text: t })), state: null };
}

export default class SubAgentEntry extends View {
  init(_props, cx) {
    this.width = 1000;
    this.entry = null;
    this.lastSeq = null;
    this.log = { items: [], state: null };
    this.transcript = null;
    this.note = null;
    this.sending = false;
    this.revived = null;
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    this.input = InputState.new({ placeholder: "Say something to this Pok\u00e9mon\u2026" });
    this.input.on("submit", (_e, cx) => this.say(cx));
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        await this.follow(cx);
        await cx.sleep(this.entry && !this.entry.done ? 1500 : 5000);
      }
    });
  }

  // A new pick from the deck: forget the last sub-agent's log and note.
  applyReq(req, cx) {
    if (!req?.seq || req.seq === this.lastSeq) return;
    this.lastSeq = req.seq;
    this.entry = null;
    this.log = { items: [], state: null };
    this.transcript = null;
    this.note = null;
    this.revived = null;
    this.input.set_value("");
    cx.spawn(async (cx) => {
      this.input.focus();
      await this.follow(cx);
    });
  }

  current() {
    const { task, trainer, member } = shared(REQ) ?? {};
    if (!task) return null;
    if (member?.terminal) {
      const t = terminals().find((x) => x.address === member.terminal && x.state === "live");
      const far = this.lane(member.terminal);
      const lost = Boolean(far?.lost);
      const live = Boolean(t || far?.live);
      if (!live && !lost) return null;
      // Its own OSC 7501 report: the state word in `status`, the rest (kind, msg, title, progress) in `report`.
      // terminals() has it, or herdr-orch's status for a lane Herdr doesn't list. A lost lane has none left:
      // its program is gone, even when a kept shell answers at its address.
      const r = (lost ? null : t ? t.report : far.report) ?? {};
      const state = lost ? null : t ? t.status : far.report?.state ?? null;
      const lane = far ?? member.lane ?? null;
      this.entry = { ...member, id: member.terminal, status: lost ? "failed" : TERM_STATUS[state] ?? "idle", depth: (member.level ?? 0) + 1,
        lost, live, done: !live, kind: state === "blocked" ? r.kind ?? null : null, progress: r.progress ?? null, model: r.app ?? lane?.family ?? null,
        error: state === "error" ? r.msg ?? null : null,
        summary: lost ? "The core lost this lane: a reboot, a core restart or a signal ended its program." : [r.title, r.msg].filter(Boolean).join(" \u00b7 ") || null,
        orders: [lane ? `Run ${lane.slug} \u00b7 lane ${lane.lane}${lane.dispatch ? ` \u00b7 ${lane.dispatch}` : ""}` : null,
          `Terminal ${member.terminal}`, t?.cwd ?? far?.cwd ?? null].filter(Boolean).join(" \u00b7 ") };
      return this.entry;
    }
    const all = shared(OMO) ?? {};
    const found = (all[trainer] ?? []).find((c) => c.id === task)
      ?? Object.values(all).flat().find((c) => c.id === task);
    if (found) this.entry = found;
    return found ?? null;
  }

  async follow(cx) {
    const e = this.current() ?? this.entry;
    if (!e?.transcript && !e?.terminal) return;
    const seq = this.lastSeq;
    try {
      let next;
      if (e.terminal) {
        const r = await hc(["read", e.terminal, "--lines", String(SCREEN_LINES)]);
        if (r.code !== 0 || seq !== this.lastSeq) return;
        next = screenLog(r.stdout);
      } else {
        if (this.transcript?.path !== e.transcript) this.transcript = new TranscriptLog(e.transcript, exec, e.orders, e.taskLog);
        const log = this.transcript;
        if (!(await log.read()) && this.log.items.length) return;
        if (seq !== this.lastSeq) return;
        next = { items: [...log.items], state: log.state, stuck: log.stuck };
      }
      const grew = next.items.length !== this.log.items.length || JSON.stringify(next.items.at(-1)) !== JSON.stringify(this.log.items.at(-1));
      // Follow new items only when the log is already at its end: someone reading back stays put.
      const atEnd = this.scroll.offset().y + this.scroll.viewport_size().height >= this.scroll.content_size().height - 1;
      this.log = next;
      if (grew && atEnd) this.scroll.scroll_to_item(Math.max(0, next.items.length - 1));
      cx.notify();
    } catch (error) {
      console.log(`pokedex-subagents: transcript not read: ${error}`);
    }
  }

  link(args) {
    const script = `${appHome()}/mods/pokedex-subagents/omo-link.js`;
    return exec("sh", ["-c", 'B=$(command -v bun || echo "$HOME/.bun/bin/bun"); exec "$B" "$@"', "sh", script, ...args], { timeout: 20000 })
      .then((r) => {
        try { return JSON.parse(r.stdout.trim().split("\n").pop()); } catch { return { ok: false, error: r.stderr.trim() || `exit ${r.code}` }; }
      });
  }

  // The live entry while SAY and STOP may act on it: a live terminal, or running on its own session host.
  talkable() {
    const e = this.current();
    if (e?.terminal) return e.live && !e.lost ? e : null;
    return e?.socket && e.session && !DONE.has(e.status) ? e : null;
  }

  // What pokedex-agents published about a lane: herdr-orch's own answer. A lane REVIVE just brought back
  // isn't lost any more, whatever the last answer said.
  lane(terminal) {
    const l = shared(LANES)?.[terminal] ?? null;
    return l?.lost && this.revived?.terminal === terminal && Date.now() < this.revived.until ? { ...l, lost: false } : l;
  }

  // REVIVE for a lane the core lost: the skill's own relaunch, in place when a kept shell holds the lane's
  // address, else as a new dispatch in a new terminal. Its answer is shown as it came.
  revive(cx) {
    const e = this.current();
    const lane = e?.lost ? this.lane(e.terminal) : null;
    if (!lane || this.sending) return;
    const seq = this.lastSeq;
    this.sending = true;
    this.note = { text: "Reviving\u2026", tone: C.muted };
    cx.notify();
    cx.spawn(async (cx) => {
      let note;
      try {
        const r = await exec("node", [orchScript(), "relaunch", "--slug", lane.slug, "--lane", lane.lane, "--cwd", lane.root], { timeout: REVIVE_TIMEOUT_MS });
        const answer = answerOf(r);
        if (r.code === 0 && answer?.ok && answer.terminal) {
          note = { text: `Revived (${answer.mode}): terminal ${answer.terminal}, dispatch ${answer.dispatchId}.`, tone: C.green };
          this.revived = { terminal: answer.terminal, until: Date.now() + REVIVED_MS };
          // A new dispatch runs in a new terminal: the entry follows the lane there.
          const req = shared(REQ);
          if (answer.terminal !== e.terminal && req?.seq === seq && req.member?.terminal === e.terminal) {
            const next = { slug: lane.slug, lane: lane.lane, role: lane.role, family: lane.family, dispatch: answer.dispatchId, root: lane.root };
            setShared(REQ, { ...req, task: answer.terminal, member: { ...req.member, terminal: answer.terminal, lane: next,
              name: `${lane.slug} \u00b7 ${lane.lane} (${answer.dispatchId})` } });
          }
        } else {
          const error = answer?.error;
          note = { text: REVIVE_REFUSED[error?.code] ?? `Revive failed: ${error ? `${error.code} \u00b7 ${error.message}` : oneLine(r.stderr || r.stdout) || `exit ${r.code}`}`, tone: C.red };
        }
      } catch (error) {
        note = { text: `Revive failed: ${error}`, tone: C.red };
      }
      this.sending = false;
      if (seq === this.lastSeq) this.note = note;
      await this.follow(cx);
      cx.notify();
    });
  }

  say(cx) {
    const e = this.talkable();
    const text = this.input.value().trim();
    if (!text || !e || this.sending) return;
    if (e.terminal) return this.hcAct(cx, ["send", e.terminal, text], () => {
      this.input.set_value("");
      return "Typed into its terminal.";
    });
    this.act(cx, ["say", e.socket, e.session], (r) => {
      this.input.set_value("");
      return r.sent === "steer" ? "Delivered while it works (steer)." : "Delivered: it reads it on its next turn.";
    }, text);
  }

  stop(cx) {
    const e = this.talkable();
    if (!e || this.sending) return;
    if (e.terminal) return this.hcAct(cx, ["interrupt", e.terminal], (r) => {
      // hc reports {key, outcome}: what it pressed and what the program did.
      try { const o = JSON.parse(r.stdout); return `Pressed ${o.key}: it ${o.outcome}.`; } catch { return "Its stop key was pressed."; }
    });
    this.act(cx, ["stop", e.socket, e.session], () => "Its current turn was stopped; it stays in your party.");
  }

  // SAY and STOP for a terminal sub-agent: the same hc commands a person would run, whatever the harness.
  hcAct(cx, args, done) {
    this.sending = true;
    this.note = { text: "Sending\u2026", tone: C.muted };
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await hc(args);
        this.note = r.code === 0 ? { text: done(r), tone: C.green } : { text: oneLine(r.stderr || r.stdout) || `hc exited ${r.code}`, tone: C.red };
      } catch (error) {
        this.note = { text: String(error), tone: C.red };
      }
      this.sending = false;
      await this.follow(cx);
      cx.notify();
    });
  }

  // SAY's message goes through a private file, not the command line, where every local user could read
  // it in `ps` and a long one would hit the argument limit. omo-link.js deletes it once read.
  act(cx, args, done, message = null) {
    this.sending = true;
    this.note = { text: "Sending\u2026", tone: C.muted };
    cx.notify();
    cx.spawn(async (cx) => {
      const dir = `${home()}/.cache/pokedex-subagents`;
      const file = message == null ? null : `${dir}/say-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`;
      try {
        if (file) {
          await exec("mkdir", ["-p", "-m", "700", dir]);
          await writeTextFile(file, message, null);
        }
        const r = await this.link(file ? [...args, file] : args);
        this.note = r.ok ? { text: done(r), tone: C.green } : { text: r.error ?? "It didn't answer.", tone: C.red };
      } catch (error) {
        this.note = { text: String(error), tone: C.red };
      }
      if (file) await unlink(file).catch(() => {});
      this.sending = false;
      await this.follow(cx);
      cx.notify();
    });
  }

  closeScreen() {
    run("layout.select", { stack: "screen", child: shared(REQ)?.returnTo ?? "work-body" });
  }

  softKey(id, label, tip, onClick, { primary = false, danger = false, off = false } = {}) {
    return div().id(id).h(26).px(10).flex_none().flex().items_center().rounded(4)
      .bg(primary ? C.lcd : C.panel).border_1().border_color(primary ? "#9eb87e" : C.line).when(primary, (el) => el.border_b(2))
      .font_family(PIXEL).text_size(11).line_height("11px").text_color(primary ? C.ink : C.cream)
      .opacity(off ? 0.45 : 1)
      .when(!off, (el) => el.cursor_pointer()
        .hover((s) => (danger ? s.bg(C.crimson).border_color(C.red) : primary ? s.bg(C.cyan).border_color(C.cyan) : s.bg(C.raised).border_color(C.cyan)))
        .on_click(onClick))
      .tooltip(tip).child(label);
  }

  section(label, right) {
    return h_flex().flex_none().gap(6).items_center()
      .child(div().size(5).rounded(3).bg(C.cyan).flex_none())
      .child(div().flex_none().font_family(PIXEL).text_size(12).line_height("12px").text_color(C.lcd).child(label))
      .child(div().flex_1().h(1).bg(C.lineSoft))
      .when(Boolean(right), (el) => el.child(right));
  }

  pill(text, fill, ink) {
    return div().flex_none().h(16).px(6).flex().items_center().rounded(3).bg(fill)
      .font_family(PIXEL).text_size(9.5).line_height("10px").text_color(ink).child(text);
  }

  word(e) {
    if (e.lost) return ["LOST", C.red];
    if (e.kind) return [`NEEDS YOU \u00b7 ${e.kind.toUpperCase()}`, C.red];
    if (!DONE.has(e.status) && this.log.stuck) return ["STUCK \u00b7 NO MODEL", C.red];
    if (!DONE.has(e.status) && this.log.state === "waiting_background") return ["WAITING ON A MOVE", C.amber];
    return STATUS[e.status] ?? ["WAITING", C.muted];
  }

  stats(e) {
    const now = Date.now();
    return [
      ["TIME", e.startedAt ? duration((e.endedAt ?? now) - e.startedAt) : "\u2014"],
      e.terminal ? ["PROGRESS", e.progress != null ? `${e.progress}%` : "\u2014"] : ["MOVES", String(e.stats?.tool_calls ?? this.log.items.filter((i) => i.kind === "move").length)],
      ["DEPTH", String(e.depth ?? 1)],
    ];
  }

  viewport(e, h, sprite) {
    const fainted = DONE.has(e.status) && e.status !== "completed";
    return v_flex().w_full().h(h).flex_none().rounded(8).overflow_hidden()
      .bg(C.lcd).border(1.5).border_color(e.status === "blocked" ? C.red : C.lcdShade)
      .child(h_flex().h(24).px(9).items_center().justify_between().bg(C.ink + "14")
        .child(div().font_family(PIXEL).text_size(12.5).text_color(C.ink).child(`NO.${String(e.species).padStart(3, "0")}`))
        .child(h_flex().gap(4).items_center()
          .child(image(`${ART}/pokeball.svg`).size(12).flex_none().when(fainted, (el) => el.opacity(0.5)))
          .child(div().font_family(PIXEL).text_size(10.5).text_color(C.ink).child((e.role ?? "SUB-AGENT").toUpperCase()))))
      .child(div().relative().flex_1().w_full().flex().items_center().justify_center().overflow_hidden()
        .child(image(`${ART}/specimen-reticle.svg`).absolute().w(268).h(136).opacity(0.65))
        .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(Math.round(sprite * 0.93)).opacity(0.85))
        .child(div().absolute().bottom(Math.round(h * 0.09)).w(Math.round(sprite * 1.2)).h(16).rounded(8).bg(C.lcdShade).border_1().border_color(C.ink + "2a"))
        .child(image(`mods/pokedex-agents/pokemon/${e.species}.png`).size(sprite).mb(14)
          .when(fainted, (el) => el.opacity(0.4))
          .when(e.status === "running", (el) => el.loop("top", { from: 0, to: -4, period: 1050 }))))
      .child(h_flex().h(22).px(8).items_center().justify_center().bg(C.ink)
        .child(div().truncate().font_family(PIXEL).text_size(10.5).text_color(C.lcd).child(`${e.speciesName.toUpperCase()} \u00b7 SUB-AGENT`)));
  }

  sheet(e) {
    return v_flex().flex_none().gap(9)
      .child(v_flex().flex_none().gap(5)
        .child(div().font_family(PIXEL).text_size(19).line_height("20px").text_color(C.cream).child(e.name))
        .child(h_flex().gap(5).items_center().flex_wrap()
          .when(Boolean(e.role), (el) => el.child(this.pill(e.role.toUpperCase(), C.lcd, C.ink)))
          .when(Boolean(e.model), (el) => el.child(this.pill(e.model, C.panel, C.muted)))
          .when(Boolean(e.terminal?.includes("/")), (el) => el.child(this.pill(`ON ${e.terminal.split("/")[0].toUpperCase()}`, C.panel, C.cyan)))))
      .child(h_flex().gap(6).children(this.stats(e).map(([k, v]) => v_flex().flex_1().min_w(0).px(8).py(5).gap(3).rounded(5)
        .bg(C.panel).border_1().border_color(C.lineSoft)
        .child(div().font_family(PIXEL).text_size(9.5).line_height("10px").text_color(C.dim).child(k))
        .child(div().font_family(PIXEL).text_size(13).line_height("13px").text_color(C.lcd).child(v)))))
      .child(this.section("ORDERS"))
      .when(Boolean(e.summary), (el) => el.child(div().text_size(12).line_height("17px").text_color(C.cream).child(e.summary)))
      .child(div().text_size(11.5).line_height("16px").text_color(C.muted).child(oneLine(e.orders ?? "", 1400)));
  }

  specimenPane(e) {
    return v_flex().w(304).flex_none().h_full().p(12).gap(10)
      .bg(C.screenDeep).border_r(1).border_color(C.lineSoft)
      .child(this.viewport(e, 192, 112))
      .child(v_flex().id("subagent-sheet").flex_1().min_h(0).overflow_y_scrollbar().child(this.sheet(e)));
  }

  specimenRow(e) {
    return h_flex().flex_none().gap(12).items_start()
      .child(div().w(150).flex_none().child(this.viewport(e, 132, 72)))
      .child(v_flex().id("subagent-sheet").flex_1().min_w(0).max_h(132).overflow_y_scrollbar().child(this.sheet(e)));
  }

  // The log, closed by how an OmO sub-agent ended once it has.
  logItems(e) {
    if (!e || e.terminal || !DONE.has(e.status)) return this.log.items;
    const ok = e.status === "completed";
    return [...this.log.items, { kind: "end", ok, text: ok ? "Finished its orders." : oneLine(e.error ?? `Ended: ${e.status}`, 400) }];
  }

  logItem(item, i) {
    if (item.kind === "line") {
      return div().id(`log-${i}`).flex_none().font_family("JetBrains Mono").text_size(11.5).line_height("16px")
        .text_color(C.muted).child(item.text || "\u00a0");
    }
    const tag = { order: ["ORDER", C.lcd, C.ink], said: ["SAID", C.raised, C.cream], move: ["MOVE", C.panel, C.cyan], miss: ["MISS", C.crimson, C.cream],
      end: [item.ok ? "DONE" : "FAINTED", item.ok ? C.green : C.crimson, item.ok ? C.ink : C.cream] }[item.kind];
    return h_flex().id(`log-${i}`).flex_none().gap(8).items_start().py(3)
      .child(div().mt(1).child(this.pill(tag[0], tag[1], tag[2])))
      .when(item.kind === "move", (el) => el.child(div().flex_none().mt(1).font_family(PIXEL).text_size(11).line_height("14px").text_color(C.cyan).child(item.name.toUpperCase())))
      .child(div().flex_1().min_w(0).text_size(12).line_height("16px")
        .text_color(item.kind === "said" || item.kind === "end" ? C.cream : item.kind === "order" ? C.lcd : C.muted).child(item.text));
  }

  render(cx) {
    this.applyReq(shared(REQ), cx);
    const live = this.current();
    const e = live ?? this.entry;
    const gone = Boolean(e) && !live;
    const canTalk = Boolean(this.talkable());
    const lost = Boolean(live?.lost);
    const why = lost ? "It was lost: REVIVE relaunches it" : e?.terminal ? "Its terminal is gone" : e?.inProcess ? "It runs inside its trainer's own session: read it here, talk to it through its trainer" : "It's no longer running";
    const compact = this.width < COMPACT;
    const trainer = shared(REQ)?.trainer;
    const trainerName = agents().find((a) => a.address === trainer)?.space_name ?? "its trainer";
    const [word, led] = e ? this.word(e) : ["NO SIGNAL", C.dim];

    const header = v_flex().flex_none().bg(C.header)
      .child(div().h(2).w_full().bg(C.cyan))
      .child(h_flex().h(40).px(14).gap(8).items_center()
        .child(div().size(26).flex_none().rounded(5).bg(C.surface).border_1().border_color(C.line)
          .flex().items_center().justify_center()
          .child(image(`${ART}/pokeball.svg`).size(16).flex_none()))
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(div().truncate().font_family(PIXEL).text_size(18).line_height("18px").text_color(C.cream)
            .child(e ? `SUB-AGENT / ${e.name.toUpperCase()}` : "SUB-AGENT"))
          .child(div().truncate().text_size(9.5).font_semibold().text_color(C.muted)
            .child(`SILPH OS FIELD MONITOR / SENT OUT BY ${trainerName.toUpperCase()}`)))
        .child(h_flex().flex_none().h(26).px(9).gap(6).items_center().rounded(4).bg(C.surface).border_1().border_color(C.line)
          .child(div().size(7).rounded(4).flex_none().bg(led).when(e?.status === "running", (el) => el.loop("opacity", { from: 0.35, to: 1, period: 900 })))
          .child(div().font_family(PIXEL).text_size(12).text_color(C.cream).child(gone ? "IN ITS BALL" : word))
          .when(Boolean(e?.startedAt), (el) => el.child(div().text_size(10.5).font_semibold().text_color(C.lcd).child(this.stats(e)[0][1]))))
        .when(Boolean(e?.terminal) && !gone && e.live, (el) => el.child(this.softKey("entry-open", "OPEN", "Go to its terminal: its pane, or a peek", () => {
          run("layout.select", { stack: "screen", child: "work-body" });
          if (agents().some((a) => a.address === e.terminal)) run("pane.focus", { terminal: e.terminal });
          else run("terminal.peek", { terminal: e.terminal });
        })))
        .child(this.softKey("entry-trainer", "TRAINER", `Go to ${trainerName}, the agent that sent it out`, () => {
          run("layout.select", { stack: "screen", child: "work-body" });
          if (trainer) run("agent.focus", { terminal: trainer });
        }))
        .child(div().id("entry-close").size(26).flex_none().flex().items_center().justify_center().rounded(4)
          .bg(C.panel).border_1().border_color(C.line).cursor_pointer()
          .tooltip("Return to terminals (Esc); the sub-agent keeps going")
          .hover((el) => el.bg(C.crimson).border_color(C.crimsonHi))
          .on_click(() => this.closeScreen())
          .child(svg("mods/pane/close.svg").size(12).text_color(C.cream))))
      .child(div().h(2).w_full().flex_none().bg(C.lineSoft));

    const talk = h_flex().flex_none().gap(6).items_center()
      .child(h_flex().id("say-field").flex_1().min_w(0).h(30).px(8).items_center().rounded(4)
        .bg(C.screenDeep).border_1().border_color(C.line).opacity(canTalk ? 1 : 0.5)
        .child(Input.new(this.input).flex_1().h_full().text_size(12.5).text_color(C.cream)))
      .child(this.softKey("entry-say", "SAY", canTalk ? "Send this message to the sub-agent (Enter)" : why,
        (_e, cx) => this.say(cx), { primary: true, off: !canTalk || this.sending }))
      .child(this.softKey("entry-stop", "STOP", canTalk ? "Stop its current turn; it stays in the party" : why,
        (_e, cx) => this.stop(cx), { danger: true, off: !canTalk || this.sending }))
      .when(lost, (el) => el.child(this.softKey("entry-revive", "REVIVE", "Relaunch this lost lane with the skill's own herdr-orch relaunch",
        (_e, cx) => this.revive(cx), { primary: true, off: this.sending })));

    const note = div().flex_none().truncate().text_size(11.5).text_color(this.note?.tone ?? C.dim)
      .child(this.note?.text ?? (gone ? "Back in its Pok\u00e9 Ball: it left the party. This entry shows what was last seen."
        : lost ? "The core lost this lane (a reboot, a restart or a signal). REVIVE relaunches it where it stopped."
        : e?.error && DONE.has(e.status) ? `Fainted: ${e.error}`
        : e?.terminal ? "SAY types into its terminal (hc send); STOP presses its stop key (hc interrupt)."
        : e && DONE.has(e.status) ? "Finished sub-agents leave the party after 10 minutes."
        : e?.inProcess ? "It runs inside its trainer's session: SAY and STOP need a sub-agent with its own session host."
        : "Messages reach it as if you typed in its own session."));

    const logPane = v_flex().flex_1().min_w(0).min_h(0).p(12).gap(9).bg(C.surface)
      .when(compact && Boolean(e), (el) => el.child(this.specimenRow(e)))
      .child(this.section("FIELD LOG", div().flex_none().font_family(PIXEL).text_size(10).line_height("10px").text_color(C.dim).child(String(this.log.items.length))))
      .child(v_flex().id("field-log").flex_1().min_h(0).px(10).py(6).rounded(6).bg(C.screenDeep).border_1().border_color(C.lineSoft)
        .overflow_y_scrollbar().track_scroll(this.scroll)
        .when(!this.logItems(e).length, (el) => el.child(div().py(6).text_size(12).text_color(C.dim).child("Nothing in the log yet.")))
        .children(this.logItems(e).map((item, i) => this.logItem(item, i))))
      .child(talk)
      .child(note);

    return v_flex().id("pokedex-subagent").size_full().min_w(0).min_h(0).overflow_hidden()
      .bg(C.surface).text_color(C.cream).font_family("Geist")
      .track_focus(this.handle)
      .on_size_change((size, cx) => {
        this.width = size.width / (Number(settings().zoom) || 1);
        cx.notify();
      })
      .on_key_down((ev, cx) => {
        if (ev.keystroke !== "escape") return;
        this.closeScreen();
        cx.stop_propagation();
      })
      .child(header)
      .child(!e
        ? v_flex().flex_1().items_center().justify_center().gap(8)
          .child(image(`${ART}/pokeball.svg`).size(40))
          .child(div().font_family(PIXEL).text_size(13).text_color(C.lcd).child("NO DATA"))
          .child(div().text_size(12).text_color(C.muted).child("Pick a sub-agent in the agents deck to see its entry."))
        : h_flex().flex_1().w_full().min_h(0).min_w(0).items_stretch()
          .when(!compact, (el) => el.child(this.specimenPane(e)))
          .child(logPane));
  }
}
