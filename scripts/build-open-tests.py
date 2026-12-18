#!/usr/bin/env python3
"""Gathers every phone checklist not yet tested, and the launch to-dos, into
docs/testing/all-open/data.json for the one-page checklist (index.html beside it).
Re-run after a branch lands: python3 scripts/build-open-tests.py"""
import json, subprocess, pathlib, datetime
ROOT = pathlib.Path(__file__).resolve().parent.parent
def read(ref, path):
    if ref is None:
        p = ROOT / path
        return p.read_text() if p.exists() else None
    r = subprocess.run(["git", "show", f"{ref}:{path}"], cwd=ROOT, capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None

# (key, title, where it lives, git ref or None for the working folder, file, group)
TESTS = [
]
TODO_DOCS = [
  ("appstore", "Putting Rowing Pals on the App Store", "main", "docs/production/app-store-launch.md"),
]
VERIFY = """# Club verification for admins (decision 108)

No separate checklist was written for this; these checks come from decision 108. The staging migration has run and `piero` is the staging admin.

1. As **piero**: Profile → settings (top right) → scroll down.
   - [ ] An **Admin** card shows **Club verifications**.
2. Tap it.
   - [ ] Clubs **waiting** come first, each with the club, where it is, members, who asked (@username), when, and their note.
3. With a second account, ask for verification of a club you own (Settings → Your club → ask to be verified), then go back to piero.
   - [ ] The request appears under waiting.
   - [ ] **Approve** moves it to **decided**, and the club shows the blue verified tag beside its name.
   - [ ] On a verified club, **Remove tag** asks you to confirm, then the tag goes.
   - [ ] **Decline** another request; a declined club can still be **approved** later.
4. Sign in as an account that is not an admin.
   - [ ] There is no Admin card in Settings.
"""
out = {"built": datetime.datetime.now().strftime("%-d %b %Y, %H:%M"), "tests": [], "todos": []}
for key, title, where, ref, path, group in TESTS:
    md = VERIFY if path == "@verify" else read(ref, path)
    if key == "weblaunch" and md:   # only staging sections 1-3; production part is a to-do
        md = md.split("\n## 4.")[0]
    out["tests"].append({"key": key, "title": title, "where": where, "file": path if path != "@verify" else "",
                         "group": group, "md": md})
for key, title, ref, path in TODO_DOCS:
    out["todos"].append({"key": key, "title": title, "file": path, "md": read(ref, path)})
wl = read("main", "docs/production/web-launch.md")
if wl and "\n## 4." in wl:
    out["todos"].append({"key": "webprod", "title": "Rower web page on production (at App Store launch)",
                         "file": "docs/production/web-launch.md",
                         "md": "# Rower web page on production\n\n## 4." + wl.split("\n## 4.", 1)[1]})
dest = ROOT / "docs/testing/all-open/data.json"
dest.write_text(json.dumps(out, ensure_ascii=False))
for t in out["tests"]:
    print(f'{t["key"]:12} {"MISSING" if not t["md"] else str(t["md"].count("- [ ]"))+" checks"}')
print(dest, dest.stat().st_size, "bytes")
