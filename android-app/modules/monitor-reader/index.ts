import { requireOptionalNativeModule } from "expo";

export type Word = { text: string; confidence: number; x: number; y: number; width: number; height: number };
type Region = { x: number; y: number; width: number; height: number };
type Reader = { readText(uri: string, region: Region | null, scale: number): Promise<{ photoHeight: number; words: Word[] }> };

/** Null in a browser, which has no reader. */
export const reader = requireOptionalNativeModule<Reader>("MonitorReader");
