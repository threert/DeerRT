import * as THREE from "three/webgpu";
import { cos, dot, float, Fn, length, mx_noise_float, positionWorld, sin, time, transformNormalToView, vec2, vec3 } from "three/tsl";
import { streamZ, waterLevel } from "./land.ts";

/** The light that ripples gather on the bed: how much more there is than in still water. */
export const caustics = Fn(([place]: [THREE.Node<"vec2">]) => {
  const p = place.mul(4.2).mod(6.28318).sub(250), now = time.mul(0.62).add(23);
  const i = vec2(p).toVar(), sum = float(1).toVar();
  for (let n = 0; n < 4; n++) {
    const t = now.mul(1 - 3.5 / (n + 1));
    i.assign(p.add(vec2(cos(t.sub(i.x)).add(sin(t.add(i.y))), sin(t.sub(i.y)).add(cos(t.add(i.x))))));
    sum.addAssign(float(1).div(length(vec2(p.x.div(sin(i.x.add(t)).div(0.005)), p.y.div(cos(i.y.add(t)).div(0.005))))));
  }
  return float(1.17).sub(sum.div(4).pow(1.4)).abs().pow(8).min(2.2).mul(2.6).sub(0.25);
});

/** The slope of the ripples: long ones that run with the stream, and small ones on top. */
const slope = Fn(([place]: [THREE.Node<"vec2">]) => {
  const drift = time.mul(0.35), bent = place.add(vec2(mx_noise_float(vec3(place.mul(0.9), time.mul(0.2))), mx_noise_float(vec3(place.mul(0.9).add(31), time.mul(0.2)))).mul(0.55));
  const sum = vec2(0).toVar();
  const waves: [number, number, number, number, number][] = [
    [0.94, 0.34, 5.1, 0.8, 0.05], [0.5, -0.86, 7.7, 1, 0.065], [0.3, 0.95, 11.3, 1.3, 0.075], [-0.72, 0.69, 16.6, 1.7, 0.065], [0.99, -0.1, 23.8, 2.2, 0.05], [-0.35, -0.94, 34.1, 2.7, 0.024], [0.81, 0.59, 49.3, 3.3, 0.016],
  ];
  for (const [x, z, k, speed, size] of waves) {
    const way = vec2(x, z);
    sum.addAssign(way.mul(cos(dot(bent, way).mul(k).sub(time.mul(speed * 2.2))).mul(size)));
  }
  const fine = place.mul(5.5).sub(vec2(drift.mul(4), 0));
  return sum.add(vec2(mx_noise_float(vec3(fine, time.mul(0.9))), mx_noise_float(vec3(fine.add(77), time.mul(0.9)))).mul(0.13));
});

export function createStream() {
  const across = 5.2, steps = 120, from = -34, to = 34, position: number[] = [], index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = from + (to - from) * i / steps, z = streamZ(x);
    position.push(x, waterLevel, z + across, x, waterLevel, z - across);
    if (i) { const a = 2 * i - 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(position.flatMap((_, i) => i % 3 ? [] : [position[i]!, position[i + 2]!]), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new THREE.MeshPhysicalNodeMaterial({
    name: "stream", color: 0xffffff, roughness: 0, metalness: 0, transmission: 1, ior: 1.33, thickness: 0.03,
    attenuationDistance: 0.42, attenuationColor: new THREE.Color(0.42, 0.52, 0.36),
  });
  const s = slope(positionWorld.xz);
  material.normalNode = transformNormalToView(vec3(s.x.negate(), 1, s.y.negate()).normalize());
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "stream";
  mesh.receiveShadow = true;
  return mesh;
}
