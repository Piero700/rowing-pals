import type { reader as phoneReader } from "./index";

export type { Word } from "./index";
/** A browser has no reader: photos come back empty, for the rower to type. The screenshot tool puts made-up words here. */
export const reader: typeof phoneReader = (globalThis as { previewReader?: typeof phoneReader }).previewReader ?? null;
