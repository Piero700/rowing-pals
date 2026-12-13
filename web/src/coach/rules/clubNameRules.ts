/** Club names (port of Core/Services/ClubNameRules.swift): no two clubs share a name, compared ignoring capitals and extra spaces. */
export const maxLength = 60;

const length = (text: string) => Array.from(text).length;

/** The name as it's stored: trimmed, every run of spaces made one. */
export function tidied(name: string): string {
  return name.split(/\s+/).filter(Boolean).join(" ");
}

/** The form two names are compared in, as `club_name_key` in the database. */
export function key(name: string): string {
  return tidied(name).toLowerCase();
}

/** Whether two names count as the same name. */
export function isSameName(first: string, second: string): boolean {
  return key(first) === key(second);
}

/** Why a name can't be used, in plain words; null when it's fine (it may still be taken). */
export function problem(name: string): string | null {
  const text = tidied(name);
  if (text === "") return "Give your club a name.";
  if (length(text) > maxLength) return `Club names can be up to ${maxLength} characters.`;
  return null;
}

/** What to say when another club already has the name. */
export function takenMessage(name: string): string {
  return `There’s already a club called ${tidied(name)}. Club names have to be different (capitals don’t count), so choose another name.`;
}
