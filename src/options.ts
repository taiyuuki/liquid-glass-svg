import { toProfile, type Profile } from "./optics";

/**
 * Where the glass should come from.
 *
 * - `auto`: SVG refraction where the browser can do it, CSS fallback elsewhere.
 * - `svg`: force the SVG filter.
 * - `css`: force the fallback, handy to preview what other browsers will show.
 */
export type GlassMode = "auto" | "svg" | "css";

export interface SpecularOptions {
  /** Direction the light comes from, in degrees. 0 = right, 90 = bottom, -90 = top. */
  angle?: number;
  /** Height of the light above the glass plane, in degrees. 90 is straight above. */
  elevation?: number;
  /** Strength of the highlight, 0 to 1. */
  opacity?: number;
  /** Tightness. Higher is a thinner, sharper rim. */
  shininess?: number;
  /** 0 = white highlight, 1 = highlight tinted by whatever is behind the glass. */
  chroma?: number;
  /** Strength of the dark edge on the side facing away from the light. 0 turns it off. */
  shadow?: number;
}

/**
 * Options of a glass piece.
 *
 * Every option can arrive three ways, in order of precedence:
 *   1. code: `liquidGlass(el, { bezel: 32 })`, or an attribute on `<liquid-glass>`
 *   2. a CSS variable on the element or an ancestor: `--lg-bezel: 32px`
 *   3. the default
 * The variable is the option name in kebab-case with a `--lg-` prefix, and
 * `specular.angle` becomes `--lg-specular-angle`.
 */
export interface LiquidGlassOptions {
  /**
   * `auto` (the default) uses SVG refraction where the browser can do it and
   * the CSS fallback elsewhere; `svg` and `css` force one of them.
   */
  mode?: GlassMode;
  /** Width of the curved rim in px. Default 36. */
  bezel?: number;
  /** Height of the glass surface at the end of the rim in px. Thicker glass bends more. Default 24. */
  thickness?: number;
  /** Refractive index. Default 1.5. */
  ior?: number;
  /** Shape of the rim. Default "squircle". */
  profile?: Profile;
  /** Multiplier on the bending strength, applied without rebuilding the map. Default 1. */
  refraction?: number;
  /**
   * Corner radius of the shape in px, or `"auto"` (the default) to read the
   * element's own `border-top-left-radius`.
   */
  radius?: number | string;
  /** Background blur in px. Default 2. */
  blur?: number;
  /** Colour saturation of the backdrop. Default 1.4. */
  saturation?: number;
  /** Brightness of the backdrop. Default 1. */
  brightness?: number;
  /**
   * The 8-bit map value that should mean "no displacement". 127.5 is what the
   * SVG spec asks for. Chromium's compositor sends filter colours through the
   * display profile, which can move the real neutral point (137 on some
   * monitors); measure yours and set it here to keep the flat centre still.
   */
  neutral?: number;
  /**
   * Rim light. A number is shorthand for `{ opacity }`, `false` turns it off
   * (so does `--lg-specular: off`).
   */
  specular?: number | false | SpecularOptions;
  /** Map resolution in samples per CSS pixel. 1 is enough for smooth refraction. Default 1. */
  pixelRatio?: number;
}

/** Every option resolved to a validated value. `mode: "auto"` is settled by {@link resolveMode}. */
export interface ResolvedOptions {
  mode: GlassMode;
  bezel: number;
  thickness: number;
  ior: number;
  profile: Profile;
  refraction: number;
  /** Corner radius in px, already clamped to the element. */
  radius: number;
  blur: number;
  saturation: number;
  brightness: number;
  neutral: number;
  specular: Required<SpecularOptions> | null;
  pixelRatio: number;
}

const SPECULAR_DEFAULT = { angle: -60, elevation: 55, opacity: 0.5, shininess: 16, chroma: 0.6, shadow: 0.28 } as const;
const OFF = /^(?:off|none|false|0)$/i;

type Parse<T> = (raw: string) => T | undefined;

/** A number with its unit dropped: `px` on lengths, `deg` on the light angle. */
const number: Parse<number> = (raw) => {
  const n = Number(raw.replace(/(?:px|deg)$/i, "").trim());
  return Number.isFinite(n) ? n : undefined;
};
const percent = (of: number): Parse<number> => (raw) => {
  const m = /^\s*([\d.+-e]+)%\s*$/.exec(raw);
  return m ? (Number(m[1]) / 100) * of : number(raw);
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A value is taken from the JS options first, then a CSS variable, then the default. */
function pick<T>(js: T | undefined, css: string | undefined, parse: Parse<T>, fallback: T): T {
  if (js !== undefined) return js;
  if (css) {
    const parsed = parse(css);
    if (parsed !== undefined) return parsed;
  }
  return fallback;
}

function cssVar(style: CSSStyleDeclaration, name: string): string | undefined {
  const value = style.getPropertyValue(name).trim();
  return value || undefined;
}

/**
 * Effective corner radius. CSS resolves absolute lengths to px but keeps
 * percentages; both are handled, elliptical corners are reduced to the
 * smaller of their two radii.
 */
function parseRadius(raw: string, width: number, height: number): number | undefined {
  const [horizontal, vertical] = raw.trim().split(/\s*\/\s*|\s+/);
  if (!horizontal) return undefined;
  const a = percent(width)(horizontal);
  const b = vertical ? percent(height)(vertical) : a;
  if (a === undefined || b === undefined) return undefined;
  return Math.min(a, b);
}

export function resolveOptions(
  element: Element,
  options: LiquidGlassOptions,
  size: { width: number; height: number },
): ResolvedOptions {
  const style = getComputedStyle(element);
  const var_ = (name: string) => cssVar(style, `--lg-${name}`);

  const mode = pick(options.mode, var_("mode"), (raw): GlassMode | undefined => (raw === "svg" || raw === "css" ? raw : undefined), "auto");

  const jsSpecular = typeof options.specular === "object" ? options.specular : undefined;
  const cssSpecular = var_("specular");
  const specularOff = options.specular === false || options.specular === 0 || (cssSpecular !== undefined && OFF.test(cssSpecular));
  const specular: Required<SpecularOptions> | null = specularOff
    ? null
    : {
        angle: pick(jsSpecular?.angle, var_("specular-angle"), number, SPECULAR_DEFAULT.angle),
        elevation: clamp(pick(jsSpecular?.elevation, var_("specular-elevation"), number, SPECULAR_DEFAULT.elevation), 20, 80),
        opacity: clamp(
          pick(typeof options.specular === "number" ? options.specular : jsSpecular?.opacity, cssSpecular, number, SPECULAR_DEFAULT.opacity),
          0,
          1,
        ),
        shininess: Math.max(1, pick(jsSpecular?.shininess, var_("specular-shininess"), number, SPECULAR_DEFAULT.shininess)),
        chroma: clamp(pick(jsSpecular?.chroma, var_("specular-chroma"), number, SPECULAR_DEFAULT.chroma), 0, 1),
        shadow: clamp(pick(jsSpecular?.shadow, var_("specular-shadow"), number, SPECULAR_DEFAULT.shadow), 0, 1),
      };
  // an opacity that rounds to nothing is the same as no highlight at all
  const highlight = specular && specular.opacity > 0 ? specular : null;

  const shortest = Math.max(1, Math.min(size.width, size.height));
  const radiusOption = options.radius ?? var_("radius") ?? "auto";
  const radius =
    radiusOption === "auto"
      ? (parseRadius(style.borderTopLeftRadius, size.width, size.height) ?? 0)
      : typeof radiusOption === "number"
        ? radiusOption
        : (parseRadius(String(radiusOption), size.width, size.height) ?? 0);

  return {
    mode,
    bezel: clamp(pick(options.bezel, var_("bezel"), number, 36), 0, shortest / 2),
    thickness: clamp(pick(options.thickness, var_("thickness"), number, 24), 0, 400),
    ior: clamp(pick(options.ior, var_("ior"), number, 1.5), 1.01, 4),
    profile: toProfile(pick(options.profile, var_("profile"), (raw) => raw, undefined), "squircle"),
    refraction: clamp(pick(options.refraction, var_("refraction"), number, 1), 0, 3),
    radius: clamp(radius, 0, shortest / 2),
    blur: clamp(pick(options.blur, var_("blur"), number, 2), 0, 100),
    saturation: clamp(pick(options.saturation, var_("saturation"), number, 1.4), 0, 10),
    brightness: clamp(pick(options.brightness, var_("brightness"), number, 1), 0, 10),
    neutral: clamp(pick(options.neutral, var_("neutral"), number, 127.5), 1, 254),
    specular: highlight,
    pixelRatio: clamp(pick(options.pixelRatio, var_("pixel-ratio"), number, 1), 0.25, 3),
  };
}
