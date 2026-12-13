/** A small rounded label: red-tinted for a warning about the rower ("No session in 12 days"), neutral for everything
 *  else ("Likely mis-tagged…", "Age 22", "Private account"). */
export function FlagChip({ text, warning = false }: { text: string; warning?: boolean }) {
  return <span className={warning ? "rc-chip rc-chip-warning" : "rc-chip"}>{text}</span>;
}
