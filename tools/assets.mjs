// Fetches the CC0 models and textures of the scene from polyhaven.com and makes them light enough to draw live.
//   npm run assets [-- name...]
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, metalRough, prune, resample, simplify, weld } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const root = join(import.meta.dirname, ".."), cache = join(root, ".cache"), out = join(root, "public/assets");

/** What share of the triangles stays, and how far the shape may move, as a share of its size. */
const models = {
  fern_02: [1, 0], shrub_sorrel_01: [1, 0], weed_plant_02: [0.35, 0.02], nettle_plant: [0.18, 0.03],
  dandelion_01: [0.15, 0.03], celandine_01: [0.5, 0.02], dry_branches_medium_01: [0.25, 0.01], bark_debris_01: [0.015, 0.05],
  dead_tree_trunk: [0.25, 0.01], namaqualand_boulder_03: [0.12, 0.01], boulder_01: [0.1, 0.05], stone_01: [0.15, 0.01],
  Lantern_01: [0.3, 0.004], wooden_bucket_01: [0.5, 0.01], hatchet: [0.4, 0.01],
  rock_moss_set_02: [0.35, 0.01], pine_roots: [0.1, 0.02], tree_stump_01: [0.25, 0.01],
};
/** Tiling surfaces: which maps, and how large. */
const textures = {
  pine_bark: ["2k", "Diffuse", "nor_gl", "Displacement"],
  forest_ground_06: ["2k", "Diffuse", "nor_gl"], forest_leaves_02: ["2k", "Diffuse", "nor_gl"], moss_wood: ["1k", "Diffuse"], leafy_grass: ["1k", "Diffuse"],
  ganges_river_pebbles: ["2k", "Diffuse", "nor_gl"],
  wood_trunk_wall: ["1k", "Diffuse", "nor_gl"], weathered_planks: ["1k", "Diffuse", "nor_gl"], old_planks_02: ["1k", "Diffuse"], mossy_stone_wall: ["1k", "Diffuse", "nor_gl"],
};

async function fetchFile(url, file) {
  if (await stat(file).catch(() => undefined)) return;
  const answer = await fetch(url, { headers: { "user-agent": "asset-fetch/1.0" } });
  if (!answer.ok) throw new Error(`${answer.status} ${url}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await answer.arrayBuffer()));
}
async function files(name) {
  const file = join(cache, name + ".json");
  await fetchFile("https://api.polyhaven.com/files/" + name, file);
  return JSON.parse(await readFile(file, "utf8"));
}

const only = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
/** Small plants that a model keeps as cutouts in one picture. Each is a box in it, from 0 to 1: the middle of the stem, how far
 * the leaves reach to its sides, the tips and the foot. They go side by side into a picture of their own. */
const sprigs = {
  fir_twigs: { from: "fir_tree_01", color: "twig_diff", alpha: "twig_alpha", size: 512, boxes: [[0.483, 0.168, 0.402, 0.775], [0.79, 0.169, 0.455, 0.83], [0.81, 0.157, 0.04, 0.37], [0.305, 0.128, 0.045, 0.312]] },
  moss_sprigs: { from: "moss_01", color: "Diffuse", alpha: "Alpha", size: 256, boxes: [[0.126, 0.075, 0.635, 0.835], [0.34, 0.09, 0.64, 0.89], [0.55, 0.075, 0.62, 0.89], [0.78, 0.09, 0.64, 0.89]] },
};
async function sprig(name, { from, color, alpha, size, boxes }) {
  const all = await files(from), read = async (map, type) => {
    const { url } = all[map]["2k"][type], file = join(cache, from, map + "_2k." + type);
    await fetchFile(url, file);
    return file;
  };
  const [colors, mask] = await Promise.all([read(color, "jpg"), read(alpha, "png")]), { width, height } = await sharp(colors).metadata();
  // Written pixel by pixel: the colors go on beyond the cutout, so that nothing dark bleeds in when the picture gets small.
  const pixels = Buffer.alloc(4 * size * size * 4), wide = 2 * size;
  await Promise.all(boxes.map(async ([middle, half, top, foot], n) => {
    const box = { left: Math.round((middle - half) * width), top: Math.round(top * height), width: Math.round(2 * half * width), height: Math.round((foot - top) * height) };
    const cut = (file, channels) => channels(sharp(file).extract(box).resize(size, size, { fit: "fill" })).raw().toBuffer();
    const [rgb, a] = await Promise.all([cut(colors, picture => picture.removeAlpha()), cut(mask, picture => picture.toColourspace("b-w").extractChannel(0))]);
    // Only what hangs together with the stem belongs to it: a box also cuts into its neighbors.
    const own = new Uint8Array(size * size), open = [];
    for (let i = 0; i < own.length; i++) if (a[i] > 60 && Math.abs(i % size - size / 2) < size * 0.12 && i > own.length * 0.4) { own[i] = 1; open.push(i); }
    while (open.length) {
      const i = open.pop();
      for (const next of [i % size ? i - 1 : i, i % size < size - 1 ? i + 1 : i, i - size, i + size]) if (a[next] > 60 && !own[next]) { own[next] = 1; open.push(next); }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, o = (((n >> 1) * size + y) * wide + (n % 2) * size + x) * 4;
      rgb.copy(pixels, o, i * 3, i * 3 + 3);
      pixels[o + 3] = own[i] || own[i - 1] || own[i + 1] || own[i - size] || own[i + size] ? a[i] : 0;
    }
  }));
  await mkdir(join(out, "textures"), { recursive: true });
  await sharp(pixels, { raw: { width: wide, height: wide, channels: 4 } }).png().toFile(join(out, "textures", name + ".png"));
}
async function model(name, [ratio, error]) {
  const { gltf } = (await files(name)).gltf["1k"], folder = join(cache, name), source = join(folder, name + ".gltf");
  await Promise.all([fetchFile(gltf.url, source), ...Object.entries(gltf.include).map(([path, { url }]) => fetchFile(url, join(folder, path)))]);
  const document = await io.read(source), count = () => document.getRoot().listMeshes().flatMap(mesh => mesh.listPrimitives())
    .reduce((sum, primitive) => sum + (primitive.getIndices() ?? primitive.getAttribute("POSITION")).getCount() / 3, 0);
  const before = count();
  // The leaves are cut out by a map of its own, which glTF wants in the alpha of the color.
  const alpha = (await files(name)).Alpha?.["1k"];
  if (alpha) {
    const { url } = alpha.png ?? alpha.jpg, file = join(folder, "alpha" + url.slice(url.lastIndexOf(".")));
    await fetchFile(url, file);
    for (const material of document.getRoot().listMaterials()) {
      const map = material.getBaseColorTexture();
      const { width, height } = await sharp(map.getImage()).metadata();
      const mask = await sharp(file).resize(width, height).toColourspace("b-w").extractChannel(0).raw().toBuffer();
      const opaque = await sharp(map.getImage()).removeAlpha().raw().toBuffer();
      const color = await sharp(opaque, { raw: { width, height, channels: 3 } }).joinChannel(mask, { raw: { width, height, channels: 1 } }).png().toBuffer();
      map.setImage(color).setMimeType("image/png").setURI(name + "_color.png");
      material.setAlphaMode("MASK").setAlphaCutoff(0.5);
    }
  }
  await document.transform(dedup(), weld(), ...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error })] : []), prune());
  await io.write(join(out, "models", name + ".glb"), document);
  const parts = document.getRoot().listNodes().filter(node => node.getMesh()).map(node => node.getName());
  console.log(`${name}: ${Math.round(before)} -> ${Math.round(count())} triangles, ${parts.length} parts: ${parts.join(" ").slice(0, 160)}`);
}
async function texture(name, [size, ...maps]) {
  const all = await files(name);
  await Promise.all(maps.map(async map => {
    const { url } = all[map][size].jpg, raw = join(cache, name, `${map}_${size}.jpg`);
    await fetchFile(url, raw);
    await mkdir(join(out, "textures"), { recursive: true });
    await sharp(raw).jpeg({ quality: 88 }).toFile(join(out, "textures", `${name}_${map.toLowerCase()}.jpg`));
  }));
}

/** The elk. Sketchfab asks for an account: download its glTF from the address in the README and unpack it into .cache/elk. */
async function elk() {
  const source = join(cache, "elk/scene.gltf"), clips = ["Stand_Eating_01", "Stand_Breathing_01"];
  if (!await stat(source).catch(() => undefined)) return console.log("elk: not in .cache/elk, the one in public/assets stays");
  const document = await io.read(source), here = document.getRoot();
  for (const animation of here.listAnimations()) if (!clips.includes(animation.getName())) animation.dispose();
  await document.transform(metalRough());
  for (const material of here.listMaterials()) material.setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(material.getName() === "material" ? 0.1 : 0.85).setDoubleSided(false);
  for (const mesh of here.listMeshes()) for (const primitive of mesh.listPrimitives()) for (const name of primitive.listSemantics()) if (/^TANGENT|^TEXCOORD_[12]/.test(name)) primitive.setAttribute(name, null);
  await document.transform(resample(), dedup(), prune());
  await io.write(join(out, "models/elk.glb"), document);
  console.log(`elk: ${here.listAnimations().map(animation => animation.getName()).join(" ")}`);
}

await MeshoptSimplifier.ready;
await mkdir(join(out, "models"), { recursive: true });
const wanted = ([name]) => !only.length || only.includes(name);
const work = [...Object.entries(models).filter(wanted).map(entry => () => model(...entry)), ...Object.entries(textures).filter(wanted).map(entry => () => texture(...entry)), ...Object.entries(sprigs).filter(wanted).map(entry => () => sprig(...entry)), ...(wanted(["elk"]) ? [elk] : [])];
// The twigs of ez-tree (MIT). Its package keeps them inside its script, with materials for WebGL only.
const twigs = join(root, "node_modules/@dgreenheck/ez-tree/src/lib/assets");
await mkdir(join(out, "textures"), { recursive: true });
for (const [from, to] of [["leaves/aspen_color.png", "aspen_twig.png"], ["bark/birch_color_1k.jpg", "birch_bark.jpg"]])
  await copyFile(join(twigs, from), join(out, "textures", to));
await Promise.all(work.map(run => run().catch(error => { console.error(String(error)); process.exitCode = 1; })));
