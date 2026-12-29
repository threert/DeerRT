// The way of the camera: 30 seconds along the path, and free afterwards or as soon as somebody takes over.
import * as THREE from "three/webgpu";
import { elkPlace, height, pathX } from "./land.ts";

/** Seconds, where the walker stands along the path and beside it, the height of the eyes, where they look, and how wide. */
type Key = [time: number, x: number, z: number, eyes: number, lookX: number, lookY: number, lookZ: number, view: number];
const keys: Key[] = [
  [0, -0.55, 4.6, 1.5, 0.5, 0.75, -6, 62], [3, -0.2, 1.4, 1.45, 1.1, 0.5, -7, 62], [6, 0, -2.6, 1.5, 0.2, 0.8, -13, 60],
  // Slower where the squirrel sits, and a look after it when it runs up its tree.
  [9.4, 0, -7.9, 1.4, 0.3, 0.5, -13.5, 50], [11.4, 0, -9.9, 1.35, -1.1, 0.75, -14, 50], [13.2, 0.1, -12.7, 1.75, 0.1, -0.1, -22, 57], [15.4, 0.1, -16.6, 1.65, 0.5, -0.75, -21.4, 56],
  [17.4, 0.1, -17.9, 1.75, 0.5, -0.8, -21.8, 56], [20, 0.1, -22.4, 1.9, 0.4, 1.3, -31, 58], [22.6, 0, -27.6, 1.8, 0.2, 2.6, -42, 58],
  [25.4, 0, -34, 1.95, elkPlace.x - 1, 3.6, elkPlace.z, 52], [30, 0.1, -39.5, 2.7, elkPlace.x - 1.6, 3.7, elkPlace.z, 46],
];
export const length = 30;

/** A smooth curve through the keys: a cubic one whose slope never overshoots. */
function along(t: number, value: (key: Key) => number) {
  let i = 1;
  while (i < keys.length - 1 && keys[i]![0] < t) i++;
  const at = (n: number) => keys[Math.min(keys.length - 1, Math.max(0, n))]!, a = at(i - 1), b = at(i), span = b[0] - a[0], s = Math.min(1, Math.max(0, (t - a[0]) / span));
  const slope = (n: number) => { const p = at(n - 1), q = at(n + 1); return n <= 0 || n >= keys.length - 1 ? 0 : (value(q) - value(p)) / (q[0] - p[0]); };
  const h = s * s * (3 - 2 * s), va = value(a), vb = value(b);
  return va + (vb - va) * h + span * (slope(i - 1) * s * (1 - s) ** 2 - slope(i) * s * s * (1 - s));
}

/** Two steps go up and down like a wave with this many turns in a second. */
const beat = 5.6;
/** How fast the walker walks, from 0 to 1. */
const pace = (t: number) => Math.min(1, t / 2) * (1 - THREE.MathUtils.smoothstep(t, 26, 30));
/** How many steps the walker has taken, and how fast they walk. */
export const stepsAt = (time: number): [number, number] => [Math.floor(time * beat / (2 * Math.PI) + 0.25), pace(Math.min(length, Math.max(0, time)))];

const look = new THREE.Vector3();
export function walk(camera: THREE.PerspectiveCamera, time: number) {
  const t = Math.min(length, Math.max(0, time)), z = along(t, k => k[2]), beside = along(t, k => k[1]), x = pathX(z) * 0.75 + beside, swing = pace(t);
  // Steps, and the breath of the hand that holds the camera.
  const step = time * beat, sway = 0.012 * Math.sin(time * 0.9) + 0.006 * Math.sin(time * 2.3);
  camera.position.set(x + 0.014 * swing * Math.sin(step / 2), ground(x, z) + along(t, k => k[3]) + 0.016 * swing * Math.sin(step) + sway * 0.6, z);
  look.set(pathX(along(t, k => k[6])) * 0.6 + along(t, k => k[4]) + sway * 3, along(t, k => k[5]) + 0.02 * Math.sin(time * 1.3), along(t, k => k[6]));
  camera.lookAt(look);
  camera.fov = along(t, k => k[7]);
  camera.updateProjectionMatrix();
}

/** The ground under a walker: the mean of a step, and never below the water. */
export function ground(x: number, z: number) {
  let sum = 0;
  for (let i = -2; i <= 2; i++) sum += Math.max(-0.45, height(x, z + i * 0.45));
  return sum / 5;
}

/** Walking by hand: W A S D or the arrows, and the mouse looks around once a click has caught it. Esc lets it go. A finger
 *  drags. R starts the film again. */
export class Hands {
  free = false;
  private readonly held = new Set<string>();
  private turn = 0;
  private tilt = 0;
  private readonly camera: THREE.PerspectiveCamera;

  constructor(camera: THREE.PerspectiveCamera, element: HTMLElement, restart: () => void) {
    this.camera = camera;
    addEventListener("keydown", event => {
      if (event.code === "KeyR") { document.exitPointerLock(); this.free = false; restart(); }
      if (!/^(Key[WASD]|Arrow\w+)$/.test(event.code)) return;
      this.take();
      this.held.add(event.code);
    });
    addEventListener("keyup", event => this.held.delete(event.code));
    addEventListener("blur", () => this.held.clear());
    // A browser refuses for a moment after Esc. The next click asks again.
    element.addEventListener("click", event => { if (event.pointerType !== "touch" && document.pointerLockElement !== element) element.requestPointerLock().catch(() => {}); });
    element.addEventListener("pointermove", event => {
      const finger = event.pointerType === "touch";
      if (finger ? !event.buttons : document.pointerLockElement !== element) return;
      this.take();
      const reach = finger ? 0.0032 : 0.002;
      this.turn -= event.movementX * reach;
      this.tilt = THREE.MathUtils.clamp(this.tilt - event.movementY * reach, -1.2, 1.2);
    });
  }

  private take() {
    if (this.free) return;
    this.free = true;
    const angles = new THREE.Euler().setFromQuaternion(this.camera.quaternion, "YXZ");
    this.turn = angles.y; this.tilt = angles.x;
  }

  update(delta: number) {
    const on = (...codes: string[]) => codes.some(code => this.held.has(code)) ? 1 : 0;
    const ahead = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown"), right = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft"), { position } = this.camera;
    position.x += (right * Math.cos(this.turn) - ahead * Math.sin(this.turn)) * 1.7 * delta;
    position.z -= (right * Math.sin(this.turn) + ahead * Math.cos(this.turn)) * 1.7 * delta;
    position.y += (ground(position.x, position.z) + 1.62 - position.y) * Math.min(1, delta * 6);
    this.camera.rotation.set(this.tilt, this.turn, 0, "YXZ");
  }
}
