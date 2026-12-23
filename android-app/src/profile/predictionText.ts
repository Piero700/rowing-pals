import type { Prediction } from "@/lib/predictions";
import { dayDate } from "@/lib/dates";
import { duration, grouped, plural } from "@/lib/format";
import { isShowable } from "@web/coach/predictions/predictionHistory";

export const UNLOCK = "Log a few erg sessions, ideally one hard effort, and your prediction appears here.";
export const HOW_IT_WORKS = "Your predicted times come from every erg session in the last 30 days, worked out on your phone. Every all-out piece counts, closer distances and newer pieces most; without one, all your steady rows count together, read at their zone’s usual rate. Steady rows that have got faster since your last all-out piece take part of that off, and so does training volume rowed since it. That 2k split is taken out to the distance with Paul’s Law, using how much you slow per doubling of distance once your all-out pieces from the last 90 days show it. A prediction is never slower than a split you’ve already held for longer.";
const BANDS: Record<Prediction["confidenceScore"], string> = { High: "High confidence", Medium: "Medium confidence", Low: "Low confidence", "Population Estimate": "Based on people like you", "Insufficient Data": "Not enough data" };
export const bandText = (prediction: Prediction): string => BANDS[prediction.confidenceScore];

/** The note about a split they've held is shown with the sums, not as advice. */
const isHeldNote = (text: string) => text.startsWith("You've already held");
export const heldNote = (prediction: Prediction): string | null => prediction.recommendations.find(isHeldNote) ?? null;
export function adviceOf(prediction: Prediction): string[] {
  const all = prediction.recommendations;
  return (isShowable(prediction) ? all : all.slice(0, 1)).filter((line) => !isHeldNote(line));
}
/** Why there's no number yet. */
export const emptyText = (prediction: Prediction): string => (prediction.confidenceScore === "Insufficient Data" ? prediction.recommendations[0] ?? UNLOCK : UNLOCK);

export type SumLine = { label: string; value: string; strong?: boolean };
const signed = (seconds: number): string => `${seconds < 0 ? "−" : "+"}${Math.abs(seconds).toFixed(1)} s`;
const split = (seconds: number): string => `${duration(Math.round(seconds * 10) * 100)} /500m`;

function anchorLabel(anchor: NonNullable<Prediction["anchor"]>): string {
  const count = anchor.sessionIds.length;
  const distance = `${grouped(Math.trunc(anchor.effectiveDistanceM))}m`;
  if (anchor.method === "zone_blend") return `Your steady rows (${plural(count, "piece")}), middle one: ${anchor.tier} ${distance}`;
  if (anchor.method === "duration_weighted_median") return `Your ${anchor.tier} rows (${plural(count, "session")}), typical split`;
  return `Your ${anchor.tier} ${distance}, ${dayDate(anchor.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}

/** The sum from the piece it starts at to the predicted time, a line for each part that changed it. */
export function sumLines(prediction: Prediction, title: string): SumLine[] {
  const { anchor, components: parts, personalPaul: paul } = prediction;
  const lines: SumLine[] = [];
  const add = (label: string, value: number | null, always = false) => {
    if (value !== null && (always || value !== 0)) lines.push({ label, value: signed(value) });
  };
  if (anchor && parts.anchorSplit !== null) lines.push({ label: anchorLabel(anchor), value: split(parts.anchorSplit) });
  add("Distance correction (Paul’s Law)", parts.paulAdjustment, true);
  if (anchor) add(`Zone correction (${anchor.tier} to all-out)`, parts.intensityOffset, true);
  add("How hard it felt", parts.rpeCorrection);
  add("Stroke rate, read at the zone’s usual rate", parts.rateCorrection);
  if (parts.twoKEquivalent !== null) lines.push({ label: "Your 2k split", value: split(parts.twoKEquivalent), strong: true });
  add(paul?.fitted ? `Paul’s Law out to ${title} (yours: ${paul.secondsPerDoubling.toFixed(1)} s per doubling)` : `Paul’s Law out to ${title}`, parts.projectionToTarget);
  add("Bodyweight change", parts.weightTrendCorrection);
  add("Your steady rows since your last all-out piece", parts.steadyChangeAdjustment);
  add("Training volume, last 30 days", parts.volumeModifier, true);
  add("A split you’ve already held for longer", parts.heldSplitAdjustment);
  add("Held to a physiological limit", parts.clampAdjustment);
  if (prediction.predictedSplitFormatted) lines.push({ label: "Predicted split", value: `${prediction.predictedSplitFormatted} /500m`, strong: true });
  if (prediction.predictedTotalTimeFormatted) lines.push({ label: `Predicted ${title} time`, value: prediction.predictedTotalTimeFormatted, strong: true });
  return lines;
}
export function confidenceLines(prediction: Prediction): SumLine[] {
  const factors = prediction.confidenceFactors.map(({ label, delta }, index) => ({ label, value: index === 0 ? String(delta) : `${delta < 0 ? "−" : "+"}${Math.abs(delta)}` }));
  return [...factors, { label: bandText(prediction), value: `${prediction.confidenceNumeric} of 100`, strong: true }];
}
