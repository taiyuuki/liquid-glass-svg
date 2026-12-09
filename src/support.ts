import type { GlassMode } from "./options";

/**
 * Whether this browser renders SVG filters through `backdrop-filter`.
 *
 * Only Chromium does (WebKit bug 245510 is still open; Firefox parses the
 * value and draws nothing). `@supports` and `CSS.supports` cannot tell: both
 * answer yes in Firefox. So the engine is what has to be identified.
 */
export function supportsSvgBackdropFilter(): boolean {
  if (typeof navigator === "undefined") return false;
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  if (brands?.length) return brands.some(({ brand }) => brand === "Chromium");
  // no client hints: look for a real "Chrome/" token (also matches HeadlessChrome)
  return /(?:^|[^a-z])chrome\/\d+/i.test(navigator.userAgent);
}

/** Turn `auto` into a concrete mode. */
export function resolveMode(mode: GlassMode): Exclude<GlassMode, "auto"> {
  if (mode !== "auto") return mode;
  return supportsSvgBackdropFilter() ? "svg" : "css";
}
