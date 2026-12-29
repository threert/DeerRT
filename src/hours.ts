// The time of the day: the light of day, dusk and night, and the way from one to the next. T goes on to the next one.
import * as THREE from "three/webgpu";
import { uniform } from "three/tsl";

/** Red, green and blue, linear, as bright as they are. */
type Light = readonly [number, number, number];
/** The light of one moment. */
export interface Hour {
  /** How far the sun rises for each metre towards it, and how strong it and the moon shine. */
  sunHigh: number; sun: Light; moon: Light;
  /** The sky: straight up, at the horizon, the band where the sun goes down, and the glow around the sun, wide, closer and close. */
  zenith: Light; horizon: Light; band: Light; wide: Light; closer: Light; close: Light;
  /** The veil in front of the sun, and the clouds near the sun and away from it. */
  veil: Light; veiled: number; cloudNear: Light; cloudFar: Light; clouds: number; below: Light;
  /** The air in front of the mountains, below the sun and elsewhere, the mountains, the lake and the flashes on it. */
  air: Light; airNear: Light; mountains: Light; lake: Light; glint: Light;
  /** The fog, and how dense it is in the wood and on the meadow. */
  fog: Light; fogWood: number; fogMeadow: number;
  /** What the eye gets used to in the wood and on the meadow, and how much of the light of the sky arrives. */
  exposureWood: number; exposureMeadow: number; surroundings: number;
  /** Dust in the air, the stars, and how far the lamps are turned up. */
  dust: Light; stars: number; lamps: number;
  /** How well the eye tells colors in the dark, and how many birds and crickets there are to hear. */
  colors: number; birds: number; crickets: number;
}

const day: Hour = {
  sunHigh: 0.33 / Math.hypot(0.36, 0.87), sun: [14.5, 14.5 * 0.85, 14.5 * 0.65], moon: [0, 0, 0],
  zenith: [0.2, 0.39, 0.78], horizon: [1.12, 1.04, 0.92], band: [0, 0, 0], wide: [0.75, 0.645, 0.48], closer: [2.6, 2.236, 1.664], close: [9, 7.74, 5.76],
  veil: [1.12, 1.07, 1], veiled: 0.6, cloudNear: [1.5, 1.4, 1.27], cloudFar: [1.5, 1.4, 1.27], clouds: 0.62, below: [0.16, 0.13, 0.09],
  air: [0.62, 0.7, 0.8], airNear: [1.5, 1.38, 1.2], mountains: [1, 1, 1], lake: [0.3, 0.37, 0.44], glint: [1, 0.9, 0.74],
  fog: [1.15, 1, 0.8], fogWood: 0.0125, fogMeadow: 0.0008, exposureWood: 0.95, exposureMeadow: 0.54, surroundings: 1.1,
  dust: [1, 0.86, 0.62], stars: 0, lamps: 0, colors: 1, birds: 1, crickets: 0,
};
/** The sun stands a hand above the mountains. */
const dusk: Hour = {
  sunHigh: 0.142, sun: [10.5, 4.3, 1.35], moon: [0, 0, 0],
  zenith: [0.075, 0.115, 0.3], horizon: [0.32, 0.16, 0.21], band: [1.35, 0.32, 0.05], wide: [0.2, 0.06, 0.015], closer: [0.9, 0.3, 0.06], close: [2.2, 0.8, 0.17],
  veil: [1, 0.42, 0.16], veiled: 0.2, cloudNear: [1.7, 0.48, 0.13], cloudFar: [0.42, 0.15, 0.17], clouds: 0.8, below: [0.06, 0.04, 0.03],
  air: [0.28, 0.17, 0.22], airNear: [0.95, 0.31, 0.1], mountains: [0.32, 0.22, 0.26], lake: [0.17, 0.13, 0.19], glint: [1.6, 0.62, 0.2],
  fog: [0.62, 0.32, 0.2], fogWood: 0.0085, fogMeadow: 0.0016, exposureWood: 1.2, exposureMeadow: 0.7, surroundings: 1.1,
  dust: [1, 0.5, 0.2], stars: 0, lamps: 0.55, colors: 1, birds: 0.5, crickets: 0.3,
};
/** The sun is behind the mountains, and the moon does not shine yet. */
const afterglow: Hour = {
  sunHigh: 0.02, sun: [0, 0, 0], moon: [0, 0, 0],
  zenith: [0.022, 0.038, 0.1], horizon: [0.12, 0.085, 0.13], band: [0.42, 0.12, 0.05], wide: [0.03, 0.012, 0.008], closer: [0, 0, 0], close: [0, 0, 0],
  veil: [0.2, 0.12, 0.1], veiled: 0, cloudNear: [0.3, 0.1, 0.09], cloudFar: [0.055, 0.045, 0.08], clouds: 0.7, below: [0.012, 0.012, 0.014],
  air: [0.06, 0.055, 0.095], airNear: [0.22, 0.085, 0.07], mountains: [0.09, 0.08, 0.12], lake: [0.055, 0.05, 0.09], glint: [0.05, 0.03, 0.03],
  fog: [0.07, 0.06, 0.09], fogWood: 0.0115, fogMeadow: 0.0026, exposureWood: 1.7, exposureMeadow: 1.5, surroundings: 4.5,
  dust: [0.03, 0.02, 0.02], stars: 0.35, lamps: 1, colors: 0.8, birds: 0.1, crickets: 0.8,
};
const night: Hour = {
  sunHigh: -0.1, sun: [0, 0, 0], moon: [0.75, 0.97, 1.4],
  zenith: [0.0075, 0.0145, 0.036], horizon: [0.026, 0.042, 0.075], band: [0, 0, 0], wide: [0.022, 0.03, 0.044], closer: [0.05, 0.065, 0.09], close: [0.16, 0.2, 0.26],
  veil: [0.05, 0.07, 0.1], veiled: 0, cloudNear: [0.1, 0.13, 0.18], cloudFar: [0.012, 0.018, 0.034], clouds: 0.55, below: [0.004, 0.005, 0.007],
  air: [0.019, 0.03, 0.054], airNear: [0.062, 0.084, 0.122], mountains: [0.05, 0.065, 0.095], lake: [0.012, 0.02, 0.038], glint: [0.13, 0.17, 0.23],
  fog: [0.02, 0.03, 0.05], fogWood: 0.0085, fogMeadow: 0.0034, exposureWood: 2.5, exposureMeadow: 1.75, surroundings: 1.7,
  dust: [0.02, 0.026, 0.04], stars: 1, lamps: 1, colors: 0.6, birds: 0, crickets: 1,
};
/** Brightness changes by shares: half as bright takes as long from a bright light as from a weak one. */
const least = 0.01, share = (a: number, b: number, k: number) => a === b ? a : Math.exp(Math.log(a + least) * (1 - k) + Math.log(b + least) * k) - least;
/** The light between two moments. */
const between = (a: Hour, b: Hour, k: number) => k === 0 ? a : k === 1 ? b : Object.fromEntries((Object.keys(a) as (keyof Hour)[]).map(key => {
  const x = a[key], y = b[key];
  return [key, typeof x === "number" ? x + ((y as number) - x) * k : x.map((v, n) => share(v, (y as Light)[n]!, k))];
})) as unknown as Hour;

/** 0 is the day, 1 dusk and 2 the night. The sun gets weak before it is behind the mountains, and then the moon comes up. */
const half = 1.4, way: [at: number, hour: Hour][] = [
  [0, day], [1, dusk], [1.1, { ...between(dusk, afterglow, 0.25), sunHigh: 0.122, sun: [4.6, 1.6, 0.4] }], [1.2, { ...between(dusk, afterglow, 0.5), sunHigh: 0.1, sun: [1.1, 0.3, 0.05] }],
  [half, afterglow], [1.6, { ...between(afterglow, night, 0.35), moon: [0.24, 0.31, 0.45] }], [2, night],
];

/** The light of this moment, which `Clock` keeps up to date. */
export const now = { ...day, byMoon: false };
/** What shaders need of it. */
const colors = ["zenith", "horizon", "band", "wide", "closer", "close", "veil", "cloudNear", "cloudFar", "below", "air", "airNear", "mountains", "lake", "glint", "dust"] as const, amounts = ["veiled", "clouds", "stars", "lamps", "colors"] as const;
const color = () => uniform(new THREE.Color()), amount = () => uniform(0);
export const tones = Object.fromEntries([...colors.map(key => [key, color()]), ...amounts.map(key => [key, amount()])]) as
  Record<typeof colors[number], ReturnType<typeof color>> & Record<typeof amounts[number], ReturnType<typeof amount>>;

function read(at: number) {
  let i = 1;
  while (i < way.length - 1 && way[i]![0] < at) i++;
  const [from, a] = way[i - 1]!, [to, b] = way[i]!;
  Object.assign(now, between(a, b, Math.min(1, Math.max(0, (at - from) / (to - from)))), { byMoon: at >= half });
  for (const key of colors) tones[key].value.fromArray(now[key]);
  for (const key of amounts) tones[key].value = now[key];
}
read(0);

/** Where the day is. Going on by one part of it takes some seconds. */
export class Clock {
  at = 0;
  private goal = 0;

  constructor(fixed?: number) {
    if (fixed !== undefined) this.at = this.goal = fixed;
    addEventListener("keydown", event => { if (event.code === "KeyT" && !event.repeat) this.goal = this.goal >= 2 ? 0 : Math.round(this.goal) + 1; });
    read(this.at);
  }

  get moving() { return this.at !== this.goal; }

  /** Whether the light has changed. */
  update(delta: number) {
    if (this.at === this.goal) return false;
    const ahead = Math.sign(this.goal - this.at), step = delta * (ahead > 0 ? 0.2 : 0.3);
    this.at = Math.abs(this.goal - this.at) <= step ? this.goal : this.at + ahead * step;
    read(this.at);
    return true;
  }
}
