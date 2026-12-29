// The shape of the land. The path leads along -Z: through the wood, down to a stream, up its far bank and onto a meadow
// above a lake. Everything else asks here where it stands.
import { Vector3 } from "three/webgpu";
import { fbm, noise, smoothstep } from "./random.ts";

/** The level of the stream. */
export const waterLevel = -0.62;
/** The level of the lake. */
export const lakeLevel = -17;
/** Where the trees of the wood end and the meadow begins. */
export const edge = -29;
/** Where the elk stands. */
export const elkPlace = { x: 0.4, z: -56 };

/** Where the cabin stands, and which way it looks. */
export const cabinPlace = { x: 9.3, z: -77, turn: 0.22 };
/** Whether something would stand in the cabin, or `beside` metres away from it. */
export function atCabin(x: number, z: number, beside = 0) {
  const dx = x - cabinPlace.x, dz = z - cabinPlace.z, c = Math.cos(cabinPlace.turn), s = Math.sin(cabinPlace.turn);
  return Math.abs(dx * c - dz * s) < 2.6 + beside && Math.abs(dx * s + dz * c - 0.7) < 3.6 + beside;
}

export const pathX = (z: number) => 0.9 * Math.sin(z * 0.19 + 0.5) + 0.45 * Math.sin(z * 0.41 + 2);
export const streamZ = (x: number) => -21.5 + 1.5 * Math.sin(x * 0.2 + 0.4) + 0.5 * Math.sin(x * 0.61);

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** How much of the path is here, from 0 to 1. */
export function onPath(x: number, z: number) {
  // Beyond the stream few people walk, and the path is grown over.
  const wide = (0.62 + 0.22 * noise(x * 0.9, z * 0.9)) * (1 - 0.45 * smoothstep(-23, -27, z)) + 0.16 * noise(x * 3.1, z * 3.1, 2);
  return 1 - smoothstep(wide * 0.55, wide * 1.7, Math.abs(x - pathX(z)) + 0.12 * noise(x * 1.7, z * 1.7, 6));
}
/** How far a place is from the middle of the stream. It is negative on the far side. */
export const fromStream = (x: number, z: number) => z - streamZ(x);
/** How much of the meadow is here, from 0 to 1. */
export function onMeadow(x: number, z: number) {
  const ragged = 1.8 * noise(x * 0.3, z * 0.3, 7);
  return smoothstep(edge + 1.5, edge - 2.5, z + ragged) * (1 - smoothstep(7, 11, x + ragged - 0.05 * (z - edge)));
}

/** How much moss covers the ground, from 0 to 1: patches that keep off the path, the stream and the meadow. */
export function mossy(x: number, z: number) {
  const patch = fbm(x * 0.38, z * 0.38, 9) + 0.3 * noise(x * 2.1, z * 2.1, 4) * 0.5;
  return smoothstep(-0.02, 0.14, patch) * (1 - smoothstep(0.05, 0.6, onPath(x, z))) * smoothstep(2.2, 3.4, Math.abs(fromStream(x, z))) * (1 - onMeadow(x, z));
}

export function height(x: number, z: number) {
  const across = fromStream(x, z);
  let y = 0.9 * fbm(x * 0.075, z * 0.075, 3) + 0.16 * fbm(x * 0.6, z * 0.6, 5, 3);
  y = mix(y, 0.35 * fbm(x * 0.075, z * 0.075, 3), 0.75 * onPath(x, z)) - 0.05 * onPath(x, z);
  // Down to the stream, and up its far bank.
  y -= 0.3 * (1 - smoothstep(2.5, 8, Math.abs(across)));
  y += 1.3 * smoothstep(2, 13, -across) + 0.12 * fbm(x * 0.9, z * 0.9, 12, 3) * smoothstep(3, 6, -across) * (1 - onPath(x, z));
  // The meadow swells to a crest and falls towards the lake.
  y += 0.9 * smoothstep(-36, -60, z) - (0.9 + 5 - lakeLevel) * smoothstep(-66, -230, z);
  // Towards the lake on the left the crest is lower, and the elk has a rise of its own.
  y -= 2.1 * smoothstep(-1.5, -15, x) * smoothstep(-38, -60, z);
  y += 0.45 * Math.exp(-((x - elkPlace.x) ** 2 + (z - elkPlace.z) ** 2) / 14);
  // Level ground for the cabin.
  y = mix(1.86, y, smoothstep(4.5, 9, Math.hypot(x - cabinPlace.x, z - cabinPlace.z)));
  const bed = -1.02 + 0.2 * noise(x * 0.35, z * 0.5, 11) + 0.05 * noise(x * 2, z * 2, 13);
  return mix(bed, y, smoothstep(1.5, 3.5, Math.abs(across) + 0.35 * noise(x * 0.8, z * 0.8, 17)));
}

/** The way straight out of the ground. */
export const slope = (x: number, z: number, step = 0.2) => new Vector3(height(x - step, z) - height(x + step, z), 2 * step, height(x, z - step) - height(x, z + step)).normalize();
