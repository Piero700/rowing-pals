// How a display name is shortened, in one place: "Ben Carter" is "Ben" and "BC".

/** A display name's first word, whatever the spacing: "Ben Carter" is "Ben", "  Nina  Bergström" is "Nina". Empty for no name. */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? "";

/** Up to two capital letters, the first of each of the first two words: "Ben Carter" is "BC". */
export const initials = (name: string): string =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
