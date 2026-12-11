"""Local-file boundaries shared by the media command-line tools."""
import os
from pathlib import Path
import argparse
import subprocess


# Only self-contained MOV/MP4-family containers; never playlists or external tracks.
MEDIA_INPUT = ['-protocol_whitelist', 'file', '-format_whitelist', 'mov',
               '-enable_drefs', '0', '-use_absolute_path', '0']
PCM_INPUT = ['-protocol_whitelist', 'file', '-format_whitelist', 'f32le']


def add_scope_arguments(parser):
    parser.add_argument('--work-dir', required=True, type=Path,
                        help='Existing authorized task directory for JSON, intermediates and new outputs.')
    parser.add_argument('--media-root', action='append', default=[], type=Path,
                        help='Authorized source-media directory; repeat for additional directories.')


class FileScope:
    def __init__(self, work_dir, media_roots=()):
        self.work = self.directory(work_dir)
        self.media = [self.work] + [self.directory(p) for p in media_roots]

    @staticmethod
    def directory(path):
        path = Path(path)
        if not path.is_absolute():
            raise ValueError(f'Use an absolute local directory: {path}')
        path = path.resolve(strict=True)
        if not path.is_dir():
            raise ValueError(f'Not a directory: {path}')
        return path
    def input(self, path, media=False):
        path = Path(path)
        if not path.is_absolute():
            raise ValueError(f'Use an absolute local file path, not a URL: {path}')
        resolved = path.resolve(strict=True)
        roots = self.media if media else [self.work]
        if not any(resolved.is_relative_to(root) for root in roots) or not resolved.is_file():
            raise ValueError(f'Input is not a regular file inside the authorized directories: {path}')
        return resolved

    def output(self, path):
        path = Path(path)
        if not path.is_absolute():
            raise ValueError(f'Use an absolute output path: {path}')
        parent = path.parent.resolve(strict=True)
        if not parent.is_dir() or not parent.is_relative_to(self.work):
            raise ValueError(f'Output must be inside the authorized work directory: {path}')
        path = parent / path.name
        if os.path.lexists(path):
            raise ValueError(f'Output exists (including symlinks); use a new path: {path}')
        return path


def main():
    parser = argparse.ArgumentParser(description='Inspect an authorized self-contained local video.')
    parser.add_argument('source', type=Path)
    add_scope_arguments(parser)
    args = parser.parse_args()
    source = FileScope(args.work_dir, args.media_root).input(args.source, media=True)
    subprocess.run(['ffprobe', '-v', 'error', *MEDIA_INPUT, '-show_format', '-show_streams',
                    '-of', 'json', str(source)], check=True)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        raise SystemExit(f'Error: {error}')
