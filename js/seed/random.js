// Seeded PRNG (mulberry32) so every "Reset demo data" produces the same story.
export function createRandom(seed = 20261202) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (min, max) => min + next() * (max - min);
  const int = (min, max) => Math.floor(between(min, max + 1));
  const pick = (arr) => arr[Math.floor(next() * arr.length)];
  const chance = (p) => next() < p;
  const weighted = (items) => {
    const total = items.reduce((s, it) => s + it.w, 0);
    let r = next() * total;
    return items.find((it) => (r -= it.w) < 0) || items.at(-1);
  };
  return { next, between, int, pick, chance, weighted };
}

let counter = 0;
export const sid = (prefix) => `${prefix}_${(++counter).toString(36).padStart(6, '0')}`;
export const resetIds = () => { counter = 0; };
