import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const folder = "./assets/";
const textures = new THREE.TextureLoader().setPath(folder + "textures/"), models = new GLTFLoader().setPath(folder + "models/");

/** A picture that repeats over a surface. */
export async function surface(file: string, color = false) {
  const map = await textures.loadAsync(file);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** One part of a model: a mesh that stands on the origin. */
export interface Part { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }

/** The parts of a model, each moved so that it stands on the origin, by name. */
export async function parts(name: string) {
  const { scene } = await models.loadAsync(name + ".glb"), all: Part[] = [];
  scene.updateMatrixWorld(true);
  const middle = new THREE.Vector3();
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const geometry = (object.geometry as THREE.BufferGeometry).clone().applyMatrix4(object.matrixWorld);
    geometry.computeBoundingBox();
    geometry.boundingBox!.getCenter(middle);
    geometry.translate(-middle.x, 0, -middle.z);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    all.push({ geometry, material: object.material as THREE.MeshStandardMaterial });
  });
  return all;
}

/** A model that keeps its bones and the ways it moves. */
export const rigged = (name: string) => models.loadAsync(name + ".glb");

/** The brightness of a picture, from 0 to 1, for shapes that follow it. */
export async function relief(file: string, size = 512) {
  const image = await textures.loadAsync(file), canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image.image as CanvasImageSource, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  image.dispose();
  const at = (x: number, y: number) => data[4 * ((y & (size - 1)) * size + (x & (size - 1)))]! / 255;
  return (u: number, v: number) => {
    const x = u * size, y = (1 - v) * size, i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j;
    return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
  };
}
