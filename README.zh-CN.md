# liquid-glass-svg

简体中文 | [English](README.md)

用 SVG 位移图（`feDisplacementMap`）实现的液态玻璃效果，用轮廓光实现高光。零依赖。

![演示页截图](docs/demo.png)

**[在线演示](https://taiyuuki.github.io/liquid-glass-svg/)**（需 Chromium 内核浏览器）——含 Playground、定量验证、中性点校准三个页面。

```bash
pnpm install
pnpm dev        # 演示页 http://127.0.0.1:5173/
pnpm test       # 光学与几何的单元测试（不依赖浏览器）
pnpm typecheck
pnpm build      # 产出 dist/
```

演示站里的三个页面：

| 路径          | 用途                                               |
| ------------- | -------------------------------------------------- |
| `/`           | Playground：滑杆实时调整，含位移图与轮廓光遮罩预览 |
| `/verify/`    | 定量验证：已知位置的标记线穿过三种形状的玻璃       |
| `/calibrate/` | 校准：用肉眼读出你这台显示器的中性点               |

## 原理

1. **描述玻璃表面**。一个函数 `f(x)` 给出离边缘 `x`（0 → 1）处玻璃的高度。内置四种轮廓：`squircle`（Apple 同款）、`circle`、`concave`、`lip`。
2. **用斯涅尔定律算偏折**。入射光垂直于背景，在表面折射一次后落到背景上。表面倾角等于入射角，于是在离边缘 `x` 处：

   ```
   sinIn = 斜率 / √(1 + 斜率²)        sinOut = sinIn / 折射率
   横向偏移 = 厚度 × 高度 × (cosOut − cosIn / 折射率) × sinIn / (sinIn² / 折射率 + cosOut × cosIn)
   ```

   结果只跟"离边缘多远"有关，所以先采样成一张查找表，再沿整个边框复用。

3. **把偏折铺成矢量场**。用圆角矩形的距离场：每个像素得到"离边缘多远"和"朝哪个方向"。圆形和胶囊只是它的特例，所以任意尺寸、任意圆角共用一套代码。
4. **编码成位移图**。X 分量写进 R 通道，Y 分量写进 G 通道，整体按最大偏移归一化。`feDisplacementMap` 的真实位移是 `scale × (通道值 / 255 − 0.5)`，范围是 `±scale / 2`。
5. **轮廓光**。按 Blinn-Phong 算每个像素的表面法线与光线的夹角，得到高光遮罩；背光一侧再生成一条暗边。两者打包进同一张图，最后在滤镜链里叠加。

最终的滤镜链：`背景 → 位移折射 → 模糊 → 饱和度/亮度 → 叠加轮廓光`，再通过 `backdrop-filter: url(#id)` 挂到元素上。

## 集成

四种方式可以混用，底层是同一套。

### 1. Web Component

```html
<script type="module">
  import "liquid-glass-svg/element";
</script>

<liquid-glass bezel="32" thickness="20" style="--lg-radius: 24px">
  <button>按钮</button>
</liquid-glass>
```

每个选项都对应一个属性（驼峰转短横线，如 `specular-angle`）。圆角直接读元素自己的 `border-radius`，用普通 CSS 就能改形状；`border-radius: 50%` 就是圆形玻璃。

### 2. 一个属性，不改动现有结构

```html
<script type="module">
  import "liquid-glass-svg/auto";
</script>

<nav data-liquid-glass>…</nav>
<div data-liquid-glass='{"bezel": 24, "profile": "lip"}'>…</div>
```

导入即生效，会持续监听后续插入的元素。

### 3. 命令式

```ts
import { liquidGlass } from "liquid-glass-svg";

const glass = liquidGlass("#sidebar", { bezel: 32, specular: { angle: -60 } });

glass.update({ refraction: 1.4 }); // 合并新选项
glass.refresh(); // 重新读取尺寸和 CSS 变量
glass.destroy(); // 彻底移除
```

### 4. Vue

```ts
import { LiquidGlass, vLiquidGlass } from "liquid-glass-svg/vue";

app.directive("liquid-glass", vLiquidGlass);
```

```vue
<template>
  <LiquidGlass :bezel="32" radius="24">…</LiquidGlass>
  <div v-liquid-glass="{ bezel: 24 }">…</div>
</template>
```

四个入口都可以在服务端直接导入，不会碰 `document`；组件只在 `onMounted` 里做事。Nuxt 里用一个插件注册指令和组件：

```ts
// plugins/liquid-glass.ts
import { LiquidGlass, vLiquidGlass } from "liquid-glass-svg/vue";

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.directive("liquid-glass", vLiquidGlass);
  nuxtApp.vueApp.component("LiquidGlass", LiquidGlass);
});
```

想在模板里直接写 `<liquid-glass>` 标签的话，要告诉 Vue 的模板编译器这是自定义元素：

```ts
// nuxt.config.ts
vue: {
  template: {
    compilerOptions: {
      isCustomElement: (tag) => tag === "liquid-glass";
    }
  }
}
```

### 主题：CSS 变量

每个选项都能用 CSS 变量提供，适合把整套玻璃做成主题：

```css
:root {
  --lg-bezel: 36px;
  --lg-thickness: 24px;
  --lg-ior: 1.5;
  --lg-blur: 2px;
  --lg-saturation: 1.4;
  --lg-specular: 0.5;
  --lg-specular-angle: -60deg;
}
```

优先级：**代码/属性 > CSS 变量 > 默认值**。变量在运行时变化（切换主题、`<html>` 上的内联变量、元素自身 `class` 或 `style` 变化）会自动重建，不需要手动调用 `refresh()`。

## 选项

| 选项                 | CSS 变量                  | 默认       | 说明                                                 |
| -------------------- | ------------------------- | ---------- | ---------------------------------------------------- |
| `bezel`              | `--lg-bezel`              | `36`       | 弧形边缘的宽度（px）                                 |
| `thickness`          | `--lg-thickness`          | `24`       | 边缘末端玻璃的厚度（px），越厚折得越厉害             |
| `ior`                | `--lg-ior`                | `1.5`      | 折射率                                               |
| `profile`            | `--lg-profile`            | `squircle` | `squircle` / `circle` / `concave` / `lip`            |
| `refraction`         | `--lg-refraction`         | `1`        | 折射强度倍率，不重建位移图                           |
| `radius`             | `--lg-radius`             | `auto`     | 圆角；`auto` 读取元素自身的 `border-top-left-radius` |
| `blur`               | `--lg-blur`               | `2`        | 背景模糊（px）                                       |
| `saturation`         | `--lg-saturation`         | `1.4`      | 背景饱和度                                           |
| `brightness`         | `--lg-brightness`         | `1`        | 背景亮度                                             |
| `specular`           | `--lg-specular`           | `0.5`      | 轮廓光强度；`false` / `off` 关闭                     |
| `specular.angle`     | `--lg-specular-angle`     | `-60`      | 光源方向（度）。0 = 右，90 = 下，−90 = 上            |
| `specular.elevation` | `--lg-specular-elevation` | `55`       | 光源高度（度）                                       |
| `specular.shininess` | `--lg-specular-shininess` | `16`       | 越大高光越细                                         |
| `specular.chroma`    | `--lg-specular-chroma`    | `0.6`      | 0 = 纯白高光，1 = 完全取背景的颜色                   |
| `specular.shadow`    | `--lg-specular-shadow`    | `0.28`     | 背光一侧暗边的强度                                   |
| `neutral`            | `--lg-neutral`            | `127.5`    | "零位移"对应的 8 位通道值，见下文校准                |
| `mode`               | `--lg-mode`               | `auto`     | `auto` / `svg` / `css`                               |
| `pixelRatio`         | `--lg-pixel-ratio`        | `1`        | 位移图每个 CSS 像素的采样数                          |

## 浏览器支持

SVG 滤镜作为 `backdrop-filter` 目前**只有 Chromium 内核能渲染**。据 [MDN 兼容性数据的讨论](https://github.com/mdn/browser-compat-data/issues/24110)和仍然开着的 [WebKit bug 245510](https://bugs.webkit.org/show_bug.cgi?id=245510)，Safari 不支持，Firefox 则是能解析、`@supports` 也返回真，但什么都不画。所以：

- Chromium（Chrome、Edge、Brave、Electron）：完整的折射 + 轮廓光。
- 其他浏览器：自动退回到 `backdrop-filter: blur() saturate()` 的磨砂玻璃；`<liquid-glass>` 还会补一对内阴影描边来模拟轮廓光。

判断依据是浏览器引擎而不是 `CSS.supports`，正是为了避开上面说的 Firefox 误报。想预览回退效果，把 `mode` 设成 `css`。

### 校准中性点

玻璃的平坦中心应该完全不移动背景。如果你在 Chromium 里看到中心内容相对外面有轻微错位，说明这台显示器的色彩配置挪动了中性点：

1. 打开 `/calibrate/`，找到红线笔直穿过方框的那一行，记下 `R` 的值。
2. 设置 `--lg-neutral: <那个值>`（规范值是 127.5；本机的外接显示器实测约 137）。

## 已知限制

- 位移图与元素尺寸绑定。尺寸变化会自动重建（`ResizeObserver`），但每次重建都要重新栅格化和编码 PNG，大块玻璃上约几毫秒到几十毫秒。尺寸与设置完全相同的元素共用同一个滤镜。
- 页面里有 `<base href>` 时，`url(#id)` 会被解析到别处。库里检测到这种情况会改写成绝对地址，但 SPA 路由切换后需要调用一次 `refresh()`。
- 轮廓光遮罩里的暗边同样经过显示器的色彩变换，强度曲线可能有细微出入，只影响观感，不影响位置。
- 这是实验性技术。正式产品里请把折射当作渐进增强，确保回退效果也拿得出手。

## 目录

```
src/
  optics.ts     表面轮廓、斯涅尔折射、位移查找表
  geometry.ts   圆角矩形距离场
  maps.ts       位移图与轮廓光图的栅格化
  svg.ts        滤镜链的构建
  options.ts    选项、CSS 变量解析与校验
  ref-cache.ts  按设置共享滤镜的引用计数缓存
  index.ts      liquidGlass() 与元素绑定
  auto.ts       data-liquid-glass 自动增强
  element.ts    <liquid-glass>
  vue.ts        Vue 组件与指令
demo/           演示、验证、校准三个页面
test/           单元测试（光学、几何、共享缓存）
```

## 许可

[MIT](LICENSE)
