// What grows and lies on the ground of the wood and in the stream.
import * as THREE from "three/webgpu";
import { attribute, color, mix, mx_fractal_noise_float, normalWorld, positionWorld, smoothstep, texture, uv, vec3 } from "three/tsl";
import { type Part, parts } from "./assets.ts";
import { leaf, Places } from "./instances.ts";
import { fromStream, height, onMeadow, pathX, slope, streamZ, waterLevel } from "./land.ts";
import { fbm, noise, random } from "./random.ts";
import { caustics } from "./water.ts";
import { sway } from "./wind.ts";

/** Stone that moss covers from above and that light from the ripples plays on below the water. */
function stone(part: Part, tint: THREE.ColorRepresentation, grey: number, moss: number) {
  const { map, normalMap } = part.material, material = new THREE.MeshStandardNodeMaterial({ name: "stone", normalMap, roughness: 0.85 });
  const own = texture(map!, uv()).rgb, plain = mix(own, vec3(own.dot(vec3(0.3, 0.6, 0.1))), grey).mul(color(new THREE.Color(tint)));
  const green = smoothstep(0.35, 0.8, normalWorld.y.add(mx_fractal_noise_float(positionWorld.mul(3.1), 3).mul(0.5))).mul(moss);
  const above = positionWorld.y.sub(waterLevel), wet = smoothstep(0.1, 0.02, above);
  material.colorNode = mix(plain, vec3(0.13, 0.16, 0.04), green.mul(smoothstep(0, 0.12, above))).mul(mix(1, 0.55, wet))
    .mul(caustics(positionWorld.xz).mul(smoothstep(0, -0.04, above)).add(1));
  material.roughnessNode = mix(mix(0.9, 0.42, wet), 0.95, smoothstep(-0.01, 0.01, above).oneMinus());
  return material;
}

/** A pebble of one centimetre in half: a ball that is dented and flattened. */
function pebble(seed: number, detail: number) {
  const geometry = new THREE.IcosahedronGeometry(1, detail), { position } = geometry.attributes, p = new THREE.Vector3(), normals: number[] = [];
  const at = (d: THREE.Vector3) => {
    const r = 1 + 0.34 * noise(d.x * 0.9 + seed * 5, d.y * 0.9, d.z * 0.9) + 0.1 * noise(d.x * 2.3, d.y * 2.3 + seed, d.z * 2.3);
    return new THREE.Vector3(d.x * r * 1.15, d.y * r * 0.62, d.z * r * 0.92);
  };
  for (let i = 0; i < position!.count; i++) {
    p.fromBufferAttribute(position as THREE.BufferAttribute, i).normalize();
    const side = new THREE.Vector3(Math.abs(p.x) < 0.7 ? 1 : 0, Math.abs(p.x) < 0.7 ? 0 : 1, 0).cross(p).normalize(), up = p.clone().cross(side), here = at(p), e = 0.08;
    const n = at(p.clone().addScaledVector(side, e).normalize()).sub(here).cross(at(p.clone().addScaledVector(up, e).normalize()).sub(here)).normalize();
    if (n.dot(p) < 0) n.negate();
    normals.push(n.x, n.y, n.z);
    position!.setXYZ(i, here.x, here.y, here.z);
  }
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

/** Half a metre of ground with needles, twigs and small sticks on it. */
function litter(seed: number) {
  const next = random(seed * 977), position: number[] = [], tone: number[] = [], index: number[] = [], color = new THREE.Color();
  const tones = [0x8a5a34, 0x6d4526, 0xa9784a, 0x5a4636, 0x93806a, 0x7c4a26].map(value => new THREE.Color(value));
  for (let k = 0; k < 110; k++) {
    const stick = next() < 0.12, long = stick ? 0.06 + 0.13 * next() ** 2 : 0.025 + 0.03 * next(), wide = stick ? 0.0022 + 0.002 * next() : 0.0011, a = next() * 6.28, turn = next() * 6.28, r = 0.36 * Math.sqrt(next());
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = 0.004 + 0.008 * next(), rise = (next() - 0.35) * 0.35 * long, dx = Math.cos(turn), dz = Math.sin(turn), first = position.length / 3;
    color.copy(tones[Math.floor(next() * tones.length)]!).multiplyScalar(0.6 + 0.8 * next());
    // A stick has a ridge, and a needle is flat.
    const rows: [number, number, number][] = stick ? [[0, -1, 0], [0, 0, 1.6], [0, 1, 0], [1, -0.6, 0], [1, 0, 1], [1, 0.6, 0]] : [[0, -1, 0], [0, 1, 0], [1, -1, 0], [1, 1, 0]];
    for (const [t, s, up] of rows) { position.push(x + dx * long * (t - 0.5) - dz * wide * s, y + rise * t + wide * up, z + dz * long * (t - 0.5) + dx * wide * s); tone.push(color.r, color.g, color.b); }
    const n = rows.length / 2;
    for (let i = 0; i < n - 1; i++) index.push(first + i, first + i + n, first + i + 1, first + i + 1, first + i + n, first + i + n + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(tone, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const { normal } = geometry.attributes;
  for (let i = 0; i < normal!.count; i++) if (normal!.getY(i) < 0) normal!.setXYZ(i, -normal!.getX(i), -normal!.getY(i), -normal!.getZ(i));
  return geometry;
}

export async function createPlants() {
  const group = new THREE.Group(), next = random(71);
  const [ferns, sorrel, weeds, nettles, dandelions, celandine, branches, debris, log, boulder, cliff, slab, mossy, roots, stump] = await Promise.all([
    "fern_02", "shrub_sorrel_01", "weed_plant_02", "nettle_plant", "dandelion_01", "celandine_01", "dry_branches_medium_01", "bark_debris_01", "dead_tree_trunk",
    "boulder_01", "namaqualand_boulder_03", "stone_01", "rock_moss_set_02", "pine_roots", "tree_stump_01",
  ].map(parts));

  /** Copies of the parts of a model over an area. `where` says how large a copy may be here, or 0 for none. */
  const scatter = (name: string, shapes: Part[], material: (part: Part) => THREE.Material, count: number, area: [number, number, number, number], where: (x: number, z: number) => number, sink = 0, lean = 0.12, reach = 0) => {
    const places = shapes.map(() => new Places()), [x0, x1, z0, z1] = area;
    for (let i = 0, n = 0; i < count * 40 && n < count; i++) {
      const x = x0 + (x1 - x0) * next(), z = z0 + (z1 - z0) * next(), size = where(x, z);
      if (size <= 0) continue;
      places[Math.floor(next() * shapes.length)]!.add(x, height(x, z) - sink * size, z, next() * 6.28, size, lean * next());
      n++;
    }
    const materials = new Map<THREE.Material, THREE.Material>(), meshes: THREE.InstancedMesh[] = [];
    shapes.forEach((shape, i) => {
      if (!places[i]!.count) return;
      let own = materials.get(shape.material);
      if (!own) { own = material(shape); own.name = name; materials.set(shape.material, own); }
      const mesh = places[i]!.mesh(name, shape.geometry, own);
      if (reach) sway(mesh, reach, 2.3);
      meshes.push(mesh);
    });
    if (meshes.length) group.add(...meshes);
    return meshes;
  };
  const green = (tint: THREE.ColorRepresentation, glow: THREE.Color) => ({ material: { map, normalMap } }: Part) => leaf(tint, glow, { map, normalMap, roughness: 0.74 });
  const plain = (tint: THREE.ColorRepresentation) => ({ material: { map, normalMap } }: Part) => new THREE.MeshStandardMaterial({ map, normalMap, color: tint, roughness: 0.9 });
  const aside = (x: number, z: number) => Math.abs(x - pathX(z)), dry = (x: number, z: number) => Math.abs(fromStream(x, z)) > 3.1 && onMeadow(x, z) < 0.3;
  const along: [number, number, number, number] = [-15, 10, -31, 6];

  // Ferns stand together, most of them on the right of the path.
  const fernLight = new THREE.Color(0.27, 0.36, 0.085);
  const fern = green(0xb4c792, fernLight);
  scatter("ferns", ferns!, fern, 760, along, (x, z) => {
    const beside = aside(x, z), clump = fbm(x * 0.42, z * 0.42, 21) + (z < -23 ? 0.13 : x > pathX(z) ? 0.09 : -0.02);
    return dry(x, z) && beside > 0.95 && clump > 0.03 ? (0.8 + 1.15 * next()) * Math.min(1, 0.55 + 0.4 * beside) : 0;
  }, 0.02, 0.12, 0.13);
  // They grow at the feet of the trees beside the meadow as well.
  scatter("ferns", ferns!, fern, 170, [6, 19, -64, -31], (x, z) => onMeadow(x, z) < 0.35 && fbm(x * 0.42, z * 0.42, 21) > -0.06 ? 0.9 + 1.1 * next() : 0, 0.02, 0.12, 0.13);
  scatter("weeds", weeds!, green(0xb7bf8c, new THREE.Color(0.34, 0.36, 0.09)), 150, [6, 19, -64, -31], (x, z) => onMeadow(x, z) < 0.5 ? 1.4 + 1.8 * next() : 0, 0, 0.12, 0.13);
  scatter("sorrel", sorrel!, green(0xb9c890, fernLight), 1300, [-11, 8, -31, 5], (x, z) => dry(x, z) && aside(x, z) > 0.45 && fbm(x * 0.7, z * 0.7, 33) > (z < -23 ? -0.12 : 0) ? 1.6 + 1.6 * next() : 0, 0, 0.12, 0.1);
  scatter("weeds", weeds!, green(0xb7bf8c, new THREE.Color(0.34, 0.36, 0.09)), 500, along, (x, z) => dry(x, z) && aside(x, z) > 0.7 && fbm(x * 0.42 + 0.3, z * 0.42, z < -23 ? 21 : 41) > (z < -23 ? -0.06 : 0.02) ? 1.4 + 1.6 * next() : 0, 0, 0.12, 0.13);
  scatter("nettles", nettles!.slice(-2), green(0xc6c37a, new THREE.Color(0.42, 0.37, 0.09)), 240, along, (x, z) => dry(x, z) && aside(x, z) > 0.85 && fbm(x * 0.5, z * 0.5, 55) > (z < -23 ? 0.16 : 0.06) ? 2 + 2.2 * next() : 0, 0, 0.12, 0.12);
  scatter("celandine", celandine!, green(0xb2c088, fernLight), 160, along, (x, z) => dry(x, z) && aside(x, z) > 0.6 && fbm(x * 0.6, z * 0.6, 63) > 0.05 ? 1 + 0.9 * next() : 0, 0, 0.12, 0.1);
  scatter("dandelions", dandelions!, green(0xb2c088, fernLight), 60, along, (x, z) => dry(x, z) && aside(x, z) > 0.45 ? 1 + 0.6 * next() : 0);
  scatter("dead branches", branches!, plain(new THREE.Color(1.3, 1.15, 1)), 130, along, (x, z) => dry(x, z) && aside(x, z) > 0.35 ? 0.5 + 0.8 * next() : 0, 0.01, 0.1);
  scatter("bark pieces", debris!, plain(new THREE.Color(1.2, 0.95, 0.75)), 170, [-6, 6, -31, 5], (x, z) => dry(x, z) ? 0.15 + 0.3 * next() ** 2 : 0, 0, 0.3);
  scatter("roots", roots!, plain(new THREE.Color(1.5, 1.25, 1)), 9, [-6, 6, -18, 4], (x, z) => dry(x, z) && aside(x, z) > 1.7 ? 0.9 + 0.5 * next() : 0, 0.03, 0.02);
  scatter("stumps", stump!, plain(0xa3957f), 7, along, (x, z) => dry(x, z) && aside(x, z) > 2 ? 0.7 + 0.4 * next() : 0, 0.02, 0.02);
  const rocks = scatter("mossy rocks", mossy!, part => stone(part, new THREE.Color(2.3, 2.1, 1.8), 0.5, 0.6), 30, along, (x, z) => dry(x, z) && aside(x, z) > 1.6 && Math.abs(z + 12.6) > 1.6 ? 0.2 + 0.4 * next() : 0, 0.12, 0.2);

  // Cones on the path.
  const cone = new THREE.SphereGeometry(1, 9, 7).scale(1, 0.72, 0.72), cones = new Places();
  for (let i = 0; i < 260; i++) {
    const z = -30 + 35 * next(), x = pathX(z) + (next() - 0.5) * 5;
    if (dry(x, z)) cones.add(x, height(x, z) + 0.012, z, next() * 6.28, 0.022 + 0.014 * next(), 0.3 * next());
  }
  group.add(cones.mesh("cones", cone, new THREE.MeshStandardMaterial({ color: 0x4b3421, roughness: 0.9 })));

  // Fallen leaves: small bent sheets in the colors of autumn.
  [0x7a4a1c, 0x9a6a22, 0x5a3218, 0xa8842e, 0x6b3a16, 0x4c3a20].forEach((tone, i) => {
    const bent = 0.12 + 0.05 * i, sheet = new THREE.BufferGeometry(), places = new Places();
    sheet.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0.1, 0, -0.35, bent, 0.5, -0.35, 0, 0, -0.35, bent, -0.5, 0.4, bent * 1.2, 0.42, 0.4, 0.03, 0, 0.4, bent * 1.2, -0.42, 1, 0.22, 0], 3));
    sheet.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3, 4, 7, 5, 5, 7, 6]);
    sheet.computeVertexNormals();
    for (let k = 0; k < 9000 && places.count < 620; k++) {
      const z = -32 + 38 * next(), x = pathX(z) + (next() + next() - 1) * 6.5;
      if (dry(x, z) && fbm(x * 0.8, z * 0.8, 91) > -0.1) places.add(x, height(x, z) + 0.006, z, next() * 6.28, 0.018 + 0.026 * next(), 0.5 * next());
    }
    const material = leaf(tone, new THREE.Color(tone).multiplyScalar(1.6), { roughness: 0.7 });
    group.add(places.mesh("fallen leaves", sheet, material));
  });

  // Needles and broken twigs, piece by piece.
  const straw = [1, 2, 3].map(litter), strewn = straw.map(() => new Places());
  for (let i = 0, n = 0; i < 20000 && n < 1500; i++) {
    const z = -31 + 37 * next(), x = pathX(z) + (next() + next() - 1) * 5.5;
    if (!dry(x, z) || fbm(x * 0.5, z * 0.5, 14) < -0.16) continue;
    strewn[n++ % 3]!.on(new THREE.Vector3(x, height(x, z), z), slope(x, z), next() * 6.28, new THREE.Vector3(1, 1, 1));
  }
  const strewnOver = new THREE.MeshStandardMaterial({ name: "litter", vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  straw.forEach((geometry, i) => group.add(strewn[i]!.mesh("litter", geometry, strewnOver)));

  // The fallen trunk across the path.
  const [fallen] = log!, bark = new THREE.MeshStandardNodeMaterial({ name: "fallen trunk", normalMap: fallen!.material.normalMap, roughness: 0.95 });
  const cover = smoothstep(0.05, 0.6, normalWorld.y.add(mx_fractal_noise_float(positionWorld.mul(2.7), 3).mul(0.75)));
  bark.colorNode = mix(texture(fallen!.material.map!, uv()).rgb.mul(vec3(0.6, 0.5, 0.42)), vec3(0.1, 0.15, 0.03).mul(mx_fractal_noise_float(positionWorld.mul(26), 2).mul(0.5).add(1)), cover);
  const trunk = new THREE.Mesh(fallen!.geometry, bark), logZ = -12.6;
  trunk.name = "fallen trunk";
  trunk.scale.set(3.1, 1.75, 1.9);
  trunk.position.set(pathX(logZ) + 0.6, height(pathX(logZ), logZ) - 0.06, logZ);
  trunk.rotation.set(0, 0.16, 0.012);
  trunk.castShadow = trunk.receiveShadow = true;
  group.add(trunk);

  // The bed of the stream.
  const round = new THREE.MeshStandardNodeMaterial({ name: "pebbles", roughness: 0.55 }), above = positionWorld.y.sub(waterLevel);
  const grain = mx_fractal_noise_float(positionWorld.mul(23), 3).mul(0.28).add(1), wet = smoothstep(0.1, 0.01, above);
  round.colorNode = attribute<"vec3">("tone", "vec3").mul(grain).mul(mix(1, 0.5, wet)).mul(caustics(positionWorld.xz).mul(smoothstep(0, -0.04, above)).add(1));
  // Below the water nothing shines: there is no air on the stone.
  round.roughnessNode = mix(mix(0.8, 0.45, wet), 0.95, smoothstep(-0.01, 0.01, above).oneMinus());
  const tones = [0x787267, 0x5c5b57, 0x8d8475, 0x474643, 0x7b6a5b, 0x666b64, 0xa29a8b, 0x564c43].map(tone => new THREE.Color(tone));
  tones.forEach((tone, i) => {
    const geometry = pebble(i, 2), places = new Places(), values = new Float32Array(geometry.attributes.position!.count * 3);
    for (let k = 0; k < values.length; k += 3) tone.toArray(values, k);
    geometry.setAttribute("tone", new THREE.BufferAttribute(values, 3));
    for (let k = 0; k < 520; k++) {
      const x = pathX(-21) - 7.5 + 15 * next(), z = streamZ(x) + (next() + next() - 1) * 3.4, size = 0.028 + 0.095 * next() ** 3.2;
      places.add(x, height(x, z) + size * 0.12, z, next() * 6.28, size, 0.5 * next());
    }
    group.add(places.mesh("pebbles " + i, geometry, round));
  });
  const bank = (name: string, part: Part, tint: THREE.ColorRepresentation, grey: number, spots: [number, number, number, number, number][]) => {
    const places = new Places();
    for (const [x, off, size, turn, sink] of spots) places.add(x, height(x, streamZ(x) + off) - sink * size, streamZ(x) + off, turn, size, 0.14);
    group.add(places.mesh(name, part.geometry, stone(part, tint, grey, 0.35)));
  };
  bank("boulders", cliff![0]!, 0xb9b2a6, 0.75, [[3.1, 0.6, 0.42, 1.2, 0.3], [-3.9, -1.9, 0.36, 4, 0.25], [6.4, -1.4, 0.5, 2.6, 0.3]]);
  bank("rocks", boulder![0]!, 0x9b958c, 0.8, [[0.9, -0.75, 0.62, 0.4, 0.12], [-0.75, 0.15, 0.42, 2.2, 0.1], [2.5, 1.75, 0.55, 3.4, 0.2], [-3.2, 1.6, 0.5, 5, 0.2], [4.6, 1.6, 0.6, 0.9, 0.2], [-5.6, 0.4, 0.7, 1.7, 0.2]]);
  bank("stones", slab![0]!, 0xc9b8ae, 0.45, [[1.5, 2.5, 5.2, 0.3, 0.01], [0.3, 2.2, 3.4, 2.1, 0.01], [3.4, 2.7, 4, 4.4, 0.01], [-1.6, 2.4, 3.8, 1.2, 0.01], [-2.4, -2.3, 4.4, 3, 0.01]]);
  return { group, log: trunk, stones: rocks };
}
