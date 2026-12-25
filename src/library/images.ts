// Images: the pictures an `image` component can be, by name (docs/images-plan.md).
// Each holds no colour: only how much light falls on it and how much it covers,
// so one smoke is grey, amber or violet as the component's two colours say.
// Each is a sheet of four, two by two, so a cloud of copies is not one picture
// again and again. The engine knows their names; the renderer has the files
// (web/render/images.ts).

/** Their names, in the order a component's `picture` counts them: a new one goes last, since scenes keep the number. */
export const IMAGES = ["smoke", "wisp"] as const;
export type ImageName = (typeof IMAGES)[number];

/** How many pictures each sheet holds. */
export const IMAGE_FRAMES = 4;
