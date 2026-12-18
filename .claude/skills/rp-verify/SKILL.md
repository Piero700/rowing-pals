---
name: rp-verify
description: Build Rowing Pals, run it in the simulator, screenshot it, and compare the result against the current design (v4 canvas, v3 spec, decisions) and the design rules, then run the usability review. Use after any iPhone UI change, when the user types /rp-verify, or whenever you are about to claim a UI task is finished. For web pages, use /rp-ux-review directly.
argument-hint: "[screen name, optional]"
---

# Verify against the design

Never report a UI task complete without running this.

## Procedure

1. **Build** for an iPhone simulator using XcodeBuildMCP. Report the **actual** build output —
   scheme, configuration, and the real success or failure. Do not summarise it as "build
   succeeded" without the output.

2. **Run it.** Boot the simulator, install, launch. If the build failed, stop here and report
   the first error; do not attempt to describe what the screen would have looked like.

3. **Navigate** to the screen named in `$ARGUMENTS`. If no screen was named, use the one just
   changed. If the screen has a wide layout (`…WideView`), check it on an iPhone Duo too.

4. **Screenshot it.** Then screenshot again in the other appearance — if you captured dark,
   capture light too. Dark is the primary design; light must still be legible.

5. **Compare** against the current design, in this order of authority: the user's latest
   instruction → `docs/design/v2-decisions.md` → the v4 canvas board for this screen
   (`docs/design/v4/<Screen>.dc.html`) → `docs/design/v3/RP Screen.dc.html` and
   `docs/design/rowing-pals-v3-spec.md`. (`docs/design-brief.md` is the September brief: use it only
   for behaviour nothing newer covers.) Report differences as a table:

   | Element | Design says | Screenshot shows |
   |---|---|---|

6. **Check these every time**, because they are the ones that slip:
   - **Colours keep their jobs** (CLAUDE.md palette): brand blue for anything interactive, the active
     tab, links, the Log button and switches; records lilac for PBs, avatars and the rank-hero card;
     rank amber only for the #1 row and rank movement; success green for confirmations; error red for
     errors and destructive actions. Every value comes from a token in `DesignSystem/`.
   - **No gradients** anywhere (fills, buttons, cards, fades); the only exception is the glass rim.
   - Every numeral a user reads is monospaced.
   - Glass surfaces show a darkened outer edge and a specular rim, not flat translucency, with a more
     opaque fallback under Reduce Transparency / Increase Contrast.
   - The tab bar floats detached, shrinks on scroll down and content scrolls under it; on the Duo it
     stands upright in the right-hand strip. Bottom margins use `tabBarPlacement.scrollBottom`.
   - Forms and lists are **grouped rows** (12 pt corners, hairline edge, 44 pt rows, Save top right,
     destructive actions as red rows). Only the Feed uses the rounder `Tokens.Feed` corners.
   - Boats are the realistic race-graphic boats on blue water, never simplified hulls or dots.
   - Icons are the canvas's own icons, not SF Symbols.
   - The screen swipes back from the left edge.
   - Helper text uses `.guidance()`; errors and anything needed to use the screen do not.
   - UK English and the CLAUDE.md vocabulary (split, rate, metres…).
   - Nothing from `docs/design/rejected-looks.md` has come back.

7. **Run `/rp-ux-review`** on the same screen: the design can match and the screen still not make
   sense. Fix what it finds, small details included, and re-check.

8. **State the verdict plainly.** Either "matches the design and passes the usability review" with
   the comparison shown, or a list of what differs. If you did not obtain a screenshot, say that
   instead of judging.
