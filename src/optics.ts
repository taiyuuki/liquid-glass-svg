/**
 * Optics of the glass slab.
 *
 * Model (the same simplifications the kube.io article makes):
 * - the glass is a flat 2-D shape lying directly on the background;
 * - its top surface rises from 0 at the border to `thickness` at `bezel` px
 *   inwards, then stays flat;
 * - light arrives perpendicular to the background, is refracted once at the
 *   top surface (Snell's law) and lands on the background.
 */

/** Height of the surface from the border (0) to the end of the bezel (1). */
export type Profile = "circle" | "squircle" | "concave" | "lip";
export type ProfileFn = (x: number) => number;

const circle: ProfileFn = (x) => Math.sqrt(1 - (1 - x) ** 2);
/** Ken Perlin's smootherstep: 0 → 1 with zero slope at both ends. */
const smootherstep = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

export const profiles: Record<Profile, ProfileFn> = {
  /** Quarter circle, a spherical dome. Harsh where the curve meets the flat centre. */
  circle,
  /** The curve Apple favours: a softer flat → curve transition that survives stretching. */
  squircle: (x) => (1 - (1 - x) ** 4) ** 0.25,
  /** A bowl. Tilts the surface the other way, so rays land outside the shape. */
  concave: (x) => 1 - circle(x),
  /** Raised rim with a shallow dip: convex near the border, concave near the centre. */
  lip: (x) => circle(x) * (1 - smootherstep(x)) + (1 - circle(x)) * smootherstep(x),
};

const isProfile = (value: string): value is Profile => value in profiles;

export function toProfile(value: string | undefined, fallback: Profile): Profile {
  return value && isProfile(value) ? value : fallback;
}

/** Slope of a profile at `x`: central difference, one-sided at both ends. */
function slope(f: ProfileFn, x: number): number {
  const d = 1e-3;
  const a = Math.max(0, x - d);
  const b = Math.min(1, x + d);
  return (f(b) - f(a)) / (b - a);
}

export interface Optics {
  profile: ProfileFn;
  /** Width of the curved rim, in px. */
  bezel: number;
  /** Height of the surface at the end of the rim, in px. */
  thickness: number;
  /** Refractive index of the glass. Air is 1, typical glass ≈ 1.5. */
  ior: number;
}

/**
 * Signed sine of the surface tilt at `x`, and how far a ray entering there
 * lands from its entry point, in px. Positive = towards the centre of the
 * shape, negative = towards the border (a bowl). Both are 0 on the flat part.
 */
export function refract(o: Optics, x: number): { tilt: number; shift: number } {
  const none = { tilt: 0, shift: 0 };
  if (x >= 1) return none;
  const height = o.profile(x);
  // slope of the surface in px per px
  const m = slope(o.profile, x) * (o.thickness / o.bezel);
  const len = Math.hypot(1, m);
  // the angle of incidence equals the tilt of the surface
  const sinIn = m / len;
  const cosIn = 1 / len;
  const sinOut = sinIn / o.ior;
  const cosOut = Math.sqrt(1 - sinOut * sinOut);
  // direction of the refracted ray, split into "towards the centre" and "down"
  const across = (cosOut - cosIn / o.ior) * sinIn;
  const down = (sinIn * sinIn) / o.ior + cosOut * cosIn;
  return { tilt: sinIn, shift: (o.thickness * height * across) / down };
}

export const LUT_SIZE = 1024;

export interface DisplacementLut {
  /** Lateral shift in px, sampled across the bezel from the border (0) to the flat centre (1). */
  shift: Float64Array;
  /** Signed surface tilt, same sampling. */
  tilt: Float64Array;
  /** Largest shift magnitude in px: the unit the displacement map is normalised to. */
  max: number;
}

export function sampleDisplacement(o: Optics): DisplacementLut {
  const shift = new Float64Array(LUT_SIZE);
  const tilt = new Float64Array(LUT_SIZE);
  let max = 0;
  for (let i = 0; i < LUT_SIZE; i++) {
    const r = refract(o, i / (LUT_SIZE - 1));
    shift[i] = r.shift;
    tilt[i] = r.tilt;
    max = Math.max(max, Math.abs(r.shift));
  }
  return { shift, tilt, max };
}
