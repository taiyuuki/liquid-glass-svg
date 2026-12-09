// Playground wiring: sliders write CSS variables, the library reacts to them.
import "../src/auto";
import "../src/element";
import { filterCount, liquidGlass, supportsSvgBackdropFilter } from "../src/index";
import { renderMaps } from "../src/maps";
import { resolveOptions } from "../src/options";

// 3) imperative API: any existing element, no markup change needed
liquidGlass("#search");

const root = document.documentElement;
const PREVIEW = { width: 240, height: 132 };
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const displacementMap = document.getElementById("map-displacement") as HTMLImageElement;
const specularMap = document.getElementById("map-specular") as HTMLImageElement;
const status = [document.getElementById("status"), document.getElementById("status2")];
const controls = document.getElementById("controls") as HTMLElement;

const unitFor = (name: string) => (name === "bezel" || name === "thickness" || name === "blur" ? "px" : name === "specular-angle" ? "deg" : "");

function sync(input: HTMLInputElement | HTMLSelectElement): void {
  const name = input.name;
  const unit = unitFor(name);
  root.style.setProperty(`--lg-${name}`, `${input.value}${unit}`);
  const output = input.closest("label")?.querySelector("output");
  if (output) output.textContent = `${input.value}${unit}`;

  // what the filter is made of, for the current settings
  const o = resolveOptions(root, { radius: 28 }, PREVIEW);
  const maps = renderMaps(o, PREVIEW.width, PREVIEW.height);
  displacementMap.src = maps.displacement;
  specularMap.src = maps.specular ?? PIXEL;
  const engine = supportsSvgBackdropFilter() ? "可用" : "不可用，仅模糊回退";
  const text = `SVG 折射：${engine} · 存活滤镜 ${filterCount()} 个 · 位移范围 ±${(maps.scale / 2).toFixed(1)}px`;
  for (const el of status) if (el) el.textContent = text;
}

controls.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement | HTMLSelectElement;
  if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) sync(input);
});
for (const input of controls.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")) sync(input);

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-scene]")) {
  button.addEventListener("click", () => {
    const on = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(on));
    document.body.classList.toggle(button.dataset.scene ?? "", on);
  });
}

const toggle = document.querySelector<HTMLElement>(".switch");
const flip = () => toggle?.setAttribute("aria-checked", String(toggle.getAttribute("aria-checked") !== "true"));
toggle?.addEventListener("click", flip);
toggle?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    flip();
  }
});
