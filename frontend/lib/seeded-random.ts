/**
 * Deterministic pseudo-random generator (mulberry32).
 *
 * Particle layouts for the 3D scenes need scatter that looks random but must
 * not call Math.random() during render: React requires render to be pure, and
 * a seeded generator keeps server/client output identical.
 */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
