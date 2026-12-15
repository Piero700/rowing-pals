// Draws the main website's boats with the coach site's own RaceBoat (decision 113), so the two can't drift apart.
// Run from web/ with `npm run website:boats` after changing a boat below or the drawing itself. It writes
// marketing/website/assets/boats.js (the pictures) and boats.css (their colours, from coach.css, dark only).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const assets = fileURLToPath(new URL("../../marketing/website/assets/", import.meta.url));

// Sample crews: seat 0 is the cox, 1 is bow. Invented names, as everywhere on the website.
const EIGHT = { 0: "Freya", 8: "Sam", 7: "Marcus", 6: "Joe", 5: "Tom", 4: "Ella", 3: "Ollie", 2: "Nina", 1: "Priya" };
const FOUR = { 0: "Freya", 4: "Sam", 3: "Tom", 2: "Joe", 1: "Marcus" };
const ORANGE = "#C4622D";
const BLUE = "#2C5F8A";
const BOATS = {
  eight: { type: "8+", names: EIGHT, mine: 5, minWidth: 776 },
  four: { type: "4+", names: FOUR, colour: ORANGE },
  fourMine: { type: "4+", names: FOUR, colour: ORANGE, mine: 2 },
  double: { type: "2x", names: { 2: "Priya", 1: "Nina" }, colour: BLUE, minWidth: 329 },
  eightBlue: { type: "8+", names: EIGHT, colour: BLUE },
  womensFour: { type: "4+", names: { 0: "Freya", 4: "Ella", 3: "Nina", 2: "Alice", 1: "Priya" }, colour: ORANGE, minWidth: 560 },
  // The crewing page: the eight drawn larger, with seat 3 still to fill.
  crewing: { type: "8+", names: { ...EIGHT, 3: undefined }, crewing: true, selected: 3, pointsPerMetre: 40,
    times: { 8: "6:17", 7: "6:29", 6: "6:10", 5: "6:03", 4: "7:01", 2: "7:08", 1: "7:05" } },
};

const vite = await createServer({ root, configFile: false, appType: "custom", server: { middlewareMode: true }, logLevel: "error" });
try {
  const { RaceBoat } = await vite.ssrLoadModule("/src/coach/boats/drawing/RaceBoat.tsx");
  const { boatSetup } = await vite.ssrLoadModule("/src/coach/rules/boatType.ts");
  const drawn = Object.entries(BOATS).map(([key, b]) => {
    const names = new Map(Object.entries(b.names).filter(([, n]) => n).map(([seat, n]) => [Number(seat), n]));
    const boat = { setup: boatSetup(b.type, "stroke"), names, colour: b.colour ?? null,
      times: new Map(Object.entries(b.times ?? {}).map(([seat, t]) => [Number(seat), t])) };
    const html = renderToStaticMarkup(createElement(RaceBoat, {
      boat, highlightSeat: b.mine ?? null, selectedSeat: b.selected ?? null, crewing: b.crewing ?? false, pointsPerMetre: b.pointsPerMetre, minWidth: b.minWidth,
    }));
    const svg = html.match(/<svg[\s\S]*<\/svg>/)?.[0];
    if (!svg) throw new Error(`No drawing came back for ${key}.`);
    // One decimal place is plenty on screen and keeps the file small.
    return [key, svg.replace(/-?\d+\.\d{2,}/g, (n) => String(Math.round(Number(n) * 10) / 10))];
  });
  writeFileSync(`${assets}boats.js`, `/* Made by web/scripts/website-boats.mjs (npm run website:boats). Don't edit by hand. */\nwindow.RPBoats = ${JSON.stringify(Object.fromEntries(drawn), null, 1)};\n`);

  const css = readFileSync(`${root}src/coach/coach.css`, "utf8");
  const tokens = [...css.matchAll(/^ {2}(--boat-[\w-]+: [^;]+;)/gm)].map((m) => `  ${m[1]}`);
  const rules = [...css.matchAll(/^\.rb-[^{]*\{[^}]*\}/gm)].map((m) => m[0]).filter((r) => !/^\.rb-(seat|strip)/.test(r));
  if (tokens.length === 0 || rules.length === 0) throw new Error("No boat colours found in coach.css.");
  writeFileSync(`${assets}boats.css`, `/* Made by web/scripts/website-boats.mjs (npm run website:boats). Don't edit by hand. */\n:root {\n  --accent-brand: #91b8ff;\n  --font-sans: var(--sys);\n${tokens.join("\n")}\n}\n${rules.join("\n")}\n`);
  for (const [key, svg] of drawn) console.log(key, svg.match(/viewBox="([^"]+)"/)[1], `${Math.round(svg.length / 1024)} KB`);
} finally {
  await vite.close();
}
