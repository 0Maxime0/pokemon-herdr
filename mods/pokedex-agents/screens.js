// The Pokedex screen stack (`screen` in the layout): which child shows, and requests for the collection and
// a sub-agent's entry.
import { layout, run, shared, setShared } from "herdr";

// A sub-agent's entry shows on the Pokedex screen (pokedex-subagents in `subagent-screen`), one at a time.
export const SUBAGENT_REQ = "pokedex.subagent.req";
export const entryShown = (c) => activeScreen() === "subagent-screen" && shared(SUBAGENT_REQ)?.task === c.id;

export function openEntry(c, trainer) {
  if (entryShown(c)) return showWorkspaceScreen();
  // A terminal sub-agent isn't in shared(OMO): the entry gets what it needs to draw it, and reads the rest from hc.
  const member = c.terminal ? { terminal: c.terminal, name: c.name, role: c.role, species: c.species, speciesName: c.speciesName, level: c.level, lane: c.lane ?? null } : null;
  setShared(SUBAGENT_REQ, { seq: Date.now(), task: c.id, trainer, member, returnTo: "work-body" });
  run("layout.select", { stack: "screen", child: "subagent-screen" });
}

export function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

export function activeScreen() {
  const root = layout();
  return find(root?.root ?? root, "screen")?.active ?? "work-body";
}

export function showWorkspaceScreen() {
  if (activeScreen() !== "work-body") run("layout.select", { stack: "screen", child: "work-body" });
}

export function openCollection(req = {}) {
  setShared("pokedex.collection.req", { seq: Date.now(), returnTo: "work-body", ...req });
  run("layout.select", { stack: "screen", child: "collection-screen" });
}

export function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 308) : 76 });
}
