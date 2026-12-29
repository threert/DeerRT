// The wind: gusts that travel over the land. Every copy leans about its foot, so the shapes themselves stay as they are.
import * as THREE from "three/webgpu";

interface Swaying { mesh: THREE.InstancedMesh; rest: Float32Array; lag: Float32Array; reach: number; pace: number; high: number }

const swaying: Swaying[] = [];
/** Where the wind blows to. */
const way = { x: 0.83, z: 0.56 };

/** Lets the copies of a mesh move in the wind. `reach` is how far something leans that is one metre high, `pace` how fast it
 * swings back. Meshes that belong together get the same numbers. What sits `high` up on something else goes along with it. */
export function sway<T extends THREE.InstancedMesh>(mesh: T, reach: number, pace: number, high = 0) {
  const rest = new Float32Array(mesh.instanceMatrix.array), lag = new Float32Array(mesh.count);
  // Neighbors do not swing in step.
  for (let i = 0; i < mesh.count; i++) lag[i] = Math.abs(Math.sin(rest[16 * i + 12]! * 12.9 + rest[16 * i + 14]! * 78.2) * 43758.5) % 1 * 6.28;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  swaying.push({ mesh, rest, lag, reach, pace, high });
  return mesh;
}

/** How strong the wind is somewhere, from 0.1 to 1. A gust is a wave of some twenty metres that comes with the wind, and it
 * is not the same everywhere across it. */
export function gust(x: number, z: number, time: number) {
  const along = x * way.x + z * way.z, across = z * way.x - x * way.z;
  return 0.55 + 0.45 * Math.sin(along * 0.31 - time * 1.15 + 1.7 * Math.sin(across * 0.13 + time * 0.21));
}

export function blow(time: number) {
  for (const { mesh, rest, lag, reach, pace, high } of swaying) {
    if (!mesh.visible) continue;
    const m = mesh.instanceMatrix.array as Float32Array;
    for (let i = 0, o = 0; i < lag.length; i++, o += 16) {
      const x = rest[o + 12]!, z = rest[o + 14]!, along = x * way.x + z * way.z;
      const strong = gust(x, z, time), phase = lag[i]!;
      const lean = reach * strong * (0.6 + 0.3 * Math.sin(time * pace + phase - along * 0.5) + 0.14 * Math.sin(time * pace * 2.9 + phase * 2.3)), aside = reach * 0.3 * strong * Math.sin(time * pace * 0.73 + phase * 1.7);
      const dx = way.x * lean - way.z * aside, dz = way.z * lean + way.x * aside;
      for (const c of [o, o + 4, o + 8]) {
        const up = rest[c + 1]!;
        m[c] = rest[c]! + dx * up;
        m[c + 2] = rest[c + 2]! + dz * up;
      }
      if (high) { m[o + 12] = x + dx * high; m[o + 14] = z + dz * high; }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}
