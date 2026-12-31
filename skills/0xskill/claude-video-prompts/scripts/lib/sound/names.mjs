// The effects and ambiences by name, with what each is for.

/** Short effects. Every one is layered, filtered and shaped from seeded noise and oscillators. */
export const EFFECTS = {
  whoosh: "air moving past: a cut, a card flying in",
  swipe: "a short whoosh for a feed-style swipe between shots",
  wipe: "a long whoosh for a slow wipe across the frame",
  pop: "a small round pop for an item appearing",
  click: "one key or mouse click (use count/until for typing)",
  backspace: "a duller key for deleting",
  enter: "a return key landing",
  riser: "noise and tone rising into a drop; give it `until`",
  hit: "a low boom with a snap: a number slams in, a title lands",
  drop: "a deep sub boom for the moment the beat comes in",
  ding: "a bright bell: a correct answer, a done state",
  shutter: "a camera shutter: a freeze frame",
  tick: "a tiny digital tick: counters, clocks",
  spray: "a burst of water or particles",
  snap: "a tight clip snap: a clip clicking into place",
  rewind: "a tape rewind: going back in time",
  land: "a chord stab and cymbal, on the music's chord: the last card lands",
};

/** Room and scene sounds that run for a stretch (from/to), for J-cuts and L-cuts. */
export const AMBIENCES = {
  room: "quiet indoor air",
  rain: "steady rain",
  wind: "outdoor wind",
  rumble: "a low engine or train rumble",
};
