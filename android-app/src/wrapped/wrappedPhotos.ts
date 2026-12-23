import { Directory, File, Paths } from "expo-file-system";
import { launchImageLibraryAsync } from "expo-image-picker";
import { Platform } from "react-native";
import { shrink } from "@/log/photoFiles";
import { PAGES, type WrappedPage } from "./wrappedPages";

/** The rower's own photos behind the pages. They stay on this phone and are never uploaded. */
export type PagePhotos = Partial<Record<WrappedPage, string>>;

const folder = (userId: string) => new Directory(Paths.document, "wrapped-photos", userId);
/** Each new photo gets its own name, as the picture cache would go on showing the old one under the same name. */
const startOf = (period: string, page: WrappedPage) => `${period}-${page}-`;

export function savedPhotos(userId: string, period: string): PagePhotos {
  const held: PagePhotos = {};
  if (Platform.OS === "web" || !folder(userId).exists) return held;
  const files = folder(userId).list().filter((item): item is File => item instanceof File);
  for (const page of PAGES) {
    const file = files.find((f) => f.name.startsWith(startOf(period, page)));
    if (file) held[page] = file.uri;
  }
  return held;
}

export function removePhoto(userId: string, period: string, page: WrappedPage): void {
  if (Platform.OS === "web" || !folder(userId).exists) return;
  for (const item of folder(userId).list()) if (item instanceof File && item.name.startsWith(startOf(period, page))) item.delete();
}

/** Lets the rower pick a photo and keeps it for that page. Null when they back out. */
export async function choosePhoto(userId: string, period: string, page: WrappedPage): Promise<string | null> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
  if (picked.canceled) return null;
  const uri = await shrink(picked.assets[0].uri, 0.85);
  if (Platform.OS === "web") return uri;
  folder(userId).create({ intermediates: true, idempotent: true });
  removePhoto(userId, period, page);
  const kept = new File(folder(userId), `${startOf(period, page)}${Date.now()}.jpg`);
  await new File(uri).copy(kept);
  return kept.uri;
}
