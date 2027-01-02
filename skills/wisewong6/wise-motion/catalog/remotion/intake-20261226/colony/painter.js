// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {mountSurface} from '../stage.js';
import {brushes} from './ink.js';
import {march} from './march.js';
import {sense} from './sensors.js';
import {haul} from './roads.js';
import {reinforce} from './knot.js';
import {caught} from './loop.js';
import {multiply} from './grid.js';
import {weaveLetters} from './cage.js';
import {words} from './words.js';
import {sampling} from './sampling.js';

const fonts = new WeakMap();
function typeset(doc, base) {
  let entry = fonts.get(doc);
  if (!entry) {
    const url = new URL('SmileySans-Oblique.otf', base).href;
    const face = new FontFace('WiseAntSans', 'url("' + url + '")');
    doc.fonts.add(face);
    entry = {face, ready: face.load(), count: 0};
    fonts.set(doc, entry);
  }
  entry.count++;
  return {
    ready: entry.ready,
    release() {
      if (--entry.count === 0) {
        doc.fonts.delete(entry.face);
        fonts.delete(doc);
      }
    }
  };
}

const scenes = {
  march, trail: (c, d) => sense(c, d, false), fork: (c, d) => sense(c, d, true),
  carry: (c, d) => haul(c, d, false), detour: (c, d) => haul(c, d, true),
  knot: reinforce, loop: caught, grid: multiply, cage: (c, d) => weaveLetters(c, d, 1),
  words: (c, d) => words(c, d, false), vortex: (c, d) => words(c, d, true),
  fan: (c, d) => sampling(c, d, true),
  temperature: (c, d) => sampling(c, d, false), nucleus: (c, d) => sampling(c, d, false)
};
export function createColonyMotion(host, spec, base) {
  const doc = host.ownerDocument;
  const {paint, start, durationMs} = spec;
  const night = ['grid', 'cage', 'words', 'vortex'].includes(paint);
  const background = night ? '#090909' : '#edecea';
  return mountSurface(host, {width: 1080, height: 1440, background, durationMs}, ctx => {
    const ink = brushes(doc);
    const render = scenes[paint](ctx, ink);
    return seconds => {
      if (night) ink.drawDarkTerrain(ctx);
      else if (paint !== 'loop') ink.drawWarmPaper(ctx);
      render(start + seconds);
    };
  }, spec.font ? () => typeset(doc, base) : undefined);
}
