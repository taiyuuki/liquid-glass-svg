import type { GlassMaps } from "./maps";

const SVG_NS = "http://www.w3.org/2000/svg";
type Attrs = Record<string, string | number>;

function svg<K extends keyof SVGElementTagNameMap>(name: K, attrs: Attrs, parent?: Element): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  parent?.appendChild(node);
  return node;
}

let host: SVGSVGElement | null = null;

/**
 * The hidden `<svg>` that owns every filter. It lives in the light DOM on
 * purpose: `url(#id)` in a stylesheet resolves against the document, so
 * filters defined inside a shadow root would not be found.
 */
function filterHost(): SVGSVGElement {
  if (!host?.isConnected) {
    host = svg("svg", { "aria-hidden": "true" });
    host.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
    (document.body ?? document.documentElement).append(host);
  }
  return host;
}

export interface FilterSpec {
  width: number;
  height: number;
  maps: GlassMaps;
  blur: number;
  saturation: number;
  brightness: number;
  /** 0 = white highlight, 1 = highlight tinted by the backdrop. */
  specularChroma: number;
}

/**
 * Build the `<filter>` for one glass piece:
 *
 *   backdrop → displaced by the map → blurred → tinted → rim light composited on top
 *
 * The filter region is the element's border box in its own user space, so the
 * maps are addressed from the element's top-left corner.
 */
export function buildFilter(spec: FilterSpec): SVGFilterElement {
  const { width, height } = spec;
  const filter = svg("filter", {
    x: 0,
    y: 0,
    width,
    height,
    filterUnits: "userSpaceOnUse",
    primitiveUnits: "userSpaceOnUse",
    // keep channel values as authored; the default, linearRGB, would distort the map
    "color-interpolation-filters": "sRGB",
  });
  const image = (href: string, result: string) =>
    svg("feImage", { href, x: 0, y: 0, width, height, preserveAspectRatio: "none", result }, filter);

  image(spec.maps.displacement, "map");
  svg("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: spec.maps.scale, xChannelSelector: "R", yChannelSelector: "G", result: "refracted" }, filter);
  let stage = "refracted";

  if (spec.blur > 0) {
    svg("feGaussianBlur", { in: stage, stdDeviation: spec.blur, result: "soft" }, filter);
    stage = "soft";
  }
  if (spec.saturation !== 1) {
    svg("feColorMatrix", { in: stage, type: "saturate", values: spec.saturation, result: "tinted" }, filter);
    stage = "tinted";
  }
  if (spec.brightness !== 1) {
    const transfer = svg("feComponentTransfer", { in: stage, result: "lit" }, filter);
    for (const channel of ["R", "G", "B"] as const) {
      svg(`feFunc${channel}` as "feFuncR", { type: "linear", slope: spec.brightness }, transfer);
    }
    stage = "lit";
  }

  if (spec.maps.specular) {
    image(spec.maps.specular, "rim-light");
    // the rim-light image is two masks in one: red is the highlight, blue the shaded edge
    svg("feColorMatrix", { in: "rim-light", type: "matrix", values: "0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 1 0 0 0 0", result: "highlight" }, filter);
    // highlight colour: white mixed with a more saturated version of what the glass shows
    svg("feColorMatrix", { in: stage, type: "saturate", values: 3, result: "highlight-tint" }, filter);
    svg("feFlood", { "flood-color": "#fff", result: "highlight-white" }, filter);
    svg(
      "feComposite",
      { in: "highlight-white", in2: "highlight-tint", operator: "arithmetic", k1: 0, k2: 1 - spec.specularChroma, k3: spec.specularChroma, k4: 0, result: "highlight-color" },
      filter,
    );
    // keep the colour only where the mask has alpha, then lay it over the glass
    svg("feComposite", { in: "highlight-color", in2: "highlight", operator: "in", result: "highlight-rim" }, filter);
    svg("feComposite", { in: "highlight-rim", in2: stage, operator: "over", result: "lit" }, filter);
    // blue becomes a black image with that alpha: the shaded edge opposite the light
    svg("feColorMatrix", { in: "rim-light", type: "matrix", values: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0", result: "shade-mask" }, filter);
    svg("feComposite", { in: "shade-mask", in2: "lit", operator: "over" }, filter);
  }
  return filter;
}

export function mountFilter(node: SVGFilterElement): void {
  filterHost().append(node);
}
