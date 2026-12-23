// node tools/preview/shoot.mjs <outFolder> [name…]   Build first: npm run preview:build
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { mock } from "./server.mjs";
import { shots } from "./shots.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const [out, ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = path.resolve(import.meta.dirname, "../../dist-preview");
const types = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".png": "image/png", ".ttf": "font/ttf" };
const server = createServer((request, response) => {
  const file = path.join(root, decodeURIComponent(new URL(request.url, "http://x").pathname));
  const real = file.startsWith(root) && path.extname(file) && existsSync(file) ? file : path.join(root, "index.html");
  response.writeHead(200, { "content-type": types[path.extname(real)] ?? "application/octet-stream" });
  response.end(readFileSync(real));
}).listen(0);
const base = `http://localhost:${server.address().port}`;
const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
async function shoot(name, shot) {
  const page = await browser.newPage({ viewport: { width: 412, height: shot.height ?? 915 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => console.log(`${name}: ${error.message}`));
  page.on("console", (message) => message.type() === "error" && console.log(`${name}: ${message.text().slice(0, 300)}`));
  await mock(page, shot);
  if (!shot.tour) await page.addInitScript(() => localStorage.setItem("tourSeenRowing", "yes"));
  if (shot.light) await page.addInitScript(() => localStorage.setItem("appearance", "light"));
  await shot.before?.(page);
  await page.goto(base + (shot.path ?? "/"));
  await page.waitForTimeout(1200);
  try {
    await shot.go?.(page);
  } catch (error) {
    console.log(`${name}: ${error.message.split("\n")[0]}`);
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  await page.close();
}
/** Three at a time, so a full set takes a third as long. */
const left = Object.entries(shots).filter(([name]) => only.length === 0 || only.includes(name));
await Promise.all([1, 2, 3].map(async () => {
  for (let next = left.shift(); next; next = left.shift()) await shoot(...next);
}));
await browser.close();
server.close();
