/** A box in the iPhone's coordinates: 0 to 1 on both axes, origin at the bottom left, y upward. */
export type Box = { x: number; y: number; width: number; height: number };

/** One recognised piece of text and where it sits. The parser decides what a value is from where it is. */
export type TextObservation = { text: string; box: Box; confidence: number };

export const midX = (b: Box) => b.x + b.width / 2;
export const midY = (b: Box) => b.y + b.height / 2;
export const sameBox = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
