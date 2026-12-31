// Put the song under the picture. The mix stays as it is; only its level changes.
import { loudness } from "./audio.mjs";
import { run } from "./project.mjs";

const PEAK = -1.5; // dBTP; the platforms play at -14 LUFS
/** A loud master is only turned down; a quiet one is turned up, with a limiter on its peaks. Returns { lufs, peak }. */
export const joinSound = (picture, song, out, target = -14) => {
  let [gain, ceiling, level] = [target - loudness(song).lufs, -2.2, null];
  for (let tries = 0; tries < 5; tries += 1) {
    run("ffmpeg", ["-v", "error", "-y", "-i", picture, "-i", song, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-af", `volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=${(10 ** (ceiling / 20)).toFixed(4)}:attack=5:release=100:level=false:latency=true,aresample=48000`, "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", out]);
    level = loudness(out);
    if (level.peak <= PEAK && Math.abs(level.lufs - target) < 0.3) break;
    if (level.peak > PEAK) ceiling -= level.peak - PEAK + 0.15;
    gain += target - level.lufs;
  }
  return level;
};
