// The Pokedex agents server (its own repo, pokedex-agents-server; http://127.0.0.1:7151 unless its config says otherwise) owns the game: every change
// goes through call(). pokedex-agents keeps Herdr's shared state a mirror of it (mirror()), so
// game() and shared("pokedex.*") read as before in every mod. Copied to each mod by scripts/sync-game.sh.
import { WebSocket } from "websocket";
import { shared, setShared, notify, exec, agents, playSound, window } from "herdr";
import { shouldAlert, quests, liveStreak, liveWeek, gymView, OPTIONS, RULES_VERSION, KEYS as KEY_MAP, LABELS } from "./game.js";

// The server's address: its port from POKEDEX_PORT, else "port" in config.json in its state folder
// (as the server reads it), else 7151. Read once per copy of this file.
let address = null;
export function server() {
  address ??= exec("sh", ["-c", 'echo "${POKEDEX_PORT:-}"; cat "${POKEDEX_STATE:-${XDG_STATE_HOME:-$HOME/.local/state}/pokedex-agents-server}/config.json" 2>/dev/null'], { timeout: 5000 })
    .then((r) => {
      const [env, ...config] = r.stdout.split("\n");
      let port = Number(env);
      if (!port) try { port = Number(JSON.parse(config.join("\n")).port); } catch {}
      return `127.0.0.1:${port || 7151}`;
    })
    .catch(() => "127.0.0.1:7151");
  return address;
}
// Set once Herdr's own save was merged into the server's (or there was none), so it never is again.
const HERDR_MERGED = "pokedex.herdrMerged";
const KEYS = ["pokedex.game", "pokedex.caught", "pokedex.partners", "pokedex.projects"];
// Mirrored too, but never merged: the options belong to the server's save; the readable key -> saved
// key and saved key -> label maps are kept on this machine by the server (see game.js).
const MIRRORED = [...KEYS, OPTIONS, KEY_MAP, LABELS];

// What the server computed from its clock (today's quests, the live streak, the week), mirrored here: drawn as
// sent, so an older or newer copy of the rules in a mod never shows different ones. An older server
// sends none, and the mod's own copy is used.
export const VIEW = "pokedex.view";
export const questsNow = (g) => shared(VIEW)?.quests ?? quests(g);
export const streakNow = (g) => shared(VIEW)?.streak ?? liveStreak(g);
// The active days among the last 7: shown out of STREAK_NEED while the streak is 0.
export const weekNow = (g) => shared(VIEW)?.week ?? liveWeek(g);
// The open gym and the Elite Four's week, with progress (see gymView in game.js).
export const gymNow = (g) => shared(VIEW)?.gym ?? gymView(g);
// The server's rules version when it differs from this copy's (time to run scripts/sync-game.sh).
export const rulesMismatch = () => { const v = shared(VIEW); return v && v.rules !== RULES_VERSION ? v.rules : null; };

function applyState(state) {
  for (const key of MIRRORED) {
    const value = state.shared[key];
    if (value !== undefined && JSON.stringify(value) !== JSON.stringify(shared(key))) setShared(key, value);
  }
  if (state.view && JSON.stringify(state.view) !== JSON.stringify(shared(VIEW))) setShared(VIEW, state.view);
}

// A party editor needs an acknowledged snapshot even if the live feed is behind.
export async function syncState() {
  const response = await fetch(`http://${await server()}/state`);
  if (!response.ok) throw new Error("Could not load the current Pokedex save.");
  const state = await response.json();
  // The live mirror still owns the one-time migration of older local saves.
  if (shared(HERDR_MERGED) === true) applyState(state);
  return state.shared;
}

// One request; throws only when the server can't be reached.
async function post(action, args, at) {
  const res = await fetch(`http://${await server()}/call`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args, origin: "herdr", ...(at ? { at } : {}) }),
  });
  return res.json();
}
// Resolves with the action's value; rejects with the server's error, or when it is down.
export async function call(action, ...args) {
  let r;
  try {
    r = await post(action, args);
  } catch (error) {
    throw new Error(`Pokedex server not reachable: ${error}`);
  }
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

// --- What agents did, kept when the server can't be reached. Each report carries when it happened;
// one the server can't take now waits in this mod's localStorage and is sent once the server is back,
// oldest first (the server counts it on its own day). A report never overtakes an older one still
// waiting, so a commit follows its turn.
const EVENTS = new Set(["taskFinished", "subTaskFinished", "unblocked", "result"]);
const outbox = () => { try { return JSON.parse(localStorage.getItem("outbox") ?? "[]"); } catch { return []; } };
const keep = (box) => (box.length ? localStorage.setItem("outbox", JSON.stringify(box)) : localStorage.removeItem("outbox"));
let flushing = null;
// Sends what waits, oldest first, until it's all sent or the server is still out of reach.
export function flushOutbox() {
  flushing ??= (async () => {
    for (let box = outbox(); box.length; box = outbox()) {
      const e = box[0];
      let r;
      try { r = await post(e.action, e.args, e.at); } catch { return; }
      if (!r.ok) console.log(`pokedex: queued ${e.action} refused: ${r.error}`);
      keep(outbox().slice(1));
    }
  })().finally(() => { flushing = null; });
  return flushing;
}
async function report(action, args) {
  const e = { action, args, at: Date.now() };
  await flushOutbox();
  if (outbox().length) return void keep([...outbox(), e]);
  let r;
  try {
    r = await post(action, args, e.at);
  } catch {
    return void keep([...outbox(), e]); // the mirror restarts the server and flushes once it's back
  }
  if (!r.ok) throw new Error(r.error);
  return r.value;
}
// Shares progress on X: the server puts the card image on the clipboard, and X's compose
// window opens with the post's text. Resolves with the message to show.
export async function shareOnX() {
  let r;
  try {
    r = await (await fetch(`http://${await server()}/share`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).json();
  } catch (error) {
    throw new Error(`Pokedex server not reachable: ${error}`);
  }
  if (!r.ok) throw new Error(r.error);
  const platform = window().platform;
  if (platform === "macos") await exec("open", [r.url], { timeout: 5000 });
  else if (platform === "windows") await exec("cmd", ["/c", "start", "", r.url], { timeout: 5000 });
  // WSL has no xdg-open by default: wslview, else Windows' own opener.
  else await exec("sh", ["-c", 'xdg-open "$1" || wslview "$1" || explorer.exe "$1"', "sh", r.url], { timeout: 5000 });
  const paste = platform === "macos" ? "⌘V" : "Ctrl+V";
  return r.copied ? `Card copied: paste it into the post (${paste})` : `X opened; attach the card from ${r.card}`;
}

// For changes nobody waits on: a failure is logged, not thrown. Agent reports are queued while the
// server is out of reach.
export const send = (action, ...args) => (EVENTS.has(action) ? report(action, args) : call(action, ...args))
  .catch((error) => console.log(`pokedex: ${action} failed: ${error.message}`));

// A server that isn't running is started from where it is installed: $POKEDEX_SERVER_DIR, else
// ~/.local/share/pokedex-agents-server, else ~/workspace-perso/pokedex-agents-server. A second
// copy exits at once, so Herdr and Rex starting it together is fine.
async function startServer() {
  const script = `for d in "$POKEDEX_SERVER_DIR" "$HOME/.local/share/pokedex-agents-server" "$HOME/workspace-perso/pokedex-agents-server"; do
    if [ -n "$d" ] && [ -f "$d/bin/pokedex-agents-server.js" ]; then
      mkdir -p "$HOME/.local/state/pokedex-agents-server"
      nohup "$(command -v bun || echo "$HOME/.bun/bin/bun")" "$d/bin/pokedex-agents-server.js" >> "$HOME/.local/state/pokedex-agents-server/server.log" 2>&1 &
      exit 0
    fi
  done
  echo "pokedex-agents-server not installed" >&2; exit 1`;
  const r = await exec("sh", ["-lc", script], { timeout: 5000 });
  if (r.code !== 0) throw new Error(r.stderr.trim() || `exit ${r.code}`);
}

// Follows /ws for as long as `cx` lives: each state the server sends is written into Herdr's
// shared state (only the keys that changed, so mods redraw only on real news), and news this app
// caused is shown as a toast. Quiet news (level-ups, items, quests) is never shown; a new wild Pokemon
// only when shouldAlert() allows it for the agents busy right now (else it just waits in the tall grass). On the first state it merges Herdr's old save into the server's, once.
// The server is started only when it can't be reached; any other failure just backs off.
export async function mirror(cx) {
  const since = Date.now();
  let shown = since, tries = 0, merged = false, started = false;
  for (;;) {
    let ws;
    try {
      ws = await WebSocket.connect(`ws://${await server()}/ws`);
    } catch (error) {
      tries++;
      if (!started) { // once until a state is mirrored again
        started = true;
        console.log(`pokedex: server not reachable (${error}); starting it`);
        try { await startServer(); } catch (e) { console.log(`pokedex: could not start the server: ${e}`); }
      }
      await cx.sleep(Math.min(10000, 1000 * tries));
      continue;
    }
    try {
      flushOutbox(); // reports queued while it was out of reach
      for (;;) {
        const msg = await ws.read();
        const state = JSON.parse(typeof msg === "string" ? msg : new TextDecoder().decode(msg));
        if (!merged) {
          // Done before: flagged here, recorded by the server, or Herdr already holds keys only the
          // mirror writes (so its save is a copy of the server's, which must never be added again).
          const done = shared(HERDR_MERGED) === true || (state.shared["pokedex.merged"] ?? []).includes("herdr")
            || shared(VIEW) != null || shared(KEY_MAP) != null;
          const mine = Object.fromEntries(KEYS.map((k) => [k, shared(k)]).filter(([, v]) => v != null));
          if (!done && Object.keys(mine).length) {
            await call("merge", "herdr", mine); // throws until it succeeds: nothing is mirrored before
            setShared(HERDR_MERGED, true);
            merged = true;
            continue; // the merged state comes next
          }
          if (shared(HERDR_MERGED) !== true) setShared(HERDR_MERGED, true);
          merged = true;
        }
        tries = 0;
        started = false;
        applyState(state);
        for (const n of state.notes ?? []) {
          if (n.origin !== "herdr" || n.at <= shown) continue;
          shown = n.at;
          // A jingle the server couldn't play itself (no afplay off macOS).
          if (n.sound === "evolve.mp3" || n.sound === "badge.mp3") playSound(`mods/pokedex-agents/sounds/${n.sound}`);
          if (n.quiet) continue;
          if (n.encounter && !shouldAlert(agents().filter((a) => a.status === "working").length)) continue;
          notify({ title: n.title, body: n.body, level: n.level, icon: n.icon ?? undefined, action: n.action ?? undefined, timeout: n.timeout ?? undefined });
        }
        cx.notify();
      }
    } catch (error) {
      tries++; // connected, then failed (dropped, refused, bad state): back off, never start another server
      console.log(`pokedex: server connection lost (${error})`);
    }
    await cx.sleep(Math.min(10000, 1000 * Math.max(1, tries)));
  }
}
