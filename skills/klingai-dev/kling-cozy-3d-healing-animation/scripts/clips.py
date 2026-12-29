"""Local MP4/MOV inspection, boundary frames and two-clip joins. No account needed."""
import argparse
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
from auth import Stop, require
from safety import OUTPUT, output_name, project_input, stage_output


def file_path(name):
    return project_input(name, (".mp4", ".mov"), 4 * 1024**3).resolve(strict=True)


def child_env():
    # Never inherit a parent process's secrets, proxy settings or library search paths.
    env = {"LC_ALL": "C"}
    if os.name == "nt":
        import ctypes
        path = ctypes.create_unicode_buffer(32768)
        n = ctypes.windll.kernel32.GetWindowsDirectoryW(path, len(path))
        require(0 < n < len(path), "Cannot determine the Windows system directory.")
        env["SystemRoot"] = path.value
    return env


def trusted_binary():
    message = "Use a trusted FFmpeg installation outside the project, or skip local editing."
    override = os.getenv("FFMPEG_BIN")
    # Never search the current folder or an arbitrary PATH. The override is host-only.
    defaults = ([r"C:\Program Files\ffmpeg\bin\ffmpeg.exe", r"C:\ffmpeg\bin\ffmpeg.exe"]
                if os.name == "nt" else ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"])
    candidate = Path(override) if override else next((Path(x) for x in defaults if Path(x).is_file()), None)
    require(candidate and candidate.is_absolute() and (os.name != "nt" or
            (len(candidate.drive) == 2 and candidate.drive.endswith(":"))) and candidate.is_file(), message)
    binary = candidate.resolve(strict=True)
    project = Path.cwd().resolve()
    require(not candidate.is_relative_to(project) and not binary.is_relative_to(project)
            and os.access(binary, os.X_OK), message)
    if os.name == "nt":
        require(binary.name.lower() == "ffmpeg.exe" and not str(binary).startswith("\\\\"), message)
    else:
        require(re.fullmatch(r"ffmpeg(?:-[A-Za-z0-9._-]+)?", binary.name), message)
        for item in [binary, *binary.parents]:
            st = item.stat()
            require(st.st_uid in (0,os.getuid()) and not st.st_mode & 0o002, message)
        require(not binary.stat().st_mode & 0o6022 and not binary.parent.stat().st_mode & 0o022, message)
    return str(binary)


def run(binary, paths, options):
    cmd = [binary, "-hide_banner", "-nostdin", "-nostats", "-y"]
    for p in paths:
        cmd += ["-protocol_whitelist", "file", "-f", "mov", "-enable_drefs", "0", "-i", str(p)]
    res = subprocess.run(cmd + options, shell=False, env=child_env(), stdin=subprocess.DEVNULL,
                         capture_output=True, timeout=600, close_fds=True)
    require(res.returncode == 0, "FFmpeg could not process this clip. Check input and codec support.")
    return res


def inspect(binary, path):
    res = run(binary, [path], ["-map", "0:V:0", "-frames:v", "1", "-an", "-c:v", "png",
                               "-f", "image2pipe", "pipe:1"])
    logs = res.stderr.decode("utf8", "replace")
    timing = re.search(r"(?m)^\s*Duration: (\d+):(\d+):(\d+\.\d+)", logs)
    require(timing and res.stdout.startswith(b"\x89PNG\r\n\x1a\n"), "Cannot read clip timing or picture.")
    width, height = struct.unpack(">II", res.stdout[16:24])
    h, m, s = map(float, timing.groups())
    duration = round(h*3600 + m*60 + s, 3)
    require(0 < duration <= 3600 and width*height <= 16777216, "Use a shorter or smaller clip.")
    return dict(width=width, height=height, seconds=duration,
                audio=bool(re.search(r"(?m)^\s*Stream #0:\d+.*?: Audio:", logs)))


def join(binary, paths, source, direction, dest):
    info = [source, inspect(binary, paths[1])]
    w, h = [v + v % 2 for v in (source["width"], source["height"])]
    audio = any(i["audio"] for i in info)
    chain, inputs = [], []
    for i in ([0,1] if direction == "after" else [1,0]):
        chain.append(f"[{i}:V:0]setpts=PTS-STARTPTS,scale={w}:{h}:force_original_aspect_ratio=decrease,"
                     f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,tpad=stop_mode=clone:stop=3,"
                     f"trim=end_frame={max(1,round(info[i]['seconds']*30))},format=yuv420p[v{i}]")
        inputs.append(f"[v{i}]")
        if audio:
            sound = (f"[{i}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad"
                     if info[i]["audio"] else "anullsrc=r=48000:cl=stereo")
            chain.append(f"{sound},atrim=duration={info[i]['seconds']},asetpts=PTS-STARTPTS[a{i}]")
            inputs.append(f"[a{i}]")
    chain.append("".join(inputs) + f"concat=n=2:v=1:a={int(audio)}[v]" + ("[a]" if audio else ""))
    opts = ["-filter_complex", ";".join(chain), "-map", "[v]", "-c:v", "libx264", "-crf", "18"]
    if audio:
        opts += ["-map", "[a]", "-c:a", "aac", "-b:a", "192k"]
    run(binary, paths, opts + ["-map_metadata", "-1", "-map_chapters", "-1", "-movflags", "+faststart", str(dest)])
    final = inspect(binary, dest)
    require(final["audio"] == audio and abs(final["seconds"] - sum(i["seconds"] for i in info)) <= .1,
            "Unexpected output timing or audio. Check the two clips.")
    return final


class Parser(argparse.ArgumentParser):
    def error(self, message):
        self.exit(2, "Invalid arguments. Use --help.\n")


def main():
    parser = Parser(description=__doc__, allow_abbrev=False)
    sub = parser.add_subparsers(dest="action", required=True)
    for name in ("inspect", "edge", "join"):
        op = sub.add_parser(name, allow_abbrev=False)
        op.add_argument("--source", required=True)
        if name != "inspect":
            op.add_argument("--direction", choices=("before", "after"), required=True)
            op.add_argument("--out", required=True)
        if name == "join":
            op.add_argument("--segment", required=True)
    args = parser.parse_args()
    binary = trusted_binary()
    source = file_path(args.source)
    data = inspect(binary, source)
    if args.action == "inspect":
        return data
    ext = ".png" if args.action == "edge" else ".mp4"
    target = output_name(args.out, ext)
    with stage_output(target, ext) as (stage, _):
        if args.action == "edge":
            limit = ["-frames:v","1"] if args.direction == "before" else ["-fps_mode","passthrough"]
            run(binary, [source], ["-map","0:V:0","-an","-map_metadata","-1"] + limit +
                ["-c:v","png","-f","image2","-update","1",str(stage)])
            data = dict(frame="first" if args.direction == "before" else "last")
        else:
            data = join(binary, [source,file_path(args.segment)], data, args.direction, stage)
        require(stage.is_file() and stage.stat().st_size, "Empty output.")
    return dict(data, file=OUTPUT + "/" + target, generation_tasks=0)


if __name__ == "__main__":
    try:
        print(json.dumps(main()))
    except Stop as exc:
        sys.exit(str(exc))
    except Exception:
        sys.exit("Local edit incomplete. Check the installed FFmpeg, selected files and output folder.")
