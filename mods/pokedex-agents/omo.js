// OmO sub-agents. OmO's `task` tool runs its children inside OmO's own processes, so Herdr never
// sees them as terminals (they have no `parent` in terminals()). OmO keeps a record of each one in
// a task store instead: ~/.omo/agent/rpc/task-stores.json lists the stores, and every store holds
// tasks/<task id>.json (the record), logs/<task id>.jsonl (its activity) and the child's own session
// transcript. This reads the records and ties each child to the Herdr agent whose OmO session
// started it: hc get <agent> gives the agent's process, and OmO's session-spawns/<pid>.json files
// map that process to its session ids.
import { readTextFile, hc, home } from "herdr";
import { readdir } from "fs/promises";
import { nameOf } from "./game.js";

// Published for the agents deck and the pokedex-subagents entry window.
export const OMO = "pokedex.omo";
// A finished child stays in the deck this long, so its result can still be read.
export const GRACE_MS = 10 * 60000;
const DONE = new Set(["completed", "failed", "cancelled", "lost", "killed", "error"]);
// Records of children finished long ago are re-read this rarely (a task_send can revive one), and
// not at all once they are a day old: OmO never prunes its stores, so they only grow.
const OLD_EVERY_MS = 10 * 60000;
const FORGET_MS = 24 * 3600000;
const PID_EVERY_MS = 30000;

// Each sub-agent appears as the Gen 1 Pokemon of its role: category or subagent type.
const SPECIES = {
  quick: 135, // Jolteon: fast
  "deep-low": 117, // Seadra: goes deep
  "deep-high": 130, // Gyarados: goes deeper
  ultrabrain: 65, // Alakazam
  architect: 68, // Machamp: builds
  artistry: 122, // Mr. Mime
  "visual-engineering": 132, // Ditto: reshapes anything
  writing: 83, // Farfetch'd: carries a quill
  "unspecified-high": 59, // Arcanine
  "unspecified-low": 58, // Growlithe
  explore: 41, // Zubat: scouts the cave
  librarian: 63, // Abra: fetches from afar
};
export function speciesOf(role) {
  const r = String(role ?? "").toLowerCase();
  if (SPECIES[r]) return SPECIES[r];
  if (r.includes("review")) return 64; // Kadabra
  if (r.includes("plan")) return 97; // Hypno
  if (r.includes("qa")) return 81; // Magnemite
  return 133; // Eevee: adapts to anything
}

const agentDir = () => `${home()}/.omo/agent`;
const parse = (text) => { try { return text ? JSON.parse(text) : null; } catch { return null; } };
const at = (iso) => (iso ? Date.parse(iso) || null : null);

function entry(rec, transcript, taskLog = null) {
  const role = rec.subagent_type ?? rec.agent_type ?? rec.category ?? null;
  const species = speciesOf(role);
  return {
    id: rec.task_id,
    name: rec.name || rec.description || rec.task_id,
    summary: rec.task_summary ?? rec.description ?? null,
    role,
    species,
    speciesName: nameOf(species),
    model: rec.effective_model?.display ?? rec.resolved_model?.display ?? rec.model ?? null,
    status: rec.status,
    done: DONE.has(rec.status),
    error: rec.error_message ?? null,
    depth: rec.depth ?? 1,
    parentSession: rec.parent_session_id ?? null,
    rootSession: rec.root_session_id ?? null,
    session: rec.child_session_id ?? null,
    hostPid: rec.host_pid ?? null,
    orders: rec.spawn_spec?.prompt?.replace(/<([A-Za-z_]+)(\s[^>]*)?>[\s\S]*?<\/\1>/g, "").trim() || null,
    startedAt: at(rec.started_at) ?? at(rec.created_at),
    endedAt: at(rec.terminal_at),
    stats: rec.run_stats ?? null,
    socket: rec.host_session?.socket ?? null,
    inProcess: rec.execution_mode === "in-process",
    transcript,
    taskLog,
  };
}

// A child run on a session host names its transcript; one run inside its parent's process keeps it
// in the store, under children/<id>/sessions/<id>/.
async function transcriptOf(rec, store) {
  if (rec.host_session?.session_path) return rec.host_session.session_path;
  const dir = `${store}/children/${rec.task_id}/sessions/${rec.task_id}`;
  try {
    const name = (await readdir(dir)).filter((n) => n.endsWith(".jsonl")).sort().pop();
    return name ? `${dir}/${name}` : null;
  } catch {
    return null;
  }
}

export class OmoParty {
  constructor() {
    this.records = new Map(); // record path -> { entry, readAt }
    this.pids = new Map(); // agent address -> { pid, readAt }
    this.spawns = new Map(); // session-spawns file -> { hostPid, sessionId }, written once per session
    this.logged = new Set(); // problems already logged once
  }

  logOnce(key, message) {
    if (this.logged.has(key)) return;
    this.logged.add(key);
    console.log(`pokedex-agents: ${message}`);
  }

  // The stores OmO knows, [] when it has none, or null when the index can't be read right now.
  async stores() {
    let text;
    try { text = await readTextFile(`${agentDir()}/rpc/task-stores.json`); } catch { return null; }
    if (text == null) return [];
    const index = parse(text);
    return index ? Object.keys(index.stores ?? {}) : null;
  }

  // Every child worth showing: running, or finished within GRACE_MS.
  async children(now) {
    const stores = await this.stores();
    const seen = new Set(stores ? [] : this.records.keys());
    for (const store of stores ?? []) {
      let names;
      try {
        names = await readdir(`${store}/tasks`);
      } catch {
        for (const path of this.records.keys()) if (path.startsWith(`${store}/tasks/`)) seen.add(path);
        continue;
      }
      for (const name of names) {
        if (!name.endsWith(".json")) continue;
        const path = `${store}/tasks/${name}`;
        seen.add(path);
        const known = this.records.get(path);
        if (known?.old && (now - known.endedAt > FORGET_MS || now - known.readAt < OLD_EVERY_MS)) continue;
        const rec = parse(await readTextFile(path).catch(() => null));
        if (!rec?.task_id) continue;
        const endedAt = at(rec.terminal_at) ?? 0;
        // A child out of its grace period keeps only what decides when to look at it again.
        if (DONE.has(rec.status) && now - endedAt > GRACE_MS) this.records.set(path, { old: true, endedAt, readAt: now });
        else this.records.set(path, { entry: entry(rec, await transcriptOf(rec, store), `${store}/logs/${rec.task_id}.jsonl`), readAt: now });
      }
    }
    for (const path of this.records.keys()) if (!seen.has(path)) this.records.delete(path);
    return [...this.records.values()].filter((r) => r.entry).map((r) => r.entry);
  }

  // The OmO sessions each OmO agent's process has run: address -> Set of session ids.
  async sessions(list, now) {
    const omo = list.filter((a) => !a.address.includes("/") && (a.app === "omo" || a.program?.key === "omo"));
    for (const a of omo) {
      const known = this.pids.get(a.address);
      if (known && now - known.readAt < PID_EVERY_MS) continue;
      let pid = null;
      try {
        const r = await hc(["get", a.address, "--json"]);
        if (r.code === 0) pid = parse(r.stdout)?.foreground?.pid ?? null;
        else this.logOnce(`hc:${a.address}`, `hc get ${a.address} failed: ${r.stderr.trim() || `exit ${r.code}`}`);
      } catch (error) {
        this.logOnce(`hc:${a.address}`, `hc get ${a.address} failed: ${error}`);
      }
      this.pids.set(a.address, { pid, readAt: now });
    }
    for (const address of this.pids.keys()) if (!omo.some((a) => a.address === address)) this.pids.delete(address);
    const dir = `${agentDir()}/session-spawns`;
    try {
      const names = new Set(await readdir(dir));
      for (const name of this.spawns.keys()) if (!names.has(name)) this.spawns.delete(name);
      for (const name of names) {
        if (this.spawns.has(name)) continue;
        const s = parse(await readTextFile(`${dir}/${name}`).catch(() => null));
        if (s?.hostPid && s.sessionId) this.spawns.set(name, { hostPid: s.hostPid, sessionId: s.sessionId });
      }
    } catch (error) {
      this.logOnce("spawns", `OmO sessions not read from ${dir}: ${error}`);
    }
    const byPid = new Map();
    for (const { hostPid, sessionId } of this.spawns.values()) {
      if (!byPid.has(hostPid)) byPid.set(hostPid, new Set());
      byPid.get(hostPid).add(sessionId);
    }
    const out = new Map();
    for (const [address, { pid }] of this.pids) if (pid) out.set(address, { pid, sessions: byPid.get(pid) ?? new Set() });
    return out;
  }

  // address -> its children in tree order, each with `level` (0 = started by the agent itself).
  async party(list, now) {
    const [children, sessions] = await Promise.all([this.children(now), this.sessions(list, now)]);
    const out = {};
    for (const [address, { pid, sessions: mine }] of sessions) {
      const tree = children.filter((c) => mine.has(c.rootSession) || (c.depth === 1 && c.hostPid === pid));
      if (!tree.length) continue;
      const roots = new Set(tree.map((c) => c.rootSession));
      const ordered = [];
      const walk = (parent, depth) => {
        for (const c of tree.filter((x) => x.parentSession === parent).sort((x, y) => (x.startedAt ?? 0) - (y.startedAt ?? 0))) {
          ordered.push({ ...c, level: depth });
          if (c.session) walk(c.session, depth + 1);
        }
      };
      for (const root of roots) walk(root, 0);
      const placed = new Set(ordered.map((c) => c.id));
      for (const c of tree) if (!placed.has(c.id)) ordered.push({ ...c, level: 0 });
      if (ordered.length) out[address] = ordered;
    }
    // Ties rely on the agent's foreground pid being the process hosting its OmO sessions; a wrapper in
    // between would hide the whole party, so name a running child that no agent here claims, once.
    const claimed = new Set(Object.values(out).flat().map((c) => c.id));
    for (const c of children) {
      if (!c.done && c.depth === 1 && !claimed.has(c.id)) this.logOnce(`orphan:${c.id}`, `OmO sub-agent ${c.id} matches no OmO agent here (its host pid is ${c.hostPid})`);
    }
    return out;
  }
}
