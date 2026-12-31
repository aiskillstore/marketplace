import type { AvatarFace, AvatarState } from './shared';

/* Drawn people, and nobody real. Use them, make your own with `face`, or leave this file out and hand in photos.
   Skin, hair and clothes are the only colours here that do not come from theme.css. */

const INK = '#0c1340';
const HEAD = 'M38 50C38 34 47 27 60 27S82 34 82 50V60C82 76 72 87 60 87S38 76 38 60Z';
const BODY = 'M8 640V134C8 114 24 106 46 100.5L60 106L74 100.5C96 106 112 114 112 134V640Z';
const NECK = 'M49 76H71V101C71 110 49 110 49 101Z';

/** Hair behind the head and in front of it, a collar, and what else belongs to somebody. */
const looks = {
  curls: {
    back: (
      <>
        <circle cx="60" cy="42" r="37" />
        <circle cx="30" cy="54" r="17" />
        <circle cx="90" cy="54" r="17" />
        <circle cx="40" cy="22" r="17" />
        <circle cx="80" cy="22" r="17" />
      </>
    ),
    front: <path d="M37 53C37 40 45 34 52 37C58 31 68 31 71 36C78 35 83 42 83 53C86 34 76 21 60 21S34 34 37 53Z" />,
    collar: <path d="M46 100.5C48 116 72 116 74 100.5" fill="none" stroke="#ffb08a" strokeWidth="4" />,
    small: 0.84,
    neck: 118,
  },
  beard: {
    back: null,
    front: (
      <>
        <path d="M36.5 55C33 34 40 18 58 17C66 11 84 17 84 30C87 38 85 48 83.5 55C82 47 80 42 76 39C66 42 52 40 45 37C40 42 38 48 36.5 55Z" />
        <path
          d="M37.5 60C40 67 43 69 48 68.5C53 66 67 66 72 68.5C77 69 80 67 82.5 60C84 79 73 90 60 90S36 79 37.5 60ZM52.5 73.5C56 71.8 64 71.8 67.5 73.5C66 79 54 79 52.5 73.5Z"
          fillRule="evenodd"
        />
      </>
    ),
    collar: <path d="M46 100L60 117L74 100L80 104L62 128H58L40 104Z" fill="#b9cdf5" />,
    small: 1,
    neck: 131,
  },
  long: {
    back: <path d="M60 16C36 16 27 34 28 54C29 74 20 84 23 104C26 120 40 122 46 112H74C80 122 94 120 97 104C100 84 91 74 92 54C93 34 84 16 60 16Z" />,
    front: <path d="M52 23C42 34 40 48 35.5 60C29 38 40 18 60 18S91 38 84.5 60C82 46 72 36 52 23Z" />,
    collar: <path d="M44 101C47 119 73 119 76 101" fill="none" stroke="#5b9dff" strokeWidth="4" />,
    small: 1,
    neck: 118,
  },
  scarf: {
    back: <path d="M60 12C32 12 24 36 26 60C27 82 20 96 26 112C40 124 80 124 94 112C100 96 93 82 94 60C96 36 88 12 60 12Z" />,
    front: (
      <>
        <path
          d="M60 12C33 12 26 36 29 62C31 88 46 100 60 100S89 88 91 62C94 36 87 12 60 12ZM60 31C74 31 80 41 80 57C80 75 71 86 60 86S40 75 40 57C40 41 46 31 60 31Z"
          fillRule="evenodd"
        />
        <path d="M34 82C44 100 70 106 92 90C94 104 88 114 74 118C54 122 36 108 34 82Z" opacity=".55" />
      </>
    ),
    collar: null,
    small: 1,
    neck: 118,
  },
  short: {
    back: null,
    front: <path d="M37 54C31 34 38 20 52 19C60 10 82 13 84 27C89 36 86 46 83 54C82 46 79 41 74 38C68 33 60 40 46 35C40 40 38 47 37 54Z" />,
    collar: <path d="M46 98C46 108 74 108 74 98L77 104C76 116 44 116 43 104Z" fill="#2c3a92" />,
    small: 1,
    neck: 118,
  },
  bun: {
    back: (
      <>
        <circle cx="60" cy="13" r="14" />
        <path d="M60 19C38 19 31 36 34 58C35 70 39 74 42 76H78C81 74 85 70 86 58C89 36 82 19 60 19Z" />
      </>
    ),
    front: <path d="M37 57C32 34 42 21 60 21S88 34 83 57C82 44 76 34 64 32C58 40 44 40 37 57Z" />,
    collar: <path d="M46 100.5L60 122L74 100.5" fill="none" stroke="#ff6a45" strokeWidth="4" strokeLinejoin="round" />,
    small: 0.89,
    neck: 131,
  },
  fringe: {
    back: <path d="M60 17C34 17 27 34 28 56C28.5 70 27 80 29 90C36 95 84 95 91 90C93 80 91.5 70 92 56C93 34 86 17 60 17Z" />,
    front: <path d="M35 74C30 40 36 19 60 19S90 40 85 74C82 70 81 60 81 48C68 51 52 51 39 48C39 60 38 70 35 74Z" />,
    collar: <path d="M46 98C46 108 74 108 74 98L77 104C76 116 44 116 43 104Z" fill="#b4d7ff" />,
    small: 1,
    neck: 118,
  },
};

export type Look = {
  hair: keyof typeof looks;
  hairColor: string;
  skin: string;
  /** The skin in the shade: neck and nose. */
  shade: string;
  /** Six figures, such as #ff6a45. The colour of the words on it is worked out from it. */
  wear: string;
  /** Without it the mouth is an open smile. */
  isQuiet?: boolean;
  earrings?: 'large' | 'small';
  glasses?: boolean;
};

/** Which words can be read on a colour: dark ones or white ones. */
const parts = (colour: string) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16) / 255) as [number, number, number];
const light = (colour: number[]) => colour.reduce((sum, part, at) => sum + (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][at]!, 0);
const inkOn = (colour: number[]) => (1.05 / (light(colour) + 0.05) > (light(colour) + 0.05) / (light(parts(INK)) + 0.05) ? '#fff' : INK);
/** The clothes of somebody who is away lie between two blues. */
const tinted = ([r, g, b]: [number, number, number], dark: string, bright: string) => parts(dark).map((part, at) => part + (parts(bright)[at]! - part) * (0.3 * r + 0.59 * g + 0.11 * b));

const pen = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Features({ look, isShut, isSmall }: { look: Look; isShut: boolean; isSmall?: boolean }) {
  const large = look.earrings === 'large';
  return (
    <>
      {!isSmall && look.hair !== 'fringe' && look.hair !== 'scarf' && <path d="M46.5 48Q51 45 55.5 47.5M64.5 47.5Q69 45 73.5 48" stroke={look.hairColor} strokeWidth="2.2" {...pen} />}
      {isShut ? (
        <path d={isSmall ? 'M45.5 56Q51 62 56.5 56M63.5 56Q69 62 74.5 56' : 'M47 57.5Q51 61 55 57.5M65 57.5Q69 61 73 57.5'} stroke={INK} strokeWidth={isSmall ? 3.4 : 2.2} {...pen} />
      ) : (
        <>
          <circle cx="51" cy="57" r={isSmall ? 4.2 : 2.9} fill={INK} />
          <circle cx="69" cy="57" r={isSmall ? 4.2 : 2.9} fill={INK} />
        </>
      )}
      {!isSmall && !isShut && <path d="M51.1 56a.9.9 0 1 0 1.8 0a.9.9 0 1 0-1.8 0M69.1 56a.9.9 0 1 0 1.8 0a.9.9 0 1 0-1.8 0" fill="#fff" />}
      {!isSmall && <path d="M60.5 58Q57.5 65 58.5 67H62" stroke={look.shade} strokeWidth="2" {...pen} />}
      {look.isQuiet || (isShut && !isSmall) ? (
        <path d="M54 74Q60 78.5 66 74" stroke={INK} strokeWidth="2.2" {...pen} />
      ) : (
        <path d={isSmall ? 'M50 71C56 73 64 73 70 71C69 82.5 51 82.5 50 71Z' : 'M52 72.5C56 74 64 74 68 72.5C67 80.5 53 80.5 52 72.5Z'} fill="#fff" />
      )}
      {!isSmall && <path d="M40.5 68a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0M70.5 68a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0" fill="#ff6a45" opacity=".22" />}
      <g fill={look.hairColor}>{looks[look.hair].front}</g>
      {!isSmall &&
        look.earrings &&
        [37.5, 82.5].map((x) => <circle key={x} cx={x} cy={large ? 72 : 71} r={large ? 3.6 : 2.6} fill={large ? '#ffb08a' : '#5b9dff'} />)}
      {look.glasses && (
        <g stroke={INK} strokeWidth="2.2" {...pen}>
          <circle cx="50.5" cy="57" r="8" />
          <circle cx="69.5" cy="57" r="8" />
          <path d="M58.5 56Q60 54.5 61.5 56" />
        </g>
      )}
    </>
  );
}

/** Draws somebody. Who is away has closed eyes. Who is only invited has no face yet. */
export function face(look: Look): AvatarFace {
  const { back, front, collar, small, neck } = looks[look.hair];
  const hasScarf = look.hair === 'scarf';
  const draw = (state: AvatarState, isSmall?: boolean) =>
    state === 'invited' ? (
      <>
        <g style={{ fill: 'var(--blank-hair)' }}>{back}</g>
        <path style={{ fill: 'var(--blank-body)' }} d={BODY} />
        {!hasScarf && <path style={{ fill: 'var(--blank-skin)' }} d={NECK} />}
        <path style={{ fill: 'var(--blank-skin)' }} d={HEAD} />
        <g style={{ fill: 'var(--blank-hair)' }}>{front}</g>
      </>
    ) : (
      <>
        <g fill={look.hairColor}>{back}</g>
        {!hasScarf && <path d={NECK} fill={look.shade} />}
        <path d={BODY} fill={look.wear} />
        {collar}
        {!hasScarf && <path d="M32 61a6 6 0 1 0 12 0a6 6 0 1 0-12 0M76 61a6 6 0 1 0 12 0a6 6 0 1 0-12 0" fill={look.skin} />}
        <path d={HEAD} fill={look.skin} />
        <Features look={look} isShut={state === 'away'} isSmall={isSmall} />
      </>
    );
  const wear = parts(look.wear);
  return { draw, small, neck, wear: look.wear, ink: inkOn(wear), inkAway: `light-dark(${inkOn(tinted(wear, '#3f5cc4', '#eaf1ff'))}, ${inkOn(tinted(wear, '#1f2a63', '#8fa6e8'))})` };
}

export const faces = {
  mira: face({ hair: 'curls', hairColor: '#1b1230', skin: '#8f5739', shade: '#74432a', wear: '#ff6a45', earrings: 'large' }),
  dev: face({ hair: 'beard', hairColor: '#20130f', skin: '#bf8154', shade: '#a0673d', wear: '#eef4ff' }),
  ines: face({ hair: 'bun', hairColor: '#7a2a1c', skin: '#efb892', shade: '#d4936a', wear: '#0c1340', earrings: 'small' }),
  maya: face({ hair: 'long', hairColor: '#4a2217', skin: '#dc9f73', shade: '#bf8055', wear: '#1b37e6' }),
  theo: face({ hair: 'short', hairColor: '#d9822f', skin: '#f6cdb0', shade: '#e0a583', wear: '#0c1340', isQuiet: true, glasses: true }),
  juno: face({ hair: 'fringe', hairColor: '#14122a', skin: '#f5d0ae', shade: '#dca97f', wear: '#5b9dff', isQuiet: true }),
  noor: face({ hair: 'scarf', hairColor: '#2c3a92', skin: '#e3ae86', shade: '#c78e64', wear: '#2c3a92' }),
  alexandra: face({ hair: 'long', hairColor: '#14122a', skin: '#e8b48c', shade: '#cb9168', wear: '#5b9dff' }),
  omar: face({ hair: 'beard', hairColor: '#2a1a14', skin: '#a86c45', shade: '#8a5434', wear: '#ff6a45' }),
  lucia: face({ hair: 'bun', hairColor: '#20130f', skin: '#f0c29e', shade: '#d79d77', wear: '#1b37e6' }),
  hugo: face({ hair: 'short', hairColor: '#1b1230', skin: '#8f5739', shade: '#74432a', wear: '#eef4ff', isQuiet: true }),
  tess: face({ hair: 'fringe', hairColor: '#7a2a1c', skin: '#f5d0ae', shade: '#dca97f', wear: '#2c3a92', isQuiet: true }),
};
