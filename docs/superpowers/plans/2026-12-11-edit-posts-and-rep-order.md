# Edit posts, photo order, rep splits (decision 119, user 2026-12-11)

Branch `t49-erg-photos-turns` (worktree in the session scratchpad while main checkout is on t50).

User's answers: Edit can change everything on Review; edited numbers count on leaderboards/tests/PBs
but the post and its leaderboard row say EDITED; leaving with changes asks Save post / Discard changes /
Keep editing; reps missing and no other photo → summary only, no typing reps.

## Points and how
1. Photos of one workout put in order automatically — `ScreenOrder` (Core/Services): numbered rows by
   number; continuous pieces by their running metres/time; otherwise the order with the most overlap,
   then when each photo was taken (EXIF, read before downscaling), then the order added.
   `DraftSegment.screens` keeps each screen's rows; every join re-stitches all screens in order.
2–4. Edit post: ⋯ → Edit → `ReviewSheetView` in edit mode (`ReviewSheetViewModel(editing:)`), button
   "Save post", confirmation dialog on leaving with changes (back button and edge swipe). Server
   `edit_session(p_session, p jsonb)` in `docs/migrations/2026-12-11-edit-posts.sql`: owner only, not a
   post made for you; updates pieces in place (new pieces inserted at position ≥1000 then renumbered, so
   the new-post alert never fires again), replaces photos, test results (checked as correct_turns_session
   does), is_new_pb, daily totals by the change; returns photo paths nothing uses any more.
5–6. Review: per interval piece a collapsed "Rep splits · N" row with a chevron; open, every rep's time,
   metres and rate editable (split worked out). Totals follow the reps.
7–9. Reps posted and shown only when every rep is there (rep metres add up to the total, or rep times to
   the total time within 0.1 s a rep; and the count when the title gives it). Otherwise no table at all,
   only the summary, and Review asks "Have another photo of this workout?" with Add photo. Partial reps
   are not posted. Continuous split rows likewise only when complete.
10. Rep table only on the post (already).
11, 13. Post photos open in `PhotoViewer` (same as Review): hero photo and every thumbnail.
12. Every joined screen (`screen_photo_paths`) shown on the post and in the viewer.
EDITED: `segments.was_edited` true only when numbers differ from what was read (or were already edited);
tag on post detail, feed card and test-leaderboard rows (via `test_results.segment_id`).
