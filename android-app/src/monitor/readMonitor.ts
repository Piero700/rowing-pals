import { reader, type Word } from "../../modules/monitor-reader";
import { emptyFields, intervalRows, isInterval, parse, settled, splitRows, tableToReadAgain, withRepsFromRows, type MonitorFields } from "./monitorParser";
import type { TextObservation } from "./observation";

/** How tall the numbers are, in pixels, in each closer look. A digit read the same way at both sizes is very likely right. */
const CLOSER_LOOKS = [45, 125];
const LARGEST_SCALE = 4;

const seen = (words: readonly Word[]): TextObservation[] => words.map(({ text, confidence, ...box }) => ({ text, confidence, box }));

/** What the words in a photo say, as an erg's results screen. */
export function fieldsFrom(observations: TextObservation[]): MonitorFields {
  const table = intervalRows(observations);
  const fields = withRepsFromRows(parse(observations), table);
  const rows = table.filter((row) => !row.isSummary);
  if (isInterval(fields)) return { ...fields, repRows: rows };
  const splits = splitRows(table);
  return { ...fields, splitRowsMs: splits, splitRows: splits ? rows : null };
}

/**
 * Reads a monitor photo on the phone. When the rows don't add up it looks again, closer in, at two sizes and keeps the
 * readings that do. A photo that can't be read comes back empty, for the rower to type.
 */
export async function readMonitor(uri: string): Promise<MonitorFields> {
  if (!reader) return emptyFields();
  try {
    const { words, photoHeight } = await reader.readText(uri, null, 1);
    const first = seen(words);
    const table = tableToReadAgain(first);
    if (!table || table.textHeight <= 0) return fieldsFrom(first);
    const looks: TextObservation[][] = [];
    for (const height of CLOSER_LOOKS) {
      const scale = Math.min(height / (table.textHeight * photoHeight), LARGEST_SCALE);
      // A look that fails leaves the first reading standing.
      const look = await reader.readText(uri, table.region, scale).catch(() => null);
      if (look) looks.push(seen(look.words));
    }
    return fieldsFrom(settled(first, looks));
  } catch {
    return emptyFields();
  }
}
