/** The same words the iPhone app refuses in comments and captions. */
const BLOCKED = new Set(["nigger", "nigga", "faggot", "retard", "kike", "chink", "spic", "tranny", "cunt", "whore", "slut"]);

export function isBlockedText(text: string): boolean {
  return text.toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).some((word) => BLOCKED.has(word));
}
