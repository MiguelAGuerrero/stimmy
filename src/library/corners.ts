// The corners of a free polygon (the kind `free`, src/library/components.ts):
// each is where an even shape of as many corners has it, moved by the shape's
// own `x1`, `y1` ... So a shape nobody has touched is regular, whatever its
// count, and one whose corner was dragged keeps that as its count changes.
//
// Corners go clockwise from the lower left, so that every even shape sits on
// a flat side: a triangle points up, a square is upright. Places are shares
// of the shape's radius, y down, before its turn.

/** The most corners a free polygon has, and the fewest. */
export const CORNERS_MOST = 8;
export const CORNERS_LEAST = 3;

export interface Corner {
  readonly x: number;
  readonly y: number;
}

/** How many corners `corners` is, a whole number in range. */
export const cornerCount = (corners: number): number => Math.min(CORNERS_MOST, Math.max(CORNERS_LEAST, Math.round(corners)));

/** Where an even shape of `corners` corners has its corner `n`, counted from 1. */
export function evenCorner(corners: number, n: number): Corner {
  const count = cornerCount(corners);
  // Clockwise from up.
  const at = Math.PI + (Math.PI * (2 * n - 1)) / count;
  return { x: Math.sin(at), y: -Math.cos(at) };
}

/** Where corner `n` is, moved by `dx` and `dy` from its even place. */
export function cornerAt(corners: number, n: number, dx: number, dy: number): Corner {
  const even = evenCorner(corners, n);
  return { x: even.x + dx, y: even.y + dy };
}

/** The properties that put a free polygon's corners at `places`, in order from the lower left. */
export function cornersTo(places: readonly Corner[]): Record<string, number> {
  const out: Record<string, number> = { corners: places.length };
  places.forEach((place, k) => {
    const even = evenCorner(places.length, k + 1);
    out[`x${k + 1}`] = +(place.x - even.x).toFixed(4);
    out[`y${k + 1}`] = +(place.y - even.y).toFixed(4);
  });
  return out;
}
