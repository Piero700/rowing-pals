// The boat's colour on the crewing screen (decision 87): none, the palette's swatches, and Any colour, which is the
// browser's own colour input. A colour is saved as upper-case "#RRGGBB".
import type { ReactElement } from "react";
import { SWATCHES, normalisedColour } from "./drawing/boatPalette";

export interface ColourPickerProps {
  /** "#RRGGBB" or null for none. */
  colour: string | null;
  onChange: (colour: string | null) => void;
}

/** What the colour input shows before a custom colour is chosen: the palette's grey. */
const START = SWATCHES.find((swatch) => swatch.name === "Grey")?.hex ?? SWATCHES[0].hex;

export function ColourPicker({ colour, onChange }: ColourPickerProps): ReactElement {
  const current = normalisedColour(colour);
  const isCustom = current !== null && !SWATCHES.some((swatch) => swatch.hex === current);
  return (
    <div className="cb-colours" role="group" aria-label="Colour">
      <button type="button" className="cb-swatch-button" aria-label="No colour" title="No colour" aria-pressed={current === null} onClick={() => onChange(null)}>
        <span className="cb-swatch cb-swatch-none" />
      </button>
      {SWATCHES.map((swatch) => (
        <button key={swatch.hex} type="button" className="cb-swatch-button" aria-label={swatch.name} title={swatch.name} aria-pressed={current === swatch.hex}
          onClick={() => onChange(swatch.hex)}>
          <span className="cb-swatch" style={{ background: swatch.hex }} />
        </button>
      ))}
      <label className="cb-any" data-chosen={isCustom ? "true" : undefined}>
        <input
          type="color" className="cb-any-input" aria-label={isCustom ? "Custom colour, chosen" : "Any colour"}
          value={(current ?? START).toLowerCase()} onChange={(e) => onChange(normalisedColour(e.target.value))}
        />
        <span className="cb-any-text">Any colour</span>
      </label>
    </div>
  );
}
