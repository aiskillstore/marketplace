# The kit

`film/film.js` lists the shots; each scene is a function in its own file. Import everything from `../../kit/index.js`, Three.js from `three`.
This page is complete: do not read the files in `kit/`.

## A scene

```js
import * as THREE from "three";
import { away, box, createPlace, createRows, fly, part, plain } from "../../kit/index.js";

export const createShelf = ({ words, lines, from, to, song, renderer, take, title }) => {
  const group = new THREE.Group();                        // everything of this scene hangs here
  const sun = createPlace(group, { floor: "#8a5a34", wall: "#3d5a5c", back: -2, key: { tint: "#ffd9a8", from: [-1, 2, 1.5] } });
  const rows = createRows(words, { font: "sign", wide: 5.6, materials: plain("#ffe2a0"), mount: "ledge", how: "drop" });
  rows.group.position.y = 0.6; group.add(rows.group);
  const jar = part(box(0.8, 1.1, 0.8, 0.2), plain("#c8443a"), [2.6, 0.55, 1]); group.add(jar);
  return { group, update: (t, rays, camera) => {
    rows.update(t); sun.aim(rays); jar.rotation.y = 0.1 * song.pulse(t);
    const d = away(6, 38);                                // 6 units wide fill the free part of the picture
    const focus = fly(camera, t, [{ t: from, at: [-1, 2, d], look: [0, 2, 0] }, { t: to, at: [1, 2.6, d * 0.9], look: [0, 2, 0], roll: 0.03 }]);
    return { focus, aperture: 0.08, grade: { exposure: 1.1 } };
  } };
};
```

Rules the kit relies on:

- `update` must depend on `t` alone (seconds of the song). No `Math.random()`, no clock, no counting up: use `rng(seed)`. Each frame is drawn 20 times at slightly different `t`; everything that moves must be set in `update`.
- **`word.on` decides when a word is seen, and nothing else.** The camera, people and lamps that react to it take `word.start`. `check.mjs` hides words by changing `on`; a scene that mixes the two gives nonsense there.
- `word`: `text`, `w`, `i` (number in the song), `line`, `start`, `end`, `on`. `lines`: the same words, grouped by sung line.
- `title`: the name of the song as words of the same kind, in the first scene only (empty in all others), there from second 0. Build it with the same calls: `createRows(title, …)`, `createPaint`, a sign, a label.
- `song.pulse(t)`: 1 on each beat, falling; `song.pulse(t, 2)` every second beat. `song.level(t)`: loudness 0-1. `song.beat`, `song.duration`.
- One unit is up to you; most parts are about 1 tall. `createLetters`, `createRows`, `createTubes`, `createPerson`, `createTree` stand on y = 0, centred on x = 0, and face +z.
- Return `focus`: the distance from the camera to what must be sharp (`fly` returns it). `aperture`: 0.03 nearly all sharp, 0.08 normal, 0.2 a miniature.

`film/film.js`: `title`: `new.mjs` takes it from the file name; correct it if you know better, `""` if it says nothing. `shots: [{ name, lines: [0, 1], scene, part, early, take, frame }]`. Every word of the song belongs to exactly one shot
(`words: [5, 9]` for a part of a line, `from: 12.4` for a shot without words). A shot begins `early` (0.1) seconds before its first word.
If a word is still held then, make `early` smaller. `frame: [zoom, dx, dy]` nudges the finished picture.

`grade`: `exposure` 1, `contrast` 1.08, `colour` 1.1 (saturation), `glow` 0.07 (halo of bright things; over 0.12 letters run together),
`cut` 0.85 (how bright a thing must be to glow), `edge` 0.35 (dark corners), `grain`, `flash` 0-1, `shadows` and `lights` (THREE.Color tints).

## Time and chance

`clamp(x, a, b)` · `mix(a, b, k)` · `span(t, a, b)` 0→1 · `ramp` the same, smooth · `out(x)`, `inOut(x)` curves on 0-1 ·
`spring(seconds since)` lands with a bounce · `hit(t, at, speed)` 1 at a moment, then gone · `wobble(t, seed)` slow drifting -1..1 · `rng(seed)()`

## Words

| Call | Gives |
| --- | --- |
| `clean(text)`, `rowsOf(words, letters)` | the word without punctuation; words broken into rows that suit the shape |
| `createRows(words, { rows, wide 6, size 1.4, lead 1.2, how, …options of createLetters })` | the quick way for solid words: rows that fit `wide`, the lowest on y = 0. `{ group, words: [{ made, word }], tall, update(t) }`. `how`: as in `enter`, or `(made, word, t) => …` |
| `createLetters(text, { font, size, depth .25, bevel .03, round 2, gap .03, materials, mount "board", drop, holder })` | `{ group, letters, width }`: solid letters, capitals 0.72 × `size` tall, each its own object with `userData.home`. `materials`: one, or `[face, side]`. Balloons: `depth .04, bevel .13, round 7` and `foil(hex, env)` |
| `mount` | **what holds the word**, there before it: `"board"` a panel behind it, dark or light by itself · `"ledge"` a shelf · `"rail"` two bars · `"posts"` stakes, `drop` down to the ground · `"strings"` cords, `drop` up to something that is there: a beam, a branch, a wire. `holder`: its material, one you can see against what is behind it. `null`: only if the letters lie on, stick to or lean against something you built, closer than a quarter of their height; `check.mjs` finds words that touch nothing |
| `enter(made, word, t, how, { step, lead, far })` | brings letters in: `pop`, `drop`, `rise`, `turn`. For an arrival of your own, move `letters` yourself, with `word.on` |
| `createBulbs(group, [{ made, word }], { font, step, size, tone })` | lamps on the faces of letters; `update(t)` |
| `createWriting({ width, height, font, rows: [[word, …]], upper, fit .8, lead, top, max, align, shift, tilt, quick .32, stroke })` | flat words for a surface, written along their strokes. `place[k]`: `x, wide, y, size` (parts of the surface, y from the top), `from`, `last`: where and when a hand writes |
| `writeOn(material, writing, { tint, carve, glow, power, wipe, fresh })` | puts it on a `plain` material with uv 0-1: paint, engraving (`carve` .02-.2, minus stands out), light, or holes (`wipe`). `set(t)` in update |
| `createTubes(text, { material, radius, size, gap })` | one bent line per stroke; `grow(0-1)` draws it. A-Z 0-9 ' & - |
| `createNeon(text, word, { tint, size, mount "rail" })` | the same as glowing glass with a lamp; `update(t)` |
| `createSwarm([{ word, text, font, at, wide, tones, step }], { from, over, size, take, things, additive, stay })` | small things that gather into words. `from(point, next)` → start place; `over`: burst first; `things: { geometry, material }` for petals, birds, coins; `stay`: seconds until gone. `object`, `update(t)` |
| `createCells({ cols, rows, pitch, geometry, material, lines: [{ words, row, tone, tall }], rest, lift })` | a wall of cells that spells words, letters 7 cells high (`tall` 2: 14). `mesh, wide, tall, rowAt(row), update(t)` |
| `createFlaps({ cols, rows, font, lines: [{ words, row, tone }] })` | a split-flap board; `mesh, wide, tall, update(t)` |
| `createFlags(word, { from, to, sag, wide, font, tones, shape })` | a letter on each flag; `group, update(t, wind)` |
| `createCloth({ wide, tall, material, pinned, wave })` | cloth with uv for `writeOn` or a painted map; `mesh, update(t)` |
| `createPaint(w, h, (g, w, h) => …, { repeat, data })` | a canvas as a texture: labels, tickets, wallpaper, wood |
| `sampleText(text, { font, step })` | points inside a text, for things of your own |

## Surroundings

`plain(hex, { roughness, metalness, emissive, emissiveIntensity, map })` · `lit(hex, power)` shines · `foil(hex, env)` with `env = createReflections(renderer)` ·
`part(geometry, material, position, rotation, scale)` a mesh with shadows · shapes for it: `box(w, h, d, round)`, `rod(r, h, rTop)`, `ball(r)` ·
`createPlace(group, { floor, wall, y 0, back -3, size 40, sky, ground, fill .7, key })` floor, wall (colours or materials), sun with shadow and sky light in one call, returns the sun: `aim(rays)` · `createMany(geometry, material, places)` hundreds of copies in one draw ·
`createKey(group, { tint, power, from, at, area, soft })` sun or lamp with shadow, call `aim(rays)` · `createDome(group, …)` soft sky light with shaded corners, `aim(rays)` ·
add a `THREE.HemisphereLight(sky, ground, 0.5)` so that shadows are not black · `createSky({ top, middle, bottom, stars, glow, glowDir })` ·
`createSnow(count, [w, h, d], { size, fall, drift, tint })` also dust, pollen, embers (`fall` below 0) · `createRain` · `createConfetti` also leaves, petals · `createCord(a, b, sag, count, { tones })` string of lamps ·
`createDots(count)` for your own particles · `glsl` hash, noise, fbm for shaders

`createPerson({ skin, hair, hairStyle, top, trousers, skirt, coat, scarf, hat: ["cap", hex], shoes })`: 1 tall, faces +z. `rest`, `walk(phase)` (about 6 × distance for scale 1),
`cheer(t, 0-1)`, `dance(t, beat)`, `sit(t)`, `hold(0-1)`, `sing(0-1)`; then turn `arms`, `legs`, `head` yourself. `createCrowd([[x, y, z, scale]], { tones })`: many of them, `update(t, beat, up)`.
`createTree("round" | "pine" | "palm" | "bare", { leaf })`, `sway(t)`. `createTown(count, { area, tall, tones, lights, gap })`: houses with windows as a background.

These are parts, not scenes. Build what the line needs from Three.js geometry: a table, a bus, a dog. Round edges and add small things; boxes alone look like boxes.
`three/addons/…` can be imported.

`fly(camera, t, keys, shake)`: keys `{ t, at, look, fov, roll, ease }`. `away(wide, fov, tall)`: distance.

## Speed

20 samples a frame. A scene should draw a still in under 0.4 s at full size. Use `createMany` for more than 30 equal things, share materials,
keep `createWriting` maps at 1024-2048, at most two lights with shadows of 2048. `render.mjs still` tells the truth about a scene that is too heavy.

## When something is wrong

| You see | Look at |
| --- | --- |
| a word is never on screen in `check.mjs` | the scene shows it by `start` or always; use `on`. Or it stands behind something, or outside the picture |
| contrast fails | `check.mjs` pulls weak contrast apart by itself; what it still reports has a letter and a ground of nearly the same brightness, given in %. Move one of them by 40 points, or put a card behind (`mount: "board"`). Also halos: lower `glow` |
| the picture has bright or dark patches around words | a local curve at work: give letter and ground more contrast yourself and it goes away |
| floats | `mount`, or move the word to the thing it belongs to |
| `holder-…`: nobody can see what holds the words | cords, stakes or bars as dark as the ground behind them: another `holder`, or light on them |
| behind something | the list names the thing by shape and colour, the place and the second. Move it, or let it pass before the word is sung. A pencil or a brush leaves the word it has written |
| gone or cut off when its line is over | the camera follows something and loses the words: keep the whole line in the picture until its last word, travel afterwards |
| `start` | nobody sings yet and nothing can be read: show `title` in the first scene as a thing of that place (on a ticket, a cassette, a sign), readable by 0.7 s |
| late | the arrival takes too long: `lead` 0.08, `take` 0.12, `quick` 0.2. A letter-by-letter arrival must be done after 0.2 s |
| flicker | something depends on chance or on the frame before |
| black or grey picture | no light, camera inside a thing, `focus` wrong; the page's own errors are printed at the end |
| letters have holes or a glyph is missing | another font; take the weight that exists in `node_modules/@fontsource/<name>/files` |
| a texture is dull | `createPaint` sets sRGB; with your own CanvasTexture set `colorSpace` |
