// The film: which scene shows which words. Write one file per scene in film/scenes/ and list them here in the order of the song.
export default {
  aspect: "9:16",
  title: "", // the name of the song: the first scene gets it as `title` and shows it in the first second
  shots: [
    // { name: "kitchen", lines: [0], scene: createKitchen, part: "verse" },
    // lines: numbers of the sung lines (song/words.json); or words: [first, last] for a part of a line.
    // part: verse, chorus, bridge … (check.mjs compares them). take: 1, 2, 3 for a scene that comes back changed.
    // early: seconds the cut comes before the first word (0.1). from: a second, for a shot without words.
  ],
};
