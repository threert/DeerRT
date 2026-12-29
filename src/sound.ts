// What there is to hear: the wind, birds or crickets, the stream, the walker's steps, and now and then an animal far away.
import * as THREE from "three/webgpu";
import { now } from "./hours.ts";
import { fromStream, height, onMeadow, onPath, streamZ, waterLevel } from "./land.ts";
import { stepsAt } from "./walk.ts";
import { gust } from "./wind.ts";

const names = ["birds", "wind", "stream", "crickets", "robin", "robin-2", "solitaire", "squirrel", "bugle", "loon", "step-leaves-1", "step-leaves-2", "step-gravel", "step-1", "step-2", "step-3", "step-4", "step-5", "step-6"] as const;
type Name = typeof names[number];
/** What happens at a moment of the film: a stag calls far away before the elk looks up, and the squirrel scolds from its tree. */
const events: { at: number; name: Name; place: [number, number, number]; near: number; loud: number }[] = [
  { at: 12.7, name: "squirrel", place: [-3.04, 4.5, -14.2], near: 3, loud: 0.8 },
  { at: 19.2, name: "bugle", place: [-60, 0, -150], near: 60, loud: 1 },
];

export async function createSounds(camera: THREE.Camera, scene: THREE.Scene) {
  if (typeof AudioContext === "undefined") return;
  const listener = new THREE.AudioListener(), loader = new THREE.AudioLoader().setPath("./assets/sounds/"), { context } = listener;
  // Everything starts out silent and comes up in the first seconds.
  listener.gain.gain.value = 0;
  let begun = false;
  camera.add(listener);
  scene.add(camera);
  const buffers = Object.fromEntries(await Promise.all(names.map(async name => [name, await loader.loadAsync(name + ".ogg")] as const))) as Record<Name, AudioBuffer>;
  // A browser waits for the first key or click.
  for (const event of ["keydown", "pointerdown"]) addEventListener(event, () => { if (context.state === "suspended") void context.resume(); });

  /** A sound without an end, everywhere around the walker. */
  const around = (name: Name) => {
    const sound = new THREE.Audio(listener);
    sound.setBuffer(buffers[name]);
    sound.setLoop(true);
    sound.setVolume(0);
    sound.play();
    return sound;
  };
  /** A sound that comes from somewhere. */
  const from = (name: Name, near: number) => {
    const sound = new THREE.PositionalAudio(listener);
    sound.setBuffer(buffers[name]);
    sound.setRefDistance(near);
    sound.setRolloffFactor(1.15);
    scene.add(sound);
    return sound;
  };
  const birds = around("birds"), wind = around("wind"), crickets = around("crickets");
  // The stream is long: its sound comes from two places that go along with the walker.
  const streams = [-1, 1].map(side => {
    const sound = from("stream", 2.4);
    sound.setLoop(true);
    sound.setVolume(0.75);
    sound.offset = side > 0 ? 23 : 0;
    sound.play();
    return { side, sound };
  });
  const once = (name: Name, place: [number, number, number], near: number, loud: number, rate = 1) => {
    const sound = from(name, near), ended = sound.onEnded;
    sound.setVolume(loud);
    sound.position.set(...place);
    sound.setPlaybackRate(rate);
    sound.onEnded = () => { ended.call(sound); sound.disconnect(); scene.remove(sound); };
    sound.play();
    sound.updateMatrixWorld();
  };

  const eye = new THREE.Vector3(), last = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), any = <T>(all: readonly T[]) => all[Math.floor(Math.random() * all.length)]!;
  let before = Infinity, steps = 0, walked = 0, nextBird = 2, nextCall = 14;
  const foot = (loud: number) => {
    const x = eye.x, z = eye.z + 0.15, rate = 0.9 + 0.2 * Math.random(), place: [number, number, number] = [x + (steps++ % 2 ? 0.14 : -0.14), height(x, z), z];
    if (Math.abs(fromStream(x, z)) < 2.4) return once("step-gravel", place, 1.6, 0.4 * loud, rate);
    const meadow = onMeadow(x, z);
    once(any(["step-1", "step-2", "step-3", "step-4", "step-5", "step-6"]), place, 1.6, (0.3 - 0.12 * meadow) * loud, rate * 0.92);
    // Leaves beside the path, and grass that brushes the legs on the meadow.
    const dry = Math.max(meadow * 0.8, 1 - onPath(x, z), 0.35);
    once(any(["step-leaves-1", "step-leaves-2"]), place, 1.6, 0.24 * dry * loud, rate * (1 + 0.25 * meadow));
  };
  return {
    /** `film` is the time of the film, or undefined when somebody walks by hand. */
    update(time: number, delta: number, film?: number) {
      if (!begun) { begun = true; listener.gain.gain.setTargetAtTime(1.9, context.currentTime + 0.3, 0.9); }
      eye.setFromMatrixPosition(camera.matrixWorld);
      const open = onMeadow(eye.x, eye.z), blow = gust(eye.x, eye.z, time), soft = (sound: THREE.Audio, loud: number) => sound.gain.gain.setTargetAtTime(loud, context.currentTime, 0.25);
      soft(birds, 0.34 * now.birds * (1 - 0.45 * open));
      soft(crickets, 0.3 * now.crickets * (0.55 + 0.45 * open));
      soft(wind, (0.1 + 0.2 * blow) * (0.75 + 0.45 * open));
      for (const { side, sound } of streams) {
        const x = eye.x + side * 3.2;
        sound.position.set(x, waterLevel, streamZ(x));
      }

      // Steps: on the beat of the film, or every three quarters of a metre.
      if (film !== undefined) {
        const [beat, pace] = stepsAt(film), old = stepsAt(film - delta)[0];
        if (beat > old && pace > 0.15) foot(pace);
      } else {
        walked += Math.min(0.5, Math.hypot(eye.x - last.x, eye.z - last.z));
        if (walked > 0.75) { walked = 0; foot(1); }
      }
      last.copy(eye);

      if (film !== undefined) {
        for (const { at, name, place, near, loud } of events) if (before < at && film >= at) once(name, place, near, loud);
        before = film;
      }
      // A single bird in a tree close by.
      if ((nextBird -= delta) < 0) {
        nextBird = 5 + 8 * Math.random();
        const a = Math.random() * 6.28, r = 9 + 12 * Math.random();
        if (Math.random() < now.birds) once(any(["robin", "robin-2", "solitaire"]), [eye.x + Math.cos(a) * r, eye.y + 6, eye.z + Math.sin(a) * r], 5, 0.35, 0.94 + 0.12 * Math.random());
      }
      // In the evening a loon calls on the lake.
      if ((nextCall -= delta) < 0) {
        nextCall = 26 + 24 * Math.random();
        if (Math.random() < now.crickets) once("loon", [-90 + 60 * Math.random(), -15, -220], 70, 0.5);
      }
    },
  };
}
