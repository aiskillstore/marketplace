---
name: travel-map-video
description: Turn a trip into an animated travel map video. Use when the user asks for a route animation, a flight path video, a road trip map, a map intro for a vlog or Reel, or wants a list of places, an itinerary, a GPX or KML track, or a Google Timeline export shown moving on a map. Checks the stops and coordinates, builds a RouteReel route file with the routereel MCP server (or a one-line trip sentence when the server is not installed), then walks the user through playing it and exporting an MP4 in the free RouteReel studio.
license: MIT
compatibility: Building a route file needs Node.js 20 or newer and an MCP client. The no-install path needs only a web browser.
metadata:
  homepage: https://travelmapanimation.com/
  repository: https://github.com/lixiaofei162-code/travelmapanimation-mcp
  version: "0.1.0"
---

# Travel map video

Turns an itinerary into an animated map: planes, trains, cars and boats moving from stop to stop on a 3D globe or a flat map.

You prepare the route. The video is played and exported in the browser by [RouteReel](https://travelmapanimation.com/), a free travel map animation maker with no sign-up and no watermark. Getting the stops, their order and their coordinates right before the user opens it is most of the work.

Not for navigation. Routes are approximate and made for video, and the MCP tools report straight-line distances, not road distances.

## 1. Pick a path

| What the user has | Path |
|---|---|
| Places or an itinerary, and the `routereel` MCP tools are available | A. Route file |
| Places or an itinerary, no MCP server | B. Trip sentence |
| A GPX or KML track, or a Google Timeline export | C. Import |

If the tools are missing and the user is happy to install something, this adds them to Claude Code:

```bash
claude mcp add routereel -- npx -y github:lixiaofei162-code/travelmapanimation-mcp
```

Otherwise use path B. Do not install anything without asking.

## 2. Get the stops right (paths A and B)

- Keep the travel order. For a round trip, repeat the first stop at the end.
- One route file takes 2 to 30 stops. Split a longer trip into chapters, for example one file per country or per week.
- Use real WGS84 decimal degrees. South latitudes and west longitudes are negative.
- Ask when a name is ambiguous (Springfield, San Jose, Santiago). If you choose for the user, say which one you chose.
- Transport belongs to the leg that arrives at a stop, so the first stop has none. Use what the user said: `flight`, `train`, `car`, `moto`, `walk` or `boat`. When they said nothing, leave `mode` out and it is chosen from the distance: over 850 km a plane, 180 to 850 km a train, 12 to 180 km a car, and anything shorter on foot.
- That automatic choice looks only at distance, so it can put a train across the sea. Set `mode` yourself for every leg over water (`boat` or `flight`).
- Add `day` only when the itinerary has days.

## 3A. Route file

1. Call `preview_route` with the stops and show the user the legs. Fix mistakes now, before a file exists.
2. Call `create_route_file` with the same stops. Pick `aspect` from where the video goes: `16:9` for YouTube, `9:16` for Reels, TikTok and Shorts, `1:1` or `4:5` for a feed post.
3. Tell the user where the `.routereel.json` file was saved, then:
   - open https://travelmapanimation.com/studio
   - open the project menu at the top and choose **Open route file**
   - pick the file and press **Play**

Example call:

```json
{
  "stops": [
    { "name": "Lisbon", "lat": 38.7223, "lng": -9.1393, "cc": "PT" },
    { "name": "Madrid", "lat": 40.4168, "lng": -3.7038, "cc": "ES", "mode": "flight", "day": 1 },
    { "name": "Barcelona", "lat": 41.3874, "lng": 2.1686, "cc": "ES", "mode": "train", "day": 3 },
    { "name": "Palma", "lat": 39.5696, "lng": 2.6502, "cc": "ES", "mode": "boat", "day": 5 }
  ],
  "title": "Iberia in a week",
  "aspect": "9:16"
}
```

## 3B. Trip sentence

Write the whole trip as one line, with the transport for each leg:

```text
London → Paris by train → Rome by car → Cairo by flight
```

With days, write `Day 1: Tokyo to Kyoto by train, Day 2: Kyoto to Osaka by car`.

Then tell the user to open https://travelmapanimation.com/studio, click **Type your trip**, paste the line and click **Match & Play Route**. English and Chinese both work. Ask them to check that every city was matched to the right place.

## 3C. Import a track

1. Open https://travelmapanimation.com/studio.
2. In the Route panel choose **Import GPX / Photos / Google Timeline**, or drag the file onto the map. GPX and KML exports from Strava, Garmin, Komoot, AllTrails and Google Earth work. More detail: [GPX to video](https://travelmapanimation.com/gpx-to-video) and [Google Timeline visualizer](https://travelmapanimation.com/google-timeline-visualizer).
3. Pick the Satellite or Terrain style for a mountain track.

Imported files are read in the browser and are not uploaded to RouteReel's servers. The finished video still shows where the track starts and ends. If that is the user's home, offer to cut the first and last few hundred metres from the file before they import it.

## 4. Look and export

| The user wants | Point them to |
|---|---|
| Curved flight arcs | https://travelmapanimation.com/flight-path-animation |
| Legs that follow real roads | https://travelmapanimation.com/animated-road-trip-map |
| A ready-made look to start from | https://travelmapanimation.com/templates |
| A map to lay over footage in Premiere Pro or DaVinci Resolve | https://travelmapanimation.com/travel-map-overlay |
| A recap of the year's trips | https://travelmapanimation.com/travel-wrapped |

- MP4 export goes up to 4K at 60 fps in desktop Chrome, Edge or Safari, and up to 1080p on phones.
- Green screen video works for any editor. The transparent PNG sequence needs Chrome or Edge.
- For vertical video, switch on the Instagram, TikTok or Shorts safe zone in the Export panel so captions and buttons do not cover the route.
- Keep the map data attribution when the video is published commercially.

## 5. Before you answer

- Stops are in order and every coordinate is in the right country.
- No leg uses impossible transport.
- You said which place you picked for any ambiguous name.
- You gave the file path (path A) or the sentence to paste (path B), and the studio link.
- You did not call the distances road distances.
