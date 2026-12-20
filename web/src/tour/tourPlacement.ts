export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface Placement {
  top: number;
  left: number;
  /** Which side of the part it points at the card sits on; "middle" when there is nothing to point at. */
  side: "right" | "below" | "above" | "left" | "middle";
}

/** Where the card goes: beside the part it points at (right of a side bar item, else below, above or left of it), never
 *  covering it where there is room, and always inside the window with `margin` to spare. Sizes come from the page's tokens. */
export function placeCard(target: Box | null, card: { width: number; height: number }, view: { width: number; height: number }, gap: number, margin: number): Placement {
  const clampLeft = (left: number) => Math.max(margin, Math.min(left, view.width - card.width - margin));
  const clampTop = (top: number) => Math.max(margin, Math.min(top, view.height - card.height - margin));
  if (!target) {
    return { top: clampTop((view.height - card.height) / 2), left: clampLeft((view.width - card.width) / 2), side: "middle" };
  }
  const right = target.left + target.width + gap;
  const below = target.top + target.height + gap;
  const above = target.top - gap - card.height;
  const left = target.left - gap - card.width;
  // A narrow part (a side bar item) gets the card beside it; a wide one (a section of the page) above or below it.
  const narrow = target.width < view.width / 3;
  if (narrow && right + card.width + margin <= view.width) {
    return { top: clampTop(target.top + target.height / 2 - card.height / 2), left: right, side: "right" };
  }
  if (below + card.height + margin <= view.height) return { top: below, left: clampLeft(target.left), side: "below" };
  if (above >= margin) return { top: above, left: clampLeft(target.left), side: "above" };
  if (left >= margin) return { top: clampTop(target.top + target.height / 2 - card.height / 2), left, side: "left" };
  // No room beside it (a tall part on a small screen): the foot of the window, over the part.
  return { top: clampTop(view.height - card.height - margin), left: clampLeft((view.width - card.width) / 2), side: "below" };
}
