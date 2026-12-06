// herdr-neon-ulw lanes. The skill's orchestrator starts each lane with `herdr-orch.mjs dispatch`: an hc
// terminal labelled ulw.slug (the run), ulw.lane, ulw.role, ulw.family, ulw.dispatch (d1, d2...) and
// ulw.root (the repo that holds the run's state). terminals() describes the live ones it lists. A lane
// the core lost (a reboot, a core restart, a death by signal) is finished and no longer listed, and a
// lane on a machine Herdr isn't following may never be: the skill's own `herdr-orch.mjs status` tells
// about those. Which lanes are lost is its call alone (`next: "relaunch-lost"`), used as given and never
// worked out again from a terminal's fields.
import { exec, home } from "herdr";

// Published for the party popup and the pokedex-subagents entry: the lanes terminals() can't describe,
// terminal -> { slug, lane, role, family, dispatch, root, name, cwd, parent, machine, live, lost, report }.
export const LANES = "pokedex.lanes";
// One `status` per run (slug + root), at most this often.
export const EVERY_MS = 10000;
const STATUS_TIMEOUT_MS = 20000;
// Failed answers in a row before a run is given up on: forgotten when no live terminal names it, else
// asked only once in as many turns.
const GIVE_UP = 6;
const script = () => `${home()}/.gemini/config/skills/herdr-neon-ulw/scripts/herdr-orch.mjs`;

// Each lane appears as the Gen 1 Pokemon of its role. ulw.role is free text, so a word starting like one
// of these decides, the narrower jobs first ("security-review" is security).
const ROLE_SPECIES = [
  [["secur", "risk"], 24], // Arbok
  [["test", "qa", "verif"], 81], // Magnemite
  [["merg", "integr"], 143], // Snorlax
  [["review"], 64], // Kadabra
  [["recon", "scout", "explor"], 41], // Zubat: scouts the cave
  [["impl", "build", "fix"], 68], // Machamp: builds
];
// The species of a lane's role, or null when the role names none of them.
export function laneSpecies(role) {
  const words = String(role ?? "").toLowerCase().split(/[^a-z0-9]+/);
  return ROLE_SPECIES.find(([starts]) => words.some((w) => starts.some((s) => w.startsWith(s))))?.[1] ?? null;
}

// The lane a terminal is, from its labels; null for any other terminal. A lane dispatched before ulw.root
// existed falls back to its folder: the repo itself, or a worktree the skill made under its .herdr-orch.
export function laneOf(t) {
  const l = t.labels ?? {};
  if (!l["ulw.slug"] || !l["ulw.lane"]) return null;
  return {
    slug: l["ulw.slug"], lane: l["ulw.lane"], role: l["ulw.role"] ?? null, family: l["ulw.family"] ?? null,
    dispatch: l["ulw.dispatch"] ?? null, root: l["ulw.root"] || (t.cwd ?? "").split("/.herdr-orch/")[0] || null,
  };
}

// How a lane is named: its run, its lane and which attempt this is. Under its run's header, the lane alone.
export const laneName = (l, short = false) => `${short ? "" : `${l.slug} \u00b7 `}${l.lane}${l.dispatch ? ` (${l.dispatch})` : ""}`;

// terminals() plus one row per published lane it doesn't list, shaped like a row of its own.
export function withLanes(all, lanes) {
  const listed = new Set(all.map((t) => t.address));
  const unlisted = Object.entries(lanes).filter(([address]) => !listed.has(address)).map(([address, l]) => ({
    address, parent: l.parent, state: l.live ? "live" : "finished", name: l.name, cwd: l.cwd,
    status: l.report?.state ?? null, report: l.report,
    labels: { "ulw.slug": l.slug, "ulw.lane": l.lane, "ulw.role": l.role, "ulw.family": l.family, "ulw.dispatch": l.dispatch, "ulw.root": l.root },
  }));
  return unlisted.length ? [...all, ...unlisted] : all;
}

const key = (run) => `${run.slug}\u0000${run.root}`;
const parse = (text) => { try { return text ? JSON.parse(text) : null; } catch { return null; } };

export class LaneWatch {
  constructor() {
    // key -> { slug, root, rows: the status rows to publish, fails }. A run whose lanes are all lost has
    // no live terminal left to name it, so the runs are remembered across reloads and restarts.
    this.saved = localStorage.getItem("lanes") ?? "[]";
    this.runs = new Map((parse(this.saved) ?? []).filter((run) => run?.slug && run.root)
      .map(({ slug, root }) => [key({ slug, root }), { slug, root, rows: [], fails: 0 }]));
    this.turn = 0;
    this.logged = new Set();
  }

  logOnce(k, message) {
    if (this.logged.has(k)) return;
    this.logged.add(k);
    console.log(`pokedex-agents: ${message}`);
  }

  remember() {
    const runs = JSON.stringify([...this.runs.values()].map(({ slug, root }) => ({ slug, root })));
    if (runs === this.saved) return;
    this.saved = runs;
    if (this.runs.size) localStorage.setItem("lanes", runs);
    else localStorage.removeItem("lanes");
  }

  // One run's `status`, or null when it can't be read right now.
  async status(run) {
    try {
      const r = await exec("node", [script(), "status", "--slug", run.slug, "--cwd", run.root], { timeout: STATUS_TIMEOUT_MS });
      const answer = parse(r.stdout);
      if (r.code === 0 && answer?.ok && Array.isArray(answer.terminals)) return answer;
      const error = parse(r.stderr)?.error;
      this.logOnce(`status:${key(run)}`, `herdr-orch status of ${run.slug} failed: ${error ? `${error.code}: ${error.message}` : r.stderr.trim() || `exit ${r.code}`}`);
    } catch (error) {
      this.logOnce(`status:${key(run)}`, `herdr-orch status of ${run.slug} not run: ${error}`);
    }
    return null;
  }

  // The lanes terminals() can't describe right now, as LANES publishes them: the lost ones, and the live
  // ones it doesn't list. Asks nothing while no run is known.
  async read(all) {
    const listed = new Set(all.map((t) => t.address));
    const named = new Set();
    for (const t of all) {
      const l = t.state === "live" ? laneOf(t) : null;
      if (!l?.root) continue;
      named.add(key(l));
      if (!this.runs.has(key(l))) this.runs.set(key(l), { slug: l.slug, root: l.root, rows: [], fails: 0 });
    }
    this.turn++;
    for (const [k, run] of this.runs) {
      if (run.fails >= GIVE_UP && this.turn % GIVE_UP) continue;
      const answer = await this.status(run);
      if (answer) {
        run.rows = answer.terminals.filter((t) => t.next === "relaunch-lost" || (t.state === "live" && !listed.has(t.terminal)));
        run.fails = 0;
      } else run.fails++;
      // Nothing left to show or to wait for: every lane ended or was revived, or the run was torn down.
      if (!named.has(k) && (answer ? !run.rows.length : run.fails >= GIVE_UP)) this.runs.delete(k);
    }
    this.remember();
    const out = {};
    for (const run of this.runs.values()) {
      for (const t of run.rows) {
        out[t.terminal] = { slug: run.slug, lane: t.lane, role: t.role ?? null, family: t.family ?? null, dispatch: t.dispatchId ?? null,
          root: run.root, name: t.name ?? null, cwd: t.cwd ?? null, parent: t.parent ?? null, machine: t.machine ?? null,
          live: t.state === "live", lost: t.next === "relaunch-lost", report: t.report ?? null };
      }
    }
    return out;
  }
}
