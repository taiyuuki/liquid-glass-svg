import { liquidGlass, type GlassMode, type LiquidGlass, type LiquidGlassOptions, type Profile } from "./index";
import type { SpecularOptions } from "./options";
import { injectBase } from "./style";

type Reader = (value: string, options: LiquidGlassOptions) => void;

const number =
  (key: "bezel" | "thickness" | "ior" | "refraction" | "blur" | "saturation" | "brightness" | "neutral" | "pixelRatio"): Reader =>
  (value, options) => {
    options[key] = Number(value);
  };
const leaf =
  (key: keyof SpecularOptions): Reader =>
  (value, options) => {
    const current = typeof options.specular === "object" ? options.specular : {};
    options.specular = { ...current, [key]: Number(value) };
  };

/** Attribute name → how it feeds the options. kebab-case, minus any prefix. */
const ATTRIBUTES: Record<string, Reader> = {
  mode: (value, options) => {
    options.mode = value.trim() as GlassMode;
  },
  profile: (value, options) => {
    options.profile = value.trim() as Profile;
  },
  radius: (value, options) => {
    options.radius = value.trim();
  },
  bezel: number("bezel"),
  thickness: number("thickness"),
  ior: number("ior"),
  refraction: number("refraction"),
  blur: number("blur"),
  saturation: number("saturation"),
  brightness: number("brightness"),
  neutral: number("neutral"),
  "pixel-ratio": number("pixelRatio"),
  specular: (value, options) => {
    options.specular = /^(?:off|none|false)$/i.test(value.trim()) ? false : Number(value);
  },
  "specular-angle": leaf("angle"),
  "specular-elevation": leaf("elevation"),
  "specular-shininess": leaf("shininess"),
  "specular-chroma": leaf("chroma"),
  "specular-shadow": leaf("shadow"),
};

/**
 * `<liquid-glass>`: a block that turns its backdrop into liquid glass.
 *
 *   <liquid-glass bezel="32" thickness="20">
 *     <button>…</button>
 *   </liquid-glass>
 *
 * Every option is also an attribute (camelCase → kebab-case). The corner
 * radius comes from the element's `border-radius`, so plain CSS shapes it.
 * Settings can also arrive as CSS variables (`--lg-bezel` …), which makes
 * themes possible without touching the markup.
 */
export interface LiquidGlassElement extends HTMLElement {
  /** Merge options into the ones read from the attributes. */
  update(options?: LiquidGlassOptions): void;
  /** Use exactly these options, forgetting the attributes. */
  setOptions(options: LiquidGlassOptions): void;
  /** Re-read size and CSS variables. */
  refresh(): void;
}

declare global {
  interface HTMLElementTagNameMap {
    "liquid-glass": LiquidGlassElement;
  }
}

/** Register the element under `tag`. Does nothing on the server. */
export function defineLiquidGlass(tag = "liquid-glass"): void {
  if (typeof customElements === "undefined") return;
  if (customElements.get(tag)) return;

  // Declared in here on purpose: `extends HTMLElement` is evaluated where the
  // class is written, and that must not happen on the server.
  class LiquidGlassElementImpl extends HTMLElement implements LiquidGlassElement {
    private glass: LiquidGlass | null = null;
    private queued = false;

    static get observedAttributes(): string[] {
      return Object.keys(ATTRIBUTES);
    }

    connectedCallback(): void {
      this.glass = liquidGlass(this, this.read());
    }

    disconnectedCallback(): void {
      this.glass?.destroy();
      this.glass = null;
    }

    attributeChangedCallback(): void {
      // several attributes often change together: read them once, after the batch
      if (!this.glass || this.queued) return;
      this.queued = true;
      queueMicrotask(() => {
        this.queued = false;
        this.glass?.setOptions(this.read());
      });
    }

    update(options: LiquidGlassOptions = {}): void {
      this.glass?.update(options);
    }

    setOptions(options: LiquidGlassOptions): void {
      this.glass?.setOptions(options);
    }

    refresh(): void {
      this.glass?.refresh();
    }

    private read(): LiquidGlassOptions {
      const options: LiquidGlassOptions = {};
      for (const [name, read] of Object.entries(ATTRIBUTES)) {
        const value = this.getAttribute(name);
        if (value !== null) read(value, options);
      }
      return options;
    }
  }

  customElements.define(tag, LiquidGlassElementImpl);
}

// Defaults live in CSS, wrapped in :where() so that any page rule overrides them.
injectBase(":where(liquid-glass)", "box-sizing:border-box;border-radius:var(--lg-radius,24px)");
// block by default; add the `inline` attribute to keep it in the text flow
injectBase(":where(liquid-glass:not([inline]))", "display:block");
// without SVG backdrop filters a pair of inset shadows stands in for the rim light
injectBase(
  ":where(liquid-glass[data-liquid-glass-mode='css'])",
  "box-shadow:inset -1px -1px 1px rgba(255,255,255,var(--lg-fallback-rim,.45)),inset 1px 1px 1px rgba(255,255,255,.18)",
);

defineLiquidGlass();
