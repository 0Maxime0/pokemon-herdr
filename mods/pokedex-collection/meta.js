// Authentic Gen 1 (Red/Blue/Yellow) Kanto species metadata:
// elemental types, classic Pokedex categories, and evolution families.

export const TYPE_STYLE = {
  GRASS:    { bg: "#1c4028", border: "#4ce68a", text: "#7ff2ab", bar: "#4ce68a" },
  POISON:   { bg: "#311c42", border: "#b975f0", text: "#d7adff", bar: "#b975f0" },
  FIRE:     { bg: "#421d18", border: "#ff6b4a", text: "#ff9e85", bar: "#ff6b4a" },
  FLYING:   { bg: "#212e47", border: "#7cb4ff", text: "#b0d4ff", bar: "#7cb4ff" },
  WATER:    { bg: "#133145", border: "#2cc8ff", text: "#85e0ff", bar: "#2cc8ff" },
  BUG:      { bg: "#2d3b17", border: "#a3d944", text: "#c9f07a", bar: "#a3d944" },
  NORMAL:   { bg: "#2e322e", border: "#b8bfae", text: "#dde3d5", bar: "#b8bfae" },
  ELECTRIC: { bg: "#3d3312", border: "#ffc845", text: "#ffe082", bar: "#ffc845" },
  GROUND:   { bg: "#3b2c1a", border: "#d9a55b", text: "#f0c98d", bar: "#d9a55b" },
  FIGHTING: { bg: "#421c1f", border: "#e05a5a", text: "#ff9999", bar: "#e05a5a" },
  PSYCHIC:  { bg: "#421831", border: "#ff66aa", text: "#ffa3cc", bar: "#ff66aa" },
  ROCK:     { bg: "#332c20", border: "#bda873", text: "#dfd0a6", bar: "#bda873" },
  ICE:      { bg: "#143840", border: "#6be8f2", text: "#b3f7fc", bar: "#6be8f2" },
  GHOST:    { bg: "#271c3d", border: "#9a7af0", text: "#c5b0ff", bar: "#9a7af0" },
  DRAGON:   { bg: "#1f244d", border: "#7885ff", text: "#b3bcff", bar: "#7885ff" },
};

// Exact Gen 1 types (index 1..151)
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

// Classic Gen 1 species categories (index 1..151)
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

// Evolution chains (mirrors game.js EVOLVE and ITEM_EVOLVE without modifying game.js)
const CHAINS = [
  [{ id: 1 }, { id: 2, via: "Lv16" }, { id: 3, via: "Lv32" }],
  [{ id: 4 }, { id: 5, via: "Lv16" }, { id: 6, via: "Lv36" }],
  [{ id: 7 }, { id: 8, via: "Lv16" }, { id: 9, via: "Lv36" }],
  [{ id: 10 }, { id: 11, via: "Lv7" }, { id: 12, via: "Lv10" }],
  [{ id: 13 }, { id: 14, via: "Lv7" }, { id: 15, via: "Lv10" }],
  [{ id: 16 }, { id: 17, via: "Lv18" }, { id: 18, via: "Lv36" }],
  [{ id: 19 }, { id: 20, via: "Lv20" }],
  [{ id: 21 }, { id: 22, via: "Lv20" }],
  [{ id: 23 }, { id: 24, via: "Lv22" }],
  [{ id: 25 }, { id: 26, via: "Thunder" }],
  [{ id: 27 }, { id: 28, via: "Lv22" }],
  [{ id: 29 }, { id: 30, via: "Lv16" }, { id: 31, via: "Moon" }],
  [{ id: 32 }, { id: 33, via: "Lv16" }, { id: 34, via: "Moon" }],
  [{ id: 35 }, { id: 36, via: "Moon" }],
  [{ id: 37 }, { id: 38, via: "Fire" }],
  [{ id: 39 }, { id: 40, via: "Moon" }],
  [{ id: 41 }, { id: 42, via: "Lv22" }],
  [{ id: 43 }, { id: 44, via: "Lv21" }, { id: 45, via: "Leaf" }],
  [{ id: 46 }, { id: 47, via: "Lv24" }],
  [{ id: 48 }, { id: 49, via: "Lv31" }],
  [{ id: 50 }, { id: 51, via: "Lv26" }],
  [{ id: 52 }, { id: 53, via: "Lv28" }],
  [{ id: 54 }, { id: 55, via: "Lv33" }],
  [{ id: 56 }, { id: 57, via: "Lv28" }],
  [{ id: 58 }, { id: 59, via: "Fire" }],
  [{ id: 60 }, { id: 61, via: "Lv25" }, { id: 62, via: "Water" }],
  [{ id: 63 }, { id: 64, via: "Lv16" }, { id: 65, via: "Link" }],
  [{ id: 66 }, { id: 67, via: "Lv28" }, { id: 68, via: "Link" }],
  [{ id: 69 }, { id: 70, via: "Lv21" }, { id: 71, via: "Leaf" }],
  [{ id: 72 }, { id: 73, via: "Lv30" }],
  [{ id: 74 }, { id: 75, via: "Lv25" }, { id: 76, via: "Link" }],
  [{ id: 77 }, { id: 78, via: "Lv40" }],
  [{ id: 79 }, { id: 80, via: "Lv37" }],
  [{ id: 81 }, { id: 82, via: "Lv30" }],
  [{ id: 84 }, { id: 85, via: "Lv31" }],
  [{ id: 86 }, { id: 87, via: "Lv34" }],
  [{ id: 88 }, { id: 89, via: "Lv38" }],
  [{ id: 90 }, { id: 91, via: "Water" }],
  [{ id: 92 }, { id: 93, via: "Lv25" }, { id: 94, via: "Link" }],
  [{ id: 96 }, { id: 97, via: "Lv26" }],
  [{ id: 98 }, { id: 99, via: "Lv28" }],
  [{ id: 100 }, { id: 101, via: "Lv30" }],
  [{ id: 102 }, { id: 103, via: "Leaf" }],
  [{ id: 104 }, { id: 105, via: "Lv28" }],
  [{ id: 109 }, { id: 110, via: "Lv35" }],
  [{ id: 111 }, { id: 112, via: "Lv42" }],
  [{ id: 116 }, { id: 117, via: "Lv32" }],
  [{ id: 118 }, { id: 119, via: "Lv33" }],
  [{ id: 120 }, { id: 121, via: "Water" }],
  [{ id: 129 }, { id: 130, via: "Lv20" }],
  [{ id: 133 }, { id: 134, via: "Water" }, { id: 135, via: "Thunder" }, { id: 136, via: "Fire" }],
  [{ id: 138 }, { id: 139, via: "Lv40" }],
  [{ id: 140 }, { id: 141, via: "Lv40" }],
  [{ id: 147 }, { id: 148, via: "Lv30" }, { id: 149, via: "Lv55" }],
];

const CHAIN_MAP = new Map();
for (const chain of CHAINS) {
  for (const step of chain) CHAIN_MAP.set(step.id, chain);
}

export const LEGENDARY_HINT = {
  144: "Milestone encounter: complete 3 weekly quests in a row.",
  145: "Milestone encounter: complete 3 weekly quests in a row.",
  146: "Milestone encounter: complete 3 weekly quests in a row.",
  150: "Milestone encounter: become Kanto Champion (beat the Elite Four).",
  151: "Mythical encounter: register the other 150 Kanto species.",
};

export function typesOf(id) {
  const raw = RAW_TYPES[id];
  return raw ? raw.split("/") : ["NORMAL"];
}

export function primaryTypeStyle(id) {
  return TYPE_STYLE[typesOf(id)[0]] ?? TYPE_STYLE.NORMAL;
}

export function categoryOf(id) {
  return RAW_CAT[id] ? `${RAW_CAT[id].toUpperCase()} POKEMON` : "KANTO SPECIMEN";
}

export function chainOf(id) {
  return CHAIN_MAP.get(id) ?? [{ id }];
}
