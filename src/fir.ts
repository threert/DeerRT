// How a fir grows: a trunk whose bark stands out, dead twigs where no light comes any more, and above them whorls of
// branches that hang under their needles.
import * as THREE from "three/webgpu";
import { noise, random } from "./random.ts";

type Relief = (u: number, v: number) => number;

/** One way to grow. Lengths are in metres, and a tree stands on the origin. */
export interface Fir {
  seed: number; tall: number; radius: number;
  /** Where the living branches begin, and how long the longest of them are. */
  live: number; reach: number;
  /** How far one whorl is above the other, and how many branches it has. */
  rise: number; whorl: number;
  /** The length of a twig with needles, and the space between two of them. */
  twig: number; gap: number;
  /** How many dead twigs stick out of the trunk below the living ones. */
  dead: number;
}

type Stem = Pick<Fir, "seed" | "tall" | "radius">;

/** Where the middle of a trunk is at a height: it is never quite straight, and a thin one still grows straight up. */
const bend = ({ seed, radius }: Stem, y: number) => {
  const free = Math.min(1, Math.max(0, y) / 3) * Math.min(1, 0.2 + 2.2 * radius);
  return [0.16 * noise(y * 0.13, seed) * free, 0.16 * noise(y * 0.13, seed + 9) * free] as const;
};
/** Moves a crown that grew on a straight stem onto a trunk. */
export function follow(crown: THREE.BufferGeometry, stem: Stem) {
  const { position } = crown.attributes;
  for (let i = 0; i < position!.count; i++) {
    const [x, z] = bend(stem, position!.getY(i));
    position!.setX(i, position!.getX(i) + x);
    position!.setZ(i, position!.getZ(i) + z);
  }
  return crown;
}
const thickness = (tall: number, radius: number, y: number) => radius * (1 - 0.86 * Math.max(0, y) / tall) * (1 + 0.6 * Math.exp(-Math.max(0, y) * 2.4));

/** How far the wood reaches from the middle at a height, without the bark. Roots run out of the foot. */
function reachOf({ seed, tall, radius }: Stem, c: number, d: number, y: number) {
  const roots = 0.75 * Math.exp(-Math.max(0, y) * 3.2) * Math.max(-0.3, noise(c * 1.9 + seed * 3, d * 1.9 + seed));
  return thickness(tall, radius, y) * (1 + roots + 0.07 * noise(c * 1.3 + seed, d * 1.3, y * 0.5));
}
/** A point on the trunk, and the way out of it. */
export function skin(fir: Stem, angle: number, y: number) {
  const c = Math.cos(angle), d = Math.sin(angle), at = (a: number, h: number) => {
    const [x, z] = bend(fir, h), r = reachOf(fir, Math.cos(a), Math.sin(a), h);
    return new THREE.Vector3(x + r * Math.cos(a), h, z + r * Math.sin(a));
  };
  const here = at(angle, y), out = at(angle, y + 0.05).sub(here).cross(at(angle + 0.1, y).sub(here)).normalize();
  if (out.x * c + out.z * d < 0) out.negate();
  return { here, out };
}

/** Triangles that grow bit by bit. */
class Shape {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly index: number[] = [];
  get count() { return this.position.length / 3; }
  point(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) {
    this.position.push(p.x, p.y, p.z); this.normal.push(n.x, n.y, n.z); this.uv.push(u, v);
  }
  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.index);
    return geometry;
  }
}

/** A trunk with `rows` over its height. The bark stands out by `depth`. */
export function trunk(fir: Stem, around: number, rows: number, bark: Relief, depth: number) {
  const { tall, radius } = fir, shape = new Shape(), turns = Math.max(1, Math.round(radius * 6)), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let j = 0; j <= rows; j++) {
    // Rows are closest where the camera passes.
    const s = j / rows, y = tall * (0.2 * s + 0.8 * s ** 2.8) - 0.35, [bx, bz] = bend(fir, y), thick = thickness(tall, radius, y);
    for (let i = 0; i <= around; i++) {
      const a = i / around * Math.PI * 2, u = i / around * turns, v = y * 0.62, c = Math.cos(a), d = Math.sin(a);
      const r = reachOf(fir, c, d, y) + depth * Math.min(1, thick / 0.2) * (bark(u, v) - 0.5);
      shape.point(p.set(bx + r * c, y, bz + r * d), up, u, v);
      if (i && j) { const w = around + 1, q = j * w + i; shape.index.push(q, q - w, q - w - 1, q, q - w - 1, q - 1); }
    }
  }
  const geometry = shape.geometry();
  geometry.computeVertexNormals();
  // One seam: both of its sides have the same normal.
  const { normal } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  for (let j = 0; j <= rows; j++) {
    const a = j * (around + 1), b = a + around, n = new THREE.Vector3().fromBufferAttribute(normal!, a).add(new THREE.Vector3().fromBufferAttribute(normal!, b)).normalize();
    normal!.setXYZ(a, n.x, n.y, n.z); normal!.setXYZ(b, n.x, n.y, n.z);
  }
  return geometry;
}

/** Everything that a trunk carries: its branches, dead and alive, and the needles. */
export function branches(fir: Fir) {
  const { seed, tall, radius, live, reach, rise, whorl, twig, gap, dead } = fir;
  const next = random(seed * 7919), wood = new Shape(), needles = new Shape(), up = new THREE.Vector3(0, 1, 0);
  const vary = (amount: number) => (next() * 2 - 1) * amount;

  /** A thin stick with three sides along some points. */
  const stick = (points: THREE.Vector3[], thick: number, thin: number) => {
    const first = wood.count, along = new THREE.Vector3(), side = new THREE.Vector3(), other = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
    points.forEach((point, j) => {
      along.subVectors(points[Math.min(points.length - 1, j + 1)]!, points[Math.max(0, j - 1)]!).normalize();
      side.crossVectors(along, Math.abs(along.y) > 0.9 ? p.set(1, 0, 0) : up).normalize(); other.crossVectors(side, along);
      const r = thick + (thin - thick) * j / (points.length - 1);
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2;
        n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
        wood.point(p.copy(point).addScaledVector(n, r), n, i / 3, j * 0.3);
        if (j) { const q = first + 3 * j + i, k = first + 3 * j + (i + 1) % 3; wood.index.push(q - 3, q, k - 3, q, k, k - 3); }
      }
    });
  };
  /** A flat twig with needles. `flat` is its upper side, `out` leads away from the trunk. */
  const spray = (from: THREE.Vector3, way: THREE.Vector3, flat: THREE.Vector3, out: THREE.Vector3, long: number) => {
    const side = new THREE.Vector3().crossVectors(flat, way).normalize(), face = new THREE.Vector3().crossVectors(way, side).normalize(), cell = Math.floor(next() * 4), p = new THREE.Vector3(), n = new THREE.Vector3();
    const u = cell % 2 * 0.5, v = 0.5 - (cell >> 1) * 0.5, first = needles.count, wide = long * 0.48;
    // The normals look to the sky and away from the trunk, as those of the whole crown do.
    n.copy(face).multiplyScalar(0.55).addScaledVector(up, 0.4).addScaledVector(out, 0.45).normalize();
    for (const [s, t] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const)
      needles.point(p.copy(from).addScaledVector(way, long * t).addScaledVector(side, wide * s), n, u + (s + 1) * 0.25, v + t * 0.5);
    needles.index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  };
  /** Points of a branch that leaves the trunk at a height, sinks under its weight, and lifts its tip. */
  const limb = (y: number, turn: number, long: number, lift: number, sag: number, joints: number) => {
    const [x, z] = bend(fir, y), points: THREE.Vector3[] = [], p = new THREE.Vector3(x, y, z), step = long / joints;
    for (let j = 0; j <= joints; j++) {
      points.push(p.clone());
      const s = (j + 0.5) / joints, tilt = lift - sag * s + 0.5 * sag * s * s, a = turn + vary(0.1);
      p.x += Math.cos(a) * Math.cos(tilt) * step; p.y += Math.sin(tilt) * step; p.z += Math.sin(a) * Math.cos(tilt) * step;
    }
    return points;
  };
  const at = (points: THREE.Vector3[], s: number, out: THREE.Vector3) => {
    const f = Math.min(0.9999, s) * (points.length - 1), i = Math.floor(f);
    return out.copy(points[i]!).lerp(points[i + 1]!, f - i);
  };

  for (let i = 0; i < dead; i++) {
    // Most of them are near the living ones: those farther down fell long ago.
    const y = 0.7 + (live - 0.7) * next() ** 0.75, turn = next() * 6.28, long = (0.3 + 1.5 * next() ** 1.6) * Math.min(1, radius * 5), points = limb(y, turn, long, vary(0.3) + 0.05, 0.5, 3);
    const thick = 0.006 + 0.007 * long;
    stick(points, thick, 0.002);
    for (let k = 0; k < long * 3.2; k++) {
      const s = 0.3 + 0.65 * next(), from = at(points, s, new THREE.Vector3()), side = turn + (k % 2 ? 1 : -1) * (0.6 + 0.4 * next()), l = long * (1 - s) * 0.7 + 0.12;
      stick([from, from.clone().add(new THREE.Vector3(Math.cos(side) * l, vary(0.3) * l - 0.1 * l, Math.sin(side) * l))], thick * 0.5, 0.0015);
    }
  }

  const flat = new THREE.Vector3(), way = new THREE.Vector3(), here = new THREE.Vector3(), out = new THREE.Vector3(), ahead = new THREE.Vector3(), beside = new THREE.Vector3();
  let turn = next() * 6.28;
  for (let y = live; y < tall - 0.25; y += rise * (0.75 + 0.5 * next()) * (0.45 + 0.55 * (tall - y) / (tall - live))) {
    const down = (tall - y) / (tall - live);
    turn += 1.1;
    for (let k = 0; k < whorl; k++) {
      // Low branches get little light, and some of them are gone.
      if (next() < 0.16 + 0.2 * down) continue;
      const a = turn + (k + vary(0.3)) / whorl * 6.28, long = reach * Math.min(1, 1.5 * down) ** 0.8 * (1 - 0.3 * Math.max(0, down - 0.7)) * (0.6 + 0.5 * next()) + twig * 0.4;
      const points = limb(y + vary(rise * 0.35), a, long, 0.55 - 0.75 * Math.min(1, down * 1.6) + vary(0.12), 0.55, 3);
      stick(points, 0.007 + 0.011 * long, 0.003);
      out.set(Math.cos(a), 0, Math.sin(a));
      // Twigs on both sides, and one that goes on at the tip. Each hangs a little and turns its own way.
      for (let d = Math.min(0.3 * long, twig * 0.8), n = 0; d < long; d += gap * 0.5 * (0.8 + 0.4 * next()), n++) {
        const s = d / long;
        at(points, s, here); at(points, Math.min(0.999, s + 0.1), ahead).sub(at(points, Math.max(0, s - 0.1), beside)).normalize();
        beside.crossVectors(ahead, up).normalize();
        flat.crossVectors(beside, ahead).applyAxisAngle(ahead, vary(0.45));
        way.copy(ahead).multiplyScalar(0.62 + vary(0.15)).addScaledVector(beside, n % 2 ? 0.75 : -0.75);
        way.y -= 0.12 + 0.25 * next();
        spray(here, way.normalize(), flat, out, twig * (0.72 + 0.4 * next()) * (1 - 0.35 * s));
      }
      at(points, 0.97, here).addScaledVector(ahead, -twig * 0.25);
      spray(here, ahead.clone(), flat.crossVectors(beside, ahead).applyAxisAngle(ahead, vary(0.5)), out, twig * 0.85);
    }
  }
  // The top.
  const [x, z] = bend(fir, tall), top = new THREE.Vector3(x, tall - twig * 0.75, z);
  for (const turned of [0, 1.57]) spray(top, up, flat.set(Math.cos(turned), 0, Math.sin(turned)), out.set(0, 0, 0), twig * 1.05);
  return { wood: wood.geometry(), needles: needles.geometry() };
}
