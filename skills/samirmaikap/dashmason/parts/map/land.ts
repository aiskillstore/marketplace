/** The ground of a map: the outline of a country, the water of its towns, and how both are laid flat. No React in here. */

import type { Point } from './geometry';

/** Latitude and longitude, such as [41.88, -87.63]. */
export type Position = [latitude: number, longitude: number];

export type Land = {
  /** The outline, corner by corner, once around. 15 corners are enough, 120 look good. */
  outline: Position[];
  /** For Shelf: upright strips from west to east. All but the last say at which longitude they end. */
  regions?: Region[];
  /** For Lens, Dial and Straight: the water of the towns you know. A town that is not here has streets only. */
  towns?: Town[];
};

export type Region = { name: string; east?: number };

export type Town = {
  center: Position;
  /** The coast, from north to south, with the water to the east of it. */
  shore?: Position[];
  rivers?: Position[][];
  lakes?: Position[][];
  islands?: Position[][];
};

/* ---- From the globe to flat paper ---- */

/** Miles from the middle of the earth to its surface. */
const EARTH = 3959;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** The distance between two places in a straight line, in miles. */
export function milesBetween([lat1, lon1]: Position, [lat2, lon2]: Position) {
  const across = Math.sin(radians(lon2 - lon1) / 2) ** 2 * Math.cos(radians(lat1)) * Math.cos(radians(lat2));
  return 2 * EARTH * Math.asin(Math.sqrt(Math.sin(radians(lat2 - lat1) / 2) ** 2 + across));
}

/** Turns a position into miles east and south. */
export type Projection = (position: Position) => Point;

/**
 * An equidistant conic projection, set up from the outline itself: true along two parallels, a sixth inside its north and
 * its south end. In a country as large as the United States every distance is right to about one per cent.
 */
export function flatten({ outline }: Land): Projection {
  const [latitudes, longitudes] = [outline.map(([lat]) => lat), outline.map(([, lon]) => lon)];
  const [south, north] = [Math.min(...latitudes), Math.max(...latitudes)];
  const [low, high] = [radians(south + (north - south) / 6), radians(north - (north - south) / 6)];
  const middle = radians((Math.min(...longitudes) + Math.max(...longitudes)) / 2);
  const cone = (Math.cos(low) - Math.cos(high)) / (high - low) || 1e-4;
  const tip = Math.cos(low) / cone + low;
  const start = tip - radians((south + north) / 2);
  return ([lat, lon]) => {
    const [radius, angle] = [tip - radians(lat), cone * (radians(lon) - middle)];
    return [EARTH * radius * Math.sin(angle), EARTH * (radius * Math.cos(angle) - start)];
  };
}

/** In a town the ground is flat: miles east and south of its center. */
export const flattenTown = ([lat, lon]: Position): Projection => {
  const mile = EARTH * Math.cos(radians(lat));
  return ([latitude, longitude]) => [mile * radians(longitude - lon), EARTH * radians(lat - latitude)];
};

/** The town at a position, or one without any water. */
export const townAt = ({ towns = [] }: Land, position: Position): Town =>
  towns.find(({ center }) => milesBetween(center, position) < 12) ?? { center: position };

/** The strips of Shelf. A land without any is cut into four of the same width. */
export function regionsOf({ outline, regions }: Land, names: string[]): Region[] {
  if (regions) return regions;
  const longitudes = outline.map(([, lon]) => lon);
  const [west, east] = [Math.min(...longitudes), Math.max(...longitudes)];
  return names.map((name, i) => ({ name, east: i < names.length - 1 ? west + ((east - west) * (i + 1)) / names.length : undefined }));
}

/* ---- The United States without Alaska and Hawaii. Set down by hand and right to about 6 miles ---- */

export const usa: Land = {
  // prettier-ignore
  outline: [
    [48.4, -124.7], [48.15, -123.3], [47.2, -122.7], [48, -122.2], [49, -122.8], [49, -120], [49, -117], [49, -114], [49, -111],
    [49, -108], [49, -105], [49, -102], [49, -99], [49, -95.2], [48.6, -93.4], [48.1, -91], [47.9, -89.7], [46.8, -92],
    [46.9, -90.8], [46.6, -90.3], [47.45, -88], [46.5, -87.4], [46.75, -85.1], [46.45, -84.4], [45.95, -84.2], [46, -85.6],
    [45.7, -87], [44.6, -88], [45.2, -87.1], [43.9, -87.7], [42.9, -87.85], [41.7, -87.5], [41.75, -86.8], [42.6, -86.2],
    [44, -86.5], [44.9, -86], [45.75, -84.9], [45.3, -83.5], [44.2, -83.4], [43.7, -83.9], [44.05, -83], [43, -82.45],
    [41.75, -83.4], [41.45, -82.3], [42.1, -80.2], [42.8, -78.9], [43.3, -79], [43.3, -77.4], [43.6, -76.2], [44.9, -74.9],
    [45, -73], [45, -71.4], [46.4, -70.1], [47.4, -69.1], [47.1, -67.9], [45.6, -67.6], [44.85, -67], [44.1, -68.8], [43.6, -70.3],
    [42.7, -70.7], [42, -70.7], [42, -70], [41.55, -70.1], [41.3, -72], [41, -72], [40.6, -73.8], [39.4, -74.4], [38.9, -74.95],
    [39.3, -75.5], [38.4, -75.05], [37.15, -75.95], [38.9, -76.4], [36.95, -76.2], [35.25, -75.5], [34.6, -76.6], [33.85, -78],
    [33, -79.3], [32, -80.9], [30.7, -81.4], [28.5, -80.55], [26.9, -80.05], [25.3, -80.3], [25.2, -81.1], [26.6, -82.1],
    [27.9, -82.8], [29.1, -82.9], [30.1, -84.1], [29.7, -85.3], [30.4, -86.6], [30.3, -88.1], [30.3, -89.5], [29.1, -89.3],
    [29.2, -90.8], [29.6, -92.2], [29.7, -94], [28.5, -96.2], [27.6, -97.3], [25.95, -97.2], [26.4, -99], [27.6, -99.6],
    [29.6, -101.2], [29.7, -102.4], [29, -103.1], [30.6, -104.9], [31.75, -106.4], [31.6, -108.2], [31.35, -109.5],
    [31.35, -111.1], [32.5, -114.7], [32.55, -117.1], [33.75, -118.2], [34.4, -119.8], [34.5, -120.5], [35.7, -121.3],
    [36.7, -121.9], [37.8, -122.5], [38.9, -123.7], [40.4, -124.35], [42.8, -124.5], [45, -124], [46.2, -123.9], [47.3, -124.3],
  ],
  regions: [{ name: 'West', east: -116.2 }, { name: 'Mountains', east: -101 }, { name: 'Middle', east: -85.55 }, { name: 'East' }],
  towns: [
    // Chicago
    {
      center: [41.885, -87.645],
      // prettier-ignore
      shore: [
        [41.96, -87.638], [41.93, -87.63], [41.912, -87.625], [41.899, -87.619], [41.892, -87.607], [41.887, -87.613],
        [41.872, -87.616], [41.862, -87.61], [41.846, -87.606], [41.82, -87.592],
      ],
      // prettier-ignore
      rivers: [
        [[41.888, -87.612], [41.8872, -87.6385]],
        [
          [41.965, -87.7], [41.935, -87.688], [41.915, -87.665], [41.9, -87.652], [41.8872, -87.6385], [41.873, -87.6345],
          [41.86, -87.6365], [41.848, -87.655], [41.838, -87.69], [41.8, -87.77],
        ],
      ],
    },
    // Miami
    {
      center: [25.795, -80.19],
      // prettier-ignore
      shore: [
        [25.96, -80.158], [25.9, -80.166], [25.85, -80.178], [25.8, -80.186], [25.77, -80.186], [25.74, -80.205], [25.71, -80.24],
        [25.66, -80.27],
      ],
      rivers: [[[25.768, -80.186], [25.778, -80.205], [25.787, -80.225], [25.803, -80.26], [25.84, -80.32]]],
      // prettier-ignore
      islands: [
        [[25.97, -80.12], [25.97, -80.135], [25.87, -80.137], [25.8, -80.147], [25.765, -80.142], [25.765, -80.13], [25.86, -80.12]],
        [[25.752, -80.175], [25.735, -80.163], [25.7, -80.158], [25.67, -80.158], [25.67, -80.178], [25.7, -80.178]],
      ],
    },
  ],
};
