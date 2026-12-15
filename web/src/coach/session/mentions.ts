// Copying a paragraph of the shared note to a rower's own notes (decision 130): typing @ and choosing a rower marks the
// paragraph, and saving the note copies it. The copy is a note of its own from then on.

export interface Person {
  id: string;
  name: string;
}

/** One paragraph to copy to one rower. */
export interface MentionCopy {
  rowerId: string;
  name: string;
  text: string;
}

const paragraphs = (text: string): string[] => text.split("\n").map((p) => p.trim()).filter((p) => p !== "");

/** Whether `text` mentions exactly this name: "@Jack Smith" isn't a mention of Jack Smithson, and "@Jack Smith Jones" isn't
 * one of Jack Smith when `everyone` has both. */
export function mentions(text: string, name: string, everyone: readonly Person[] = []): boolean {
  const tag = `@${name}`;
  const longer = everyone.filter((p) => p.name.length > name.length && p.name.startsWith(name)).map((p) => p.name);
  for (let at = text.indexOf(tag); at !== -1; at = text.indexOf(tag, at + 1)) {
    if (longer.some((l) => text.startsWith(`@${l}`, at))) continue;
    const next = text.charAt(at + tag.length);
    if (next === "" || !/[\p{L}\p{N}]/u.test(next)) return true;
  }
  return false;
}

const words = (text: string): Set<string> => new Set(text.toLowerCase().split(/\s+/).filter(Boolean));

/** How much of two paragraphs is the same words, 0 to 1. */
function likeness(a: string, b: string): number {
  const [x, y] = [words(a), words(b)];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.max(x.size, y.size, 1);
}

/** From here two paragraphs are the same one, edited. */
const SAME_PARAGRAPH = 0.5;

/** What saving `text` over `saved` copies: for each rower chosen since the last save, the paragraphs that mention them and
 * weren't there before. A paragraph copied earlier and since reworded isn't copied again. */
export function copiesFor(saved: string, text: string, chosen: readonly Person[], everyone: readonly Person[] = chosen): MentionCopy[] {
  const before = paragraphs(saved);
  const now = paragraphs(text);
  const out: MentionCopy[] = [];
  const seen = new Set<string>();
  for (const person of chosen) {
    if (seen.has(person.id)) continue;
    seen.add(person.id);
    let fresh = now.filter((p) => mentions(p, person.name, everyone) && !before.includes(p));
    for (const old of before.filter((p) => mentions(p, person.name, everyone) && !now.includes(p))) {
      const best = [...fresh].sort((a, b) => likeness(b, old) - likeness(a, old))[0];
      if (best !== undefined && likeness(best, old) >= SAME_PARAGRAPH) fresh = fresh.filter((p) => p !== best);
    }
    for (const p of new Set(fresh)) out.push({ rowerId: person.id, name: person.name, text: p });
  }
  return out;
}

/** The @ being typed just before the caret: where it starts and what follows it, or null. */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const found = /(^|\s)@([^\n@]{0,40})$/.exec(text.slice(0, caret));
  return found ? { start: caret - found[2].length - 1, query: found[2] } : null;
}

const SHOWN = 8;

/** The rowers a half-typed name could be: the start of the whole name, or of any name in it. */
export function matching(query: string, people: readonly Person[]): Person[] {
  const q = query.toLowerCase();
  return people
    .filter((p) => {
      const name = p.name.toLowerCase();
      return name.startsWith(q) || name.split(/\s+/).some((part) => part.startsWith(q));
    })
    .slice(0, SHOWN);
}

/** The text with the chosen rower in place of the half-typed @, and where the caret goes. */
export function withMention(text: string, start: number, caret: number, name: string): { text: string; caret: number } {
  const put = `@${name} `;
  return { text: text.slice(0, start) + put + text.slice(caret).replace(/^ /, ""), caret: start + put.length };
}

/** The rowers a note can be about, each with a name of their own: two with the same name get their category after it, and a
 * number if that is the same too, so a note never goes to the wrong one. */
export function toPeople(members: readonly { id: string; name: string; group: string }[]): Person[] {
  const shared = (names: string[]) => new Set(names.filter((n, i) => names.indexOf(n) !== i));
  const twice = shared(members.map((m) => m.name));
  const named = members.map((m) => ({ id: m.id, name: twice.has(m.name) ? `${m.name} (${m.group})` : m.name }));
  const still = shared(named.map((m) => m.name));
  const count = new Map<string, number>();
  return named.map((m) => {
    if (!still.has(m.name)) return m;
    const n = (count.get(m.name) ?? 0) + 1;
    count.set(m.name, n);
    return { id: m.id, name: `${m.name} ${n}` };
  });
}
