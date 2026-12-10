#!/usr/bin/env bash
# Mix voiceover + music (music ducks under the voice), attach to the silent video, social loudness.
# usage: mix.sh video_noaudio.mp4 music.wav vo.wav "Final Ad.mp4"
#        mix.sh video_noaudio.mp4 music.wav none "Final Ad.mp4"   (no voiceover)
set -e
V="$1"; M="$2"; VO="$3"; OUT="$4"
if [ "$VO" = "none" ]; then
  ffmpeg -v error -y -i "$V" -i "$M" -map 0:v -map 1:a -c:v copy \
    -af "loudnorm=I=-14:TP=-1.5:LRA=11" -ar 48000 -c:a aac -b:a 192k -shortest "$OUT"
else
  ffmpeg -v error -y -i "$VO" -i "$M" -filter_complex \
  "[0:a]aresample=48000,highpass=f=90,equalizer=f=3500:t=q:w=1:g=3,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,volume=2.0,asplit[vo][sc];\
[1:a]aresample=48000,volume=0.8[mu];[mu][sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[duck];\
[duck][vo]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]" -map "[a]" -ar 48000 /tmp/_mix.wav
  ffmpeg -v error -y -i "$V" -i /tmp/_mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest "$OUT"
fi
ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT"
