// A log cabin at the edge of the wood above the lake. In the evening somebody is at home.
import * as THREE from "three/webgpu";
import { cameraPosition, float, hash, instanceIndex, mix, mx_noise_float, smoothstep, time, uniform, uv, vec3, vec4 } from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { parts, surface } from "./assets.ts";
import { now, tones } from "./hours.ts";
import { createLantern, warm } from "./lamps.ts";
import { cabinPlace, height } from "./land.ts";
import { noise, random } from "./random.ts";

/** Width, depth, the height of one log, the logs of a wall, and how steep the roof is. */
const wide = 4.6, deep = 5.2, log = 0.25, courses = 9, pitch = 0.9, front = 1.35, back = 0.35, eaves = 0.5;
/** Openings of a wall: from where to where along it, and the first and the last log that they cut. */
interface Opening { from: number; to: number; first: number; last: number; door?: boolean }

/** Paints a shape in one tone, and moves its texture so that no two pieces look the same. */
function paint(geometry: THREE.BufferGeometry, tone: THREE.Color, u = 1, v = 1, shift = 0) {
  const { position, uv: at } = geometry.attributes as { position: THREE.BufferAttribute; uv: THREE.BufferAttribute }, color = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) { tone.toArray(color, i * 3); at.setXY(i, at.getX(i) * u + shift, at.getY(i) * v + shift * 3.7); }
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  return geometry;
}
/** A log along X. Its ends show the fresh wood. */
function timber(from: number, to: number, radius: number, seed: number) {
  const long = to - from, geometry = new THREE.CylinderGeometry(radius, radius, long, 14, Math.max(1, Math.ceil(long / 0.4))), next = random(seed * 977 + 5), hue = 0.75 + 0.45 * next();
  paint(geometry, new THREE.Color(hue, hue, hue), 0.36, long / 1.6, next());
  const { position, normal, color } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  for (let i = 0; i < position!.count; i++) {
    const x = position!.getX(i), y = position!.getY(i), z = position!.getZ(i), off = 1 + 0.07 * noise(x * 9 + seed, y * 1.4, z * 9);
    position!.setXYZ(i, x * off, y, z * off);
    if (Math.abs(normal!.getY(i)) > 0.9) color!.setXYZ(i, 2.1, 1.75, 1.35);
  }
  return geometry.rotateZ(Math.PI / 2).translate((from + to) / 2, 0, 0);
}
/** A board between two corners. */
function board(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, seed = 0, hue = 1) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0, geometry = new THREE.BoxGeometry(w, h, d);
  return paint(geometry, new THREE.Color(hue, hue, hue), 0.5, 0.5, Math.abs(Math.sin(seed * 12.9)) * 7).translate(x0 + w / 2, y0 + h / 2, z0 + d / 2);
}

export async function createCabin() {
  const group = new THREE.Group(), next = random(1887), [trunks, trunksNormal, planks, planksNormal, shingles, stones, stonesNormal, [bucket, handle], [hatchet]] = await Promise.all([
    surface("wood_trunk_wall_diffuse.jpg", true), surface("wood_trunk_wall_nor_gl.jpg"), surface("weathered_planks_diffuse.jpg", true), surface("weathered_planks_nor_gl.jpg"),
    surface("old_planks_02_diffuse.jpg", true), surface("mossy_stone_wall_diffuse.jpg", true), surface("mossy_stone_wall_nor_gl.jpg"), parts("wooden_bucket_01"), parts("hatchet"),
  ]);
  const logs: THREE.BufferGeometry[] = [], clay: THREE.BufferGeometry[] = [], boards: THREE.BufferGeometry[] = [], panes: THREE.BufferGeometry[] = [];

  // The walls: logs that cross at the corners, each side half a log higher than the next, with clay between them.
  const sides: { half: number; out: number; turn: number; raise: number; gable?: boolean; openings: Opening[] }[] = [
    { half: wide / 2, out: deep / 2, turn: 0, raise: 0, gable: true, openings: [{ from: -1.5, to: -0.6, first: 0, last: 7, door: true }, { from: 0.35, to: 1.45, first: 4, last: 6 }, { from: -0.3, to: 0.3, first: 11, last: 12 }] },
    { half: wide / 2, out: deep / 2, turn: Math.PI, raise: 0, gable: true, openings: [{ from: -0.55, to: 0.55, first: 4, last: 6 }] },
    { half: deep / 2, out: wide / 2, turn: -Math.PI / 2, raise: log / 2, openings: [{ from: -1.75, to: -0.7, first: 4, last: 6 }, { from: 0.7, to: 1.75, first: 4, last: 6 }] },
    { half: deep / 2, out: wide / 2, turn: Math.PI / 2, raise: log / 2, openings: [] },
  ];
  let seed = 0;
  for (const { half, out, turn, raise, gable, openings } of sides) {
    const place = (geometry: THREE.BufferGeometry, y = 0) => geometry.translate(0, y, out).rotateY(turn);
    const reach = half + 0.26;
    for (let i = 0; i < courses + (gable ? 8 : 0); i++) {
      const y = raise + (i + 0.5) * log, left = half - Math.max(0, y + log / 2 - courses * log) / pitch, end = i < courses ? reach + 0.05 * noise(i * 3.1, turn) : left;
      if (end < 0.12) break;
      let from = -end;
      const cuts = openings.filter(({ first, last }) => i >= first && i <= last).sort((a, b) => a.from - b.from);
      for (const to of [...cuts.map(cut => cut.from), end]) {
        if (to - from > 0.05) {
          logs.push(place(timber(from, to, 0.128 + 0.006 * noise(i, turn, 3), ++seed), y));
          clay.push(place(board(Math.max(from, -half), -log / 2, -0.055, Math.min(to, half), log / 2, 0.055, seed), y));
        }
        from = cuts.find(cut => cut.from === to)?.to ?? to;
      }
    }
    for (const { from, to, first, last, door } of openings) {
      const low = raise + first * log, high = raise + (last + 1) * log, thick = 0.075, middle = (from + to) / 2;
      const bar = (...at: [number, number, number, number, number, number]) => boards.push(place(board(...at, ++seed, 0.95)));
      bar(from - thick, low - (door ? 0 : thick), -0.15, from, high + thick, 0.17); bar(to, low - (door ? 0 : thick), -0.15, to + thick, high + thick, 0.17);
      bar(from - thick - 0.05, high, -0.15, to + thick + 0.05, high + thick, 0.2);
      if (door) { for (let k = 0; k < 5; k++) bar(from + (to - from) * k / 5 + 0.004, low, 0, from + (to - from) * (k + 1) / 5 - 0.004, high, 0.045); bar(from + 0.05, low + 0.3, 0.045, to - 0.05, low + 0.42, 0.07); bar(from + 0.05, high - 0.45, 0.045, to - 0.05, high - 0.33, 0.07); continue; }
      bar(from - thick - 0.06, low - thick, -0.15, to + thick + 0.06, low, 0.24);
      bar(middle - 0.02, low, -0.02, middle + 0.02, high, 0.03); bar(from, (low + high) / 2 - 0.02, -0.02, to, (low + high) / 2 + 0.02, 0.03);
      panes.push(place(new THREE.PlaneGeometry(to - from, high - low).translate(middle, (low + high) / 2, -0.03)));
      // Shutters, open.
      if (to - from > 0.8) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
        const x = s < 0 ? from - thick - 0.5 + k * 0.165 : to + thick + 0.01 + k * 0.165;
        bar(x, low - 0.03, 0.14, x + 0.155, high + 0.03, 0.165);
      }
    }
  }

  // The floor, and the porch in front of the door with its posts.
  boards.push(board(-wide / 2, 0, -deep / 2, wide / 2, 0.05, deep / 2, 3, 0.8));
  for (let k = 0; k < 9; k++) boards.push(board(-wide / 2, 0.03, deep / 2 + 0.14 + k * 0.145, wide / 2, 0.09 + 0.004 * (k % 3), deep / 2 + 0.275 + k * 0.145, k + 40, 0.75 + 0.35 * next()));
  boards.push(board(-1.7, -0.12, deep / 2 + 1.46, -0.4, 0.0, deep / 2 + 1.78, 71));
  const post = deep / 2 + front - 0.16, top = courses * log;
  for (const x of [-wide / 2 + 0.1, wide / 2 - 0.1]) logs.push(timber(-0.2, top, 0.075, ++seed).rotateZ(Math.PI / 2).translate(x, 0, post));
  logs.push(timber(-wide / 2 - 0.35, wide / 2 + 0.35, 0.085, ++seed).translate(0, top + 0.08, post));

  // The roof: boards, and split shingles on top. Moss likes the lower rows.
  const ridge = top + log / 2 + wide / 2 * pitch + 0.17, angle = Math.atan(pitch), long = (wide / 2 + eaves) / Math.cos(angle), z0 = -deep / 2 - back, z1 = deep / 2 + front;
  const rows = Math.ceil(long / 0.2), across = Math.ceil((z1 - z0) / 0.19), tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.44, 0.02, 0.18), new THREE.MeshStandardMaterial({ name: "shingles", map: shingles, roughness: 0.95 }), 2 * rows * (across + 1));
  const at = new THREE.Matrix4(), turn = new THREE.Quaternion(), euler = new THREE.Euler(), size = new THREE.Vector3(), point = new THREE.Vector3(), tint = new THREE.Color(), moss = new THREE.Color(0.5, 0.72, 0.2);
  let n = 0;
  for (const s of [-1, 1]) {
    const slab = board(-long / 2, -0.02, z0, long / 2, 0.02, z1, 90 + s, 0.8);
    boards.push(slab.rotateZ(-s * angle).translate(s * Math.cos(angle) * long / 2, ridge - Math.sin(angle) * long / 2 - 0.035, 0));
    for (const z of [z0 - 0.02, z1 + 0.02]) boards.push(board(-long / 2, -0.13, -0.02, long / 2, 0.03, 0.02, 93 + z, 0.9).rotateZ(-s * angle).translate(s * Math.cos(angle) * long / 2, ridge - Math.sin(angle) * long / 2, z));
    for (let r = 0; r < rows; r++) for (let k = 0; k <= across; k++) {
      const down = long - r * 0.2 - 0.16 + 0.03 * next(), z = Math.min(z1 - 0.06, Math.max(z0 + 0.06, z0 + (k + (r % 2) * 0.5) * 0.19 + 0.02 * next())), grown = Math.max(0, noise(z * 0.9, r * 0.35, s * 5) + 0.35 - 0.035 * r);
      turn.setFromEuler(euler.set(0.03 * (next() - 0.5), 0.06 * (next() - 0.5), -s * (angle - 0.055 + 0.03 * (next() - 0.5))));
      at.compose(point.set(s * Math.cos(angle) * down, ridge - Math.sin(angle) * down + 0.012, z), turn, size.set(1, 0.8 + 0.7 * next(), 0.8 + 0.25 * next()));
      const hue = 0.55 + 0.65 * next();
      tiles.setMatrixAt(n, at);
      tiles.setColorAt(n++, tint.setRGB(hue, hue * 0.95, hue * 0.88).lerp(moss.setRGB(0.5 * hue, 0.72 * hue, 0.2 * hue), Math.min(0.85, grown * 1.6)));
    }
    boards.push(board(-0.17, -0.012, z0 - 0.03, 0.02, 0.012, z1 + 0.03, 99 + s, 0.8).rotateZ(s * angle * (s > 0 ? -1 : 1)).translate(s * 0.08, ridge + 0.025, 0));
  }
  tiles.count = n;
  tiles.name = "shingles";

  // The chimney.
  const stack = new THREE.BoxGeometry(0.86, 5.25, 0.98, 6, 30, 6).toNonIndexed(), p = stack.attributes.position as THREE.BufferAttribute, normal = stack.attributes.normal as THREE.BufferAttribute, st = stack.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + 2.45, z = p.getZ(i), slim = 1 - 0.16 * Math.min(1, Math.max(0, (y - 1.4) / 0.6)), off = 0.03 * noise(x * 5, y * 5, z * 5);
    st.setXY(i, (Math.abs(normal.getX(i)) > 0.5 ? z : x) / 1.6, y / 1.6);
    p.setXYZ(i, x * slim + off, y, z * slim + off);
  }
  stack.computeVertexNormals();
  const chimney = new THREE.Mesh(stack, new THREE.MeshStandardMaterial({ name: "chimney", map: stones, normalMap: stonesNormal, roughness: 0.95 }));
  chimney.position.set(wide / 2 + 0.5, 0, -0.9);

  // Firewood under the window, a block with a hatchet, and a bucket.
  const cut: THREE.BufferGeometry[] = [];
  for (let r = 0; r < 6; r++) for (let k = 0; k < 13 - (r % 2); k++) cut.push(timber(-0.19, 0.19, 0.05 + 0.012 * next(), 300 + r * 20 + k).rotateY(Math.PI / 2).translate(0.3 + (k + (r % 2) * 0.5) * 0.118, 0.15 + r * 0.1, deep / 2 + 0.38 + 0.05 * (next() - 0.5)));
  for (let k = 0; k < 9; k++) cut.push(timber(-0.19, 0.19, 0.06, 500 + k).rotateY(next() * 3).translate(-3.3 + 0.9 * next(), 0.04, deep / 2 + 1 + 0.9 * next()));
  cut.push(timber(-0.24, 0.24, 0.21, 600).rotateZ(Math.PI / 2).translate(-3.2, 0.2, deep / 2 + 0.6));
  if (hatchet) {
    const tool = new THREE.Mesh(hatchet.geometry, hatchet.material);
    tool.position.set(-3.2, 0.42, deep / 2 + 0.62); tool.rotation.set(0.35, 0.8, 2.75); tool.scale.setScalar(1.5);
    group.add(tool);
  }
  for (const part of [bucket, handle]) if (part) {
    const mesh = new THREE.Mesh(part.geometry, part.material);
    mesh.position.set(-1.9, 0.095, deep / 2 + 0.5); mesh.scale.setScalar(0.85);
    group.add(mesh);
  }

  const wood = new THREE.MeshStandardMaterial({ name: "logs", map: trunks, normalMap: trunksNormal, vertexColors: true, roughness: 0.88 }), sawn = new THREE.MeshStandardMaterial({ name: "boards", map: planks, normalMap: planksNormal, vertexColors: true, roughness: 0.9 });
  for (const [name, shapes, material] of [["logs", [...logs, ...cut], wood], ["boards", boards, sawn], ["clay", clay, new THREE.MeshStandardMaterial({ name: "clay", color: 0x6d6353, roughness: 1 })]] as const) {
    const mesh = new THREE.Mesh(mergeGeometries([...shapes]), material);
    mesh.name = name;
    group.add(mesh);
  }
  group.add(tiles, chimney);
  group.traverse(object => { object.castShadow = object.receiveShadow = true; });

  // By day the windows show the sky, in the evening the light behind their curtains.
  const glass = new THREE.MeshStandardNodeMaterial({ name: "windows", color: 0x0b0d0f, roughness: 0.12 });
  const folds = mx_noise_float(vec3(uv().x.mul(17), uv().y.mul(0.8), 3)).mul(0.4).add(0.8);
  glass.emissiveNode = warm.mul(folds).mul(mix(float(0.55), float(1.15), smoothstep(0, 0.9, uv().y))).mul(tones.lamps).mul(0.5);
  const windows = new THREE.Mesh(mergeGeometries(panes), glass);
  windows.name = "windows";
  group.add(windows);
  const inside = new THREE.PointLight(0xffffff, 0, 26);
  inside.position.set(0.1, 1.95, 0.2);
  inside.castShadow = true;
  inside.shadow.autoUpdate = false;
  inside.shadow.needsUpdate = true;
  inside.shadow.bias = -0.002;
  const lantern = await createLantern(1.6, 8);
  lantern.group.position.set(-0.1, top - 0.36, post);
  group.add(inside, lantern.group);

  // Smoke: puffs that rise, grow and drift away with the wind.
  const puff = new THREE.SpriteNodeMaterial({ name: "smoke", transparent: true, depthWrite: false, fog: false });
  const age = time.mul(0.075).add(hash(instanceIndex)).fract(), own = hash(instanceIndex.add(911)), bent = mx_noise_float(vec3(age.mul(2.5), time.mul(0.12), own.mul(0.4)));
  const { x, z, turn: way } = cabinPlace, foot = new THREE.Vector3(wide / 2 + 0.5, 5.1, -0.9).applyAxisAngle(new THREE.Vector3(0, 1, 0), way).add(new THREE.Vector3(x, height(x, z), z)), source = uniform(foot);
  puff.positionNode = source.add(vec3(age.mul(age).mul(3.4).add(bent.mul(age).mul(1.3)), age.mul(6.2), age.mul(1.1).add(own.sub(0.5).mul(age).mul(1.2))));
  puff.scaleNode = age.mul(2.3).add(0.35);
  const round = smoothstep(0.5, 0.05, uv().sub(0.5).length()), wisps = mx_noise_float(vec3(uv().mul(3).add(own.mul(30)), age.mul(3))).mul(0.5).add(0.6);
  // Its light is the light of the air around it.
  puff.colorNode = vec4(mix(tones.air, tones.airNear, 0.35), round.mul(wisps).mul(smoothstep(0, 0.06, age)).mul(age.oneMinus().pow(1.6)).mul(0.17).mul(cameraPosition.distance(source).smoothstep(1, 5)));
  const smoke = new THREE.Sprite(puff);
  smoke.count = 44;
  smoke.name = "smoke";
  smoke.frustumCulled = false;

  group.name = "cabin";
  group.position.set(x, height(x, z), z);
  group.rotation.y = way;
  const all = new THREE.Group();
  all.add(group, smoke);
  return { group: all, follow() {
    inside.color.setRGB(1, 0.5, 0.17);
    inside.intensity = 14 * now.lamps;
    lantern.follow();
  } };
}
