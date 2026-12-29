// The trees: old firs with thin ones between them, young ones that reach down to the ground, and a few birches.
import { Tree } from "@dgreenheck/ez-tree";
import * as THREE from "three/webgpu";
import { mix, mx_fractal_noise_float, normalWorld, positionWorld, smoothstep, texture, uv, vec2, vec3 } from "three/tsl";
import { relief, surface } from "./assets.ts";
import { branches, type Fir, follow, trunk } from "./fir.ts";
import { leaf, Places } from "./instances.ts";
import { atCabin, edge, fromStream, height, pathX } from "./land.ts";
import { fbm, noise, random } from "./random.ts";
import { sway } from "./wind.ts";

/** The crown of a birch of about `tall` metres that starts at the share `from` of its height. */
function crown(seed: number, tall: number, from: number, branches: number, twigs: number, twig: number, reach = 1) {
  // ez-tree bends thin branches more, so a tree grows at the size its settings are made for and shrinks afterwards.
  const grown = 60, scale = tall / grown, tree = new Tree(), { options } = tree;
  tree.loadPreset("Pine Medium");
  options.seed = seed;
  Object.assign(options.branch.length, { 0: grown, 1: grown * 0.2 * reach });
  Object.assign(options.branch.radius, { 0: grown * 0.004, 1: 1.35 });
  Object.assign(options.branch.children, { 0: branches });
  Object.assign(options.branch.start, { 1: from });
  Object.assign(options.branch.angle, { 1: 100 });
  Object.assign(options.branch.gnarliness, { 0: 0, 1: 0.09 });
  // It would bend thin branches straight up.
  options.branch.force.strength = 0;
  Object.assign(options.branch.sections, { 0: 6, 1: 4 });
  Object.assign(options.branch.segments, { 0: 5, 1: 3 });
  options.leaves.count = twigs;
  options.leaves.size = twig / scale;
  options.leaves.sizeVariance = 0.35;
  options.leaves.start = 0.12;
  options.leaves.angle = 38;
  tree.generate();
  const [wood, leaves] = [tree.branchesMesh, tree.leavesMesh].map(({ geometry }) => {
    const plain = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "uv"]) plain.setAttribute(name, geometry.getAttribute(name));
    plain.setIndex(geometry.getIndex());
    return plain.scale(scale, scale, scale);
  });
  return { wood: wood!, leaves: leaves! };
}

/** Where the birches stand, and how thick they are. */
const birchSpots = [[-2.15, 2.0, 1.15], [3.6, -25.8, 0.9], [4.9, -27.6, 0.75], [-9.5, -12.4, 1], [7.7, -34, 0.9], [9.2, -41, 1], [-6.2, -24.6, 0.8], [10.6, -52, 1.1]] as const;

/** Whether a tree of this size may stand here. */
function free(x: number, z: number) {
  const across = fromStream(x, z), aside = Math.abs(x - pathX(z));
  // The squirrel needs the fallen trunk for itself.
  if (Math.abs(z + 12.6) < 1.5 && aside < 5 || birchSpots.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 1.3)) return false;
  if (z > 11 || aside < 2.1 || Math.abs(across) < 4.2) return false;
  // Between the path and the sun the wood is open, so that its light falls in between the trunks.
  if (across > 0 && x < pathX(z) && x > pathX(z) - 3 - 0.41 * Math.max(0, 7 - z)) return noise(x * 0.37, z * 0.37, 4) > 0.3;
  if (across < 0) return z > -78 && (x > 8.5 + 0.09 * (edge - z) + 1.6 * noise(z * 0.2, 1) || x < -19 + 2 * noise(z * 0.2, 5) && z > -48);
  return true;
}

/** The ways to grow. `slim` ones stand in the shade of the others, and those at the `edge` get light down to the ground. */
const kinds = {
  old: [1, 2, 3].map((seed, i): Fir => ({ seed, tall: 25, radius: 0.36, live: [10, 8.5, 11.5][i]!, reach: 3.1, rise: 0.62, whorl: 5, twig: 0.95, gap: 0.5, dead: 34 })),
  slim: [4, 5, 6].map((seed, i): Fir => ({ seed, tall: 17, radius: 0.13, live: [5.5, 4, 7][i]!, reach: 1.5, rise: 0.5, whorl: 4, twig: 0.7, gap: 0.42, dead: 40 })),
  edge: [7, 8, 9].map((seed, i): Fir => ({ seed, tall: [13, 16, 11][i]!, radius: 0.17, live: [1.3, 2.2, 0.9][i]!, reach: 2.1, rise: 0.46, whorl: 5, twig: 0.72, gap: 0.4, dead: 10 })),
  young: [10, 11, 12].map((seed, i): Fir => ({ seed, tall: [3, 2.4, 1.8][i]!, radius: 0.035, live: 0.18, reach: [0.95, 0.85, 0.7][i]!, rise: 0.17, whorl: 6, twig: 0.33, gap: 0.16, dead: 0 })),
};

export async function createTrees() {
  const group = new THREE.Group(), next = random(20261228);
  const [barkColor, barkNormal, bark, barkDepth, moss, twig, birch, gold] = await Promise.all([
    surface("pine_bark_diffuse.jpg", true), surface("pine_bark_nor_gl.jpg"), relief("pine_bark_displacement.jpg"), surface("pine_bark_displacement.jpg"),
    surface("moss_wood_diffuse.jpg", true), surface("fir_twigs.png", true), surface("birch_bark.jpg", true), surface("aspen_twig.png", true),
  ]);

  const wood = new THREE.MeshStandardNodeMaterial({ name: "bark", map: barkColor, normalMap: barkNormal, roughness: 0.95 });
  wood.normalScale.set(1.7, 1.7);
  // No light gets into the cracks. Moss sits near the ground and more on one side, and it holds on in the cracks first.
  const deep = texture(barkDepth, uv()).r, open = smoothstep(0.34, 0.72, deep);
  const patch = mx_fractal_noise_float(positionWorld.mul(vec3(1.7, 0.8, 1.7)), 4).mul(0.5).add(0.5);
  const low = smoothstep(2.6, 0, positionWorld.y).mul(0.26), covered = smoothstep(0.62, 0.8, patch.add(normalWorld.x.mul(0.16)).add(low).add(open.oneMinus().mul(0.1)));
  const plain = texture(barkColor, uv()).rgb.mul(vec3(1.05, 0.84, 0.7)).mul(open.mul(0.95).add(0.18));
  wood.colorNode = mix(plain, texture(moss, uv().mul(1.7)).rgb.mul(vec3(0.62, 0.5, 0.5)), covered.mul(0.85));
  const limbs = new THREE.MeshStandardMaterial({ name: "branches", color: 0x54463a, roughness: 0.95 });
  const needles = leaf(0x7b8b68, new THREE.Color(0.15, 0.18, 0.06), { map: twig, roughness: 0.85 });
  needles.name = "needles";

  // Where they stand: by throwing darts, each at least its own distance from all others.
  const spots: { x: number; z: number; size: number; kind: "old" | "slim" | "edge" }[] = [];
  for (let i = 0; i < 16000 && spots.length < 560; i++) {
    const x = -36 + 86 * next(), z = -78 + 90 * next(), what = next(), light = z < -25 || Math.abs(x - pathX(z)) > 26;
    const kind = what < (light ? 0.5 : 0.05) ? "edge" : what < 0.52 ? "slim" : "old", dense = kind === "slim" ? 1 + 0.9 * next() : 1.9 + 1.4 * next();
    if (free(x, z) && spots.every(o => (o.x - x) ** 2 + (o.z - z) ** 2 > dense ** 2)) spots.push({ x, z, size: 0.66 + 0.6 * next() ** 1.4, kind });
  }
  const beside: { fir: Fir; copies: readonly THREE.Matrix4[] }[] = [];
  for (const [kind, all] of Object.entries(kinds) as [keyof typeof kinds, Fir[]][]) {
    if (kind === "young") continue;
    const old = kind === "old", shapes = all.map(fir => ({ near: trunk(fir, old ? 88 : 36, old ? 150 : 70, bark, 0.13), far: trunk(fir, old ? 18 : 10, 18, bark, 0.02), ...branches(fir) }));
    const near = all.map(() => new Places()), far = all.map(() => new Places()), both = all.map(() => new Places());
    for (const { x, z, size, kind: own } of spots) {
      if (own !== kind) continue;
      const i = Math.floor(next() * 3), turn = next() * 6.28, close = Math.min(Math.hypot(x - pathX(z), Math.max(0, z - 6)), Math.hypot(x - pathX(-22), z + 22)) < 7.5 && z > -36;
      const tall = 0.84 + 0.3 * next(), lean = 0.04 * next(), scale: [number, number, number] = [size, tall, size], at = [x, height(x, z) - 0.05, z, turn] as const;
      if (atCabin(x, z, 1.6)) continue;
      (close ? near : far)[i]!.add(...at, scale, lean);
      both[i]!.add(...at, [0.45 + 0.5 * size, tall, 0.45 + 0.5 * size], lean);
    }
    all.forEach((fir, i) => beside.push({ fir, copies: near[i]!.all }));
    const reach = old ? 0.007 : 0.013, pace = old ? 0.9 : 1.3;
    shapes.forEach((shape, i) => group.add(sway(near[i]!.mesh("near trunks", shape.near, wood), reach, pace), sway(far[i]!.mesh("trunks", shape.far, wood), reach, pace),
      sway(both[i]!.mesh("branches", shape.wood, limbs), reach, pace), sway(both[i]!.mesh("needles", shape.needles, needles), reach, pace)));
  }

  // Young firs between them, with branches down to the ground.
  const sprouts = leaf(0x9dae82, new THREE.Color(0.18, 0.225, 0.075), { map: twig, roughness: 0.85 });
  sprouts.name = "young needles";
  const low3 = kinds.young.map(() => new Places());
  for (let i = 0, n = 0; i < 9000 && n < 190; i++) {
    const x = -26 + 58 * next(), z = -62 + 70 * next(), aside = Math.abs(x - pathX(z));
    if (!free(x, z) && !(z > -19 && aside > 2.4) || aside < 2 || Math.abs(fromStream(x, z)) < 3.6 || fbm(x * 0.17, z * 0.17, 8) < (x < pathX(z) ? 0.14 : 0.02)) continue;
    low3[i % 3]!.add(x, height(x, z) - 0.04, z, next() * 6.28, 0.3 + 0.8 * next() ** 1.7, 0.08 * next());
    n++;
  }
  kinds.young.forEach((fir, i) => {
    const shape = branches(fir), stem = trunk(fir, 6, 8, () => 0.5, 0);
    group.add(sway(low3[i]!.mesh("young stems", stem, limbs), 0.035, 1.9), sway(low3[i]!.mesh("young branches", shape.wood, limbs), 0.035, 1.9), sway(low3[i]!.mesh("young firs", shape.needles, sprouts), 0.035, 1.9));
  });

  // A few birches where it gets light.
  const pale = new THREE.MeshStandardNodeMaterial({ name: "birch bark", roughness: 0.7 });
  pale.colorNode = texture(birch, uv().mul(vec2(1, 0.8))).rgb.mul(vec3(1.02, 0.98, 0.9));
  const slender = { seed: 5, tall: 13, radius: 0.15 }, stem = trunk(slender, 40, 60, () => 0.5, 0), golden = leaf(0x8a9a70, new THREE.Color(0.17, 0.2, 0.075), { map: gold });
  golden.name = "birch leaves";
  const top = crown(31, 13, 0.42, 44, 15, 0.5, 1.1), birches = new Places();
  for (const [x, z, size] of birchSpots)
    birches.add(x, height(x, z) - 0.05, z, x * 3, [size, 1, size], 0.05);
  group.add(sway(birches.mesh("birches", stem, pale), 0.008, 1.1), sway(birches.mesh("birch branches", follow(top.wood, slender), limbs), 0.008, 1.1), sway(birches.mesh("birch leaves", follow(top.leaves, slender), golden), 0.008, 1.1));
  return { group, beside };
}
