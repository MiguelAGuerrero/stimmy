// Images: the pictures an `image` component can be, by name (docs/images-plan.md).
// Each holds no colour: only how much light falls on it and how much it covers,
// so one smoke is grey, amber or violet as the component's two colours say.
// Each is a sheet of four, two by two, so a cloud of copies is not one picture
// again and again. The engine knows their names; the renderer has the files,
// each named as its image is, a dash for a space (web/render/images.ts), and
// says where they come from (web/render/images/CREDITS.md).

/** Their names, in the order a component's `picture` counts them: a new one goes last, since scenes keep the number. */
export const IMAGES = [
  "smoke", "wisp",
  "plume", "puff", "smoke ring", "veil", "candle", "blaze", "burst", "lightning", "bolt", "streak",
  "star", "glimmer", "halo", "ripple", "twirl", "sigil", "dirt", "heart", "window",
] as const;
export type ImageName = (typeof IMAGES)[number];

/** The number an image is by, as a component's `picture`. */
export const imageOf = (name: ImageName): number => IMAGES.indexOf(name);

/** How many pictures each sheet holds. */
export const IMAGE_FRAMES = 4;
