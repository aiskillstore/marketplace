"""Render game events into local WAV files with only Python's standard library."""
import argparse
import csv
import hashlib
import math
from pathlib import Path
import random
import re
import sys
import wave
from array import array

RATE = 48000
# Per voice: delay and length in milliseconds, start and end Hz, gain, noise blend.
VOICES = {
    'coin': [(0, 80, 988, 988, .46, 0), (53, 154, 1318.5, 1318.5, .57, 0)],
    'hop': [(0, 138, 234, 723, .54, 0), (0, 39, 195, 115, .23, .13)],
    'land': [(0, 94, 188, 67, .63, .06), (6, 76, 330, 165, .2, .9)],
    'step': [(0, 49, 269, 150, .32, .55), (34, 46, 154, 110, .32, .28)],
    'tap': [(0, 34, 822, 476, .41, .09), (2, 40, 411, 238, .2, 0)],
    'miss': [(0, 84, 392, 325, .38, 0), (73, 142, 293.66, 196, .43, 0)],
    'heal': [(0, 229, 523.25, 523.25, .32, 0), (69, 218, 659.25, 659.25, .33, 0),
             (138, 297, 784, 784, .39, 0)],
    'win': [(0, 195, 523.25, 523.25, .34, 0), (89, 207, 659.25, 659.25, .34, 0),
            (178, 227, 784, 784, .36, 0), (267, 426, 1046.5, 1046.5, .46, 0)],
}


def parse(token):
    m = re.fullmatch(r'([a-z]+)([+-][0-9]{1,2})?@([0-9]{1,5})', token)
    if not m or m[1] not in VOICES:
        raise argparse.ArgumentTypeError('Use CUE[+/-SEMITONES]@MS, e.g. coin+4@200')
    name, pitch, ms = m[1], int(m[2] or 0), int(m[3])
    if abs(pitch) > 12 or ms > 30000:
        raise argparse.ArgumentTypeError('Pitch must be -12..12 and start time 0..30000 ms')
    return ms, name, pitch


def synth(name, pitch):
    voices = VOICES[name]
    frames = [0.] * (max(v[0]+v[1] for v in voices)*48)
    ratio = 2**(pitch/12)
    noise = random.Random(name + str(pitch))
    for offset, duration, start, end, gain, mix in voices:
        phase = low = 0.
        n = duration * 48
        for i in range(n):
            t = i/(n-1)
            phase += math.tau * ratio * (start+(end-start)*t) / RATE
            tone = .86*math.sin(phase) + .14*math.sin(phase*2)
            if mix:
                low += .35*(noise.uniform(-1, 1)-low)
                tone = tone*(1-mix) + low*mix
            env = min(1, i/96) * (1-t)**2
            frames[offset*48+i] += gain * env * tone
    return frames


def write_wav(path, frames):
    samples = array('h', (round(x*32767) for x in frames))
    if sys.byteorder == 'big':
        samples.byteswap()
    with path.open('xb') as raw:
        with wave.open(raw, 'wb') as w:
            w.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
            w.writeframes(samples.tobytes())
    with wave.open(str(path), 'rb') as w:
        if w.getparams()[:4] != (1, 2, RATE, len(samples)) or w.readframes(len(samples)) != samples.tobytes():
            raise ValueError('WAV verification failed for ' + path.name)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    p = argparse.ArgumentParser(description=__doc__, epilog='Cues: '+', '.join(VOICES))
    p.add_argument('events', type=parse, nargs='+', metavar='CUE@MS')
    p.add_argument('--out', required=True, help='New folder name in the working directory')
    args = p.parse_args()
    if not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}', args.out):
        p.error('Use a short folder name with letters, digits, underscores or hyphens')
    if len(args.events) > 64:
        p.error('Use at most 64 events')
    out = Path.cwd()/args.out
    if out.exists() or out.is_symlink():
        p.error('Folder already exists. Choose a new name')
    clips, rows = {}, []
    for ms, name, pitch in sorted(args.events, key=lambda e:e[0]):
        key = name + (f'{pitch:+d}' if pitch else '') + '.wav'
        if key not in clips:
            clips[key] = synth(name, pitch)
        rows.append((ms, name, pitch, key, len(clips[key])//48))
    timeline = [0.] * (48 * max(ms+length for ms, _, _, _, length in rows))
    for ms, _, _, key, _ in rows:
        for i, v in enumerate(clips[key]):
            timeline[48*ms+i] += v
    peak = max(map(abs, timeline))
    gain = min(1., .88/peak) if peak else 1.
    out.mkdir()
    digests = {k:write_wav(out/k, v) for k, v in clips.items()}
    write_wav(out/'preview.wav', (x*gain for x in timeline))
    with (out/'events.csv').open('x', newline='', encoding='utf-8') as f:
        csvout = csv.writer(f)
        csvout.writerow(['start_ms','cue','semitones','file','length_ms','sha256'])
        for row in rows:
            csvout.writerow([*row, digests[row[3]]])
    print(f'{len(rows)} events, {len(clips)} unique cues, {len(timeline)//48} ms preview, mix gain {gain:.4f}')
    print(out/'preview.wav')


if __name__ == '__main__':
    main()
