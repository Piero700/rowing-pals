import { afterEach, describe, expect, it, vi } from "vitest";
import { canCopyPicture, canShareFiles, sharePicture, svgToPng, weekFilename } from "./sharePicture";

const blob = new Blob(["png"], { type: "image/png" });

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of ["share", "canShare"]) Reflect.deleteProperty(navigator, key);
});

describe("sharePicture", () => {
  it("filenameHasTheWeeksFirstDay", () => {
    expect(weekFilename(new Date(2026, 11, 7))).toBe("rowing-pals-week-2026-12-07.png");
    expect(weekFilename(new Date(2026, 0, 5))).toBe("rowing-pals-week-2026-01-05.png");
  });

  it("shareHandsTheBrowserOnePictureFileAndTheText", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share });
    await sharePicture(blob, "https://rowingpals.com/go", "share", "rowing-pals-week-2026-12-07.png");
    const arg = share.mock.calls[0][0] as { files: File[]; text: string };
    expect(arg.files).toHaveLength(1);
    expect(arg.files[0].name).toBe("rowing-pals-week-2026-12-07.png");
    expect(arg.files[0].type).toBe("image/png");
    expect(arg.text).toBe("https://rowingpals.com/go");
  });

  it("copyPutsAPngClipboardItemOnTheClipboard", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { write } });
    const Item = vi.fn();
    vi.stubGlobal("ClipboardItem", Item);
    await sharePicture(blob, "", "copy");
    expect(Item).toHaveBeenCalledWith({ "image/png": blob });
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("downloadClicksALinkNamedForTheWeek", async () => {
    URL.createObjectURL = vi.fn(() => "blob:picture");
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("rowing-pals-week-2026-12-07.png");
      expect(this.href).toBe("blob:picture");
    });
    await sharePicture(blob, "", "download", "rowing-pals-week-2026-12-07.png");
    expect(click).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:picture");
    click.mockRestore();
  });

  it("whatTheBrowserCanDoIsAskedNotAssumed", () => {
    expect(canShareFiles()).toBe(false);
    Object.assign(navigator, { share: vi.fn(), canShare: vi.fn(() => true) });
    expect(canShareFiles()).toBe(true);
    Object.assign(navigator, { canShare: vi.fn(() => false) });
    expect(canShareFiles()).toBe(false);
    expect(canCopyPicture()).toBe(false);
    vi.stubGlobal("ClipboardItem", vi.fn());
    Object.assign(navigator, { clipboard: { write: vi.fn() } });
    expect(canCopyPicture()).toBe(true);
  });
});

describe("svgToPng", () => {
  it("drawsTheSvgAtTheScaleAndReturnsThePng", async () => {
    URL.createObjectURL = vi.fn(() => "blob:svg");
    URL.revokeObjectURL = vi.fn();
    class FakeImage {
      onload: () => void = () => {};
      onerror: () => void = () => {};
      set src(_: string) { queueMicrotask(() => this.onload()); }
    }
    vi.stubGlobal("Image", FakeImage);
    const drawImage = vi.fn();
    const png = new Blob(["png"], { type: "image/png" });
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }), toBlob: (cb: (b: Blob) => void) => cb(png) };
    const create = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => (tag === "canvas" ? (canvas as unknown as HTMLCanvasElement) : create(tag)));
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 360 450");
    expect(await svgToPng(svg, 3)).toBe(png);
    expect([canvas.width, canvas.height]).toEqual([1080, 1350]);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:svg");
    vi.restoreAllMocks();
  });
});
