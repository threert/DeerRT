// Opens the desktop build. DLSS needs Vulkan.
import { spawn } from "node:child_process";
import { join } from "node:path";

const folder = join(import.meta.dirname, "../dist-desktop");
spawn(join(folder, "threert-hybrid.exe"), ["--window", "--size", "1920x1080", ...process.argv.slice(2)],
  { cwd: folder, detached: true, stdio: "ignore", env: { ...process.env, WGPU_BACKEND: "vulkan", THREERT_HWRT: "1" } }).unref();
