// Small lights: lanterns with a flame, and fireflies.
import * as THREE from "three/webgpu";
import { cameraPosition, instancedDynamicBufferAttribute, smoothstep, uv, vec3, vec4 } from "three/tsl";
import { parts, surface } from "./assets.ts";
import { now, tones } from "./hours.ts";
import { elkPlace, height, pathX, streamZ } from "./land.ts";
import { random } from "./random.ts";

/** The light of a flame. */
export const warm = vec3(1, 0.5, 0.17);

/** A lantern that hangs from its handle or stands on its foot, with a light of so many candela that reaches so many metres. */
export async function createLantern(candela: number, reach: number) {
  const group = new THREE.Group(), [body, glass] = await parts("Lantern_01");
  const metal = new THREE.Mesh(body!.geometry, body!.material);
  metal.castShadow = metal.receiveShadow = true;
  // The glass lets the light through.
  const pane = new THREE.Mesh(glass!.geometry, new THREE.MeshStandardMaterial({ name: "lantern glass", color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.12, depthWrite: false }));
  const burning = new THREE.MeshBasicNodeMaterial({ name: "flame" });
  burning.colorNode = warm.mul(tones.lamps.mul(7)).add(0.01);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 10).scale(1, 2.1, 1), burning), light = new THREE.PointLight(0xffffff, 0, reach);
  flame.position.y = light.position.y = 0.1;
  light.castShadow = true;
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
  light.shadow.camera.near = 0.02;
  light.shadow.bias = -0.002;
  light.color.setRGB(1, 0.5, 0.17);
  group.add(metal, pane, flame, light);
  group.scale.setScalar(1.25);
  group.name = "lantern";
  return { group, follow() { light.intensity = candela * now.lamps; } };
}

/** A post beside the stream with a lantern on its arm. */
export async function createWayLight() {
  const [bark, barkNormal] = await Promise.all([surface("wood_trunk_wall_diffuse.jpg", true), surface("wood_trunk_wall_nor_gl.jpg")]);
  bark.repeat.set(0.25, 1); barkNormal.repeat.set(0.25, 1);
  const group = new THREE.Group(), { group: lantern, follow } = await createLantern(2.4, 11), x = 2.05, z = streamZ(2.05) - 3.7;
  const wood = new THREE.MeshStandardMaterial({ name: "post", map: bark, normalMap: barkNormal, roughness: 0.95 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 2, 10), wood), arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.5, 8), wood);
  post.position.y = 0.8;
  arm.position.set(-0.17, 1.66, 0); arm.rotation.z = Math.PI / 2 - 0.08;
  lantern.position.set(-0.34, 1.3, 0);
  for (const mesh of [post, arm]) mesh.castShadow = mesh.receiveShadow = true;
  group.add(post, arm, lantern);
  group.position.set(x, height(x, z), z);
  group.rotation.set(0.03, 0.35, -0.04);
  group.name = "way light";
  return { group, follow };
}

/** Fireflies over the ferns and at the edge of the meadow. Those beside the path light up the leaves around them. */
export function createFireflies(count = 170, lit = 12) {
  const next = random(404), group = new THREE.Group(), state = new Float32Array(count * 4), lights: THREE.PointLight[] = [];
  const flies = Array.from({ length: count }, (_, i) => {
    let x: number, z: number;
    // The first ones, which have a light, stand along the path.
    if (i < lit) { z = 0.5 - i * 40 / lit - 1.5 * next(); x = pathX(z) + (i % 2 ? 1 : -1) * (1 + 1.1 * next()); }
    else do { z = 2 - 62 * next(); x = pathX(z) + (next() + next() - 1) * (z < -30 ? 15 : 9); } while (Math.abs(x - pathX(z)) < 0.8 || Math.hypot(x - elkPlace.x, z - elkPlace.z) < 2);
    return { x, y: Math.max(height(x, z), -0.6) + 0.35 + 1.25 * next() ** 1.5, z, phase: next() * 100, pace: 0.6 + 0.6 * next(), span: 2.6 + 3.2 * next(), wide: 0.35 + 0.8 * next() };
  });
  for (let i = 0; i < lit; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 2.6);
    light.color.setRGB(0.72, 1, 0.16);
    lights.push(light);
    group.add(light);
  }
  const attribute = new THREE.InstancedBufferAttribute(state, 4), fly = instancedDynamicBufferAttribute<"vec4">(attribute, "vec4");
  const material = new THREE.SpriteNodeMaterial({ name: "fireflies", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  material.positionNode = fly.xyz;
  // Never thinner than a pixel or two.
  material.scaleNode = cameraPosition.distance(fly.xyz).mul(0.0135).max(0.045);
  const out = uv().sub(0.5).length().mul(2);
  material.colorNode = vec4(vec3(0.72, 1, 0.16).mul(fly.w).mul(smoothstep(0.42, 0.12, out).mul(9).add(smoothstep(1, 0.1, out).pow(3).mul(0.5))), smoothstep(1, 0.8, out));
  const sprites = new THREE.Sprite(material);
  sprites.count = count;
  sprites.name = "fireflies";
  sprites.frustumCulled = false;
  group.add(sprites);
  return { group, update(time: number) {
    // They come out when the sun is gone.
    const out = THREE.MathUtils.smoothstep(now.lamps, 0.55, 1);
    flies.forEach(({ x, y, z, phase, pace, span, wide }, i) => {
      const t = time * pace + phase, beat = (time + phase) % span / 1.25;
      // A slow flash, and the dark until the next one.
      const glow = out * (beat < 1 ? Math.sin(Math.PI * beat) ** 2 : 0), at = i * 4;
      state[at] = x + wide * (0.6 * Math.sin(t * 0.7) + 0.4 * Math.sin(t * 1.31 + 1));
      state[at + 1] = y + 0.22 * Math.sin(t * 0.9 + 2) + 0.1 * Math.sin(t * 2.3);
      state[at + 2] = z + wide * (0.6 * Math.cos(t * 0.61 + 3) + 0.4 * Math.sin(t * 1.17));
      state[at + 3] = glow;
      const light = lights[i];
      if (light) { light.position.fromArray(state, at); light.intensity = 0.34 * glow; }
    });
    attribute.needsUpdate = true;
  } };
}
