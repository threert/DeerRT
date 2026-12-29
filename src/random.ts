/** The same numbers every time for a seed, from 0 to 1. */
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lattice(x: number, y: number, z: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 61);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smooth noise from -1 to 1 with features about one unit wide. */
export function noise(x: number, y: number, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ease(x - i), v = ease(y - j), w = ease(z - k);
  const plane = (n: number) => mix(mix(lattice(i, j, n), lattice(i + 1, j, n), u), mix(lattice(i, j + 1, n), lattice(i + 1, j + 1, n), u), v);
  return w === 0 ? plane(k) : mix(plane(k), plane(k + 1), w);
}
export function fbm(x: number, y: number, z = 0, octaves = 4) {
  let sum = 0, size = 0.5;
  for (let i = 0; i < octaves; i++, size *= 0.5) {
    sum += noise(x, y, z) * size;
    x = x * 2.03 + 17.1; y = y * 2.03 - 9.4; z *= 2.03;
  }
  return sum;
}
export function smoothstep(from: number, to: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
