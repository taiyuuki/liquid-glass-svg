/**
 * One `<style>` element carries everything the library injects: optional base
 * styles (the defaults of `<liquid-glass>`) and one rule per glass element.
 */
type Rule = [selector: string, css: string];

let sheet: HTMLStyleElement | null = null;
const base: Rule[] = [];
const rules = new Map<string, string>();

function flush(): void {
  if (!sheet) return;
  sheet.textContent = [...base, ...rules].map(([selector, css]) => `${selector}{${css}}`).join("\n");
}

function styleElement(): HTMLStyleElement {
  if (!sheet?.isConnected) {
    sheet = document.createElement("style");
    sheet.dataset.liquidGlass = "";
    (document.head ?? document.documentElement).append(sheet);
    flush();
  }
  return sheet;
}

/** Add a static stylesheet once. */
export function injectBase(selector: string, css: string): void {
  base.push([selector, css]);
  flush();
}

/** Set (or, with `null`, remove) the rule that styles one glass element. */
export function setRule(id: string, css: string | null): void {
  const selector = `[data-liquid-glass-id="${id}"]`;
  if (css === null) rules.delete(selector);
  else rules.set(selector, css);
  if (css !== null) styleElement();
  flush();
}
