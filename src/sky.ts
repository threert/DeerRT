// The sky, the sun, the lake and the mountains behind it.
import * as THREE from "three/webgpu";
import { atan, cameraPosition, cos, equirectUV, float, hash, instanceIndex, mix, mx_fractal_noise_float, mx_noise_float, normalWorldGeometry, positionWorld, pow, sin, smoothstep, texture, time, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import { now, tones } from "./hours.ts";
import { warm } from "./lamps.ts";
import { lakeLevel } from "./land.ts";
import { fbm, noise, smoothstep as step } from "./random.ts";

/** Along the ground towards the sun, which goes down behind the lake where the moon comes up. */
const side = new THREE.Vector2(-0.36, -0.87).normalize();
/** Towards something that is `high` for each metre along the ground. */
const towards = (high: number, out: THREE.Vector3) => out.set(side.x, high, side.y).normalize();

/** Towards the sun, or the moon at night. */
const toLight = uniform(new THREE.Vector3(0, 1, 0));
/** How far the moon rises for each metre towards it. */
const moonHigh = 0.285;

/** Where the clouds are: a picture of all directions. They are thin and far apart. */
function createClouds(width: number, height: number) {
  const data = new Float32Array(width * height);
  for (let j = height / 2; j < height; j++) for (let i = 0; i < width; i++) {
    const a = ((i + 0.5) / width - 0.5) * Math.PI * 2, b = ((j + 0.5) / height - 0.5) * Math.PI, up = Math.sin(b), flat = Math.cos(b);
    const u = flat * Math.cos(a) / (up + 0.3), v = flat * Math.sin(a) / (up + 0.3), torn = 0.9 * fbm(u * 1.3, v * 1.3, 8, 4);
    data[j * width + i] = step(-0.02, 0.55, fbm(u * 1.5 + torn, v * 3.4 + torn, 3.5, 6)) * step(0.02, 0.22, up);
  }
  return data;
}

/** The sky that the walker sees. `Dome` holds the same for the light. */
function sky() {
  const clouds = new THREE.DataTexture(Uint16Array.from(createClouds(1024, 512), THREE.DataUtils.toHalfFloat), 1024, 512, THREE.RedFormat, THREE.HalfFloatType);
  clouds.minFilter = clouds.magFilter = THREE.LinearFilter;
  clouds.wrapS = THREE.RepeatWrapping;
  clouds.needsUpdate = true;
  const to = normalWorldGeometry.normalize(), up = to.y.max(0), near = to.dot(toLight).max(0);
  // Mist lights up around the sun.
  const mist = tones.wide.mul(near.pow(9)).add(tones.closer.mul(near.pow(28))).add(tones.close.mul(near.pow(260)));
  const facing = to.xz.normalize().dot(vec2(side.x, side.y)).mul(0.5).add(0.5), clear = mix(tones.zenith, tones.horizon, up.mul(-4.6).exp()).add(tones.band.mul(up.mul(-11).exp()).mul(facing.pow(3))).add(mist);
  // A veil that is white towards the sun and lets the blue through on the other side.
  const veiled = mix(clear, tones.veil, smoothstep(0.76, 1, near).mul(tones.veiled));
  const clouded = mix(veiled, mix(tones.cloudFar, tones.cloudNear, near.pow(3)), texture(clouds, equirectUV(to)).r.mul(tones.clouds));
  return vec4(mix(clouded, tones.below, smoothstep(0, 0.12, to.y.negate())), 1);
}

const width = 256, tall = 128, half = THREE.DataUtils.toHalfFloat, shades = 8192;
/** The light of the sky from all directions. */
class Dome {
  readonly map = new THREE.DataTexture(new Uint16Array(width * tall * 4).fill(half(1)), width, tall, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping);
  private readonly cloud = createClouds(width, tall);
  private readonly around = Array.from({ length: 3 }, () => new Float32Array(shades + 2));

  constructor() {
    this.map.minFilter = this.map.magFilter = THREE.LinearFilter;
    this.map.wrapS = THREE.RepeatWrapping;
  }

  paint() {
    const { map, around, cloud } = this, data = map.image.data as Uint16Array, light = toLight.value;
    const { zenith, horizon, band, wide, closer, close, veil, veiled, cloudNear, cloudFar, clouds, below } = now;
    for (let k = 0; k <= shades; k++) {
      const near = k / shades, a = near ** 9, b = near ** 28, c = near ** 260;
      for (let e = 0; e < 3; e++) around[e]![k] = wide[e]! * a + closer[e]! * b + close[e]! * c;
    }
    for (let j = 0; j < tall; j++) {
      const b = ((j + 0.5) / tall - 0.5) * Math.PI, y = Math.sin(b), flat = Math.cos(b), up = Math.max(0, y), low = Math.exp(-up * 4.6), last = Math.exp(-up * 11), under = step(0, 0.12, -y);
      for (let i = 0, o = j * width * 4; i < width; i++, o += 4) {
        const a = ((i + 0.5) / width - 0.5) * Math.PI * 2, x = flat * Math.cos(a), z = flat * Math.sin(a), near = Math.max(0, x * light.x + y * light.y + z * light.z);
        const k = near * shades, n = k | 0, f = k - n, facing = Math.max(0, 0.5 + 0.5 * (x * side.x + z * side.y) / flat), glow = last * facing * facing * facing;
        const v = veiled * step(0.76, 1, near), c = clouds * cloud[j * width + i]!, lit = near * near * near;
        for (let e = 0; e < 3; e++) {
          const shine = around[e]!;
          let value = zenith[e]! + (horizon[e]! - zenith[e]!) * low + band[e]! * glow + shine[n]! + (shine[n + 1]! - shine[n]!) * f;
          value += (veil[e]! - value) * v;
          value += (cloudFar[e]! + (cloudNear[e]! - cloudFar[e]!) * lit - value) * c;
          data[o + e] = half(value + (below[e]! - value) * under);
        }
      }
    }
    map.needsUpdate = map.needsPMREMUpdate = true;
  }
}

/** The sky, and the sun or the moon in it. */
export function createSky(scene: THREE.Scene) {
  const dome = new Dome(), group = new THREE.Group();
  scene.backgroundNode = sky();
  scene.environment = dome.map;

  const sun = new THREE.DirectionalLight();
  // Nothing but the animals moves in the wood, so one map of the whole way is enough.
  sun.target.position.set(4, 0, -29);
  sun.castShadow = true;
  sun.shadow.autoUpdate = false;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 30, bottom: -30, near: 1, far: 230 });

  // The discs of the sun and the moon. By day the sun is too bright to look at, and its glow stands for it. What does not
  // show yet is there from the beginning, so that nothing has to be compiled on the way.
  const setting = uniform(0), rising = uniform(0);
  const disc = (name: string, size: number, color: THREE.Node<"vec3">, shown: THREE.Node<"float">) => {
    const material = new THREE.MeshBasicNodeMaterial({ name, fog: false, transparent: true });
    const out = uv().sub(0.5).length().mul(2);
    material.colorNode = vec4(color, smoothstep(1, 0.95, out).mul(shown));
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(far * size, 48), material);
    mesh.name = name;
    group.add(mesh);
    return mesh;
  };
  const spot = uv().sub(0.5).mul(2), seas = smoothstep(-0.05, 0.3, mx_fractal_noise_float(vec3(spot.mul(1.35).add(vec2(3.1, 0.4)), 2.7), 3)), rays = mx_fractal_noise_float(vec3(spot.mul(6), 9), 2).mul(0.08);
  const discs = [disc("sun", 0.0115, vec3(14, 5.6, 1.5), setting), disc("moon", 0.0105, vec3(0.95, 0.97, 1).mul(float(1.45).sub(seas.mul(0.5)).add(rays)), rising)] as const;

  // Stars: each has its own size, color and way of twinkling.
  const specks = new THREE.SpriteNodeMaterial({ name: "stars", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const at = (seed: number) => hash(instanceIndex.add(seed * 6151)), turn = at(1).mul(Math.PI * 2), high = at(2).mul(0.97).add(0.03), out = high.mul(high).oneMinus().sqrt();
  const size = at(3).pow(6);
  specks.positionNode = cameraPosition.add(vec3(cos(turn).mul(out), high, sin(turn).mul(out)).mul(far));
  specks.scaleNode = size.mul(5).add(4.2);
  const twinkle = sin(time.mul(at(4).mul(2).add(1)).add(at(5).mul(40))).mul(0.22).add(0.78);
  specks.colorNode = vec4(mix(vec3(0.62, 0.76, 1), vec3(1, 0.86, 0.68), at(6).pow(2)).mul(size.mul(2.6).add(0.2)).mul(twinkle).mul(tones.stars), smoothstep(0.5, 0.05, uv().sub(0.5).length()).mul(smoothstep(0.03, 0.2, high)));
  const stars = new THREE.Sprite(specks);
  stars.count = 2600;
  stars.name = "stars";
  stars.frustumCulled = false;
  group.add(stars);
  scene.add(sun, sun.target, group);

  const place = new THREE.Vector3();
  let drawn = 0;
  /** Follows the light of the moment. */
  const follow = (moving: boolean) => {
    const { byMoon } = now, strong = byMoon ? now.moon : now.sun, most = Math.max(...strong, 1e-6);
    toLight.value.copy(towards(byMoon ? moonHigh : now.sunHigh, place));
    sun.position.copy(place).multiplyScalar(110).add(sun.target.position);
    sun.color.setRGB(strong[0] / most, strong[1] / most, strong[2] / most);
    sun.intensity = most;
    // The map takes long to draw. While the light moves, every eighth frame has to do.
    if (!moving || drawn++ % 8 === 0) sun.shadow.needsUpdate = true;
    setting.value = 1 - THREE.MathUtils.smoothstep(now.sunHigh, 0.2, 0.3);
    rising.value = THREE.MathUtils.smoothstep(now.moon[0], 0.02, 0.4);
    dome.paint();
  };
  /** Keeps the discs where the walker sees them. */
  const face = (camera: THREE.Camera) => {
    for (const [mesh, high] of [[discs[0], now.sunHigh], [discs[1], moonHigh]] as const) {
      mesh.position.copy(towards(high, place)).multiplyScalar(far * 1.01).add(camera.position);
      // Towards the edges of a wide picture, a disc that faces the eye would look like an egg.
      mesh.quaternion.copy(camera.quaternion);
    }
  };
  return { follow, face };
}
/** How far away the stars are: behind the mountains. */
const far = 3850;

/** The houses on the far shore: how far to the side for each metre ahead, how high above the lake, and how bright. */
const houses = [[-0.36, 7, 0.8], [-0.335, 5, 1], [-0.325, 10, 0.6], [-0.09, 6, 0.9], [0.13, 8, 0.7], [0.145, 5, 1], [0.47, 6, 0.9]] as const;

export function createDistance() {
  const group = new THREE.Group(), sight = positionWorld.sub(cameraPosition).normalize();
  // The air between here and there: grey, and white below the sun.
  const haze = mix(tones.air, tones.airNear, pow(sight.dot(toLight).max(0), 6));
  // The mountains: a high range far behind the lake, a lower one in front of it, and the wood on the shore. They stand
  // all around, and sink behind the wood where the walker comes from.
  const ridge = (u: number, seed: number) => 1 - Math.abs(noise(u, seed));
  const ranges: { away: number; pale: number; tint: [number, number, number]; steps: number; top: (u: number) => number }[] = [
    { away: 3700, pale: 0.52, tint: [0.2, 0.23, 0.28], steps: 3600, top: u => 230 + 520 * ridge(u * 0.21, 3) ** 2 * (0.55 + 0.45 * noise(u * 0.13, 5)) + 120 * ridge(u * 0.9, 7) + 52 * ridge(u * 2.7, 9) + 13 * noise(u * 8, 11) + 6 * noise(u * 23, 13) },
    { away: 2700, pale: 0.5, tint: [0.15, 0.19, 0.2], steps: 3600, top: u => 40 + 190 * (0.5 + 0.5 * noise(u * 0.27, 21)) ** 1.6 + 26 * ridge(u * 0.8, 23) + 12 * noise(u * 3.1, 25) + 5 * noise(u * 11, 27) + 4 * noise(u * 60, 29) },
    { away: 1500, pale: 0.42, tint: [0.055, 0.07, 0.05], steps: 6200, top: u => 9 + 20 * Math.max(0, noise(u * 0.4, 31) + 0.25) + 9 * Math.abs(noise(u * 57, 33)) + 7 * Math.abs(noise(u * 131, 35)) },
  ];
  for (const { away, pale, tint, steps, top } of ranges) {
    const position: number[] = [], index: number[] = [];
    let tallest = 0;
    for (let i = 0; i <= steps; i++) {
      const round = Math.PI * (2 * i / steps - 1), x = Math.sin(round) * away, z = -Math.cos(round) * away, high = top(13 + round * 9.85) * step(3, 1.7, Math.abs(round));
      tallest = Math.max(tallest, high);
      position.push(x, lakeLevel - 4, z, x, lakeLevel + high, z);
      if (i) { const p = 2 * i - 2; index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const material = new THREE.MeshBasicNodeMaterial({ name: "mountains", side: THREE.DoubleSide, fog: false });
    // Mist lies at their feet, and slopes and valleys take the light in their own ways.
    const place = positionWorld.mul(vec3(9 / away, 1.6 / tallest, 9 / away)).add(vec3(0, 0, away)), folds = mx_fractal_noise_float(place, 4).mul(0.3 * (1 - pale) + 0.012);
    const low = smoothstep(lakeLevel, lakeLevel + 0.7 * tallest, positionWorld.y).oneMinus();
    material.colorNode = mix(vec3(...tint).mul(tones.mountains), haze, float(pale).add(low.mul((1 - pale) * 0.6))).mul(folds.add(1));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "mountains";
    group.add(mesh);
  }
  // The lake, with the path of the sun on it. From up here every wave is smaller than a pixel: some of them flash.
  const water = new THREE.MeshBasicNodeMaterial({ name: "lake", fog: false });
  const ahead = sight.z.lessThan(0).select(float(1), float(0)), below = smoothstep(0.62, 0.0, sight.x.div(sight.z).sub(side.x / side.y + 0.02).abs()).mul(ahead);
  const cell = vec3(atan(sight.x, sight.z.negate()).mul(420), sight.y.div(sight.xz.length()).mul(1500), time.mul(1.6));
  const flash = smoothstep(0.12, 0.62, mx_noise_float(cell).add(mx_noise_float(cell.mul(2.3)).mul(0.6)));
  const still = mix(tones.lake, haze, 0.45);
  // Some houses on the far shore. In the evening their lamps draw lines onto the water.
  const deep = sight.y.div(sight.z), line = houses.map(([across, , bright]) => smoothstep(0.011, 0, sight.x.div(sight.z).add(across).abs()).pow(2).mul(bright)).reduce((sum, one) => sum.add(one));
  const lines = line.mul(deep.sub(0.013).max(0).mul(-55).exp()).mul(flash.mul(1.6).add(0.22)).mul(tones.lamps).mul(ahead);
  water.colorNode = still.add(tones.glint.mul(below.pow(2.2)).mul(flash.mul(5).add(0.6))).add(warm.mul(lines));
  const lamp = new THREE.MeshBasicNodeMaterial({ name: "houses", fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  lamp.colorNode = vec4(warm.mul(tones.lamps).mul(5), smoothstep(0.5, 0.1, uv().sub(0.5).length()));
  for (const [across, high, bright] of houses) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.4 * bright, 4.4 * bright), lamp);
    mesh.name = "houses";
    mesh.position.set(across * 1470, lakeLevel + high, -1470);
    group.add(mesh);
  }
  const lake = new THREE.Mesh(new THREE.CircleGeometry(3690, 64).rotateX(-Math.PI / 2), water);
  lake.name = "lake";
  lake.position.y = lakeLevel;
  group.add(lake);
  return group;
}
