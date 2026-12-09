import { borderDistance, type BorderField, type Shape } from "./geometry";
import { LUT_SIZE, profiles, sampleDisplacement } from "./optics";
import type { ResolvedOptions } from "./options";

const DEG = Math.PI / 180;

/** The images a filter needs, as PNG data URLs. */
export interface GlassMaps {
  /** Displacement map: X in red, Y in green. */
  displacement: string;
  /**
   * Rim-light image, or null without a rim light. Red is the highlight
   * strength and blue the shaded-edge strength. It is opaque on purpose: an
   * image with zero alpha loses its colour channels to premultiplication
   * before a filter can read them.
   */
  specular: string | null;
  /** `scale` for feDisplacementMap. Its full range is [-scale / 2, scale / 2]. */
  scale: number;
}

/** Half vector between a light and a viewer looking straight down. */
interface Light {
  x: number;
  y: number;
  z: number;
  /** What a perfectly flat surface would reflect: removed so the centre stays clean. */
  flat: number;
}

function halfVector(angle: number, elevation: number, shininess: number): Light {
  const a = angle * DEG;
  const e = elevation * DEG;
  const x = (Math.cos(e) * Math.cos(a)) / 2;
  const y = (Math.cos(e) * Math.sin(a)) / 2;
  const z = (Math.sin(e) + 1) / 2;
  const len = Math.hypot(x, y, z);
  const hz = z / len;
  return { x: x / len, y: y / len, z: hz, flat: hz ** shininess };
}

/** Blinn-Phong. `tilt` is how far the surface leans towards the border at `(ox, oy)`. */
function rim(tilt: number, ox: number, oy: number, light: Light, shininess: number): number {
  const nh = tilt * (ox * light.x + oy * light.y) + Math.sqrt(1 - tilt * tilt) * light.z;
  const raw = nh > 0 ? nh ** shininess : 0;
  return Math.min(1, Math.max(0, (raw - light.flat) / (1 - light.flat)));
}

/** The two rims of one piece: the lit side and the side facing away from the light. */
interface RimLight {
  key: Light;
  shade: Light;
  shininess: number;
  opacity: number;
  shadow: number;
}

/**
 * 8-bit channel for a signed unit displacement (-1..1).
 *
 * 127.5 is the neutral value by spec. Where the display profile moves the
 * real neutral point, values are stretched around `neutral` instead, which
 * keeps both ends exact and the flat centre still.
 */
function encode(unit: number, neutral: number): number {
  const e = Math.min(1, Math.max(-1, unit));
  return Math.round(e < 0 ? neutral * (1 + e) : neutral + (255 - neutral) * e);
}

/**
 * Rasterise the displacement map (X in red, Y in green) and the rim-light
 * image (see {@link RimLight}) for a glass piece of the given CSS-pixel size.
 */
export function renderMaps(o: ResolvedOptions, width: number, height: number): GlassMaps {
  const w = Math.max(1, Math.round(width * o.pixelRatio));
  const h = Math.max(1, Math.round(height * o.pixelRatio));
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("liquid-glass: canvas 2D is unavailable");
  canvas.width = w;
  canvas.height = h;

  const { shift, tilt, max } = sampleDisplacement({
    profile: profiles[o.profile],
    bezel: o.bezel,
    thickness: o.thickness,
    ior: o.ior,
  });

  let rimLight: RimLight | null = null;
  if (o.specular) {
    const { angle, elevation, shininess } = o.specular;
    rimLight = {
      key: halfVector(angle, elevation, shininess),
      // the shaded edge sits opposite the light and is a touch tighter
      shade: halfVector(angle + 180, elevation, shininess * 1.5),
      shininess,
      opacity: o.specular.opacity,
      shadow: o.specular.shadow,
    };
  }

  const displacement = ctx.createImageData(w, h);
  const d = displacement.data;
  const highlight = rimLight ? ctx.createImageData(w, h) : null;
  const s = highlight?.data;
  const shape: Shape = { width, height, radius: o.radius };
  const field: BorderField = { dist: 0, ux: 0, uy: 0 };
  const flat = Math.round(o.neutral);

  for (let j = 0; j < h; j++) {
    const py = (j + 0.5) / o.pixelRatio;
    for (let i = 0; i < w; i++) {
      const px = (i + 0.5) / o.pixelRatio;
      const p = (j * w + i) * 4;
      // neutral everywhere except the bezel
      d[p] = d[p + 1] = flat;
      d[p + 3] = 255;
      if (s) s[p + 3] = 255;

      borderDistance(shape, px, py, field);
      if (field.dist <= 0 || field.dist >= o.bezel) continue;
      const k = Math.min(LUT_SIZE - 1, Math.round((field.dist / o.bezel) * (LUT_SIZE - 1)));

      // the pixel shows what a ray would have landed on: entry point + shift, towards the centre
      if (max > 0) {
        const unit = shift[k] / max;
        d[p] = encode(unit * field.ux, o.neutral);
        d[p + 1] = encode(unit * field.uy, o.neutral);
      }

      // The surface leans towards the border by `tilt`: that is where it can catch the light.
      if (rimLight && s) {
        const { key, shade, shininess, opacity, shadow } = rimLight;
        const ox = -field.ux;
        const oy = -field.uy;
        const lit = rim(tilt[k], ox, oy, key, shininess);
        if (lit > 0) s[p] = Math.min(255, Math.round(255 * lit * opacity));
        const dark = rim(tilt[k], ox, oy, shade, shininess * 1.5);
        if (dark > 0) s[p + 2] = Math.min(255, Math.round(255 * dark * shadow));
      }
    }
  }

  ctx.putImageData(displacement, 0, 0);
  const url = canvas.toDataURL("image/png");
  let specular: string | null = null;
  if (highlight) {
    ctx.putImageData(highlight, 0, 0);
    specular = canvas.toDataURL("image/png");
  }
  // the map spans -1..1 and the filter turns that into -scale/2..scale/2
  return { displacement: url, specular, scale: 2 * max * o.refraction };
}
