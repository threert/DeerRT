// Moss as it grows: low cushions with sprigs on them, on the feet of the trees, the fallen trunk, the stones and the ground.
import * as THREE from "three/webgpu";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { texture, uv, vec3 } from "three/tsl";
import { surface } from "./assets.ts";
import { type Fir, skin } from "./fir.ts";
import { leaf, Places } from "./instances.ts";
import { height, mossy, onMeadow, pathX, slope } from "./land.ts";
import { noise, random } from "./random.ts";

/** A cushion with a radius of one, and the sprigs that stand on it. */
function cushion(seed: number, sprigs: number) {
  const next = random(seed * 4001);
  const place = (a: number, r: number, out: THREE.Vector3) => out.set(Math.cos(a) * r, 0.42 * Math.sqrt(Math.max(0, 1 - r * r)) * (0.8 + 0.35 * noise(Math.cos(a) * r * 2 + seed, Math.sin(a) * r * 2)) - 0.06, Math.sin(a) * r);
  const position: number[] = [], uvs: number[] = [], index: number[] = [], rings = 3, around = 9, p = new THREE.Vector3();
  place(0, 0, p); position.push(p.x, p.y, p.z); uvs.push(seed * 0.37, seed * 0.61);
  for (let j = 1; j <= rings; j++) for (let i = 0; i < around; i++) {
    const a = i / around * 6.2832, r = Math.sin(j / rings * 1.5708) * (1 + (j === rings ? 0.22 * noise(Math.cos(a) * 1.6 + seed * 2, Math.sin(a) * 1.6) : 0));
    place(a, Math.min(1, r), p); position.push(Math.cos(a) * r, p.y, Math.sin(a) * r); uvs.push(p.x * 0.2 + seed * 0.37, p.z * 0.2 + seed * 0.61);
    const b = 1 + (j - 1) * around + i, c = 1 + (j - 1) * around + (i + 1) % around;
    if (j === 1) index.push(0, c, b); else index.push(b - around, c - around, b, b, c - around, c);
  }
  const dome = new THREE.BufferGeometry();
  dome.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  dome.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  dome.setIndex(index);
  dome.computeVertexNormals();

  const points: number[] = [], normals: number[] = [], cells: number[] = [], faces: number[] = [], way = new THREE.Vector3(), side = new THREE.Vector3(), n = new THREE.Vector3();
  for (let k = 0; k < sprigs; k++) {
    const a = next() * 6.28, r = Math.sqrt(next()), long = 0.3 + 0.24 * next(), turn = next() * 6.28, cell = [0, 2, 3][Math.floor(next() * 3)]!, first = 4 * k;
    place(a, r * 0.97, p);
    way.set(Math.cos(a) * r * 0.9 + (next() - 0.5) * 0.9, 0.9, Math.sin(a) * r * 0.9 + (next() - 0.5) * 0.9).normalize();
    side.set(Math.cos(turn), 0, Math.sin(turn)).cross(way).normalize();
    n.set(Math.cos(a) * r, 1, Math.sin(a) * r).normalize();
    const u = cell % 2 * 0.5, v = 0.5 - (cell >> 1) * 0.5;
    // Only the green part of a sprig looks out of the cushion.
    for (const [s, t] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
      points.push(p.x + side.x * s * long * 0.42 + way.x * long * (t - 0.12), p.y + side.y * s * long * 0.42 + way.y * long * (t - 0.12), p.z + side.z * s * long * 0.42 + way.z * long * (t - 0.12));
      normals.push(n.x, n.y, n.z);
      cells.push(u + (s + 1) * 0.25, v + 0.5 * (0.3 + 0.7 * t));
    }
    faces.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
  const tips = new THREE.BufferGeometry();
  tips.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  tips.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  tips.setAttribute("uv", new THREE.Float32BufferAttribute(cells, 2));
  tips.setIndex(faces);
  return { dome, tips };
}

/** `trees` are the trunks beside the path, each with the copies of it. `stones` get moss from above, the log all around. */
export async function createMoss(trees: { fir: Fir; copies: readonly THREE.Matrix4[] }[], log: THREE.Mesh, stones: THREE.InstancedMesh[]) {
  const group = new THREE.Group(), next = random(404), [felt, sprigs] = await Promise.all([surface("moss_wood_diffuse.jpg", true), surface("moss_sprigs.png", true)]);
  const shapes = [1, 2, 3, 4].map(seed => cushion(seed, 46)), places = shapes.map(() => new Places()), one = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const put = (at: THREE.Vector3, out: THREE.Vector3, size: number, high = 1) => places[Math.floor(next() * places.length)]!.on(at, out, next() * 6.28, one.clone().set(size, size * high, size * (0.8 + 0.4 * next())));

  // The feet of the trees, most on the side away from the sun.
  for (const { fir, copies } of trees) for (const matrix of copies) {
    const much = noise(matrix.elements[12] * 0.4, matrix.elements[14] * 0.4, 6) + 0.45, turned = new THREE.Matrix3().setFromMatrix4(matrix);
    for (let k = 0; k < 34 * much * Math.min(1, fir.radius * 3 + 0.2); k++) {
      const { here, out } = skin(fir, next() * 6.28, 0.02 + 1.25 * next() ** 2.4);
      here.applyMatrix4(matrix); out.applyMatrix3(turned).normalize();
      if (out.z < 0.75 * next() - 0.25 * (here.y < 0.35 ? 2 : 1)) continue;
      put(here.addScaledVector(out, 0.005), out.lerp(up, 0.25).normalize(), (0.055 + 0.1 * next()) * (0.6 + 0.4 * Math.min(1, fir.radius * 3)), 0.8);
    }
  }

  // The fallen trunk all around, and the stones from above: at places picked evenly from their surfaces.
  const at = new THREE.Vector3(), out = new THREE.Vector3();
  const cover = (geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, count: number, least: number, wanted: (at: THREE.Vector3) => boolean, size: () => number, high: number) => {
    const sampler = Object.assign(new MeshSurfaceSampler(new THREE.Mesh(geometry)), { randomFunction: next }).build(), turned = new THREE.Matrix3().getNormalMatrix(matrix);
    for (let k = 0; k < count; k++) {
      sampler.sample(at, out);
      at.applyMatrix4(matrix); out.applyMatrix3(turned).normalize();
      if (out.y > least && wanted(at)) put(at.clone(), out.lerp(up, 0.2).normalize(), size(), high);
    }
  };
  log.updateMatrixWorld(true);
  cover(log.geometry, log.matrixWorld, 2200, -0.35, ({ x, y }) => y > height(x, log.position.z) + 0.05, () => 0.07 + 0.09 * next(), 0.7);
  const matrix = new THREE.Matrix4();
  for (const stone of stones) for (let i = 0; i < stone.count; i++) {
    stone.getMatrixAt(i, matrix);
    if (matrix.elements[14] > -30) cover(stone.geometry, matrix, 30, 0.45, ({ x, z }) => noise(x * 2.2, z * 2.2, 9) > -0.1, () => 0.06 + 0.08 * next(), 0.7);
  }

  // The ground beside the path.
  for (let i = 0, n = 0; i < 30000 && n < 1900; i++) {
    const z = -31 + 37 * next(), x = pathX(z) + (next() + next() - 1) * 6.5;
    if (mossy(x, z) < 0.35 + 0.5 * next() || onMeadow(x, z) > 0.2) continue;
    put(new THREE.Vector3(x, height(x, z) + 0.004, z), slope(x, z), 0.09 + 0.16 * next() ** 1.5, 0.75);
    n++;
  }

  const under = new THREE.MeshStandardNodeMaterial({ name: "moss", roughness: 1 }), tint = vec3(0.62, 0.55, 0.45);
  under.colorNode = texture(felt, uv()).rgb.mul(tint);
  const tips = leaf(0xa8ad80, new THREE.Color(0.42, 0.5, 0.1), { map: sprigs, roughness: 0.9 });
  tips.name = "moss tips";
  shapes.forEach(({ dome, tips: sprig }, i) => group.add(places[i]!.mesh("moss", dome, under), places[i]!.mesh("moss tips", sprig, tips)));
  return group;
}
