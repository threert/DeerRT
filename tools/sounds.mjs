// Fetches the recordings of the scene and cuts out what it needs. ffmpeg has to be on the path.
//   npm run sounds [-- name...]
import { spawn } from "node:child_process";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

const root = join(import.meta.dirname, ".."), cache = join(root, ".cache/sounds"), out = join(root, "public/assets/sounds");
/** The sound library of Yellowstone, in the public domain. */
const park = name => `https://www.nps.gov/nps-audiovideo/legacy/mp3/imr/avElement/yell-${name}.mp3`;
/** Sounds under CC0 from opengameart.org. */
const open = name => `https://opengameart.org/sites/default/files/${name}`;

/** Where a sound comes from, the part of it in seconds, what is below its lowest tone in hertz, how loud it gets, and for
 * sounds without an end how long the end fades over into the beginning. */
const sounds = {
  birds: { from: park("YELLDawnChorus"), part: [0.5, 61.5], above: 1100, loud: -27, loop: 3, stereo: true },
  wind: { from: park("040201LowerGeyserBasinWindInTreesBinaural01011"), part: [100, 158], above: 160, loud: -25, loop: 5, stereo: true },
  stream: { from: park("030401GeyserHillStreamOffBoardwalkBackgroundGeyserRumblesAndWindBinaural0101"), part: [2, 61], above: 280, loud: -24, loop: 3 },
  crickets: { from: open("crickets-oneloop.mp3"), part: [0.5, 22.5], above: 1500, loud: -28, loop: 1, stereo: true },
  robin: { from: park("YELLAMRO20160506SM3"), part: [7.6, 13.9], above: 1500, loud: -24 },
  "robin-2": { from: park("YELLAMRO20160506SM3"), part: [26, 33.2], above: 1500, loud: -24 },
  solitaire: { from: park("YELLTSOL20160506SM3"), part: [1.8, 5.2], above: 1500, loud: -24 },
  squirrel: { from: park("YELLSGYredsquirrel2004320"), part: [2.2, 7.2], above: 700, loud: -24 },
  bugle: { from: park("YELLLakeElkRut20160913T004ms1"), part: [69, 80], above: 350, loud: -24 },
  loon: { from: park("YELLCOLO20160913T18ms"), part: [63.5, 74.5], above: 500, loud: -24 },
};
/** Single steps: they come out of archives, which have to be unpacked into .cache/sounds by hand. */
const steps = {
  "step-leaves-1": "leaves01.ogg", "step-leaves-2": "leaves02.ogg", "step-gravel": "gravel.ogg",
  "step-1": "Fantozzi-SandL1.ogg", "step-2": "Fantozzi-SandR1.ogg", "step-3": "Fantozzi-SandL2.ogg", "step-4": "Fantozzi-SandR2.ogg", "step-5": "Fantozzi-SandL3.ogg", "step-6": "Fantozzi-SandR3.ogg",
};

const run = args => new Promise((done, fail) => {
  const ffmpeg = spawn("ffmpeg", ["-hide_banner", "-y", ...args], { windowsHide: true });
  let log = "";
  ffmpeg.stderr.on("data", data => log += data);
  ffmpeg.on("error", fail);
  ffmpeg.on("exit", code => code ? fail(new Error(log.slice(-600))) : done(log));
});
const level = async (file, filter = "anull") => Number(/mean_volume: (-?[\d.]+)/.exec(await run(["-i", file, "-af", filter + ",volumedetect", "-f", "null", "-"]))[1]);

async function sound(name, { from, part: [start, end], above, loud, loop = 0, stereo = false }) {
  const source = join(cache, basename(from));
  if (!await stat(source).catch(() => undefined)) {
    const answer = await fetch(from, { headers: { "user-agent": "asset-fetch/1.0" } });
    if (!answer.ok) throw new Error(`${answer.status} ${from}`);
    await mkdir(dirname(source), { recursive: true });
    await writeFile(source, Buffer.from(await answer.arrayBuffer()));
  }
  const clean = `highpass=f=${above}:p=2,highpass=f=${above * 0.8}:p=2`, own = `atrim=${start}:${end},asetpts=PTS-STARTPTS,${clean}`, long = end - start;
  const louder = `volume=${(loud - await level(source, own)).toFixed(1)}dB,alimiter=limit=0.8:level=0`;
  // The end goes over into the beginning, which is cut off in front: so the last moment is followed by the first.
  const filter = loop ? `[0:a]${own},asplit[a][b];[a]atrim=${loop}:${long},asetpts=PTS-STARTPTS[rest];[b]atrim=0:${loop},asetpts=PTS-STARTPTS[head];[rest][head]acrossfade=d=${loop - 0.02}:c1=qsin:c2=qsin,${louder}`
    : `[0:a]${own},afade=t=in:d=0.12,afade=t=out:st=${long - 0.5}:d=0.5,${louder}`;
  await run(["-i", source, "-filter_complex", filter, "-ac", stereo ? "2" : "1", "-ar", "48000", "-c:a", "libvorbis", "-q:a", "3", join(out, name + ".ogg")]);
}
async function step(name, file) {
  const source = join(cache, "steps", file);
  if (!await stat(source).catch(() => undefined)) return console.log(name + ": not in .cache/sounds/steps, the one in public/assets stays");
  await run(["-i", source, "-af", `highpass=f=60,volume=${(-26 - await level(source)).toFixed(1)}dB,alimiter=limit=0.7:level=0`, "-ac", "1", "-ar", "48000", "-c:a", "libvorbis", "-q:a", "4", join(out, name + ".ogg")]);
}

await mkdir(out, { recursive: true });
const only = process.argv.slice(2), wanted = ([name]) => !only.length || only.includes(name);
await Promise.all([...Object.entries(sounds).filter(wanted).map(entry => sound(...entry)), ...Object.entries(steps).filter(wanted).map(entry => step(...entry))].map(work => work.catch(error => { console.error(String(error)); process.exitCode = 1; })));
