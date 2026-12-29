import * as THREE from "three/webgpu";
import { cameraPosition, float, hash, instanceIndex, sin, smoothstep, time, uv, vec3, vec4 } from "three/tsl";
import { tones } from "./hours.ts";

/** Dust and seeds that drift in the air around the camera and light up in the sun. */
export function createMotes(count = 420) {
  const material = new THREE.SpriteNodeMaterial({ name: "motes", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const at = (seed: number) => hash(instanceIndex.add(seed * 7919)), box = vec3(12, 4.5, 14);
  const drift = vec3(time.mul(0.07), sin(time.mul(0.35).add(at(4).mul(6.28))).mul(0.12), time.mul(0.045));
  // The box goes along with the camera, and what leaves it on one side comes in on the other.
  const place = vec3(at(1), at(2), at(3)).mul(box).add(drift).sub(cameraPosition).mod(box).sub(box.mul(0.5));
  material.positionNode = cameraPosition.add(place);
  material.scaleNode = at(5).pow(3).mul(0.011).add(0.0035);
  const near = place.length(), glint = sin(time.mul(1.3).add(at(6).mul(40))).mul(0.5).add(0.5);
  material.colorNode = vec4(tones.dust.mul(glint.mul(1.6).add(0.3)), smoothstep(0.5, 0.1, uv().sub(0.5).length()).mul(smoothstep(0.3, 1.1, near)).mul(smoothstep(7, 4, near)).mul(float(0.55)));
  const motes = new THREE.Sprite(material);
  motes.count = count;
  motes.name = "motes";
  motes.frustumCulled = false;
  return motes;
}
