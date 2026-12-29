import * as THREE from "three/webgpu";
import { float, texture, uniform } from "three/tsl";

/** Where copies stand. */
export class Places {
  private readonly matrices: THREE.Matrix4[] = [];
  private readonly colors: THREE.Color[] = [];
  private static readonly up = new THREE.Vector3(0, 1, 0);

  /** `lean` turns the copy away from upright, `scale` is one number or one for each axis. */
  add(x: number, y: number, z: number, turn: number, scale: number | [number, number, number], lean = 0, color?: THREE.Color) {
    const rotation = new THREE.Quaternion().setFromAxisAngle(Places.up, turn);
    if (lean) rotation.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(turn * 7), 0, Math.sin(turn * 7)), lean));
    const size = typeof scale === "number" ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
    this.matrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), rotation, size));
    if (color) this.colors.push(color);
    return this;
  }
  /** Puts a copy onto a surface: `up` leads away from it. */
  on(at: THREE.Vector3, up: THREE.Vector3, turn: number, scale: THREE.Vector3) {
    const rotation = new THREE.Quaternion().setFromUnitVectors(Places.up, up).multiply(new THREE.Quaternion().setFromAxisAngle(Places.up, turn));
    this.matrices.push(new THREE.Matrix4().compose(at, rotation, scale));
    return this;
  }
  get all(): readonly THREE.Matrix4[] { return this.matrices; }
  get count() { return this.matrices.length; }

  mesh(name: string, geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, this.count));
    mesh.name = name;
    this.matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    this.colors.forEach((color, i) => mesh.setColorAt(i, color));
    mesh.count = this.count;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }
}

/** A material for leaves and grass. What the sun lights from behind glows in `glow`. */
export function leaf(color: THREE.ColorRepresentation, glow: THREE.ColorRepresentation, { map = null, normalMap = null, roughness = 0.62 }: { map?: THREE.Texture | null; normalMap?: THREE.Texture | null; roughness?: number } = {}) {
  const material = new THREE.MeshSSSNodeMaterial({ color, map, normalMap, roughness, side: THREE.DoubleSide, alphaTest: map ? 0.45 : 0 });
  // The light that comes through takes the color of the leaf once more.
  const through = uniform(new THREE.Color(glow));
  material.thicknessColorNode = map ? texture(map).rgb.sqrt().mul(through) : through;
  material.thicknessDistortionNode = float(0.25);
  material.thicknessAmbientNode = float(0.12);
  material.thicknessAttenuationNode = float(1);
  material.thicknessPowerNode = float(3);
  material.thicknessScaleNode = float(1.1);
  return material;
}
