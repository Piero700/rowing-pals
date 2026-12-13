# Task 1.2 report
Built: rowerGroup.ts (rowerGroupOf, GROUP_NAMES, ROWER_GROUPS, decodeClubMember), availabilityRules.ts (weekGroups, availableGroups),
ClubMember/RowingSide/RowerGender/RowerCategory types added to calendarTypes.ts (no member type existed from 1.1).
Tests: RowerGroupTests 5 Swift / 5 TS; AvailabilityRulesTests 10 Swift / 10 TS (same names). Full `npm test` 202 pass, `npm run build` ok.
TDD note: tests and implementation were written together; no separate RED run was captured.
Notes: decodesWithoutGenderAndCategory ported via decodeClubMember (model decode, not a view model). Person.detail is null for cox.
