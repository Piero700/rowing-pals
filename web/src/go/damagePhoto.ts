// A damage photo, prepared as the profile picture is (coach/profile/avatarImage.ts): the same file checks, then the
// whole photo (not a square) at most 1600 px on its longer side, as a JPEG.
import { avatarFileProblem, UNREADABLE } from "../coach/profile/avatarImage";

export const damageLongSide = 1600;
export const damageQuality = 0.82;

/** The size to draw a photo `width` by `height` at: as it is, or shrunk so its longer side is `longSide`. */
export function fitWithin(width: number, height: number, longSide = damageLongSide): { width: number; height: number } {
  const longer = Math.max(width, height);
  if (longer <= longSide) return { width, height };
  const scale = longSide / longer;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Why this file can't be sent, or null. */
export const damageFileProblem = avatarFileProblem;

/** The file as a JPEG for upload. Throws a plain Error whose message is shown as it is. */
export async function prepareDamagePhoto(file: File): Promise<Blob> {
  const problem = damageFileProblem(file);
  if (problem) throw new Error(problem);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(UNREADABLE);
  }
  try {
    const size = fitWithin(bitmap.width, bitmap.height);
    if (size.width <= 0 || size.height <= 0) throw new Error(UNREADABLE);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error(UNREADABLE);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", damageQuality));
    if (!blob) throw new Error(UNREADABLE);
    return blob;
  } finally {
    bitmap.close();
  }
}
