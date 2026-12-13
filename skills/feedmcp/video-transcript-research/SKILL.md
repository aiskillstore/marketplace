---
name: video-transcript-research
description: >
  Extract spoken video transcripts, hooks, and audience comments from YouTube,
  TikTok, Instagram Reels, X videos, LinkedIn videos, and Meta video ads via
  FeedMCP (MCP or REST API) to reverse-engineer viral scripts, hooks, and
  viewer objections. Use when the user asks to transcribe a YouTube/TikTok/Reel
  video, break down viral video hooks, analyze competitor video scripts, or
  research audience questions in video comments.
---

# Video Transcript & Hook Breakdown (via FeedMCP)

Extract spoken scripts and high-signal viewer comments across **YouTube, TikTok, Instagram Reels, X, LinkedIn, and Meta video ads** without local Whisper pipelines or official YouTube caption restrictions.

## Endpoint Map & Spend Guardrails

| Platform | Search (`$0.002–$0.005`) | Transcript (`$0.006`) | Top Comments (`$0.002–$0.003`) |
| --- | --- | --- | --- |
| **YouTube** | `/v1/youtube/videos/search` | `/v1/youtube/videos/transcript/get` | `/v1/youtube/videos/comments/list` (+ `replies/list`) |
| **TikTok** | `/v1/tiktok/videos/search` | `/v1/tiktok/videos/transcript/get` | `/v1/tiktok/videos/comments/list` (+ `replies/list`) |
| **Instagram Reels** | `/v1/instagram/reels/search` | `/v1/instagram/posts/transcript/get` | `/v1/instagram/posts/comments/list` (+ `replies/list`) |
| **X (Twitter)** | `/v1/x/posts/search` | `/v1/x/posts/transcript/get` | `/v1/x/posts/replies/list` |
| **LinkedIn** | `/v1/linkedin/posts/search` | `/v1/linkedin/posts/transcript/get` | — |
| **Meta Video Ads** | `/v1/meta/ads/search` | `/v1/meta/ads/transcript/get` | — |

- TikTok, Instagram Reels, X videos, and Meta video ads automatically fall back to **AI transcription for videos up to 2 minutes** when native captions are absent.
- Always pass `max_price: "0.006"` on transcript calls and `max_price: "0.003"` on search/comment calls. Videos with no extractable transcript return `charged: false` (`$0.00`).

## Recommended Workflow

1. **Candidate Selection**: If the user gives a topic instead of URLs, run 1 search call (`$0.002–$0.003`) and pick the top **3–5 videos** by views/engagement rather than blindly transcribing every result.
2. **Budget Check**: Tell the user the exact count before running >5 transcripts (`N × $0.006`).
3. **Pull Transcripts + Top Comments**: Fetch transcripts for the selected videos and (when requested) 1 page of top comments per video to capture audience objections and follow-up questions.
4. **Synthesize Actionable Breakdown**:
   - **Opening Hook (0–5s)**: Exact phrasing and pattern (contrarian claim, numeric result, pain callout, demo).
   - **Script Structure**: Problem → Proof → Mechanism → CTA breakdown.
   - **Audience Reactions**: Top recurring questions, skepticism, or buying intent pulled directly from comments (with source URLs).
