// The profile picture, prepared as the iPhone does (AvatarService.squareJPEG): the middle square of the photo, at most
// 600 px across, as a JPEG at 0.82. The iPhone also runs its on-device photo check; a browser has none, so that step is
// not here.

export const avatarSide = 600;
export const avatarQuality = 0.82;
/** A photo larger than this is refused before it is read, so a huge file never freezes the page. */
export const avatarMaxBytes = 20 * 1024 * 1024;
const accepted = ["image/jpeg", "image/png", "image/webp"];

export const UNREADABLE = "That photo couldn’t be read. Try another.";
export const TOO_BIG = "That photo is too big. Choose one under 20 MB.";

/** Why this file can't be a profile picture, or null when it can. */
export function avatarFileProblem(file: { type: string; size: number }): string | null {
  if (!accepted.includes(file.type)) return UNREADABLE;
  if (file.size > avatarMaxBytes) return TOO_BIG;
  return null;
}

/** The square to cut from a photo `width` by `height`: its middle, as far across as the shorter side. */
export function middleSquare(width: number, height: number): { x: number; y: number; edge: number } {
  const edge = Math.min(width, height);
  return { x: (width - edge) / 2, y: (height - edge) / 2, edge };
}

/** The file as a square JPEG for upload. Throws a plain Error whose message is shown as it is. */
export async function prepareAvatar(file: File): Promise<Blob> {
  const problem = avatarFileProblem(file);
  if (problem) throw new Error(problem);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(UNREADABLE);
  }
  try {
    const { x, y, edge } = middleSquare(bitmap.width, bitmap.height);
    if (edge <= 0) throw new Error(UNREADABLE);
    const target = Math.min(edge, avatarSide);
    const canvas = document.createElement("canvas");
    canvas.width = target;
    canvas.height = target;
    const context = canvas.getContext("2d");
    if (!context) throw new Error(UNREADABLE);
    context.drawImage(bitmap, x, y, edge, edge, 0, 0, target, target);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", avatarQuality));
    if (!blob) throw new Error(UNREADABLE);
    return blob;
  } finally {
    bitmap.close();
  }
}
