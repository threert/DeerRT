// A red squirrel: flesh over bones, a coat of single hairs, and the ways it sits, runs and climbs. It is modelled in
// centimetres, standing on all fours, and it looks along +X.
import * as THREE from "three/webgpu";
import { attribute, float } from "three/tsl";
import { type Fir, skin as onTrunk } from "./fir.ts";
import { random, smoothstep } from "./random.ts";

type Point = readonly [number, number, number];
const vector = (p: Point) => new THREE.Vector3(...p);

/** Each bone with its parent and the joint it turns about. The legs of the other side follow the ones listed here. */
const [hips, spine, chest, neck, head, fore, hind, tail] = [0, 1, 2, 3, 4, 5, 11, 17];
const foreLeg: Point[] = [[3.8, 5.4, 1.7], [2.4, 3.1, 2], [3.6, 0.8, 1.7]], hindLeg: Point[] = [[-5, 5.4, 2], [-2.2, 3.6, 2.9], [-5.8, 1.2, 2.4]];
const across = ([x, y, z]: Point): Point => [x, y, -z];
const joints: Point[] = [
  [-5.5, 6, 0], [-2, 6.6, 0], [2, 6.5, 0], [5.2, 7.4, 0], [7.2, 9, 0], ...foreLeg, ...foreLeg.map(across), ...hindLeg, ...hindLeg.map(across),
  [-8.4, 6.2, 0], [-11.5, 6.8, 0], [-14.5, 8.2, 0], [-17, 10.5, 0], [-18.5, 13.4, 0], [-19.6, 16.5, 0],
];
const tailTip: Point = [-21, 19, 0], parents = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 0, 17, 18, 19, 20, 21];
/** Which way a paw points from its last joint. */
const pawWay = new THREE.Vector3(1, -0.3, 0).normalize(), footWay = new THREE.Vector3(1, -0.24, 0).normalize();

/** A piece of flesh on a bone: a limb between two points, or an egg. `soft` is how far it melts into the others. */
interface Flesh { bone: number; soft: number; reach: THREE.Box3; distance(x: number, y: number, z: number): number }
function limb(bone: number, a: Point, b: Point, ra: number, rb: number, soft = 0.8): Flesh {
  const [ax, ay, az] = a, dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az, long = dx * dx + dy * dy + dz * dz, wide = Math.max(ra, rb);
  return {
    bone, soft, reach: new THREE.Box3().setFromPoints([vector(a), vector(b)]).expandByScalar(wide),
    distance(x, y, z) {
      const px = x - ax, py = y - ay, pz = z - az, t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / long));
      return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t;
    },
  };
}
function egg(bone: number, at: Point, size: Point, tilt = 0, soft = 0.8): Flesh {
  const c = Math.cos(tilt), s = Math.sin(tilt), [cx, cy, cz] = at, [rx, ry, rz] = size;
  return {
    bone, soft, reach: new THREE.Box3().setFromCenterAndSize(vector(at), new THREE.Vector3().setScalar(2 * Math.max(rx, ry, rz))),
    distance(x, y, z) {
      const px = x - cx, py = y - cy, u = px * c + py * s, v = py * c - px * s, w = z - cz;
      const near = Math.hypot(u / rx, v / ry, w / rz), steep = Math.hypot(u / rx / rx, v / ry / ry, w / rz / rz);
      return steep ? near * (near - 1) / steep : -Math.min(rx, ry, rz);
    },
  };
}
const eye: Point = [9.75, 10.2, 1.2];
function createFlesh() {
  const flesh = [
    egg(hips, [-5.2, 5.9, 0], [3.5, 3.1, 2.7], 0.1), limb(spine, [-4.6, 6.5, 0], [0.4, 6.9, 0], 2.55, 2.2, 1.5), egg(chest, [2.6, 6.1, 0], [3.1, 2.55, 2.15], -0.1, 1.5),
    limb(neck, [4.2, 7, 0], [7.4, 9.2, 0], 1.95, 1.4, 1.3),
    // The skull, the snout, the cheeks and the jaw.
    egg(head, [8.5, 9.85, 0], [1.95, 1.6, 1.5], -0.15, 1), limb(head, [9.5, 9.45, 0], [11.55, 8.95, 0], 1.12, 0.6, 0.9), limb(head, [8.8, 8.7, 0], [11, 8.45, 0], 0.8, 0.4, 0.6),
  ];
  for (const [side, front, back] of [[1, fore, hind], [-1, fore + 3, hind + 3]] as const) {
    const at = ([x, y, z]: Point): Point => [x, y, z * side], [shoulder, elbow, wrist] = foreLeg.map(at) as [Point, Point, Point], [, knee, ankle] = hindLeg.map(at) as [Point, Point, Point];
    flesh.push(
      egg(head, at([9.3, 9.15, 0.7]), [1.1, 0.85, 0.72], 0, 0.7), egg(head, at([9.5, 10.75, 0.95]), [0.75, 0.32, 0.42], -0.2, 0.5),
      egg(head, at([7.35, 11.85, 1.15]), [0.34, 1.35, 0.68], 0.18, 0.5),
      limb(front, shoulder, elbow, 1.15, 0.68, 1.1), limb(front + 1, elbow, wrist, 0.62, 0.36, 0.4), limb(front + 2, wrist, at([4.4, 0.45, 1.7]), 0.36, 0.4, 0.3),
      limb(back, at([-4.9, 5.2, 1.9]), knee, 2.2, 1.25, 1.2), limb(back + 1, knee, ankle, 1.05, 0.46, 0.8), limb(back + 2, ankle, at([-3.2, 0.48, 2.4]), 0.46, 0.46, 0.3),
    );
    for (const k of [-1.5, -0.5, 0.5, 1.5]) {
      flesh.push(limb(front + 2, at([4.5, 0.42, 1.7 + 0.2 * k]), at([5.45, 0.16, 1.7 + 0.36 * k]), 0.17, 0.1, 0.12));
      flesh.push(limb(back + 2, at([-3.2, 0.42, 2.4 + 0.22 * k]), at([-1.75, 0.16, 2.4 + 0.36 * k]), 0.19, 0.11, 0.12));
    }
  }
  const row = [...joints.slice(tail), tailTip];
  for (let i = 0; i < 6; i++) flesh.push(limb(tail + i, row[i]!, row[i + 1]!, 0.85 - 0.08 * i, 0.77 - 0.08 * i, 0.5));
  return flesh;
}

/** How far a place is from the skin. It is negative inside. */
function body(flesh: Flesh[], x: number, y: number, z: number) {
  let d = 1e3;
  for (const one of flesh) {
    const e = one.distance(x, y, z), h = Math.max(one.soft - Math.abs(d - e), 0) / one.soft;
    d = Math.min(d, e) - h * h * one.soft * 0.25;
  }
  return d;
}

/** The skin as a mesh: one point in every cell that it crosses. */
function skin(flesh: Flesh[], cell: number) {
  const box = new THREE.Box3();
  for (const { reach } of flesh) box.union(reach);
  box.expandByScalar(3 * cell);
  const block = 8, size = box.getSize(new THREE.Vector3()).divideScalar(cell * block).ceil().multiplyScalar(block), nx = size.x + 1, ny = size.y + 1, nz = size.z + 1, { x: x0, y: y0, z: z0 } = box.min;
  const field = new Float32Array(nx * ny * nz).fill(1e3), at = (i: number, j: number, k: number) => i + nx * (j + ny * k), half = block * cell / 2, far = half * 2.1;
  // Most of the box is air or deep inside: only blocks near the skin are looked at closely.
  for (let k = 0; k < nz; k += block) for (let j = 0; j < ny; j += block) for (let i = 0; i < nx; i += block) {
    const d = body(flesh, x0 + i * cell + half, y0 + j * cell + half, z0 + k * cell + half), close = Math.abs(d) < far;
    for (let c = k; c < Math.min(nz, k + block); c++) for (let b = j; b < Math.min(ny, j + block); b++) for (let a = i; a < Math.min(nx, i + block); a++)
      field[at(a, b, c)] = close ? body(flesh, x0 + a * cell, y0 + b * cell, z0 + c * cell) : d;
  }
  const points = new Int32Array(field.length).fill(-1), position: number[] = [], normal: number[] = [], index: number[] = [], n = new THREE.Vector3();
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let count = 0, x = 0, y = 0, z = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      if (a & bit) continue;
      const u = field[at(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))]!, b = a | bit, v = field[at(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))]!;
      if (u < 0 === v < 0) continue;
      const t = u / (u - v);
      x += (a & 1) + (bit === 1 ? t : 0); y += (a >> 1 & 1) + (bit === 2 ? t : 0); z += (a >> 2) + (bit === 4 ? t : 0); count++;
    }
    if (!count) continue;
    points[at(i, j, k)] = position.length / 3;
    const px = x0 + (i + x / count) * cell, py = y0 + (j + y / count) * cell, pz = z0 + (k + z / count) * cell, e = cell * 0.7;
    position.push(px, py, pz);
    n.set(body(flesh, px + e, py, pz) - body(flesh, px - e, py, pz), body(flesh, px, py + e, pz) - body(flesh, px, py - e, pz), body(flesh, px, py, pz + e) - body(flesh, px, py, pz - e)).normalize();
    normal.push(n.x, n.y, n.z);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const inside = field[at(i, j, k)]! < 0;
    for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) {
      if (inside === field[at(i + dx, j + dy, k + dz)]! < 0) continue;
      // The four cells around the edge.
      const [ux, uy, uz, vx, vy, vz] = dx ? [0, 1, 0, 0, 0, 1] : dy ? [0, 0, 1, 1, 0, 0] : [1, 0, 0, 0, 1, 0];
      const a = points[at(i - ux - vx, j - uy - vy, k - uz - vz)]!, b = points[at(i - vx, j - vy, k - vz)]!, c = points[at(i, j, k)]!, d = points[at(i - ux, j - uy, k - uz)]!;
      if (inside) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c);
    }
  }
  return { position, normal, index };
}

const isTail = (bone: number) => bone >= tail, isLeg = (bone: number) => bone >= fore && bone < tail, isPaw = (bone: number) => isLeg(bone) && (bone - fore) % 3 === 2;

/** The color of the coat: red, darker along the back, and cream below. */
function coat(p: THREE.Vector3, n: THREE.Vector3, bone: number, out: THREE.Color) {
  const cream = new THREE.Color(0.68, 0.57, 0.43), side = Math.sign(p.z) || 1;
  out.setRGB(0.4, 0.125, 0.032);
  if (isTail(bone)) return out.setRGB(0.36, 0.105, 0.027);
  if (isLeg(bone)) return out.lerp(cream, isPaw(bone) ? 0 : 0.75 * smoothstep(0.35, 0.8, -n.z * side));
  out.lerp(new THREE.Color(0.22, 0.078, 0.028), 0.6 * smoothstep(0.35, 0.95, n.y));
  if (bone !== head) return out.lerp(cream, smoothstep(0.2, 0.55, -n.y + 0.45 * n.x * smoothstep(1, 4, p.x)));
  // A pale ring around the eye, and a pale throat and chin.
  const ring = Math.hypot(p.x - eye[0], p.y - eye[1], Math.abs(p.z) - eye[2]);
  out.lerp(cream, Math.max(0.4 * smoothstep(0.95, 0.65, ring), smoothstep(9, 8.5, p.y) * smoothstep(0.35, -0.2, n.y)));
  return p.x > 11.9 && p.y > 8.8 ? out.setRGB(0.03, 0.018, 0.015) : out;
}

/** Everything that hangs on the bones, in one piece. */
class Hide {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly tone: number[] = [];
  readonly glow: number[] = [];
  readonly bones: number[] = [];
  readonly weights: number[] = [];
  readonly index: number[] = [];
  private readonly flesh: Flesh[];
  constructor(flesh: Flesh[]) { this.flesh = flesh; }
  get count() { return this.position.length / 3; }

  /** The bones that a place follows. The first one moves it most. */
  bound({ x, y, z }: THREE.Vector3) {
    const near = new Map<number, number>();
    for (const { bone, distance } of this.flesh) near.set(bone, Math.min(near.get(bone) ?? 1e3, distance(x, y, z)));
    const order = [...near].sort((a, b) => a[1] - b[1]).slice(0, 4), least = order[0]![1], shares = order.map(([, d]) => Math.max(0, 1 - (d - least) / 1.5) ** 2), sum = shares.reduce((a, b) => a + b);
    return { bones: order.map(([bone]) => bone), shares: shares.map(share => share / sum) };
  }
  point(p: THREE.Vector3, n: THREE.Vector3, tone: THREE.Color, dark: number, glow: number, { bones, shares }: ReturnType<Hide["bound"]>) {
    this.position.push(p.x, p.y, p.z); this.normal.push(n.x, n.y, n.z);
    this.tone.push(tone.r * dark, tone.g * dark, tone.b * dark);
    this.glow.push(tone.r * dark * glow, tone.g * dark * glow * 0.85, tone.b * dark * glow * 0.6);
    this.bones.push(...bones); this.weights.push(...shares);
  }
  geometry() {
    const geometry = new THREE.BufferGeometry(), set = (name: string, values: number[], size = 3) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    set("position", this.position); set("normal", this.normal); set("tone", this.tone); set("glow", this.glow); set("skinWeight", this.weights, 4);
    geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.bones, 4));
    geometry.setIndex(this.index);
    return geometry;
  }
}

function createHide() {
  const flesh = createFlesh(), { position, normal, index } = skin(flesh, 0.2), hide = new Hide(flesh), next = random(1207), tone = new THREE.Color();
  const p = new THREE.Vector3(), n = new THREE.Vector3(), main: number[] = [];
  for (let i = 0; i < position.length; i += 3) {
    const bound = hide.bound(p.fromArray(position, i));
    main.push(bound.bones[0]!);
    hide.point(p, n.fromArray(normal, i), coat(p, n, bound.bones[0]!, tone), isPaw(bound.bones[0]!) ? 0.75 : 0.5, 0.2, bound);
  }
  for (const i of index) hide.index.push(i);

  // Where hairs grow: as many on each triangle as its size and the part of the body ask for.
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), sums: number[] = [];
  let sum = 0;
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(position, 3 * index[i]!); b.fromArray(position, 3 * index[i + 1]!); c.fromArray(position, 3 * index[i + 2]!);
    const bone = main[index[i]!]!, thick = isTail(bone) ? 3.4 : bone === head ? 2 : isPaw(bone) ? 0.5 : 1;
    sums.push(sum += b.sub(a).cross(c.sub(a)).length() * thick);
  }
  const way = new THREE.Vector3(), lie = new THREE.Vector3(), broad = new THREE.Vector3(), shade = new THREE.Vector3(), root = new THREE.Vector3(), q = new THREE.Vector3(), any = () => next() - 0.5;
  const row = [...joints.slice(tail), tailTip];
  /** A hair of two pieces: it leaves the skin along `way` and bends towards `lie`. */
  const hair = (long: number, wide: number, dark: number, glow: number, bound: ReturnType<Hide["bound"]>) => {
    const first = hide.count;
    for (const [t, w, light] of [[0, 1, 0.45], [0.5, 0.85, 0.9], [1, 0, 1.25]] as const) {
      q.copy(root).addScaledVector(way, long * t).addScaledVector(lie, long * 0.3 * t * t);
      if (w) hide.point(q.clone().addScaledVector(broad, -wide * w / 2), shade, tone, dark * light, glow * t, bound);
      hide.point(q.addScaledVector(broad, wide * w / 2), shade, tone, dark * light, glow * t, bound);
    }
    hide.index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2, first + 2, first + 3, first + 4);
  };
  for (let k = 0; k < 23000; k++) {
    const wanted = next() * sum;
    let low = 0, high = sums.length - 1;
    while (low < high) { const middle = low + high >> 1; if (sums[middle]! < wanted) low = middle + 1; else high = middle; }
    const [i, j, l] = [index[3 * low]!, index[3 * low + 1]!, index[3 * low + 2]!], u = Math.sqrt(next()), v = next();
    root.fromArray(position, 3 * i).multiplyScalar(1 - u).addScaledVector(a.fromArray(position, 3 * j), u * (1 - v)).addScaledVector(b.fromArray(position, 3 * l), u * v);
    n.fromArray(normal, 3 * i);
    const bound = hide.bound(root), bone = bound.bones[0]!, ear = bone === head && root.y > 11.3 && root.x < 8.6, dark = 0.72 + 0.56 * next();
    if (root.x > 11.7 && bone === head || Math.hypot(root.x - eye[0], root.y - eye[1], Math.abs(root.z) - eye[2]) < 0.62) continue;
    coat(root, n, bone, tone);
    // The coat lies from the nose to the tail and down the legs.
    if (isTail(bone)) lie.subVectors(vector(row[bone - tail + 1]!), vector(row[bone - tail]!));
    else if (ear) lie.set(-0.15, 1, 0);
    else if (isLeg(bone)) lie.subVectors(isPaw(bone) ? a.copy(pawWay) : a.copy(vector(joints[bone + 1]!)), isPaw(bone) ? b.set(0, 0, 0) : vector(joints[bone]!)).add(c.set(bone >= hind ? -0.9 : -0.4, 0, 0));
    else lie.set(-1, bone === head ? 0.1 : -0.22, 0);
    lie.addScaledVector(n, -lie.dot(n)).normalize();
    const tuft = ear && root.y > 12.6, rise = isTail(bone) ? 0.95 : tuft ? 0.1 : bone === head ? 0.25 : 0.42;
    const tip = isTail(bone) ? smoothstep(tail - 0.5, tail + 1.5, bone + (root.x - row[bone - tail]![0]) / (row[bone - tail + 1]![0] - row[bone - tail]![0])) : 0;
    const long = isTail(bone) ? 1.1 + 2 * tip : tuft ? 2.5 : ear ? 0.45 : bone === head ? 0.32 + 0.4 * smoothstep(10.5, 7.5, root.x) : isPaw(bone) ? 0.22 : isLeg(bone) ? 0.62 : 0.95;
    way.copy(lie).addScaledVector(n, rise).addScaledVector(a.set(any(), any(), any()), isTail(bone) ? 0.6 : 0.4).normalize();
    broad.crossVectors(way, isTail(bone) || tuft ? a.set(any(), any(), any()) : n).normalize();
    shade.copy(n).addScaledVector(way, isTail(bone) ? 0.5 : 0.2).addScaledVector(a.set(any(), any(), any()), 0.5).normalize();
    if (tuft) tone.setRGB(0.24, 0.07, 0.024);
    hair(long * (0.7 + 0.6 * next()), isTail(bone) ? 0.17 : tuft ? 0.1 : bone === head ? 0.09 : 0.14, dark, isTail(bone) ? 2.4 : 1.2, bound);
  }
  // Whiskers.
  tone.setRGB(0.02, 0.015, 0.012);
  for (let k = 0; k < 14; k++) {
    const side = k % 2 ? 1 : -1;
    root.set(11.1 + 0.3 * any(), 8.95 + 0.4 * any(), 0.6 * side);
    way.set(-0.2 + 0.7 * any(), 0.1 + 0.6 * any(), side).normalize(); lie.set(-1, -0.3, 0); broad.set(0.6, 0.8, 0); shade.set(0, 0.6, 0.8 * side);
    hair(2.8 + next(), 0.05, 1, 0, { bones: [head, 0, 0, 0], shares: [1, 0, 0, 0] });
  }
  return hide.geometry();
}

/** A posture. Paws are where they stand, angles are in degrees, and all of it is seen from the side. */
interface Pose {
  /** Where the hips are, and how far the hips, the back, the chest, the neck and the head turn up from the bone before. */
  hips: number[]; back: number[];
  /** The neck and the head to the side. */
  look: number[];
  /** Along, up, out, and the way the paw points: the paws of the left and the right side. */
  fore: number[]; other: number[]; hind: number[]; hindOther: number[];
  /** The way of each piece of the tail, and how far it swings to the side. */
  tail: number[]; swing: number[];
}
const mirror = (fore: number[], hind: number[]) => ({ fore, other: [...fore], hind, hindOther: [...hind] });
const stand: Pose = { hips: [-5.5, 5.7], back: [4, 0, 2, 14, -14], look: [0, 0], ...mirror([3.6, 0.8, 1.7, -14], [-5.6, 1.1, 2.5, -13]), tail: [158, 128, 104, 96, 104, 140], swing: [0] };
const sit: Pose = { hips: [-4.6, 4.1], back: [38, 15, 12, -20, -40], look: [0, 0], ...mirror([5.1, 14.1, 0.7, 48], [-4.8, 1, 2.8, -8]), tail: [146, 106, 90, 86, 100, 142], swing: [0] };
const alert: Pose = { hips: [-4.4, 4.9], back: [50, 15, 9, -12, -56], look: [0, 0], ...mirror([3.7, 11.2, 1.1, -55], [-4.6, 1, 2.8, -8]), tail: [150, 118, 98, 92, 100, 130], swing: [0] };
const clinging: Pose = { hips: [-5.8, 3.9], back: [2, 2, 2, 22, -6], look: [0, 0], ...mirror([5.6, 0.7, 2.9, 0], [-6.2, 0.9, 3.4, 20]), tail: [170, 160, 150, 146, 156, 178], swing: [0] };
const blend = (a: Pose, b: Pose, t: number) => t <= 0 ? a : t >= 1 ? b : Object.fromEntries(Object.entries(a).map(([key, values]) => [key, (values as number[]).map((v, i) => v + (b[key as keyof Pose][i]! - v) * t)])) as unknown as Pose;

/** A smooth curve through values that stand at equal distances around a circle. */
function around(values: number[], at: number) {
  const n = values.length, s = (at % 1 + 1) % 1 * n, i = Math.floor(s), t = s - i, [a, b, c, d] = [-1, 0, 1, 2].map(k => values[(i + k + n) % n]!) as [number, number, number, number];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
/** One leap after the other: `phase` is 0 when the body flies stretched out and 0.5 when the hind paws overtake the front ones. */
function bound(phase: number, high: number): Pose {
  const round = phase * 6.2832, flight = Math.max(0, Math.cos(round)) ** 0.8 * high, bent = 0.5 - 0.5 * Math.cos(round), rising = -Math.sin(round) * Math.min(1, high / 4);
  const front = (lag: number) => [around([8.5, 9, 7.2, 2.8, 0, 1, 4, 7], phase - lag), flight + around([3.6, 1.8, 0.8, 0.8, 1.6, 3, 4, 4.4], phase - lag), 1.8, around([-10, -20, -14, -30, -70, -60, -30, -10], phase - lag)];
  const back = (lag: number) => [around([-11.5, -10, -6, -1.5, 1.2, 0, -4.5, -9.5], phase - lag), flight + around([2.5, 3.4, 3, 2.2, 1.2, 1.1, 1.1, 1.7], phase - lag), 2.7, around([-70, -45, -20, -8, -10, -12, -28, -65], phase - lag)];
  return {
    hips: [-5.5 + 0.8 * bent, 5.4 + flight + 0.7 * bent], back: [2 + 24 * bent + 15 * rising, 2 - 15 * bent, 4 - 28 * bent, 6 + 10 * bent, -8 + 6 * bent], look: [0, 0],
    fore: front(0), other: front(0.05), hind: back(0), hindOther: back(0.03), tail: [0, 1, 2, 3, 4, 5].map(i => 168 + 2.5 * i + (5 + 2.4 * i) * Math.sin(round - 0.7 * i)), swing: [0],
  };
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), turned = (axis: THREE.Vector3, degrees: number) => new THREE.Quaternion().setFromAxisAngle(axis, degrees * Math.PI / 180);

class Skeleton {
  readonly bones = joints.map(() => new THREE.Bone());
  private readonly offsets = joints.map((joint, i) => i ? vector(joint).sub(vector(joints[parents[i]!]!)) : vector(joint));
  private readonly places = joints.map(vector);
  private readonly turns = joints.map(() => new THREE.Quaternion());

  constructor() {
    this.bones.forEach((bone, i) => { bone.position.copy(this.offsets[i]!); if (i) this.bones[parents[i]!]!.add(bone); });
  }
  /** Where the end of the front paws is. */
  get paws() { return this.places[fore + 2]!.clone().add(this.places[fore + 5]!).multiplyScalar(0.5); }

  /** Turns a bone. The bone before it must have its place already. */
  private set(i: number, turn: THREE.Quaternion) {
    const parent = parents[i]!, before = this.turns[parent]!;
    this.places[i]!.copy(this.offsets[i]!).applyQuaternion(before).add(this.places[parent]!);
    this.turns[i]!.copy(turn);
    this.bones[i]!.quaternion.copy(before).invert().multiply(turn);
  }
  /** Bends a leg so that its paw is where it should be. `out` is the way its middle joint goes. */
  private leg(first: number, [along, up, wide, points]: number[], way: THREE.Vector3, out: THREE.Vector3, side: number) {
    const parent = parents[first]!, before = this.turns[parent]!, [, lower, paw] = [this.offsets[first]!, this.offsets[first + 1]!, this.offsets[first + 2]!], one = lower.length(), two = paw.length();
    const from = this.offsets[first]!.clone().applyQuaternion(before).add(this.places[parent]!), to = new THREE.Vector3(along, up, wide! * side).sub(from), d = Math.min(to.length(), (one + two) * 0.985);
    to.normalize();
    const middle = (one * one - two * two + d * d) / (2 * d), bend = out.clone().addScaledVector(to, -out.dot(to)).normalize().multiplyScalar(Math.sqrt(Math.max(0, one * one - middle * middle)));
    const knee = to.clone().multiplyScalar(middle).add(bend), end = to.multiplyScalar(d).sub(knee), between = new THREE.Quaternion();
    const turn = (rest: THREE.Vector3, now: THREE.Vector3, base: THREE.Quaternion) => between.setFromUnitVectors(rest.clone().applyQuaternion(base).normalize(), now.clone().normalize()).clone().multiply(base);
    const upper = turn(lower, knee, before), under = turn(paw, end, upper), a = points! * Math.PI / 180;
    this.set(first, upper); this.set(first + 1, under); this.set(first + 2, turn(way, new THREE.Vector3(Math.cos(a), Math.sin(a), 0.14 * side), under));
  }
  take(pose: Pose) {
    const { bones, places, turns } = this;
    bones[0]!.position.copy(places[0]!.set(pose.hips[0]!, pose.hips[1]!, 0));
    bones[0]!.quaternion.copy(turns[0]!.copy(turned(Z, pose.back[0]!)));
    for (let i = 1; i < 5; i++) this.set(i, turns[i - 1]!.clone().multiply(turned(Y, i > 2 ? pose.look[i - 3]! : 0)).multiply(turned(Z, pose.back[i]!)));
    const elbow = new THREE.Vector3(-0.8, -0.45, 0.35), knee = new THREE.Vector3(0.8, 0.5, 0.45), other = new THREE.Vector3(1, 1, -1);
    this.leg(fore, pose.fore, pawWay, elbow, 1); this.leg(fore + 3, pose.other, pawWay, elbow.clone().multiply(other), -1);
    this.leg(hind, pose.hind, footWay, knee, 1); this.leg(hind + 3, pose.hindOther, footWay, knee.clone().multiply(other), -1);
    const row = [...joints.slice(tail), tailTip];
    for (let i = 0; i < 6; i++) {
      const rest = Math.atan2(row[i + 1]![1] - row[i]![1], row[i + 1]![0] - row[i]![0]) * 180 / Math.PI;
      this.set(tail + i, turned(X, pose.swing[0]! * (i + 1) / 6).multiply(turned(Z, pose.tail[i]! - rest)));
    }
  }
}

/** Where the squirrel stands: a point, the way it looks, and the way out of the ground. */
interface Stand { at: THREE.Vector3; ahead: THREE.Vector3; up: THREE.Vector3 }

/** `along` gives the top of the fallen trunk at a place across the path, and `tree` is the one it runs up. */
export function createSquirrel(along: (x: number) => THREE.Vector3, tree: { fir: Fir; matrix: THREE.Matrix4 }) {
  const fur = new THREE.MeshSSSNodeMaterial({ name: "squirrel", roughness: 0.8, side: THREE.DoubleSide }), glow = attribute<"vec3">("glow", "vec3");
  fur.colorNode = attribute<"vec3">("tone", "vec3");
  fur.thicknessColorNode = glow;
  fur.thicknessDistortionNode = float(0.3);
  fur.thicknessAmbientNode = float(0.1);
  fur.thicknessAttenuationNode = float(1);
  fur.thicknessPowerNode = float(3);
  fur.thicknessScaleNode = float(1.2);
  const mesh = new THREE.SkinnedMesh(createHide(), fur), skeleton = new Skeleton();
  mesh.name = "squirrel";
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.add(skeleton.bones[0]!);
  // The bones have to know their places at rest before the flesh is tied to them.
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(skeleton.bones));
  mesh.scale.setScalar(0.014);
  const wet = new THREE.MeshStandardMaterial({ name: "eyes", color: 0x070403, roughness: 0.06 });
  for (const side of [1, -1]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 14), wet);
    ball.position.set(eye[0], eye[1], eye[2] * side).sub(vector(joints[head]!));
    skeleton.bones[head]!.add(ball);
  }
  const cone = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2).scale(0.65, 1.25, 0.65), new THREE.MeshStandardMaterial({ name: "cone", color: 0x5a3a20, roughness: 0.9 }));
  cone.castShadow = true;
  mesh.add(cone);

  const inverse = new THREE.Matrix4().copy(tree.matrix).invert(), outward = new THREE.Matrix3().getNormalMatrix(tree.matrix);
  /** A place on the bark: `side` is the way around the trunk, `y` how high above its foot. */
  const bark = (side: number, y: number): THREE.Vector3[] => {
    const way = new THREE.Vector3(Math.cos(side), 0, Math.sin(side)).transformDirection(inverse), { here, out } = onTrunk(tree.fir, Math.atan2(way.z, way.x), y / Math.hypot(tree.matrix.elements[4]!, tree.matrix.elements[5]!, tree.matrix.elements[6]!));
    out.applyMatrix3(outward).normalize();
    return [here.applyMatrix4(tree.matrix).addScaledVector(out, 0.03), out];
  };
  const onLog = (x: number, turn = 0): Stand => {
    const at = along(x), ahead = along(x - 0.08).sub(along(x + 0.08)).normalize(), up = new THREE.Vector3(0, 1, 0).addScaledVector(ahead, -ahead.y).normalize();
    return { at, ahead: ahead.applyAxisAngle(up, turn), up };
  };
  const climb = (s: number): Stand => {
    const place = (t: number) => bark(0.3 - 0.42 * t, 0.62 + t), [at, up] = place(s) as [THREE.Vector3, THREE.Vector3], ahead = place(s + 0.05)[0]!.sub(place(s - 0.05)[0]!).normalize();
    return { at, up: up.addScaledVector(ahead, -up.dot(ahead)).normalize(), ahead };
  };
  const put = ({ at, ahead, up }: Stand) => {
    mesh.position.copy(at);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ahead, up, new THREE.Vector3().crossVectors(ahead, up)));
  };
  /** From rest to rest: quick at once, and slower at the end. */
  const ease = (t: number) => 0.45 * t + 0.55 * t * t * (3 - 2 * t);
  /** A run from one place to another in whole leaps. */
  const run = (time: number, from: number, till: number, far: number, high: number, rest: Pose, after: Pose): [number, Pose] => {
    const t = Math.min(1, Math.max(0, (time - from) / (till - from))), s = ease(t), leaps = Math.max(1, Math.round(far / 0.48));
    const pose = bound(0.5 + s * leaps, high);
    return [s, t < 0.5 ? blend(rest, pose, smoothstep(0, 0.1, time - from)) : blend(pose, after, smoothstep(-0.1, 0.02, time - till))];
  };
  /** It gnaws for a while, stops, and looks about in short turns of its head. */
  const eating = (time: number): Pose => {
    const busy = smoothstep(-0.25, 0.05, Math.sin(time * 1.7 + 0.6) + 0.35 * Math.sin(time * 4.1)), bite = Math.sin(time * 47) * busy, turn = 26 * Math.round(1.4 * Math.sin(time * 2.3)) * (1 - busy);
    const pose = blend(sit, sit, 0), [a, b, c, d] = sit.fore as [number, number, number, number];
    const paw = [a, b + 0.16 * bite - 0.5 * (1 - busy), c, d + 5 * bite];
    return { ...pose, fore: paw, other: [...paw], back: [38, 15, 12 + 0.6 * bite, -20, -40 + 2.6 * bite + 6 * (1 - busy)], look: [turn * 0.4, turn * 0.6], tail: sit.tail.map((v, i) => v + 1.5 * i * Math.sin(time * 1.3 - 0.5 * i)), swing: [4 * Math.sin(time * 0.9)] };
  };
  const flick = (pose: Pose, time: number, much: number): Pose => ({ ...pose, tail: pose.tail.map((v, i) => v + much * (0.4 + 0.3 * i) * Math.sin(time * 21 - 0.8 * i) * Math.max(0, Math.sin(time * 5))) });

  const first = 0.9, second = -0.3, last = -2.2;
  return {
    mesh,
    /** The squirrel at a moment of the walk. */
    update(time: number) {
      let pose: Pose, hold = false;
      if (time < 5.9) {
        const [s, moving] = run(time, 5.3, 5.9, first - second, 5, stand, stand), up = smoothstep(4.95, 4.45, time);
        put(onLog(first + (second - first) * s, 0.75 * smoothstep(5.25, 4.8, time)));
        pose = time < 5.3 ? blend(stand, eating(time), up) : moving;
        hold = up > 0.7;
      } else if (time < 10.75) {
        // It gnaws in the middle of the path until somebody comes too near.
        const up = smoothstep(6.3, 6.6, time), scared = smoothstep(9.75, 9.9, time), away = smoothstep(10.5, 10.72, time);
        put(onLog(second, 0.85 * smoothstep(6.1, 6.6, time) * (1 - away)));
        const watching = { ...flick(alert, time, 9), look: [-14, -22] };
        pose = blend(blend(flick(stand, time, 6), blend(eating(time), watching, scared), up), stand, away);
        hold = up > 0.7 && scared < 0.3;
      } else if (time < 11.4) {
        const [s, moving] = run(time, 10.75, 11.4, second - last, 5.5, stand, bound(0.95, 5));
        put(onLog(second + (last - second) * s));
        pose = moving;
      } else if (time < 11.75) {
        // The leap from the log to the tree.
        const t = (time - 11.4) / 0.35, a = onLog(last), b = climb(0), basis = ({ ahead, up }: Stand) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ahead, up, new THREE.Vector3().crossVectors(ahead, up)));
        mesh.position.lerpVectors(a.at, b.at, t).y += 0.75 * t * (1 - t);
        mesh.quaternion.slerpQuaternions(basis(a), basis(b), smoothstep(0.1, 1, t));
        pose = blend(bound(0.95, 5), clinging, smoothstep(0.55, 1, t));
      } else {
        const rest = 1.45, [s, moving] = time < 13.2 ? run(time, 11.75, 12.4, rest, 1.4, clinging, clinging) : run(time, 13.2, 14.3, 2.4, 1.4, clinging, clinging);
        put(climb(time < 13.2 ? rest * s : rest + 2.4 * s));
        pose = time > 12.4 && time < 13.2 ? { ...flick(clinging, time, 12), look: [18, 30] } : moving;
      }
      mesh.visible = time < 14.3;
      if (!mesh.visible) return;
      skeleton.take(pose);
      cone.visible = hold;
      cone.position.copy(skeleton.paws).add(new THREE.Vector3(0.75, 1.1, 0));
      cone.rotation.set(1.35, 0, 0.3);
    },
  };
}
