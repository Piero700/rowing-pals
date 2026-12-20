// The New fee / Edit form's state and checks (draft C), apart from the form so they can be tested.
import { parsePounds, poundsInput } from "./money";
import { parseSizes } from "./feeRules";
import type { Fee, FeeDraft, FeeKind } from "./feeTypes";

export interface ItemState {
  /** Stays the same while the row is on screen. */
  key: string;
  id: string | null;
  name: string;
  price: string;
  sizes: string;
}

export interface FeeFormState {
  title: string;
  kind: FeeKind;
  amount: string;
  dueOn: string;
  howToPay: string;
  canPayInParts: boolean;
  places: string;
  signupBy: string;
  squadIds: string[];
  items: ItemState[];
}

let keys = 0;
export const newItem = (): ItemState => ({ key: `item-${++keys}`, id: null, name: "", price: "", sizes: "" });

export const emptyForm = (): FeeFormState => ({
  title: "", kind: "group", amount: "", dueOn: "", howToPay: "", canPayInParts: false, places: "", signupBy: "", squadIds: [], items: [newItem()],
});

export function formOf(fee: Fee): FeeFormState {
  return {
    title: fee.title, kind: fee.kind, amount: poundsInput(fee.amountPence), dueOn: fee.dueOn ?? "", howToPay: fee.howToPay ?? "",
    canPayInParts: fee.canPayInParts, places: fee.places === null ? "" : String(fee.places), signupBy: fee.signupBy ?? "",
    squadIds: fee.audience === "squads" ? [...fee.squadIds] : [],
    items: fee.items.length === 0 ? [newItem()] : fee.items.map((i) => ({
      key: `item-${++keys}`, id: i.id, name: i.name, price: poundsInput(i.pricePence), sizes: i.sizes.join(", "),
    })),
  };
}

/** The same form, compared without the rows' screen keys: has anything been changed? */
export const snapshot = (s: FeeFormState): string => JSON.stringify({ ...s, items: s.items.map(({ key: _key, ...rest }) => rest) });

/** Items with nothing typed in them are left out. */
const filledItems = (s: FeeFormState) => s.items.filter((i) => i.name.trim() !== "" || i.price.trim() !== "" || i.sizes.trim() !== "");

/** What stops it being saved, in the database's words; null when it can be. */
export function formProblem(s: FeeFormState): string | null {
  if (s.title.trim() === "") return "Say what the fee is for.";
  if (s.title.trim().length > 80) return "Keep what it’s for to 80 characters.";
  if (s.kind !== "pick" && parsePounds(s.amount) === null) return "Enter the amount each.";
  if (s.kind === "signup" && s.places.trim() !== "" && !/^\d+$/.test(s.places.trim())) return "Places is a number from 1.";
  if (s.kind === "signup" && s.places.trim() !== "" && (parseInt(s.places, 10) < 1 || parseInt(s.places, 10) > 10000)) return "Places is a number from 1.";
  if (s.howToPay.length > 1000) return "How to pay holds up to 1,000 characters.";
  if (s.kind === "pick") {
    const items = filledItems(s);
    if (items.length === 0) return "Add at least one item.";
    if (items.some((i) => i.name.trim() === "")) return "Name every item.";
    if (items.some((i) => i.name.trim().length > 60)) return "Keep an item’s name to 60 characters.";
    if (items.some((i) => parsePounds(i.price) === null)) return "Give every item a price.";
  }
  return null;
}

/** The form as save_fee takes it. Call only once `formProblem` is null. */
export function toDraft(s: FeeFormState): FeeDraft {
  return {
    title: s.title.trim(),
    kind: s.kind,
    amountPence: s.kind === "pick" ? null : parsePounds(s.amount),
    dueOn: s.dueOn === "" ? null : s.dueOn,
    howToPay: s.howToPay,
    canPayInParts: s.canPayInParts,
    places: s.kind === "signup" && s.places.trim() !== "" ? parseInt(s.places, 10) : null,
    signupBy: s.kind !== "group" && s.signupBy !== "" ? s.signupBy : null,
    squadIds: s.squadIds,
    items: s.kind === "pick"
      ? filledItems(s).map((i) => ({ id: i.id, name: i.name.trim(), pricePence: parsePounds(i.price) ?? 0, sizes: parseSizes(i.sizes) }))
      : [],
  };
}
