# Tee-shot location and hole diagrams

Locate a course/hole using only a visually verified **tee-shot original**: its embedded GPS and, when visible, its tee sign. Do not use locations or chronology from approach/putting videos to infer hole identity. A unique, supported match with usable map geometry proceeds directly to production. Missing GPS, ambiguous adjacent tees, conflicting signs/maps, incomplete geometry or missing tee footage require user confirmation of only the unresolved course/course section/hole; continue independent, identified holes.

The local `tee_hole_map.py` accepts one tee video and one authorized OSM XML file. It performs no network requests and has no fallback to later shots. Preserve its source record; only `identified` supplies a renderable `hole_map`. Conservative distance/accuracy gates may require confirmation even for a real course. Do not loosen them to force a match. The map is a factual course diagram, not measured ball positions, flight, shot distance or today's pin position.

Location evidence remains tee-only; map display lasts throughout the hole. Attach the same verified `hole_map` to every timed scorecard, including approaches, chips, putts and the result, or use a map-only interval without invented scoring fields. Check that map intervals cover the hole's edit, except documented occlusion intervals. Switch only to the next hole's verified map. The default is top-right at 24% frame width; `corner: left` requires moving conflicting scorecards. Keep one corner throughout the hole and preserve source attribution.

For substantial obstruction of the golfer, ball/trail, cup or visible result, split the affected card interval and set `show_hole_map: false` while retaining its map and scoring data. Restore it in the original corner afterward; avoid flicker or corner-hopping. Hide the whole shot if necessary and record why. This is a visually reviewed decision, not automatic occlusion detection. Verify native HLG color/audio plus visual clearance before delivery.

## Matching inputs and limits

Read original `com.apple.quicktime.location.ISO6709`. If the host obtains maps, save the query URL, retrieval date and original response in the authorized work directory. Only location/bounds are needed, never a video upload. Use WGS84 OSM geometry rather than mixing coordinate systems.

The matcher requires a unique named course containing the tee GPS and unambiguous hole/section labels, a nearest tee endpoint within 60 m, a margin of at least 40 m over the next candidate (and more than twice reported accuracy), horizontal error no greater than 25 m when present, and usable green/fairway geometry. These conservative thresholds are not an accuracy guarantee. Missing/outdated maps, forward tees and complex boundaries may require confirmation.

`status: identified` supplies the map and source/candidate evidence. For `needs_confirmation`, ask using `reason/candidates`; never display a candidate as confirmed. Tool/network failure is not identification.

The map contains `course`, `hole_label`, nullable `par`, `attribution`, normalized `tee/green`, and `features` with `kind` (`fairway`, `green`, `tee`, `bunker`, `water`) and polygon `points` in 0–1. An optional `source_url` is retained but not rendered. Tee/flag marks are map reference points, not the selected tee or daily pin. Keep `© OpenStreetMap contributors` and the [ODbL source link](https://www.openstreetmap.org/copyright). Map/card hole and par must agree.


```bash
python3 "$SKILL_DIR/scripts/tee_hole_map.py" "$MEDIA_DIR/tee.mov" "$WORK_DIR/course.osm" "$WORK_DIR/tee-match.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

Pass actual map/card bounds from `Overlay regions:` to `verify_export.py --exclude-regions`, then inspect native color, audio, map coverage and visual clearance.
