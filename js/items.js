// Every item, its little picture, and the crafting recipes.
const ITEMS = {
  wood:    { name: 'Wood', max: 64, block: true },
  plank:   { name: 'Planks', max: 64, block: true },
  stick:   { name: 'Sticks', max: 64 },
  wool:    { name: 'Wool', max: 64 },
  dirt:    { name: 'Dirt', max: 64, block: true },
  stone:   { name: 'Stone', max: 64, block: true },
  // Tools: chop = hits to fell a tree, hurt = damage to animals, dirt and rock = hits to dig, ghost = how much a hit drives her off
  rope:    { name: 'Rope', max: 16 },
  axe:     { name: 'Axe', max: 1, chop: 3, hurt: 2 },
  axe2:    { name: 'Stone axe', max: 1, chop: 2, hurt: 3 },
  pick:    { name: 'Pickaxe', max: 1, hurt: 1.5, dirt: 2, rock: 4 },
  pick2:   { name: 'Stone pickaxe', max: 1, hurt: 2, dirt: 1, rock: 2 },
  sword:   { name: 'Sword', max: 1, hurt: 3, ghost: .26 },
  sword2:  { name: 'Stone sword', max: 1, hurt: 6, ghost: .51 },
  sword3:  { name: 'Iron sword', max: 1, hurt: 9, ghost: 1.01 },
  emerald: { name: 'Emerald', max: 64 },
  table:   { name: 'Crafting table', max: 64, place: true },
  chest:   { name: 'Chest', max: 64, place: true },
  bed:     { name: 'Bed', max: 1, place: true },
  food:    { name: 'Canned food', max: 16, heal: 35 },
  raw:     { name: 'Raw meat', max: 64, heal: 10 },
  cooked:  { name: 'Cooked meat', max: 64, heal: 45 },
  battery: { name: 'Battery', max: 16 },
};

// Letters in a pattern: W wood, P planks, S sticks, L wool, R stone (rock). A pattern 3 wide or 3 tall needs a crafting table.
const LETTERS = { W: 'wood', P: 'plank', S: 'stick', L: 'wool', R: 'stone' };
const RECIPES = [
  { id: 'plank', n: 4, pattern: ['W'] },
  { id: 'stick', n: 4, pattern: ['P', 'P'] },
  { id: 'table', n: 1, pattern: ['PP', 'PP'] },
  { id: 'chest', n: 1, pattern: ['PPP', 'P P', 'PPP'] },
  { id: 'bed', n: 1, pattern: ['LLL', 'PPP'] },
  { id: 'rope', n: 1, pattern: ['L', 'L', 'L'] },
  { id: 'axe', n: 1, pattern: ['PP', 'PS', ' S'] },
  { id: 'pick', n: 1, pattern: ['PPP', ' S ', ' S '] },
  { id: 'sword', n: 1, pattern: ['P', 'P', 'S'] },
  { id: 'axe2', n: 1, pattern: ['RR', 'RS', ' S'] },
  { id: 'pick2', n: 1, pattern: ['RRR', ' S ', ' S '] },
  { id: 'sword2', n: 1, pattern: ['R', 'R', 'S'] },
];

{
  // Pictures are 16 x 16. Each entry is colour, x, y, width, height.
  const handle = Array.from({ length: 11 }, (_, i) => ['#8a6238', 2 + i, 13 - i, 2, 2]);
  const axeArt = (a, b, c) => [...handle, [a, 6, 1, 6, 5], [b, 5, 2, 2, 5], [c, 8, 5, 3, 2]];
  const pickArt = (a, b) => [...handle, [a, 4, 1, 8, 2], [a, 11, 2, 3, 3], [a, 13, 4, 2, 7], [b, 4, 1, 7, 1], [b, 14, 5, 1, 5]];
  const swordArt = (a, b) => [...Array.from({ length: 9 }, (_, i) => [a, 5 + i, 9 - i, 2, 2]), ...Array.from({ length: 9 }, (_, i) => [b, 5 + i, 9 - i, 1, 1]), ['#5a3d28', 3, 8, 2, 2], ['#5a3d28', 4, 10, 2, 2], ['#5a3d28', 6, 11, 2, 2], ['#8a6238', 2, 12, 3, 2]];
  const art = {
    dirt: [['#6b4d33', 1, 1, 14, 14], ['#7f5e40', 3, 3, 3, 2], ['#7f5e40', 9, 6, 3, 2], ['#54391f', 5, 9, 3, 2], ['#54391f', 11, 11, 2, 2], ['#7f5e40', 2, 12, 3, 1], ['#54391f', 11, 2, 2, 2]],
    stone: [['#85898b', 1, 1, 14, 14], ['#a0a5a7', 2, 2, 5, 2], ['#a0a5a7', 9, 8, 4, 2], ['#64696c', 8, 4, 5, 1], ['#64696c', 3, 8, 4, 1], ['#64696c', 6, 12, 6, 1], ['#64696c', 1, 14, 14, 1]],
    axe2: axeArt('#85898b', '#b4babc', '#5f6467'), pick: pickArt('#a97b4a', '#c99a64'), pick2: pickArt('#85898b', '#b4babc'), sword: swordArt('#a97b4a', '#d0a36d'), sword2: swordArt('#85898b', '#c3c9cb'), sword3: swordArt('#dfe7ea', '#ffffff'),
    emerald: [['#1f7a45', 5, 2, 6, 12], ['#1f7a45', 3, 4, 10, 8], ['#38b86c', 5, 4, 6, 8], ['#8df0b4', 5, 4, 3, 3], ['#8df0b4', 9, 9, 1, 2], ['#155c33', 5, 13, 6, 1]],
    wood: [['#5e432e', 2, 3, 12, 10], ['#6f5138', 2, 5, 12, 2], ['#4a3424', 2, 9, 12, 1], ['#c49a66', 11, 3, 4, 10], ['#8a6540', 12, 5, 2, 6], ['#c49a66', 12, 7, 1, 2]],
    plank: [['#b98a55', 1, 2, 14, 12], ['#8a6238', 1, 5, 14, 1], ['#8a6238', 1, 9, 14, 1], ['#8a6238', 1, 13, 14, 1], ['#8a6238', 6, 2, 1, 3], ['#8a6238', 11, 6, 1, 3], ['#8a6238', 4, 10, 1, 3]],
    stick: Array.from({ length: 11 }, (_, i) => [i % 3 ? '#8a6238' : '#6b4a2a', 2 + i, 12 - i, 2, 2]),
    wool: [['#e8e6dc', 2, 2, 12, 12], ['#cfccc0', 2, 12, 12, 2], ['#cfccc0', 4, 5, 3, 1], ['#cfccc0', 9, 4, 3, 1], ['#cfccc0', 7, 8, 3, 1], ['#cfccc0', 3, 9, 2, 1], ['#ffffff', 3, 3, 3, 1]],
    axe: [...Array.from({ length: 11 }, (_, i) => ['#8a6238', 2 + i, 13 - i, 2, 2]), ['#93674a', 6, 1, 6, 5], ['#c28d66', 5, 2, 2, 5], ['#6b4631', 8, 5, 3, 2]],
    table: [['#b98a55', 1, 2, 14, 5], ['#4a3220', 5, 2, 1, 5], ['#4a3220', 10, 2, 1, 5], ['#4a3220', 1, 4, 14, 1], ['#7a5535', 1, 7, 14, 7], ['#5a3d28', 1, 13, 14, 1], ['#aab4b8', 10, 8, 2, 4], ['#4a3220', 4, 9, 4, 2]],
    rope: [['#c9b184', 3, 3, 10, 2], ['#c9b184', 3, 11, 10, 2], ['#c9b184', 2, 4, 2, 8], ['#c9b184', 12, 4, 2, 8], ['#a48c60', 3, 6, 10, 1], ['#a48c60', 3, 9, 10, 1], ['#e2cfa5', 4, 3, 2, 1], ['#e2cfa5', 9, 11, 2, 1], ['#c9b184', 7, 12, 2, 3]],
    chest: [['#4a3220', 1, 2, 14, 12], ['#a8733c', 2, 3, 12, 4], ['#94632f', 2, 8, 12, 5], ['#c08a4c', 2, 3, 12, 1], ['#c3c9ca', 7, 6, 2, 4], ['#7d878b', 7, 9, 2, 1]],
    bed: [['#8a6240', 1, 10, 14, 2], ['#5a3d28', 1, 12, 2, 2], ['#5a3d28', 13, 12, 2, 2], ['#a03329', 5, 6, 10, 4], ['#7d2620', 5, 9, 10, 1], ['#ffffff', 1, 5, 4, 5], ['#cfccc0', 1, 9, 4, 1]],
    food: [['#b8432f', 4, 3, 8, 11], ['#e8dfc4', 4, 6, 8, 4], ['#c3c9ca', 4, 2, 8, 2], ['#8f979a', 4, 13, 8, 1], ['#7fae5a', 7, 7, 2, 2]],
    raw: [['#c4574c', 3, 4, 9, 8], ['#e6b3a5', 4, 5, 5, 2], ['#8f352d', 3, 11, 9, 1], ['#ece5d2', 11, 9, 3, 2], ['#ece5d2', 13, 8, 2, 4]],
    cooked: [['#8a5530', 3, 4, 9, 8], ['#b57a45', 4, 5, 5, 2], ['#5a3419', 3, 11, 9, 1], ['#5a3419', 6, 8, 4, 1], ['#ece5d2', 11, 9, 3, 2], ['#ece5d2', 13, 8, 2, 4]],
    battery: [['#c04a35', 5, 5, 6, 9], ['#d9c76a', 5, 3, 6, 3], ['#dddddd', 7, 2, 2, 1], ['#8f2f20', 9, 6, 2, 8], ['#ffffff', 6, 8, 1, 3]],
  };
  for (const id in ITEMS) {
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d');
    for (const [color, x, y, w, h] of art[id]) { g.fillStyle = color; g.fillRect(x, y, w, h); }
    ITEMS[id].canvas = c; ITEMS[id].icon = c.toDataURL();
  }
}

// Saved data is checked, because anyone can edit it. Returns a list of exactly `size` slots.
function cleanSlots(list, size) {
  const out = Array(size).fill(null);
  if (Array.isArray(list)) list.slice(0, size).forEach((s, i) => { if (s && Object.hasOwn(ITEMS, s.id) && s.n > 0) out[i] = { id: s.id, n: Math.min(ITEMS[s.id].max, Math.floor(s.n) || 1) }; });
  return out;
}

// The player's bag: 36 slots, and the first 9 are the hotbar. A slot is null or {id, n}.
const Bag = {
  slots: Array(36).fill(null),
  clear() { this.slots.fill(null); },
  count(id) { return this.slots.reduce((s, x) => s + (x?.id === id ? x.n : 0), 0); },
  add(id, n = 1) {                        // returns how many did not fit
    const max = ITEMS[id].max;
    for (const s of this.slots) if (n && s?.id === id && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; }
    for (let i = 0; i < 36 && n; i++) if (!this.slots[i]) { const k = Math.min(n, max); this.slots[i] = { id, n: k }; n -= k; }
    return n;
  },
  take(id, n = 1) {
    if (this.count(id) < n) return false;
    for (let i = 35; i >= 0 && n; i--) { const s = this.slots[i]; if (s?.id === id) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) this.slots[i] = null; } }
    return true;
  },
  load(list) { this.slots = cleanSlots(list, 36); },
};

// Which recipe does this grid make? cells is a list of item ids, size is 2 or 3.
function matchRecipe(cells, size) {
  const rows = []; for (let r = 0; r < size; r++) rows.push(cells.slice(r * size, r * size + size));
  while (rows.length && rows[0].every(c => !c)) rows.shift();
  while (rows.length && rows[rows.length - 1].every(c => !c)) rows.pop();
  if (!rows.length) return null;
  while (rows.every(r => !r[0])) rows.forEach(r => r.shift());
  while (rows.every(r => !r[r.length - 1])) rows.forEach(r => r.pop());
  const same = flip => r => r.pattern.length === rows.length && r.pattern.every((line, y) => line.length === rows[y].length && [...line].every((ch, x) => (LETTERS[ch] || null) === (rows[y][flip ? line.length - 1 - x : x] || null)));
  return RECIPES.find(same(false)) || RECIPES.find(same(true)) || null;
}
