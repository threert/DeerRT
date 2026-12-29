// The elk on the meadow and the squirrel on the fallen trunk.
import * as THREE from "three/webgpu";
import { rigged } from "./assets.ts";
import type { Fir } from "./fir.ts";
import { elkPlace, height, slope } from "./land.ts";
import { smoothstep } from "./random.ts";
import { createSquirrel } from "./squirrel.ts";

/** It grazes, and lifts its head when somebody comes. */
async function createElk() {
  const { scene: elk, animations } = await rigged("elk"), mixer = new THREE.AnimationMixer(elk);
  const [eating, standing] = ["Stand_Eating_01", "Stand_Breathing_01"].map(name => mixer.clipAction(THREE.AnimationClip.findByName(animations, name)!).play()) as [THREE.AnimationAction, THREE.AnimationAction];
  elk.name = "elk";
  elk.scale.setScalar(1.12);
  elk.position.set(elkPlace.x, height(elkPlace.x, elkPlace.z) - 0.04, elkPlace.z);
  elk.rotation.y = 1.25;
  elk.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), slope(elkPlace.x, elkPlace.z, 0.8)));
  elk.traverse(object => {
    object.castShadow = object.receiveShadow = true;
    object.frustumCulled = false;
    // It stands against the light, and its side has to show even so.
    if (object instanceof THREE.Mesh) (object.material as THREE.MeshStandardMaterial).color.setScalar(1.7);
  });
  const neck = [/^RigNeck1/, /^RigNeck2/, /^RigNeck3/, /^RigHead/].map(name => { let found: THREE.Object3D | undefined; elk.traverse(object => { if (name.test(object.name)) found ??= object; }); return found!; });
  // The mixer writes a joint only when its value changes, so the turn has to be taken back first.
  const own = neck.map(bone => bone.quaternion.clone()), up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), before = new THREE.Quaternion();
  return {
    elk,
    update(time: number) {
      const seen = smoothstep(23.6, 25.2, time);
      eating.setEffectiveWeight(1 - seen);
      standing.setEffectiveWeight(seen);
      neck.forEach((bone, i) => bone.quaternion.copy(own[i]!));
      mixer.setTime(time);
      neck.forEach((bone, i) => own[i]!.copy(bone.quaternion));
      // Each joint of the neck gives a part of the turn towards the walker.
      const aside = -1.05 * smoothstep(24.6, 26, time) + 0.06 * Math.sin(time * 0.7) * seen;
      for (const bone of neck) {
        bone.parent!.getWorldQuaternion(before);
        turn.setFromAxisAngle(up, aside / neck.length);
        bone.quaternion.premultiply(before.clone().invert().multiply(turn).multiply(before));
      }
    },
  };
}

export async function createAnimals(log: THREE.Mesh, trees: { fir: Fir; copies: readonly THREE.Matrix4[] }[]) {
  const group = new THREE.Group();
  // The squirrel lives on the fallen trunk, and the nearest old tree is its refuge.
  log.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = -3.6, step = 0.05, top: number[] = [], line = (x: number) => log.position.z - Math.tan(log.rotation.y) * (x - log.position.x);
  for (let x = from; x < 3; x += step) {
    ray.set(new THREE.Vector3(x, 6, line(x)), down);
    top.push(ray.intersectObject(log)[0]?.point.y ?? height(x, line(x)));
  }
  const smooth = top.map((_, i) => { const near = top.slice(Math.max(0, i - 2), i + 3); return near.reduce((a, b) => a + b) / near.length; });
  const along = (x: number) => { const s = Math.min(top.length - 1.001, Math.max(0, (x - from) / step)), i = Math.floor(s); return new THREE.Vector3(x, smooth[i]! + (smooth[i + 1]! - smooth[i]!) * (s - i) + 0.03, line(x)); };
  const refuges = trees.filter(({ fir }) => fir.radius > 0.3).flatMap(({ fir, copies }) => copies.map(matrix => ({ fir, matrix }))), last = along(-2.2);
  const apart = ({ matrix: { elements: m } }: { matrix: THREE.Matrix4 }) => Math.hypot(m[12]! - last.x, m[14]! - last.z), tree = refuges.sort((a, b) => apart(a) - apart(b))[0]!;
  const squirrel = createSquirrel(along, tree), { elk, update } = await createElk();
  group.name = "animals";
  group.add(elk, squirrel.mesh);
  return { group, update(time: number) { update(time); squirrel.update(time); } };
}
