# liquid-glass-svg

[![npm](https://img.shields.io/npm/v/liquid-glass-svg)](https://www.npmjs.com/package/liquid-glass-svg)
[![Deploy demo](https://github.com/taiyuuki/liquid-glass-svg/actions/workflows/deploy-demo.yml/badge.svg)](https://github.com/taiyuuki/liquid-glass-svg/actions/workflows/deploy-demo.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Apple-style Liquid Glass for the web: real edge refraction plus a specular rim light, built on SVG displacement maps (`feDisplacementMap`). Zero dependencies, framework agnostic.

![Liquid Glass playground](docs/demo.png)

**[Live demo](https://taiyuuki.github.io/liquid-glass-svg/)** — a playground, a quantitative verification page, and a display-neutral-point calibrator. Refraction requires a Chromium-based browser; everything else falls back to frosted glass automatically.

简体中文文档：[README.zh-CN.md](README.zh-CN.md)

## Install

```bash
npm install liquid-glass-svg
```

## Usage

Four interchangeable entry points share the same engine. Every option can also come from a CSS variable (`--lg-*`), and options given in code or attributes take precedence.

```html
<!-- 1. Auto: one attribute, no markup changes. Watches the DOM. -->
<script type="module">
  import "liquid-glass-svg/auto";
</script>

<nav data-liquid-glass>…</nav>
<div data-liquid-glass='{"bezel": 24, "profile": "lip"}'>…</div>
```

```html
<!-- 2. Web component: attributes map to options. -->
<script type="module">
  import "liquid-glass-svg/element";
</script>

<liquid-glass bezel="32" thickness="20"><!-- border-radius shapes the glass -->
  <button>Go</button>
</liquid-glass>
```

```ts
// 3. Imperative
import { liquidGlass } from "liquid-glass-svg";

const glass = liquidGlass("#sidebar", { bezel: 32, specular: { angle: -60 } });
glass.update({ refraction: 1.4 }); // merge options
glass.refresh();                   // re-read size and CSS variables
glass.destroy();
```

```ts
// 4. Vue 3 (component + directive; SSR-safe)
import { LiquidGlass, vLiquidGlass } from "liquid-glass-svg/vue";

app.component("LiquidGlass", LiquidGlass);
app.directive("liquid-glass", vLiquidGlass);
```

## Options

| Option              | CSS variable          | Default    | Description                                     |
| ------------------- | --------------------- | ---------- | ----------------------------------------------- |
| `bezel`             | `--lg-bezel`          | `36`       | Width of the curved edge (px)                   |
| `thickness`         | `--lg-thickness`      | `24`       | Glass thickness at the edge — more refraction   |
| `ior`               | `--lg-ior`            | `1.5`      | Index of refraction                             |
| `profile`           | `--lg-profile`        | `squircle` | `squircle` / `circle` / `concave` / `lip`       |
| `refraction`        | `--lg-refraction`     | `1`        | Refraction strength multiplier (no map rebuild) |
| `radius`            | `--lg-radius`         | `auto`     | Corner radius; `auto` reads `border-radius`     |
| `blur`              | `--lg-blur`           | `2`        | Background blur (px)                            |
| `saturation`        | `--lg-saturation`     | `1.4`      | Background saturation                           |
| `specular`          | `--lg-specular`       | `0.5`      | Rim-light intensity; `false` disables           |
| `specular.angle`    | `--lg-specular-angle` | `-60`      | Light direction in degrees (0 = right)          |
| `specular.shadow`   | `--lg-specular-shadow`| `0.28`     | Dark rim on the side facing away from the light |
| `mode`              | `--lg-mode`           | `auto`     | `auto` / `svg` / `css` (force the fallback)     |

Plus `brightness`, `specular.elevation`, `specular.shininess`, `specular.chroma`, `neutral` (display calibration), and `pixelRatio` — see the [Chinese docs](README.zh-CN.md#选项) for the full list.

## How it works

1. A surface profile `f(x)` describes glass height from the edge inward (Snell's law turns it into a per-distance deflection lookup table).
2. The rounded-rect distance field spreads that deflection into a 2D vector field — circles and pills are just special cases, so any size and corner radius share one code path.
3. The field is encoded into an RGB displacement map (X → R, Y → G) and driven through `feDisplacementMap` in a `backdrop-filter: url(#id)` filter chain: **displace → blur → saturate → composite rim light**.
4. A second Blinn-Phong mask draws the specular rim and its counter-shadow. Elements with identical size and settings share one filter; `ResizeObserver` rebuilds on resize.

## Browser support

SVG filters as `backdrop-filter` currently render **only in Chromium**. Detection is engine-based, not `CSS.supports`-based (Firefox parses it and reports support without drawing). Other engines get `backdrop-filter: blur() saturate()` frosted glass, and the web component adds inset shadows to mimic the rim light.

## Development

```bash
pnpm install
pnpm dev        # playground at http://127.0.0.1:5173/
pnpm test       # optics/geometry unit tests, no browser needed
pnpm typecheck
pnpm build      # library → dist/
```

## License

[MIT](LICENSE)
