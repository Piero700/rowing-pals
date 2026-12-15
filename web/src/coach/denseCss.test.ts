import { describe, expect, it } from "vitest";
// Vitest blanks .css imports (even ?raw), and @types/node is not installed, so read the files
// through the runtime's own fs module (named at run time so tsc does not need its types).
type Fs = { readFileSync(path: URL, enc: "utf8"): string };
const fs = (await import(/* @vite-ignore */ ["node", "fs"].join(":"))) as Fs;
const sourceOf = (name: string) => fs.readFileSync(new URL(name, import.meta.url), "utf8");
const denseSource = sourceOf("./coach-dense.css");
const sharedSource = sourceOf("../dense-tokens.css");
const goMain = sourceOf("../main.tsx");
const coachEntry = sourceOf("./main.tsx");

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
function denseCss(): string {
  return stripComments(denseSource);
}
function sharedCss(): string {
  return stripComments(sharedSource);
}

/** Every rule's selector list, skipping @-rule wrappers, @font-face and @keyframes bodies. */
function selectorLists(css: string): string[] {
  const out: string[] = [];
  let start = 0;
  let keyframesDepth = -1;
  let depth = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === "{") {
      const head = css.slice(start, i).trim();
      if (head.startsWith("@keyframes") || head.startsWith("@-webkit-keyframes")) keyframesDepth = depth;
      else if (keyframesDepth < 0 && !head.startsWith("@")) out.push(head);
      depth++;
      start = i + 1;
    } else if (c === "}") {
      depth--;
      if (depth === keyframesDepth) keyframesDepth = -1;
      start = i + 1;
    } else if (c === ";") {
      start = i + 1;
    }
  }
  return out;
}

/** Split a selector list on top-level commas (not those inside parentheses). */
function splitSelectors(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of list) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  parts.push(cur.trim());
  return parts;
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
  for (const m of body.matchAll(/(--[a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2].toLowerCase();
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
  it("denseCssIsScopedToTheCoachShell", () => {
    const lists = selectorLists(denseCss());
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      for (const sel of splitSelectors(list)) expect(sel).toMatch(/^\.coach-v2(?![\w-])/);
    }
  });

  it("sharedTokensAreOnlyTheCoachAppGoAndTheSignedOutScreens", () => {
    const lists = selectorLists(sharedCss());
    expect(lists.length).toBe(2);
    for (const list of lists) expect(splitSelectors(list)).toEqual([".coach-v2", ".go", ".auth-page"]);
  });

  it("goPageLoadsTheSharedLookButNotTheCoachLayout", () => {
    expect(goMain).not.toContain("coach-dense.css");
    expect(goMain).not.toContain("fontsource");
    for (const entry of [goMain, coachEntry]) {
      expect(entry).toContain("inter-latin.css");
      expect(entry).toContain("dense-tokens.css");
    }
    // Both sit under the pages' own classes, never on bare elements.
    expect(sharedCss()).not.toMatch(/(^|[\s,}])(body|html|:root)\b/);
  });

  it("interIsPreloadedInTheCoachAppWithItsLicence", () => {
    const html = sourceOf("../../coach/index.html");
    expect(html).toMatch(/<link rel="preload" as="font" type="font\/woff2" crossorigin href="[^"]*inter-latin-wght-normal\.woff2"/);
    // The same file the @font-face loads, so Vite gives both the one hashed URL.
    expect(sourceOf("../inter-latin.css")).toContain("inter-latin-wght-normal.woff2");
    expect(sourceOf("../../coach/public/assets/Inter-LICENSE.txt")).toContain("SIL Open Font License");
    // /go serves the licence too.
    expect(sourceOf("../../public/assets/Inter-LICENSE.txt")).toContain("SIL Open Font License");
    expect(sourceOf("../../index.html")).not.toMatch(/inter/i);
  });

  it("disabledPrimaryIsDimmed", () => {
    const css = denseCss();
    expect(ruleBody(css, ".coach-v2")).toMatch(/--d-disabled:\s*0?\.\d+;/);
    const lists = selectorLists(css);
    const disabled = lists.find((l) => splitSelectors(l).includes(".coach-v2 .d-primary:disabled"));
    expect(disabled, "a rule for a disabled .d-primary").toBeTruthy();
    const sels = splitSelectors(disabled!);
    // Hovering a disabled main action changes nothing: the same rule covers it.
    expect(sels).toContain(".coach-v2 .d-primary:disabled:hover");
    const body = ruleBody(css, disabled!);
    expect(body).toMatch(/opacity:\s*var\(--d-disabled\);/);
    expect(body).toMatch(/cursor:\s*default;/);
    expect(body).toMatch(/background:\s*var\(--d-brand\);/);
  });

  it("densePaletteContrast", () => {
    const shared = sharedCss();
    const palettes: Record<string, Record<string, string>> = {
      dark: colours(shared.slice(0, shared.indexOf("@media"))),
      light: colours(lightMedia(shared)),
    };
    // Each palette block (dark and light) restates every colour name, so none relies on another block.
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

  it("groupLabelsAreReadableInDarkAndLight", () => {
    const base = stripComments(sourceOf("./coach.css"));
    const shared = sharedCss();
    const groups = (css: string) => [...css.matchAll(/--group-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]);
    const at = base.indexOf("@media (prefers-color-scheme: light)");
    for (const [name, found, p] of [
      ["dark", groups(base.slice(0, at)), colours(shared.slice(0, shared.indexOf("@media")))],
      ["light", groups(lightMedia(base)), colours(lightMedia(shared))],
    ] as const) {
      expect(found.map((g) => g[0]), name).toEqual(["senior-men", "senior-women", "novice-men", "novice-women"]);
      for (const [group, hex] of found) {
        expect(contrast(hex, p["--d-card"]), `${name} ${group} label on the card`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(hex, p["--d-raised"]), `${name} ${group} initials on their circle`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("textIsReadableOnEverySurfaceInDarkAndLight", () => {
    const tokens = stripComments(sourceOf("../tokens.css"));
    const shared = sharedCss();
    const beforeLight = (css: string) => css.slice(0, css.indexOf("@media (prefers-color-scheme: light)"));
    const palettes = {
      dark: { ...colours(beforeLight(tokens)), ...colours(beforeLight(shared)) },
      light: { ...colours(lightMedia(tokens)), ...colours(lightMedia(shared)) },
    };
    const texts = ["--error", "--accent-brand", "--accent-success", "--accent-rank", "--accent-records", "--d-ink", "--d-sec", "--d-faint", "--d-nav"];
    for (const [name, p] of Object.entries(palettes)) {
      for (const text of texts) {
        for (const surface of ["--d-card", "--d-ground", "--d-well", "--d-hover", "--d-raised"]) {
          expect(contrast(p[text], p[surface]), `${name} ${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("noAnswerMarkIsNotDrawnInALineColour", () => {
    const base = stripComments(sourceOf("./coach.css"));
    expect(base).toMatch(/\.av-tick-noAnswer\s*\{\s*color:\s*var\(--ink-faint\);/);
  });

  it("daysOfOtherMonthsAreReadable", () => {
    const base = stripComments(sourceOf("./coach.css"));
    const fades = [...base.matchAll(/--cal-day-faint-opacity:\s*([\d.]+);/g)].map((m) => Number(m[1]));
    expect(fades).toEqual([0.7]);
    expect(base).toMatch(/\.cal-day-faint\s*\{\s*opacity:\s*var\(--cal-day-faint-opacity\);/);
  });

  it("hintTextUsesTheFaintInk", () => {
    expect(ruleBody(denseCss(), ".coach-v2 ::placeholder")).toMatch(/color:\s*var\(--d-faint\);/);
  });

  it("theCantPartOfTheAvailabilityBarStandsOutFromTheEmptyPart", () => {
    const css = denseCss();
    expect(ruleBody(css, ".coach-v2 .av-bar")).toMatch(/background:\s*color-mix\(in srgb, var\(--d-faint\) 30%, transparent\);/);
    expect(ruleBody(css, ".coach-v2 .av-bar-cant")).toMatch(/background:\s*var\(--d-faint\);/);
  });
});
