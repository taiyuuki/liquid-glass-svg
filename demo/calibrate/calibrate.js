// Builds one row per candidate value. Each row shifts its backdrop sideways by
// scale × (channel / 255 − 0.5) as the browser really computes it, so the row
// where the reference line stays put reveals this display's true neutral point.
const NS = "http://www.w3.org/2000/svg";
const WIDTH = 400;
const HEIGHT = 30;
// 400 px of range: one channel level moves the line by about 1.6 px, easy to see
const SCALE = 400;
const FROM = 108;
const TO = 150;
const STEP = 2;

const board = document.querySelector(".board");
const defs = document.getElementById("defs");

for (let value = FROM; value <= TO; value += STEP) {
  const filter = document.createElementNS(NS, "filter");
  for (const [key, attr] of Object.entries({
    id: `shift-${value}`,
    x: 0,
    y: 0,
    width: WIDTH,
    height: HEIGHT,
    filterUnits: "userSpaceOnUse",
    primitiveUnits: "userSpaceOnUse",
    "color-interpolation-filters": "sRGB",
  })) {
    filter.setAttribute(key, String(attr));
  }
  const flood = document.createElementNS(NS, "feFlood");
  flood.setAttribute("flood-color", `rgb(${value},128,0)`);
  flood.setAttribute("result", "map");
  const displacement = document.createElementNS(NS, "feDisplacementMap");
  for (const [key, attr] of Object.entries({ in: "SourceGraphic", in2: "map", scale: SCALE, xChannelSelector: "R", yChannelSelector: "G" })) {
    displacement.setAttribute(key, String(attr));
  }
  filter.append(flood, displacement);
  defs.append(filter);

  const row = document.createElement("div");
  row.className = "row";
  const label = document.createElement("span");
  label.textContent = `R = ${value}${value === 128 ? "（规范值 127.5）" : ""}`;
  const glass = document.createElement("div");
  glass.style.backdropFilter = `url(#shift-${value})`;
  row.append(label, glass);
  board.append(row);
}

if (!/(?:^|[^a-z])chrome\/\d+/i.test(navigator.userAgent)) {
  document.body.classList.add("unsupported");
}
