// Images: the pictures an `image` component can be, by name (docs/images-plan.md).
// Each holds no colour: only how much light falls on it and how much it covers,
// so one smoke is grey, amber or violet as the component's two colours say.
// Most are a sheet of four, two by two, so a cloud of copies is not one picture
// again and again; some are films, their frames in rows, played by the
// component's `plays`; and some are whole, one picture, which a surface repeats
// without a seam as far as the component goes. The engine knows their names; the renderer has the files,
// each named as its image is, a dash for a space (web/render/images.ts), and
// says where they come from (web/render/images/CREDITS.md).

/** Their names, in the order a component's `picture` counts them: a new one goes last, since scenes keep the number. */
export const IMAGES = [
  "smoke", "wisp",
  "plume", "puff", "smoke ring", "veil", "candle", "blaze", "burst", "lightning", "bolt", "streak",
  "star", "glimmer", "halo", "ripple", "twirl", "sigil", "dirt", "heart", "window",
  "fire", "torch", "column", "incense", "fireball", "explosion", "cloud", "fog",
  "moon", "bubble", "rays", "ink", "stars", "high cloud", "pool light", "foil", "marble", "opal", "paper",
  "bloom", "splat", "enso", "range", "velvet",
] as const;
export type ImageName = (typeof IMAGES)[number];

/** How an image's sheet is laid out: its pictures across and down. */
export const sheetOf = (name: ImageName): { readonly across: number; readonly down: number } =>
  FILMS[name] ?? (WHOLE.has(name) || SURFACES[name] !== undefined ? { across: 1, down: 1 } : { across: 2, down: 2 });

/** The number an image is by, as a component's `picture`. */
export const imageOf = (name: ImageName): number => IMAGES.indexOf(name);

/** Those that are one picture. */
export const WHOLE: ReadonlySet<ImageName> = new Set(["moon", "bubble", "rays", "bloom", "enso"]);

export interface Surface {
  /** Its light goes through this many turns from dark to light, on from where `shine` says: what glitters, or runs through its bands, as that moves. */
  readonly shines?: number;
}
/** Those that are one picture whose edges meet: they fill what they are in, repeated. */
export const SURFACES: Readonly<Partial<Record<ImageName, Surface>>> = {
  stars: {}, "high cloud": {}, "pool light": {}, marble: {}, paper: {}, range: {}, velvet: {},
  foil: { shines: 1.4 },
  opal: { shines: 1 },
};

/** How many pictures a sheet that is no film holds. */
export const IMAGE_FRAMES = 4;

export interface Film {
  /** Its frames across and down. */
  readonly across: number;
  readonly down: number;
  /** Seconds it takes, played as it was made. */
  readonly lasts: number;
  /** It ends, and stays at its end; else its last frame leads to its first. */
  readonly once?: true;
  /** How wide it is for its height. */
  readonly wide?: number;
}
/** Those that are films. */
export const FILMS: Readonly<Partial<Record<ImageName, Film>>> = {
  fire: { across: 8, down: 4, lasts: 2.1, wide: 0.5 },
  torch: { across: 8, down: 4, lasts: 2.1, wide: 0.5 },
  column: { across: 8, down: 4, lasts: 3, wide: 0.5 },
  incense: { across: 8, down: 4, lasts: 4, wide: 0.4 },
  fireball: { across: 4, down: 4, lasts: 2.5 },
  explosion: { across: 4, down: 4, lasts: 1.4, once: true },
  cloud: { across: 4, down: 4, lasts: 14 },
  fog: { across: 4, down: 4, lasts: 6 },
};
