import { expect, it } from "vitest";
// As denseCss.test.ts: the runtime's own fs, named at run time so tsc needs no Node types.
type Fs = { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string, o: { recursive: true }): string[] };
const fs = (await import(/* @vite-ignore */ ["node", "fs"].join(":"))) as Fs;

const src = (import.meta as unknown as { dirname: string }).dirname;
const files = fs.readdirSync(src, { recursive: true }).filter((f) => /\.tsx?$/.test(f) && !/(^|\/)(node_modules|paceEngine)\/|\.test\.|fixtures|testData|test-setup/i.test(f));
const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

// paceEngine is the iPhone engine word for word, checked against its fixtures; the web shows none of its sentences.
it("noStraightApostropheInsideAWord", () => {
  expect(files.length).toBeGreaterThan(100);
  const found = files.flatMap((f) =>
    withoutComments(fs.readFileSync(`${src}/${f}`, "utf8")).split("\n").filter((line) => /[A-Za-z]'(s|t|re|ve|ll|d|m)\b/.test(line)).map((line) => `${f}: ${line.trim()}`));
  expect(found).toEqual([]);
});
