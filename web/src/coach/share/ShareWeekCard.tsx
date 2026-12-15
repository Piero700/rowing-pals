import { forwardRef } from "react";
import type { ShareCardRow } from "../rules/shareCardRules";
import { layoutCard } from "./shareCardLayout";
import { card, fontFamily, ink } from "./shareCardTokens";

/** The picture a coach shares to WhatsApp (ShareWeekCardView; decision 110): a week ("This week", "Novice men ·
 * 23–29 Nov") or one workout (its title, "Wed 25 Nov · 06:30"). An SVG so it can be shown on the page and made into a
 * PNG; always the dark palette, fixed 360 wide, height from the rows. */
export const ShareWeekCard = forwardRef<SVGSVGElement, { heading: string; subheading: string; rows: ShareCardRow[]; signUp?: boolean }>(
  function ShareWeekCard({ heading, subheading, rows, signUp = true }, ref) {
    const layout = layoutCard(heading, subheading, rows, signUp);
    return (
      <svg
        ref={ref} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Picture to share" width={layout.width} height={layout.height}
        viewBox={`0 0 ${layout.width} ${layout.height}`} fontFamily={fontFamily}
      >
        <rect width={layout.width} height={layout.height} fill={ink.ground} />
        {layout.boxes.map((b) => (
          <rect key={b.id} x={b.x} y={b.y} width={b.width} height={b.height} rx={card.rowRadius} fill={ink.card} />
        ))}
        {layout.lines.map((l, i) => (
          <text
            key={i} x={l.x} y={l.y} fontSize={l.style.size} fontWeight={l.style.weight} fill={ink[l.colour]}
            letterSpacing={l.style.tracking === 0 ? undefined : l.style.tracking * l.style.size}
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {l.text}
          </text>
        ))}
      </svg>
    );
  },
);
