// Kokoro (the local voice that `hyperframes tts` runs) needs two Python packages. They go into a
// private virtual environment in the user's cache folder; the system Python is never touched.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const VENV = join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "video-sound-kit", "kokoro-venv");
const PACKAGES = ["kokoro-onnx", "soundfile"];
const CANDIDATES = ["python3.12", "python3.11", "python3.13", "python3.10", "python3"];

const bin = (venv) => join(venv, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const works = (python) => spawnSync(python, ["-c", "import kokoro_onnx, soundfile"], { stdio: "ignore" }).status === 0;
const exists = (cmd) => spawnSync(cmd, ["--version"], { stdio: "ignore" }).status === 0;

export const INSTALL_NOTE = `The local voice (Kokoro, run by \`hyperframes tts\`) needs the Python packages ${PACKAGES.join(" and ")}.
With --install, sound.mjs makes a private virtual environment in
  ${VENV}
and installs them there (about 170 MB, mostly onnxruntime and numpy). On the first line it speaks,
hyperframes also downloads the Kokoro model and voices once (about 340 MB, into its own cache).
Nothing is installed into the system Python. Ask the user, then run the same command with --install.
No Python? Record the lines yourself and give each one a "file" in sound.json instead.`;

/** The Python that can run Kokoro; installs it only when `install` is true. */
export const kokoroPython = ({ install = false, log = console.log } = {}) => {
  if (process.env.HYPERFRAMES_PYTHON && works(process.env.HYPERFRAMES_PYTHON)) return process.env.HYPERFRAMES_PYTHON;
  if (existsSync(bin(VENV)) && works(bin(VENV))) return bin(VENV);
  if (!install) {
    const error = new Error(INSTALL_NOTE);
    error.code = "NEEDS_INSTALL";
    throw error;
  }
  const base = CANDIDATES.find(exists);
  if (!base) throw new Error("No python3 found. Install Python 3.10 to 3.13, or give each voice line a recorded \"file\".");
  log(`Making ${VENV} with ${base} and installing ${PACKAGES.join(", ")} …`);
  const steps = [
    [base, ["-m", "venv", VENV]],
    [bin(VENV), ["-m", "pip", "install", "--quiet", "--disable-pip-version-check", ...PACKAGES]],
  ];
  for (const [cmd, args] of steps) {
    const result = spawnSync(cmd, args, { stdio: "inherit" });
    if (result.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed; Kokoro supports Python 3.10 to 3.13.`);
  }
  if (!works(bin(VENV))) throw new Error(`Installed, but ${bin(VENV)} still cannot import kokoro_onnx.`);
  return bin(VENV);
};
