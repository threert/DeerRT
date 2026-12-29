import * as THREE from "three/webgpu";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { float, interleavedGradientNoise, mix, pass, renderOutput, screenCoordinate, screenUV, smoothstep, vec3, vec4 } from "three/tsl";
import { createAnimals } from "./animals.ts";
import { createCabin } from "./cabin.ts";
import { createGround } from "./ground.ts";
import { Clock, now as light, tones } from "./hours.ts";
import { createFireflies, createWayLight } from "./lamps.ts";
import { createMeadow } from "./grass.ts";
import { createMoss } from "./moss.ts";
import { createMotes } from "./motes.ts";
import { createPlants } from "./plants.ts";
import { createDistance, createSky } from "./sky.ts";
import { createSounds } from "./sound.ts";
import { createTrees } from "./trees.ts";
import { Hands, walk } from "./walk.ts";
import { createStream } from "./water.ts";
import { blow } from "./wind.ts";

/** For tests: `?t=12` shows one moment, `?hour=1` one part of the day, `?hide=ferns,meadow` leaves objects out. A native test sets the same as globals. */
const query = new URLSearchParams(location.search), still = query.get("t");
const test = globalThis as { deerHour?: number; deerFilm?: (frame: number) => number; deerStand?: number; deerEye?: number[]; deerHide?: string[]; deerCount?: boolean };

const renderer = new THREE.WebGPURenderer({ antialias: false });
document.body.appendChild(renderer.domElement);
await renderer.init();
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.06, 4000);
const clock = new Clock(test.deerHour ?? (query.has("hour") ? Number(query.get("hour")) : undefined)), sky = createSky(scene);
const fog = scene.fog = new THREE.FogExp2(0xffffff, 0.02);
const [land, trees, plants, cabin, wayLight] = await Promise.all([createGround(), createTrees(), createPlants(), createCabin(), createWayLight()]), fireflies = createFireflies(), animals = await createAnimals(plants.log, trees.beside);
scene.add(land, trees.group, plants.group, await createMoss(trees.beside, plants.log, plants.stones), animals.group, createMeadow(), createStream(), createDistance(), createMotes(), cabin.group, wayLight.group, fireflies.group);
/** Lets everything follow the light of the moment. */
const follow = (moving: boolean) => { sky.follow(moving); cabin.follow(); wayLight.follow(); };
follow(false);
const hidden = query.get("hide")?.split(",") ?? test.deerHide ?? [];
scene.traverse(object => { if (hidden.includes(object.name)) object.visible = false; });

const view = pass(scene, camera), picture = view.getTextureNode(), glow = bloom(picture.min(6), 0.5, 0.4, 0.7);
// Without a wide passage the glow would begin at a line that shows in the sky.
glow.smoothWidth.value = 1.6;
const corner = screenUV.sub(0.5).length().pow(2).mul(0.75).oneMinus();
// In the dark the eye tells few colors, and what is blue looks brighter.
const luminance = picture.rgb.dot(vec3(0.2126, 0.7152, 0.0722)), seen = mix(luminance.mul(vec3(0.68, 0.95, 1.5)), picture.rgb, mix(tones.colors, float(1), smoothstep(0.02, 0.2, luminance)));
const pipeline = new THREE.RenderPipeline(renderer);
pipeline.outputColorTransform = false;
// A display has 256 steps, and the sky shows each of them as a line. Less than one step of noise hides them.
const grain = interleavedGradientNoise(screenCoordinate.xy).sub(0.5).div(255);
const shown = renderOutput(vec4(seen.add(glow.rgb).mul(corner).mul(vec3(1.02, 1, 0.96)), 1));
pipeline.outputNode = vec4(shown.rgb.add(grain), 1);

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

let time = 0, last = performance.now(), frame = 0;
const hands = new Hands(camera, renderer.domElement, () => { time = 0; });

function update(now: number) {
  const delta = Math.min(0.1, (now - last) / 1000);
  last = now;
  time = test.deerFilm ? test.deerFilm(frame++) : still !== null ? Number(still) : time + delta;
  if (hands.free) hands.update(delta);
  else walk(camera, test.deerStand ?? time);
  if (test.deerEye) { camera.position.fromArray(test.deerEye); camera.lookAt(...test.deerEye.slice(3, 6) as [number, number, number]); camera.fov = test.deerEye[6]!; camera.updateProjectionMatrix(); }
  animals.update(time);
  fireflies.update(time);
  blow(time);
  if (clock.update(delta)) follow(clock.moving);
  sky.face(camera);
  // The mist lies in the wood. On the meadow the air is clear, and the eye gets used to the light.
  const out = THREE.MathUtils.smoothstep(-camera.position.z, 25, 36);
  fog.density = THREE.MathUtils.lerp(light.fogWood, light.fogMeadow, out);
  fog.color.fromArray(light.fog);
  scene.environmentIntensity = light.surroundings;
  renderer.toneMappingExposure = THREE.MathUtils.lerp(light.exposureWood, light.exposureMeadow, out);
  sounds?.update(time, delta, hands.free ? undefined : time);
}
if (query.has("count") || test.deerCount) {
  const sizes = new Map<string, number>();
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const { index, attributes: { position } } = object.geometry as THREE.BufferGeometry, name = object.name.replace(/ \d+$/, "");
    sizes.set(name, (sizes.get(name) ?? 0) + (index ?? position!).count / 3 * ((object as unknown as THREE.InstancedMesh).count ?? 1));
  });
  console.log("triangles", JSON.stringify([...sizes].sort((a, b) => b[1] - a[1]).map(([name, n]) => name + " " + (n / 1e6).toFixed(2))));
}
const [sounds] = await Promise.all([createSounds(camera, scene), renderer.compileAsync(scene, camera)]);
renderer.setAnimationLoop(now => {
  update(now);
  pipeline.render();
});
