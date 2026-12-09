import { getLiquidGlass, liquidGlass, type LiquidGlassOptions } from "./index";

const SELECTOR = "[data-liquid-glass]";

/** Options can ride along as JSON: `<div data-liquid-glass='{"bezel": 24}'>`. */
function optionsFrom(node: Element): LiquidGlassOptions {
  const raw = node.getAttribute("data-liquid-glass")?.trim();
  if (!raw?.startsWith("{")) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? (parsed as LiquidGlassOptions) : {};
  } catch {
    return {};
  }
}

function enhance(scope: Element): void {
  if (scope.matches(SELECTOR)) liquidGlass(scope, optionsFrom(scope));
  for (const node of scope.querySelectorAll(SELECTOR)) liquidGlass(node, optionsFrom(node));
}

/**
 * Enhance every `[data-liquid-glass]` element under `root` and keep doing so
 * as nodes are added or their options change. Returns a function that stops
 * watching.
 */
export function enhanceAll(root: ParentNode = document): () => void {
  if (typeof document === "undefined") return () => {};
  const scope = root instanceof Element ? root : document.documentElement;
  enhance(scope);
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes") {
        // attributes are the whole option set, so an edit replaces rather than merges
        const target = record.target as Element;
        const piece = getLiquidGlass(target);
        if (piece) piece.setOptions(optionsFrom(target));
        else liquidGlass(target, optionsFrom(target));
      } else {
        for (const node of record.addedNodes) if (node instanceof Element) enhance(node);
      }
    }
  });
  observer.observe(scope, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-liquid-glass"] });
  return () => observer.disconnect();
}

let stopWatching: (() => void) | null = null;

/** Watch the whole document. Safe to call more than once. */
export function start(root?: ParentNode): () => void {
  stopWatching ??= enhanceAll(root);
  return stopWatching;
}

export function stop(): void {
  stopWatching?.();
  stopWatching = null;
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => start(), { once: true });
  } else {
    start();
  }
}
