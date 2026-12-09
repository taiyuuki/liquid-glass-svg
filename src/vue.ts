import { defineComponent, h, onBeforeUnmount, onMounted, shallowRef, watch, type ObjectDirective, type PropType } from "vue";
import { getLiquidGlass, liquidGlass, type GlassMode, type LiquidGlassOptions, type LiquidGlass as LiquidGlassPiece, type Profile } from "./index";
import type { SpecularOptions } from "./options";

/** The option set as flat props: `specular.angle` becomes `specularAngle`. */
export const liquidGlassProps = {
  mode: { type: String as PropType<GlassMode>, default: undefined },
  bezel: { type: Number, default: undefined },
  thickness: { type: Number, default: undefined },
  ior: { type: Number, default: undefined },
  profile: { type: String as PropType<Profile>, default: undefined },
  refraction: { type: Number, default: undefined },
  radius: { type: [Number, String] as PropType<number | string>, default: undefined },
  blur: { type: Number, default: undefined },
  saturation: { type: Number, default: undefined },
  brightness: { type: Number, default: undefined },
  neutral: { type: Number, default: undefined },
  specular: { type: [Number, Boolean, Object] as PropType<number | false | SpecularOptions>, default: undefined },
  specularAngle: { type: Number, default: undefined },
  specularElevation: { type: Number, default: undefined },
  specularShininess: { type: Number, default: undefined },
  specularChroma: { type: Number, default: undefined },
  specularShadow: { type: Number, default: undefined },
  pixelRatio: { type: Number, default: undefined },
} as const;

function toOptions(p: Record<string, unknown>): LiquidGlassOptions {
  const options: LiquidGlassOptions = {};
  for (const key of ["mode", "profile", "radius"] as const) {
    if (p[key] !== undefined) options[key] = p[key] as never;
  }
  for (const key of ["bezel", "thickness", "ior", "refraction", "blur", "saturation", "brightness", "neutral", "pixelRatio"] as const) {
    const value = p[key];
    if (typeof value === "number") options[key] = value;
  }
  if (typeof p.specular === "number" || p.specular === false) options.specular = p.specular;
  const specular: Partial<SpecularOptions> = {};
  const pairs = [
    ["specularAngle", "angle"],
    ["specularElevation", "elevation"],
    ["specularShininess", "shininess"],
    ["specularChroma", "chroma"],
    ["specularShadow", "shadow"],
  ] as const;
  for (const [prop, key] of pairs) {
    const value = p[prop];
    if (typeof value === "number") specular[key] = value;
  }
  if (typeof p.specular === "object" && p.specular) Object.assign(specular, p.specular);
  if (Object.keys(specular).length) options.specular = { ...(options.specular as object | undefined), ...specular };
  return options;
}

/**
 * `<LiquidGlass>`: a div that turns its backdrop into liquid glass.
 *
 *   <LiquidGlass :bezel="32" radius="24">…</LiquidGlass>
 *
 * Props mirror the options. Unset props fall back to the `--lg-*` CSS
 * variables, then to the defaults, so a theme can live entirely in CSS.
 */
export const LiquidGlass = defineComponent({
  name: "LiquidGlass",
  props: liquidGlassProps,
  setup(props, { slots, attrs }) {
    const element = shallowRef<HTMLElement | null>(null);
    let glass: LiquidGlassPiece | null = null;

    onMounted(() => {
      glass = liquidGlass(element.value, toOptions(props as unknown as Record<string, unknown>));
    });
    onBeforeUnmount(() => glass?.destroy());
    watch(
      () => toOptions(props as unknown as Record<string, unknown>),
      (options) => glass?.setOptions(options),
    );

    return () => {
      const { radius } = props;
      // the element has to be clipped to the same shape the glass is computed for
      const borderRadius = typeof radius === "number" ? `${radius}px` : radius;
      return h(
        "div",
        {
          ...attrs,
          ref: element,
          class: ["liquid-glass", attrs.class],
          style: [attrs.style, borderRadius ? { borderRadius } : undefined],
        },
        slots.default?.(),
      );
    };
  },
});

/**
 * `v-liquid-glass` turns an existing element into glass, optionally with
 * options: `v-liquid-glass="{ bezel: 24 }"`.
 *
 * In Nuxt, register it from a client plugin. Nothing runs on the server.
 */
export const vLiquidGlass: ObjectDirective<HTMLElement, LiquidGlassOptions | undefined> = {
  mounted(element, binding) {
    liquidGlass(element, binding.value);
  },
  updated(element, binding) {
    if (binding.value !== binding.oldValue) getLiquidGlass(element)?.setOptions(binding.value ?? {});
  },
  beforeUnmount(element) {
    getLiquidGlass(element)?.destroy();
  },
};
