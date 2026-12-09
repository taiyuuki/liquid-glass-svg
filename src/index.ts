import { renderMaps, type GlassMaps } from "./maps";
import { RefCache, type Lease } from "./ref-cache";
import { resolveOptions, type LiquidGlassOptions, type ResolvedOptions } from "./options";
import { buildFilter, mountFilter } from "./svg";
import { setRule } from "./style";
import { resolveMode } from "./support";

export type { GlassMode, LiquidGlassOptions, SpecularOptions } from "./options";
export type { Profile } from "./optics";
export { supportsSvgBackdropFilter } from "./support";

/** A glass piece bound to an element. */
export interface LiquidGlass {
  readonly element: HTMLElement;
  /** `svg` is real refraction, `css` is the fallback. */
  readonly mode: "svg" | "css";
  /** Id of the SVG filter in use, shared by every piece with the same size and options. */
  readonly filterId: string | null;
  /** Re-read size and CSS variables. */
  refresh(): void;
  /** Merge new options into the current ones and rebuild. */
  update(options: LiquidGlassOptions): void;
  /** Throw the current options away, use exactly these, and rebuild. */
  setOptions(options: LiquidGlassOptions): void;
  /** Remove the effect, the filter reference and the observer. */
  destroy(): void;
}

interface FilterEntry {
  id: string;
  node: SVGFilterElement;
  maps: GlassMaps;
}

const instances = new WeakMap<Element, LiquidGlass>();
const live = new Set<GlassPiece>();
// filters are expensive to build, so pieces with the same size and settings share one
const filters = new RefCache<string, FilterEntry>((entry) => entry.node.remove());
let filterSeq = 0;
let styleSeq = 0;

/**
 * Options can arrive as CSS variables, and variables change at runtime: a
 * theme toggle on `<html>`, an inline `--lg-refraction` on hover, a class
 * that swaps them. None of that resizes the element, so watch for `style` and
 * `class` edits on the element and on the document roots, and re-read.
 */
let styleObserver: MutationObserver | null = null;
let refreshQueued = false;

function watchStyles(element: Element): void {
  if (typeof MutationObserver === "undefined") return;
  if (!styleObserver) {
    styleObserver = new MutationObserver(queueRefresh);
    // themes are switched on the document roots, usually by a class or inline variables
    for (const root of [document.documentElement, document.body]) {
      if (root) styleObserver.observe(root, { attributes: true, attributeFilter: ["style", "class"] });
    }
  }
  styleObserver.observe(element, { attributes: true, attributeFilter: ["style", "class"] });
}

function queueRefresh(): void {
  if (refreshQueued) return;
  refreshQueued = true;
  queueMicrotask(() => {
    refreshQueued = false;
    for (const piece of live) piece.refresh();
  });
}

function buildFilterEntry(o: ResolvedOptions, width: number, height: number): FilterEntry {
  const maps = renderMaps(o, width, height);
  const node = buildFilter({
    width,
    height,
    maps,
    blur: o.blur,
    saturation: o.saturation,
    brightness: o.brightness,
    specularChroma: o.specular?.chroma ?? 0,
  });
  const id = `liquid-glass-filter-${++filterSeq}`;
  node.setAttribute("id", id);
  mountFilter(node);
  return { id, node, maps };
}

function cacheKey(o: ResolvedOptions, width: number, height: number): string {
  return JSON.stringify([width.toFixed(2), height.toFixed(2), o]);
}

/**
 * `url(#id)` resolves against the document base, which a `<base href>` moves
 * off the page. In that case spell the filter URL out in full.
 */
function filterUrl(id: string): string {
  if (!document.querySelector("base[href]")) return `#${id}`;
  return `${location.href.split("#")[0]}#${id}`;
}

/** What browsers without SVG backdrop filters get: plain frosted glass. */
function frost(o: ResolvedOptions): string {
  const value = `blur(${o.blur}px) saturate(${o.saturation})`;
  return `-webkit-backdrop-filter:${value};backdrop-filter:${value};`;
}

class GlassPiece implements LiquidGlass {
  readonly element: HTMLElement;
  mode: "svg" | "css" = "css";
  filterId: string | null = null;

  private options: LiquidGlassOptions;
  private readonly observer: ResizeObserver | null = null;
  private readonly styleId: string;
  private lease: Lease<FilterEntry> | null = null;
  private filterKey: string | null = null;
  private css: string | null = null;
  private detachTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(element: HTMLElement, options: LiquidGlassOptions) {
    this.element = element;
    this.options = { ...options };
    this.styleId = `liquid-glass-${++styleSeq}`;
    // ResizeObserver reports once per frame, after layout: exactly when a rebuild is wanted
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(() => this.render());
      this.observer.observe(element);
    }
    instances.set(element, this);
    live.add(this);
    watchStyles(element);
    this.render();
  }

  /** Re-measure and re-read the options. Cheap when nothing changed: the same filter is reused. */
  refresh(): void {
    this.render();
  }

  update(options: LiquidGlassOptions): void {
    this.setOptions({ ...this.options, ...options });
  }

  setOptions(options: LiquidGlassOptions): void {
    this.options = { ...options };
    this.render();
  }

  destroy(): void {
    this.clearFilter();
    this.element.removeAttribute("data-liquid-glass-id");
    this.element.removeAttribute("data-liquid-glass-mode");
    this.observer?.disconnect();
    if (this.detachTimer !== null) clearTimeout(this.detachTimer);
    live.delete(this);
    instances.delete(this.element);
  }

  private clearFilter(): void {
    this.lease?.release();
    this.lease = null;
    this.filterKey = null;
    this.filterId = null;
    // a rule must never point at a filter that has been released
    if (this.css !== null) setRule(this.styleId, null);
    this.css = null;
  }

  /** Take the filter for `key`, letting go of the previous one. */
  private swapFilter(key: string, o: ResolvedOptions, width: number, height: number): FilterEntry {
    const lease = filters.acquire(key, () => buildFilterEntry(o, width, height));
    this.clearFilter();
    this.lease = lease;
    this.filterKey = key;
    return lease.value;
  }

  private apply(css: string, mode: "svg" | "css"): void {
    this.mode = mode;
    if (this.css !== css) {
      this.css = css;
      setRule(this.styleId, css);
    }
    this.element.setAttribute("data-liquid-glass-id", this.styleId);
    this.element.setAttribute("data-liquid-glass-mode", mode);
  }

  private render(): void {
    if (!this.element.isConnected) {
      // moving a node detaches it for a moment; only give up if it stays away
      this.clearFilter();
      this.detachTimer ??= setTimeout(() => {
        if (!this.element.isConnected) this.destroy();
      }, 1000);
      return;
    }
    if (this.detachTimer !== null) {
      clearTimeout(this.detachTimer);
      this.detachTimer = null;
    }
    const { width, height } = this.element.getBoundingClientRect();
    if (width < 1 || height < 1) {
      // hidden: nothing to show until the observer reports a real size
      this.clearFilter();
      return;
    }
    const o = resolveOptions(this.element, this.options, { width, height });
    const mode = resolveMode(o.mode);
    if (mode === "css") {
      this.clearFilter();
      this.apply(frost(o), "css");
      return;
    }

    const key = cacheKey(o, width, height);
    const entry = key === this.filterKey && this.lease ? this.lease.value : this.swapFilter(key, o, width, height);
    this.filterId = entry.id;
    // the fallback comes first: a browser that cannot parse the SVG reference keeps it
    const url = `url("${filterUrl(entry.id)}")`;
    this.apply(`${frost(o)}-webkit-backdrop-filter:${url};backdrop-filter:${url};`, "svg");
  }
}

/**
 * Turn an element into liquid glass.
 *
 * Does nothing on the server. Calling it again on the same element updates the
 * existing piece instead of creating a second one.
 *
 * @param target a CSS selector or an element
 * @param options per-element options; CSS variables (`--lg-*`) fill the gaps
 * @returns the piece, or `null` when the target was not found
 */
export function liquidGlass(target: string | Element | null | undefined, options: LiquidGlassOptions = {}): LiquidGlass | null {
  if (typeof document === "undefined") return null;
  const element = typeof target === "string" ? document.querySelector(target) : (target ?? null);
  if (!element) return null;
  const existing = instances.get(element);
  if (existing) {
    existing.update(options);
    return existing;
  }
  return new GlassPiece(element as HTMLElement, options);
}

/** The piece bound to an element, if any. */
export function getLiquidGlass(element: Element): LiquidGlass | null {
  return instances.get(element) ?? null;
}

/** Number of SVG filters currently alive (pieces that share settings share a filter). */
export function filterCount(): number {
  return filters.size;
}
