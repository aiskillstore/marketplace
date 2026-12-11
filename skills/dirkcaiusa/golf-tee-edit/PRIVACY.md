# Privacy notice

Author: dirkcaiusa. Version: 0.5.1. Updated: 11 December 2026.

This notice describes the open-source skill and its bundled scripts, not the separate policies of Codex, WorkBuddy, Doubao, GitHub or another host.

The tools read selected local videos and JSON records to produce edited media, audio, previews, caches and verification reports. Command-line `--work-dir` and `--media-root` identify user-authorized directories; media and JSON cannot expand that authority. Paths and external media references are checked, and outputs/reports cannot overwrite existing files.

The scripts contain no cloud upload, telemetry, advertising, account registration or API-key collection. The author receives no footage or outputs through them. The host may process files, screenshots, prompts and logs according to its own configuration; this notice does not mean the host is offline.

Hole matching reads only a verified tee-shot original's GPS and an authorized local map file; the matcher makes no network calls. A host fetching map data may send location or nearby bounds to a map service, without uploading video. GPS, map snapshots and matching reports remain in the task directory. Phone location is not a measured ball position.

Inputs remain at their original paths. Outputs and intermediates stay in the selected work directory until the user deletes them. Reuse caches include source hashes, paths, stream properties, timestamps, reviewed positions/facts, style settings and timings, and may include GPS. They are not distributed with the skill or uploaded as telemetry. Hashes establish content consistency, not correctness of visual interpretation. Keep confirmation records limited to the relevant actual user choice.

Users need not send private footage or credentials to the author. Publishing footage requires a separate user request. [GitHub issues](https://github.com/dirkcaiusa/golf-tee-edit/issues) are public: omit private videos, identities, credentials and unredacted logs.

Repository example stills are published examples, not source videos or complete films. Some show course/hole labels; packages do not contain precise source GPS, private paths or the underlying analysis. This does not authorize publication of other users' footage. Map examples retain source attribution and applicable data licensing.
