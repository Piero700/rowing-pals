// Safety (decision 137, part 3). What the rest of the coach site mounts:
// - ClubSafetySection({ clubId }) for Club › Safety (and useSafetySection to hide its card before the migration has run);
// - WaterFlagBadge({ clubId }) for This week's header (nothing when no flag is up or before the migration);
// - safetyNeedLines / loadSafetyNeedLines for Needs doing (plain data).
export { ClubSafetySection, useSafetySection } from "./ClubSafetySection";
export { FlagChip, WaterFlagBadge, WaterFlagControl, flagText, useWaterFlag } from "./WaterFlag";
export { SessionSafety } from "./SessionSafety";
export { RowerSafetyTab } from "./RowerSafetyTab";
export { RecordTestDialog } from "./RecordTestDialog";
export { ReportIncidentDialog } from "./ReportIncidentDialog";
export { MissingSafetyChip, RosterSafetyActions } from "./RosterSafety";
export { useClubSafety, type ClubSafety } from "./useClubSafety";
export { loadSafetyNeedLines, type OutingInput } from "./safetyNeeds";
export {
  categoryOf, safetyNeedLines, type OutingForSafety, type SafetyCategory, type SafetyDetails, type SafetyNeedKind, type SafetyNeedLine,
  type SafetyRules, type WaterFlag,
} from "./safetyRules";
export { WATER_FLAG_EVENT } from "./safetyService";
