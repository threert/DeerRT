import * as THREE from "three/webgpu";
import { attribute, float, mix, mx_fractal_noise_float, normalMap, positionWorld, smoothstep, texture, uv, vec2, vec3 } from "three/tsl";
import { surface } from "./assets.ts";
import { edge, height, mossy, onMeadow, onPath, waterLevel } from "./land.ts";
import { caustics } from "./water.ts";

/** Lines of a grid: close together from `from` to `to`, and farther and farther apart outside. */
function lines(from: number, to: number, step: number, low: number, high: number) {
  const inside: number[] = [], before: number[] = [], after: number[] = [];
  for (let x = from; x <= to + 1e-6; x += step) inside.push(x);
  for (let x = from, s = step; x > low;) before.push(x -= s *= 1.16);
  for (let x = to, s = step; x < high;) after.push(x += s *= 1.16);
  return [...before.reverse(), ...inside, ...after];
}

export async function createGround() {
  const [litter, litterNormal, soil, soilNormal, field, stones, stonesNormal, felt] = await Promise.all([
    surface("forest_leaves_02_diffuse.jpg", true), surface("forest_leaves_02_nor_gl.jpg"), surface("forest_ground_06_diffuse.jpg", true),
    surface("forest_ground_06_nor_gl.jpg"), surface("leafy_grass_diffuse.jpg", true),
    surface("ganges_river_pebbles_diffuse.jpg", true), surface("ganges_river_pebbles_nor_gl.jpg"), surface("moss_wood_diffuse.jpg", true),
  ]);
  const xs = lines(-14, 14, 0.17, -420, 420), zs = lines(-64, 8, 0.2, -520, 60);
  const position = new Float32Array(xs.length * zs.length * 3), uvs = new Float32Array(xs.length * zs.length * 2), cover = new Float32Array(xs.length * zs.length * 3);
  let n = 0;
  for (const z of zs) for (const x of xs) {
    position.set([x, height(x, z), z], n * 3);
    uvs.set([x, -z], n * 2);
    cover.set([onPath(x, z), Math.max(onMeadow(x, z), z < edge - 40 ? 1 : 0), mossy(x, z)], n++ * 3);
  }
  const index: number[] = [], w = xs.length;
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = j * w + i;
    index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute("cover", new THREE.BufferAttribute(cover, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardNodeMaterial({ name: "ground", roughness: 0.92 });
  const place = uv(), covered = attribute<"vec3">("cover", "vec3");
  const patches = mx_fractal_noise_float(vec3(place.mul(0.55), 1.7), 3).mul(0.5).add(0.5);
  // Needles, twigs and pieces of bark cover the ground, and steps have ground them to dust on the path.
  const needles = texture(litter, place.mul(0.47)).rgb.mul(vec3(0.66, 0.6, 0.56)), other = texture(litter, place.mul(0.31).add(0.37)).rgb.mul(vec3(0.56, 0.5, 0.46));
  const inWood = mix(needles, other, smoothstep(0.4, 0.6, patches));
  const trodden = mix(texture(soil, place.mul(0.62)).rgb.mul(vec3(1.35, 1.16, 1)), needles, smoothstep(0.35, 0.75, patches).mul(0.6));
  // In the shade of the meadow, which casts no shadows of its own.
  const grown = mix(texture(field, place.mul(0.5)).rgb.mul(vec3(0.2, 0.16, 0.085)), vec3(0.046, 0.037, 0.021), 0.6);
  const fine = mx_fractal_noise_float(vec3(place.mul(7), 4), 3).mul(0.5).add(0.5);
  const moss = smoothstep(0.25, 0.7, covered.z.add(fine.sub(0.5).mul(0.9)));
  const wood = mix(inWood, texture(felt, place.mul(0.6)).rgb.mul(vec3(0.5, 0.45, 0.36)).mul(fine.mul(0.7).add(0.5)), moss.mul(0.9));
  const dry = mix(mix(wood, trodden, covered.x), grown, covered.y);
  // The bed of the stream, and the wet rim around it.
  const above = positionWorld.y.sub(waterLevel), bed = smoothstep(0.16, -0.02, above.add(patches.sub(0.5).mul(0.14)));
  const pebbles = texture(stones, place.mul(0.55)).rgb.mul(vec3(0.62, 0.6, 0.52));
  const wet = smoothstep(0.34, 0.05, above);
  const under = smoothstep(0.0, -0.06, above);
  material.colorNode = mix(dry, pebbles, bed).mul(mix(float(1), float(0.5), wet)).mul(caustics(place).mul(under).add(1));
  material.roughnessNode = mix(mix(float(0.95), float(0.45), wet), 0.95, smoothstep(-0.01, 0.01, above).oneMinus());
  const rough = mix(texture(litterNormal, place.mul(0.47)).rgb, texture(soilNormal, place.mul(0.62)).rgb, covered.x.mul(0.6));
  // Straw lies over the ground of the meadow.
  material.normalNode = normalMap(mix(mix(rough, vec3(0.5, 0.5, 1), covered.y.mul(0.8)), texture(stonesNormal, place.mul(0.55)).rgb, bed), vec2(1.4));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "ground";
  mesh.receiveShadow = mesh.castShadow = true;
  return mesh;
}
