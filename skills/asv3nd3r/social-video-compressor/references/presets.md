# Direct FFmpeg recipes

Use FFmpeg 5.0+ with libx264, AAC and ffprobe. Pass absolute local paths as literal arguments for INPUT and OUTPUT.mp4. Quote filenames for your shell, preserve the filter quotes and use a fresh destination. The Python helper reads each single-line template below.

## inspect

```text
ffprobe -v error -protocol_whitelist file -show_entries "format=duration,size:stream=codec_type,codec_name,profile,width,height,duration,avg_frame_rate,bit_rate,color_transfer,channels,pix_fmt:stream_disposition=attached_pic:stream_side_data=rotation,displaymatrix,side_data_type:stream_tags=rotate" -of json -i "INPUT"
```

Read the JSON directly. For analysis alone, stop here. Select the first video excluding cover art. Swap display width and height for 90° or 270° rotation. Use a dedicated workflow for non-right-angle rotations or skewed display matrices. A right-angle matrix has exactly one nonzero value per row and column in its top-left 2×2 block. When the transfer is `smpte2084` or `arib-std-b67`, or the stream contains Dolby Vision / DOVI metadata, use a dedicated HDR workflow. Never run an SDR preset on known HDR. Check for extra streams or soft subtitles before choosing a preset.

## voice

```text
ffmpeg -nostdin -hide_banner -v error -xerror -n -protocol_whitelist file -i "INPUT" -map 0:V:0 -map "0:a:0?" -map_metadata -1 -map_chapters -1 -vf "fps='if(gt(source_fps,0),min(source_fps,30),30)':eof_action=pass,scale=w='min(iw,if(gte(iw,ih),1280,720))':h='min(ih,if(gte(iw,ih),720,1280))':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos" -c:v libx264 -pix_fmt yuv420p -preset slow -crf 26 -maxrate 2048k -bufsize 2048k -force_key_frames "expr:gte(t,n_forced*6)" -c:a aac -ar 48000 -ac 1 -b:a 80k -movflags +faststart "OUTPUT.mp4"
```

## stereo

```text
ffmpeg -nostdin -hide_banner -v error -xerror -n -protocol_whitelist file -i "INPUT" -map 0:V:0 -map "0:a:0?" -map_metadata -1 -map_chapters -1 -vf "fps='if(gt(source_fps,0),min(source_fps,30),30)':eof_action=pass,scale=w='min(iw,if(gte(iw,ih),1280,720))':h='min(ih,if(gte(iw,ih),720,1280))':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos" -c:v libx264 -pix_fmt yuv420p -preset slow -crf 26 -maxrate 2048k -bufsize 2048k -force_key_frames "expr:gte(t,n_forced*6)" -c:a aac -ar 48000 -ac 2 -b:a 128k -movflags +faststart "OUTPUT.mp4"
```

## action

```text
ffmpeg -nostdin -hide_banner -v error -xerror -n -protocol_whitelist file -i "INPUT" -map 0:V:0 -map "0:a:0?" -map_metadata -1 -map_chapters -1 -vf "fps='if(gt(source_fps,0),min(source_fps,30),30)':eof_action=pass,scale=w='min(iw,if(gte(iw,ih),1280,720))':h='min(ih,if(gte(iw,ih),720,1280))':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos" -c:v libx264 -pix_fmt yuv420p -preset slow -crf 24 -maxrate 4096k -bufsize 4096k -force_key_frames "expr:gte(t,n_forced*3)" -c:a aac -ar 48000 -ac 2 -b:a 128k -movflags +faststart "OUTPUT.mp4"
```

## quality

```text
ffmpeg -nostdin -hide_banner -v error -xerror -n -protocol_whitelist file -i "INPUT" -map 0:V:0 -map "0:a:0?" -map_metadata -1 -map_chapters -1 -vf "fps='if(gt(source_fps,0),min(source_fps,30),30)':eof_action=pass,scale=w='min(iw,if(gte(iw,ih),1920,1080))':h='min(ih,if(gte(iw,ih),1080,1920))':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos" -c:v libx264 -pix_fmt yuv420p -preset slower -crf 26 -force_key_frames "expr:gte(t,n_forced*6)" -c:a aac -ar 48000 -ac 2 -b:a 192k -movflags +faststart "OUTPUT.mp4"
```

For mono or stereo AAC with profile LC, replace `-c:a aac -ar 48000 -ac 2 -b:a 192k` with `-c:a copy`. For other mono audio, change `-ac 2` to `-ac 1`. The helper makes these substitutions automatically.

## sample

```text
ffmpeg -nostdin -hide_banner -v error -xerror -n -protocol_whitelist file -i "INPUT" -map 0:V:0 -map "0:a:0?" -map_metadata -1 -map_chapters -1 -vf "fps='if(gt(source_fps,0),min(source_fps,30),30)':eof_action=pass,scale=w='min(iw,if(gte(iw,ih),1280,720))':h='min(ih,if(gte(iw,ih),720,1280))':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos" -c:v libx264 -pix_fmt yuv420p -preset medium -crf 28 -maxrate 2048k -bufsize 2048k -x264-params "ref=5:subme=2:psy=0:mbtree=0:aq-mode=2:keyint=infinite:min-keyint=30:scenecut=0" -force_key_frames "expr:gte(t,n_forced*3)" -c:a aac -ar 48000 -ac 2 -b:a 128k -movflags +faststart "OUTPUT.mp4"
```

Legacy xQc approximation, available via `--profile sample` on explicit request. Original chunk boundaries are unknown.

## Verify the copy

Confirm the destination is unused before encoding. After encoding require a successful exit, no errors on stderr and a newly created nonempty file. Treat an existing-file refusal as a failed write even if the exit code is zero.

Run the inspect command on the new file. Check H.264, `yuv420p`, correct orientation, long/short edges up to 1920/1080 for quality or 1280/720 otherwise, and a positive frame rate up to 30. Divide the two integers in `avg_frame_rate`. Compare the selected video and audio durations separately (within one second when known). Use container durations only when stream durations are unavailable and no timed tracks were dropped. Expect mono AAC for voice and for mono quality inputs, stereo AAC otherwise. Silent clips stay silent. For a full decode check, use the actual output path here.

```text
ffmpeg -nostdin -v error -xerror -protocol_whitelist file -i "OUTPUT.mp4" -f null -
```

If verification fails, report the failure and keep any partial file out of the deliverables. For size reporting use `format.size / 1000000` for MB and `100 * (1 - output_bytes / input_bytes)` for percentage saved.

## Check a new machine

Check the versions with `ffmpeg -version` and `ffprobe -version`. For an end-to-end check, create this one-second test in a scratch directory with a fresh name, apply the voice recipe and verify the output. Expect 320×180, 30 fps, H.264 and mono AAC. Only the test generator needs the lavfi input device.

```text
ffmpeg -nostdin -v error -n -f lavfi -i "testsrc2=s=320x180:r=60:d=1" -f lavfi -i "sine=d=1" -c:v libx264 -preset ultrafast -c:a aac "test source.mp4"
```
