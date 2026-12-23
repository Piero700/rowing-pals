import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { Platform } from "react-native";
import { MAX_LIBRARY } from "./review";

const LONGEST = 1600;
export type TakenPhoto = { uri: string; takenAt: number | null };

/** A smaller JPEG, upright, longest side 1600 pixels: what is read, shown and uploaded. */
export async function shrink(uri: string, quality: number): Promise<string> {
  const whole = await ImageManipulator.manipulate(uri).renderAsync();
  const longest = Math.max(whole.width, whole.height);
  const side = whole.width >= whole.height ? { width: LONGEST } : { height: LONGEST };
  const image = longest > LONGEST ? await ImageManipulator.manipulate(whole).resize(side).renderAsync() : whole;
  return (await image.saveAsync({ compress: quality, format: SaveFormat.JPEG })).uri;
}

export async function photoBytes(uri: string): Promise<ArrayBuffer> {
  return Platform.OS === "web" ? (await fetch(uri)).arrayBuffer() : new File(uri).arrayBuffer();
}

/** When a photo says it was taken ("2026:12:23 18:05:09", its own time zone if it has one). Only used to put a workout's screens in order. */
export function takenAt(exif: Record<string, unknown> | null | undefined): number | null {
  const match = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(String(exif?.DateTimeOriginal ?? ""));
  if (!match) return null;
  const zone = /^[+-]\d\d:\d\d$/.exec(String(exif?.OffsetTimeOriginal ?? ""))?.[0] ?? "";
  const time = new Date(`${match[1]}-${match[2]}-${match[3]}T${match[4]}${zone}`).getTime();
  return Number.isNaN(time) ? null : time;
}

/** Photos chosen from the phone, shrunk. Empty when the rower backs out; `lost` counts any that couldn't be opened. */
export async function chooseFromLibrary(): Promise<{ photos: TakenPhoto[]; lost: number }> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: MAX_LIBRARY, orderedSelection: true, exif: true, quality: 1 });
  if (picked.canceled) return { photos: [], lost: 0 };
  const photos: TakenPhoto[] = [];
  for (const asset of picked.assets) {
    // One at a time: ten full-size photos at once can run a phone out of memory.
    const uri = await shrink(asset.uri, 0.8).catch(() => null);
    if (uri) photos.push({ uri, takenAt: takenAt(asset.exif) });
  }
  return { photos, lost: picked.assets.length - photos.length };
}
