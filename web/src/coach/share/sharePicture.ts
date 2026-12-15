// Making the shared picture into a PNG and handing it on: the browser's share sheet (tablets and phones), the clipboard
// or a download (laptops). Reused by Share workout.

/** The SVG drawn on a canvas `scale` times its size and returned as a PNG. */
export async function svgToPng(svg: SVGSVGElement, scale: number): Promise<Blob> {
  const box = svg.viewBox.baseVal;
  const width = box && box.width > 0 ? box.width : svg.width.baseVal.value;
  const height = box && box.height > 0 ? box.height : svg.height.baseVal.value;
  const source = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(source);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("The picture couldn’t be made."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The picture couldn’t be made.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture couldn’t be made."))), "image/png");
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type HowToShare = "share" | "copy" | "download";

/** "rowing-pals-week-2026-12-14.png": the picture's file name for the week starting `weekStart`. */
export function weekFilename(weekStart: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `rowing-pals-week-${weekStart.getFullYear()}-${pad(weekStart.getMonth() + 1)}-${pad(weekStart.getDate())}.png`;
}

const pictureFile = (blob: Blob, filename: string) => new File([blob], filename, { type: "image/png" });

/** Whether this browser can share a picture file (Web Share with files): tablets and phones, not most laptops. */
export function canShareFiles(filename = "rowing-pals.png"): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function" || typeof navigator.share !== "function") return false;
  try {
    return navigator.canShare({ files: [pictureFile(new Blob([], { type: "image/png" }), filename)] });
  } catch {
    return false;
  }
}

/** Whether Share leads: on a phone or tablet. On a laptop Copy picture does, to paste into WhatsApp, even where the browser
 * can share files (Safari and Chrome on a Mac). */
export const sharesByTouch = (): boolean => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;

/** Whether this browser can put a picture on the clipboard. */
export function canCopyPicture(): boolean {
  return typeof ClipboardItem !== "undefined" && typeof navigator !== "undefined" && typeof navigator.clipboard?.write === "function";
}

/** Share with the browser's share sheet (`text` with it, the sign-up link), copy the picture, or download it. */
export async function sharePicture(blob: Blob, text: string, how: HowToShare, filename = "rowing-pals.png"): Promise<void> {
  if (how === "share") {
    await navigator.share({ files: [pictureFile(blob, filename)], ...(text === "" ? {} : { text }) });
  } else if (how === "copy") {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
}
