// Opening a deep link (a bookmark, a refresh, a shared link) asks the server for /coach/calendar or /go/week, which
// is no file: Netlify must answer with that app's index.html. The live site once kept a stale config from an earlier
// build (only the /go rule), so the rules also ship as `_redirects` in the published folder, which Netlify reads first,
// and the site build starts from an empty dist.
import { describe, expect, it } from "vitest";
import redirectsFile from "../_redirects?raw";
import packageFile from "../package.json?raw";

const rules = () =>
  redirectsFile
    .split("\n")
    .map((l: string) => l.trim())
    .filter((l: string) => l && !l.startsWith("#"))
    .map((l: string) => l.split(/\s+/));
const siteBuild = () => (JSON.parse(packageFile) as { scripts: Record<string, string> }).scripts["build:site"];

describe("site redirects", () => {
  it("everyDeepLinkUnderCoachServesTheCoachApp", () => {
    expect(rules()).toContainEqual(["/coach/*", "/coach/index.html", "200"]);
  });

  it("everyDeepLinkUnderGoServesTheRowerPage", () => {
    expect(rules()).toContainEqual(["/go/*", "/go/index.html", "200"]);
  });

  it("theSiteBuildStartsFromAnEmptyDist", () => {
    expect(siteBuild()).toMatch(/^rm -rf dist && /);
  });

  it("theSiteBuildCopiesRedirectsIntoThePublishedFolder", () => {
    expect(siteBuild()).toMatch(/cp _redirects dist\/_redirects$/);
  });
});
