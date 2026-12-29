import * as THREE from "three/webgpu";
import { attribute, float, mix, mx_fractal_noise_float, positionView, positionWorld, smoothstep as ramp, vec3 } from "three/tsl";
import { atCabin, elkPlace, fromStream, height, onMeadow, pathX, slope } from "./land.ts";
import { leaf, Places } from "./instances.ts";
import { fbm, noise, random, smoothstep } from "./random.ts";
import { sway } from "./wind.ts";

/** A piece of meadow: bent blades, some of them with an ear. All of its triangles are real ones, without a cutout. */
interface Look { low: THREE.Color; high: THREE.Color; ripe: THREE.Color; ears: number; tall: number; dense?: boolean; tuft?: boolean }
const dry: Look = { low: new THREE.Color(0.026, 0.0225, 0.0135), high: new THREE.Color(0.071, 0.0585, 0.0385), ripe: new THREE.Color(0.105, 0.085, 0.058), ears: 0.42, tall: 1, dense: true };
const green: Look = { low: new THREE.Color(0.022, 0.034, 0.009), high: new THREE.Color(0.085, 0.115, 0.034), ripe: new THREE.Color(0.13, 0.115, 0.055), ears: 0.05, tall: 0.55, tuft: true };


function sod(seed: number, blades: number, wide: number, joints: number, { low, high, ripe, ears, tall: size, dense, tuft } = dry, side = 1.1, plump = 1) {
  const next = random(seed), position: number[] = [], normal: number[] = [], tone: number[] = [], index: number[] = [];
  // Blades that stand close take the light from each other. A ray for each of them would only be noise: they are thinner than
  // a pixel a few steps away. So their color has the shade in it, and the meadow casts no shadows on itself.
  const color = new THREE.Color(), open = (up: number) => dense ? 0.32 + 0.68 * smoothstep(0.05, 0.8, up / (0.84 * size)) : 1;
  for (let b = 0; b < blades; b++) {
    let x = (next() - 0.5) * side * 1.25, z = (next() - 0.5) * side * 1.25, turn = next() * 6.28, tall = (0.42 + 0.42 * next()) * size, bend = 0.1 + 0.34 * next() ** 1.5;
    // The blades of a tuft come from one root and hang over on all sides.
    if (tuft) { turn = Math.atan2(z, x) + (next() - 0.5) * 1.4; x *= 0.35; z *= 0.35; bend = 0.25 + 0.75 * next(); }
    const dx = Math.cos(turn), dz = Math.sin(turn), face = turn + (next() - 0.5) * 1.6, sx = -Math.sin(face), sz = Math.cos(face), ear = next() < ears, width = wide * (0.7 + 0.6 * next()), hue = dense ? 0.7 + 0.5 * next() : 0.6 + 0.7 * next();
    const first = position.length / 3;
    for (let j = 0; j <= joints; j++) {
      const t = j / joints, out = bend * tall * t * t, half = j === joints ? 0 : width * (1 - 0.55 * t) * 0.5;
      color.copy(low).lerp(high, Math.min(1, t * 1.25)).multiplyScalar(hue * open(tall * t));
      for (const s of j === joints ? [0] : [-1, 1]) {
        position.push(x + dx * out + sx * half * s, tall * t * (1 - 0.18 * bend * t), z + dz * out + sz * half * s);
        // Normals that lean to the sky make a meadow of the blades.
        normal.push(...new THREE.Vector3(dx * 0.35 + sz * 0.25, 1, dz * 0.35 - sx * 0.25).normalize().toArray());
        tone.push(color.r, color.g, color.b);
      }
      if (j === joints) index.push(first + 2 * j - 2, first + 2 * j - 1, first + 2 * j);
      else if (j) { const a = first + 2 * j - 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    if (!ear) continue;
    // An ear nods at the tip: small grains on both sides of a stem that goes on in the way of the blade.
    const out = bend * tall, top = tall * (1 - 0.18 * bend), long = (0.07 + 0.06 * next()) * plump, sink = 0.2 + 0.8 * next(), grain = 0.19 * long, thick = 0.028 * plump * (0.07 + 0.04 * next());
    for (let k = 0; k < 6; k++) {
      const t = k / 6, side = k % 2 ? 1 : -1, px = x + dx * (out + long * t * 0.5), py = top - 0.02 + long * t * (0.9 - sink * t), pz = z + dz * (out + long * t * 0.5), first = position.length / 3;
      color.copy(ripe).multiplyScalar(hue * open(tall) * (0.8 + 0.4 * next()));
      for (const [u, v] of [[0, 0], [side * 1.5, 0.35], [side * 0.7, 1]] as const) {
        position.push(px + sx * u * thick + dx * grain * v * 0.5, py + grain * v * 1.6, pz + sz * u * thick + dz * grain * v * 0.5);
        normal.push(...new THREE.Vector3(dx * 0.3 + sx * side * 0.4, 0.85, dz * 0.3 + sz * side * 0.4).normalize().toArray());
        tone.push(color.r, color.g, color.b);
      }
      index.push(first, first + 1, first + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("tone", new THREE.Float32BufferAttribute(tone, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Last year's grass, which lies on the ground between the stems. */
function thatch(seed: number) {
  const next = random(seed * 311), position: number[] = [], normal: number[] = [], tone: number[] = [], index: number[] = [], color = new THREE.Color();
  for (let b = 0; b < 120; b++) {
    const a = next() * 6.28, r = 0.42 * Math.sqrt(next()), turn = next() * 6.28, long = 0.14 + 0.26 * next(), half = 0.002 + 0.0022 * next(), bow = (next() - 0.5) * 0.5 * long, lift = 0.008 + 0.035 * next() ** 2, first = position.length / 3;
    const dx = Math.cos(turn), dz = Math.sin(turn);
    color.setRGB(0.062, 0.051, 0.033).multiplyScalar(0.4 + 0.9 * next());
    for (let j = 0; j <= 3; j++) {
      const t = j / 3, along = (t - 0.5) * long, off = bow * 4 * t * (1 - t);
      for (const s of [-1, 1]) {
        position.push(Math.cos(a) * r + dx * along - dz * (off + s * half), 0.004 + lift * 4 * t * (1 - t), Math.sin(a) * r + dz * along + dx * (off + s * half));
        normal.push(0, 1, 0); tone.push(color.r, color.g, color.b);
      }
      if (j) { const c = first + 2 * j - 2; index.push(c, c + 1, c + 2, c + 1, c + 3, c + 2); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("tone", new THREE.Float32BufferAttribute(tone, 3));
  geometry.setIndex(index);
  return geometry;
}

/** What the sun lights from behind glows. Straw in a meadow does not shine: the blades in front of it hide it from the sun. */
function blade(meadow: boolean) {
  const material = new THREE.MeshSSSNodeMaterial({ name: "grass", roughness: meadow ? 1 : 0.7, specularIntensity: meadow ? 0 : 1, side: THREE.DoubleSide });
  const own = attribute<"vec3">("tone", "vec3"), away = ramp(3, 16, positionView.z.negate());
  // Some patches are greener and lower, others ripe.
  const field = ramp(0.3, 0.7, mx_fractal_noise_float(positionWorld.xz.mul(0.16), 3).mul(0.5).add(0.5));
  // Far away a pixel holds many blades and shows their mean.
  const tone = meadow ? mix(own, vec3(0.047, 0.0385, 0.025), away).mul(mix(vec3(0.72, 0.76, 0.7), vec3(1.18, 1.1, 1.05), field)) : own;
  material.colorNode = tone;
  material.thicknessColorNode = tone.mul(vec3(1.35, 1.18, 0.82));
  material.thicknessDistortionNode = float(0.2);
  material.thicknessAmbientNode = float(0.16);
  material.thicknessAttenuationNode = float(1);
  material.thicknessPowerNode = float(2.5);
  material.thicknessScaleNode = float(0.9);
  return material;
}

/** The head of a yarrow: small white flowers on stalks that come from one point. */
function umbel() {
  const next = random(88), position: number[] = [], index: number[] = [], p = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < 16; k++) {
    const a = k * 2.4, r = Math.sqrt((k + 0.5) / 16), size = 0.17 + 0.08 * next(), first = position.length / 3;
    p.set(Math.cos(a) * r, 0.28 * (1 - r * r) + 0.08 * next(), Math.sin(a) * r);
    // Five petals in one piece, tilted a little, and a stalk below them.
    position.push(p.x, p.y + 0.05, p.z);
    for (let i = 0; i < 5; i++) position.push(p.x + Math.cos(i * 1.2566 + a) * size, p.y - 0.12 * size * r + 0.03 * next(), p.z + Math.sin(i * 1.2566 + a) * size);
    for (let i = 0; i < 5; i++) index.push(first, first + 1 + (i + 1) % 5, first + 1 + i);
    side.crossVectors(up, p).normalize().multiplyScalar(0.02);
    position.push(p.x + side.x, p.y, p.z + side.z, p.x - side.x, p.y, p.z - side.z, 0, -1.1, 0);
    index.push(first + 6, first + 7, first + 8);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function createMeadow() {
  const group = new THREE.Group(), next = random(5);
  const fine = [1, 2, 3].map(seed => sod(seed, 300, 0.0066, 3)), coarse = [4, 5].map(seed => sod(seed, 100, 0.016, 2, dry, 1.1, 1.7));
  const near = fine.map(() => new Places()), far = coarse.map(() => new Places()), flowers = new Places();
  // What would grow in the cabin.
  const step = 0.74, gone = [new Places()];
  for (let z = -26.5; z > -120; z -= step) for (let x = -46; x < 34; x += step) {
    const px = x + (next() - 0.5) * step, pz = z + (next() - 0.5) * step, cover = onMeadow(px, pz);
    // At its edge the meadow gets low and thin, and single tufts of it stand farther down the bank.
    const spread = cover + 0.3 * fbm(px * 0.55, pz * 0.55, 19);
    if (spread < 0.06 || next() > 0.16 + spread * 1.3) continue;
    const aside = Math.abs(px - pathX(pz)), reach = Math.hypot(px, pz + 40);
    if (reach > 24 && next() < 0.45) continue;
    // Where the sods are fewer they are wider.
    const wide = reach > 24 ? 1.4 : 1, trail = aside < 0.35 && pz > -60 ? 0.8 : 1, stands = Math.hypot(px - elkPlace.x, pz - elkPlace.z) < 1.3 ? 0.5 : 1;
    const tall = (0.92 + 0.35 * fbm(px * 0.21, pz * 0.21, 2) * 2) * trail * stands * Math.min(1, 0.36 + 0.7 * cover);
    // Wide blades where the walk never comes near, so that they do not get thinner than a pixel.
    const inside = atCabin(px, pz, 0.15), places = inside ? gone : Math.hypot(px - pathX(pz) * 0.75, Math.max(0, -39.5 - pz)) < 7 ? near : far, kind = Math.floor(next() * places.length);
    places[kind]!.add(px, height(px, pz) - 0.03, pz, next() * 6.28, [wide, Math.max(0.3, tall), wide], 0.1 * noise(px * 0.4, pz * 0.4, 8));
    if (next() < 0.32 && trail === 1) (inside ? gone[0]! : flowers).add(px, height(px, pz) + tall * (0.72 + 0.2 * next()), pz, next() * 6.28, 0.02 + 0.014 * next(), 0.35 * next());
  }
  const meadow = blade(true);
  // The grass that lies on the ground, where the walk looks down on it.
  const lying = [8, 9].map(thatch), under = lying.map(() => new Places());
  for (let i = 0; i < 1500; i++) {
    const z = -26 - 24 * next(), x = pathX(z) + (next() + next() - 1) * 8;
    if (onMeadow(x, z) + 0.3 * fbm(x * 0.55, z * 0.55, 19) > 0.1 + 0.25 * next()) under[i % 2]!.on(new THREE.Vector3(x, height(x, z), z), slope(x, z), next() * 6.28, new THREE.Vector3(1, 1, 1));
  }
  under.forEach((places, i) => group.add(places.mesh("fallen grass", lying[i]!, meadow)));
  near.forEach((places, i) => group.add(sway(places.mesh("meadow", fine[i]!, meadow), 0.2, 1.9)));
  far.forEach((places, i) => group.add(sway(places.mesh("far meadow", coarse[i]!, meadow), 0.2, 1.9)));
  for (const sods of group.children) sods.castShadow = false;
  // Thin green tufts in the wood, most of them where it gets light.
  const blades = [6, 7].map(seed => sod(seed, 60, 0.0055, 4, green, 0.42)), tufts = blades.map(() => new Places());
  for (let i = 0, n = 0; i < 60000 && n < 2100; i++) {
    const x = -16 + 27 * next(), z = -32 + 38 * next(), aside = Math.abs(x - pathX(z)), light = smoothstep(-16, -25, z);
    if (aside < 0.6 || Math.abs(fromStream(x, z)) < 2.7 || onMeadow(x, z) > 0.3 + 0.5 * next() ** 2 || fbm(x * 0.5, z * 0.5, 77) < 0.12 - 0.27 * light) continue;
    tufts[n % 2]!.add(x, height(x, z) - 0.02, z, next() * 6.28, 0.6 + 0.7 * next(), 0.2 * next());
    n++;
  }
  const thin = blade(false);
  tufts.forEach((places, i) => group.add(sway(places.mesh("tufts", blades[i]!, thin), 0.17, 2.6)));
  const bloom = leaf(0xf2ede0, new THREE.Color(0.9, 0.85, 0.76), { roughness: 0.8 });
  bloom.name = "flowers";
  group.add(sway(flowers.mesh("flowers", umbel(), bloom), 0.2, 1.9, 0.75));
  return group;
}
