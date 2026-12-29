# DeerRT

![The wood, the stream, the meadow and an elk beside a cabin, all at dusk](docs/dusk.webp)

A walk through a backlit wood, over a stream and out to a meadow by a lake, where an elk grazes beside a cabin, by day, at dusk and at night. Plain [three.js](https://threejs.org) with TSL and Vite. It runs in a browser, and [ThreeRT](https://github.com/meshy-dev/ThreeRT) compiles the same code to a desktop app with ray traced light.

![The same four places by day](docs/day.webp)

![The same four places at night, with the moon, fireflies and lamps](docs/night.webp)

The stream without and with ray tracing:

| Rasterization | Hybrid ray tracing |
| --- | --- |
| ![The stream without ray tracing](docs/stream-raster.webp) | ![The same place with ray traced shadows, reflections and indirect light](docs/stream-traced.webp) |

The camera walks the way by itself for 30 seconds.

| Input | |
| --- | --- |
| W A S D or the arrows | Walk by hand |
| Click, then move the mouse | Look around. Esc lets the mouse go |
| Drag a finger | Look around on a touch screen |
| R | Start the walk again |
| T | Go on from day to dusk, to night and back to day |

## Run it

In a browser with WebGPU, without ray tracing:

```sh
npm install
npm run dev
```

As a desktop app with ray tracing, with the [`threert` command](https://github.com/meshy-dev/ThreeRT/blob/main/cli/README.md) of a ThreeRT checkout. The graphics card has to support hardware ray tracing:

```sh
threert build desktop --renderer hybrid --with-dlss --out dist-desktop
npm start
```

`npm start` is for Windows. `--with-dlss` needs the DLSS SDK. Leave it out to use ThreeRT's own upscaler. Flags after `npm start --` go to the app, for example `npm start -- --quality low --shortcuts`. The settings of the renderer are in [threert.json](threert.json).

## Tests

`?t=12` shows one moment of the walk, `?hour=1` begins at dusk and `?hour=2` at night, and `?hide=ferns,meadow` leaves objects out. `npm run typecheck` checks the types.

## Licence

The code is under the [MIT License](LICENSE). The assets are the work of others and keep the licences below. The cabin, the firs, the grass and the squirrel are made by the code.

## Assets

They are in `public/assets`, ready to use. `npm run assets` fetches the originals again and thins them out. `npm run sounds` does the same for the sounds and needs ffmpeg.

- Models and textures from [Poly Haven](https://polyhaven.com), [CC0](https://polyhaven.com/license).
- "[Realistic Animated Elk 3D Model](https://sketchfab.com/3d-models/realistic-animated-elk-3d-model-787834f9caa2474d9f1814b807c072d7)" by [WildMesh 3D](https://sketchfab.com/WildMesh_3D), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: only two of its animations are left, and its materials are simpler. Sketchfab asks for an account: to fetch it again, download the glTF and unpack it into `.cache/elk`.
- Aspen twigs and birch bark from [ez-tree](https://github.com/dgreenheck/ez-tree), MIT, see [the license](public/assets/EZ-TREE-LICENSE.txt). It also grows the crowns of the trees.
- Birds, wind, the stream, the squirrel, the elk and the loon from the [Yellowstone sound library](https://www.nps.gov/yell/learn/photosmultimedia/soundlibrary.htm), National Park Service, public domain.
- Crickets from "[Crickets Ambient Noise](https://opengameart.org/content/crickets-ambient-noise-loopable)" by Wolfgang_ and Ted Kerr, and steps from TinyWorlds and Fantozzi, all on [OpenGameArt](https://opengameart.org), [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
