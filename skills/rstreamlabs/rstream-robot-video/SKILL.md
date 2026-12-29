---
name: rstream-robot-video
description: Design or troubleshoot adaptive real-time video streaming from a robot over a variable uplink. Use for WebRTC teleoperation with the rstream producer, Pion and GStreamer, directly to a browser or through MediaMTX.
---

# Adaptive real-time video streaming from a robot

For teleoperation, the age of the image at the operator’s screen matters as much as the frame rate. The [rstream video producer](https://github.com/rstreamlabs/rstream-examples/tree/main/webrtc-video) can adjust the encoder on the robot as the available bandwidth changes. Where the robot sends the stream determines whose feedback reaches the encoder.

Start with the path from the camera to the operator. Identify the receiver on each WebRTC connection, the link that varies, and whether the robot can run an encoder whose bitrate can change during playback.

## Congestion feedback on each connection

**Direct to a browser.** The browser reports packet arrivals to the producer. The producer uses [Pion interceptors](https://github.com/rstreamlabs/rstream-examples/blob/b07e2ac4367277aa6085724cc3ffdc8f854206f3/webrtc-video/producer/internal/webrtc/api.go#L85-L167) to add transport sequence numbers and process transport-wide congestion control (TWCC) feedback. In adaptive mode, the sender uses the Google Congestion Control (GCC) estimate to adjust the GStreamer encoder within the configured range.

In the [direct deployment](https://rstream.io/guides/build-device-to-browser-webrtc-streaming-with-rstream#direct-device-to-browser-path), the rstream HTTP tunnel carries the viewer and WHEP signaling. ICE selects the media path. A TURN relay can carry the packets while the browser remains the receiver providing feedback. To check for relay use, inspect the selected ICE candidate pair and confirm that video traffic is flowing.

**One uplink shared by several viewers.** With the [MediaMTX ingest adapter](https://github.com/rstreamlabs/rstream-examples/blob/main/webrtc-video/distributor/docs/000-profiles.md), feedback to the producer comes from the adapter. MediaMTX handles a separate session for each viewer. A congested robot uplink can therefore reduce the bitrate for everyone. If only one operator falls behind, examine that operator’s connection to MediaMTX before changing the source.

The native pull profile in this example uses fixed source pacing. Choose the adapter for adaptive ingest. Each viewer receives the same rendition. If they need different bitrates at the same time, account for the additional encodes or transcoding.

## Check the active encoder

The producer currently adjusts the bitrate of two software encoders. Its [GStreamer controller](https://github.com/rstreamlabs/rstream-examples/blob/b07e2ac4367277aa6085724cc3ffdc8f854206f3/webrtc-video/producer/internal/media/gstreamer.go#L593-L655) sets `bitrate` on `x264enc` and `target-bitrate` on `av1enc`, both in kbit/s.

To use a hardware encoder in adaptive mode, add support for that element to the controller and [profile validation](https://github.com/rstreamlabs/rstream-examples/blob/a54877159701ddbdc243533cc45f727a8012307d/webrtc-video/producer/internal/config/config.go#L435-L441). Check that the driver accepts a new target while the pipeline is running, then measure whether the encoded byte rate follows it under load.

The [local playback check](https://github.com/rstreamlabs/rstream-examples/tree/main/webrtc-video/producer#play-on-the-same-machine-without-rstream-credentials) uses a fixed-rate H.264 test pattern. It can negotiate TWCC while keeping the encoder at a fixed target.

For an adaptive check without publishing a camera or opening a tunnel, use a local copy of the [adaptive H.264 test pattern](https://github.com/rstreamlabs/rstream-examples/blob/main/webrtc-video/producer/config.test-pattern.h264.twcc-gcc.yaml). Set `tunnel.enabled` and `webrtc.useTurn` to `false`. Keep `webrtc.adaptive.enabled` set to `true`, the generated source in place and the listener on loopback. The supplied profile allows anonymous viewing. Review access controls before using a camera.

## Interpret the measurements

On an isolated test link, reduce capacity and restore it while the video is playing. Compare the [producer metrics](https://github.com/rstreamlabs/rstream-examples/blob/main/webrtc-video/producer/docs/001-configuration.md#producer-metrics) with the receiver’s decoded frame rate, freezes and frame age over the same interval.

- If the bandwidth estimate falls but the encoder target holds, check the selected profile, the controller thresholds and the minimum bitrate. The adaptive H.264 test pattern has a 2 Mbit/s floor.
- If the target falls but the link remains saturated, compare the encoded byte rate with the traffic leaving the pacer, including retransmissions and repair packets.
- If an AV1 stream meets its bitrate target but the frame rate collapses, check the [quantizer range](https://github.com/rstreamlabs/rstream-examples/blob/main/webrtc-video/producer/docs/001-configuration.md#codecs-and-media-pipelines). The supplied profiles set `min-quantizer=0 max-quantizer=63`. With both bounds at zero, `av1enc` can drop frames to meet the target when frame dropping is enabled.
- To [measure the robot's uplink](https://github.com/rstreamlabs/rstream-examples/blob/main/webrtc-video/distributor/docs/003-observability.md#measure-traffic-leaving-the-robot), sample the interface carrying media. MediaMTX sees the stream after the adapter handles packet recovery. Check when the producer session closes before using a period with no readers as an idle baseline.
- For a shared feed, repeat the test on one viewer's connection while observing a second viewer. Record which connection was constrained and whether the encoder on the robot responded.

For latency measurements, the [qualification harness](https://github.com/rstreamlabs/rstream-examples/blob/main/webrtc-video/producer/qualification/adaptive-streaming/README.md#optional-pixel-based-latency-measurement) embeds a timestamp in the picture before encoding. The producer and browser must share a Linux monotonic clock. The measurement ends at the browser’s expected composition time and excludes camera exposure and display scanout. Report freezes separately, since a stalled image gets older while no new samples arrive.

If telemetry and control share the uplink, include them in the capacity budget. Specify ordering, loss tolerance and the handling of stale commands separately from the video policy. Check [transport support](https://rstream.io/docs/support/editions) for byte streams and datagrams in the selected edition.
