import { describe, expect, it } from "vitest";
// Vitest blanks .css imports (even ?raw), and @types/node is not installed, so read the files
// through the runtime's own fs module (named at run time so tsc does not need its types).
type Fs = { readFileSync(path: URL, enc: "utf8"): string };
const fs = (await import(/* @vite-ignore */ ["node", "fs"].join(":"))) as Fs;
const sourceOf = (name: string) => fs.readFileSync(new URL(name, import.meta.url), "utf8");
const denseSource = sourceOf("./coach-dense.css");
const goMain = sourceOf("../main.tsx");

function denseCss(): string {
  return denseSource.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Every rule's selector list, skipping @-rule wrappers and @font-face. */
function selectorLists(css: string): string[] {
  const out: string[] = [];
  const re = /([^{}]+)\{/g;
  let m: RegExpExecArray | null;
  let prevEnd = 0;
  while ((m = re.exec(css))) {
    const text = css.slice(prevEnd, m.index + m[1].length).split(/[{}]/).pop() ?? "";
    prevEnd = m.index + m[0].length;
    const sel = text.trim();
    if (sel.startsWith("@")) continue;
    out.push(sel);
  }
  return out;
}

/** The body of the first rule whose selector is exactly `selector`, within `css`. */
function ruleBody(css: string, selector: string): string {
  const at = css.indexOf(selector + " {");
  if (at < 0) throw new Error("no rule " + selector);
  const open = css.indexOf("{", at);
  const close = css.indexOf("}", open);
  return css.slice(open + 1, close);
}

/** The inside of the light-mode @media block. */
function lightMedia(css: string): string {
  const at = css.indexOf("@media (prefers-color-scheme: light)");
  if (at < 0) throw new Error("no light media block");
  let depth = 0;
  for (let i = css.indexOf("{", at); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(css.indexOf("{", at) + 1, i);
  }
  throw new Error("unbalanced light media block");
}

function colours(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--d-[a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2].toLowerCase();
  return out;
}

function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("dense CSS guards", () => {
  it("denseCssIsScopedToNewVersion", () => {
    const lists = selectorLists(denseCss());
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      for (const sel of list.split(",")) expect(sel.trim().startsWith(".coach-v2")).toBe(true);
    }
  });

  it("goPageDoesNotLoadDenseOrInter", () => {
    const main = goMain;
    expect(main).not.toContain("coach-dense.css");
    expect(main).not.toContain("fontsource");
  });

  it("densePaletteContrast", () => {
    const css = denseCss();
    const light = lightMedia(css);
    const palettes: Record<string, Record<string, string>> = {
      "A dark": colours(ruleBody(css, ".coach-v2")),
      "B dark": colours(ruleBody(css, '.coach-v2[data-colours="b"]')),
      "A light": colours(ruleBody(light, ".coach-v2")),
      "B light": colours(ruleBody(light, '.coach-v2[data-colours="b"]')),
    };
    // Light blocks only restate the colours; layer them over the dark block for names they omit.
    for (const [name, p] of Object.entries(palettes)) {
      for (const k of ["--d-ground", "--d-card", "--d-ink", "--d-sec", "--d-faint", "--d-nav"]) {
        expect(p[k], `${name} ${k}`).toBeTruthy();
      }
      for (const ground of ["--d-card", "--d-ground"]) {
        expect(contrast(p["--d-ink"], p[ground]), `${name} ink on ${ground}`).toBeGreaterThanOrEqual(4.5);
        for (const t of ["--d-sec", "--d-faint", "--d-nav"]) {
          expect(contrast(p[t], p[ground]), `${name} ${t} on ${ground}`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });
});
