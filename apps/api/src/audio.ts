import { execFile } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// Remotion ships ffprobe inside its platform compositor package
// (@remotion/compositor-<platform>-<arch>[-<libc>]). Fall back to PATH.
function findFfprobe(): { bin: string; dir?: string } {
  try {
    const require = createRequire(import.meta.url);
    const remotionDir = resolve(dirname(require.resolve("@remotion/renderer/package.json")), "..");
    const exe = process.platform === "win32" ? "ffprobe.exe" : "ffprobe";
    for (const name of readdirSync(remotionDir)) {
      if (!name.startsWith("compositor-")) continue;
      const dir = resolve(remotionDir, name);
      if (existsSync(resolve(dir, exe))) return { bin: resolve(dir, exe), dir };
    }
  } catch {
    // fall through
  }
  return { bin: "ffprobe" };
}

const ffprobe = findFfprobe();

// Duration of an audio/video file in seconds, or undefined if it can't be read.
export async function mediaDurationSec(path: string): Promise<number | undefined> {
  try {
    const { stdout } = await run(
      ffprobe.bin,
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
      {
        timeout: 15_000,
        // Linux/macOS builds load their shared libs from the package folder.
        env: ffprobe.dir ? { ...process.env, LD_LIBRARY_PATH: ffprobe.dir, DYLD_LIBRARY_PATH: ffprobe.dir } : process.env,
      },
    );
    const sec = Number.parseFloat(stdout.trim());
    return Number.isFinite(sec) && sec > 0 ? sec : undefined;
  } catch {
    return undefined;
  }
}
