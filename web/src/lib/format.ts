/** Round half away from zero, as Swift's `rounded()`. */
const roundHalfAway = (x: number): number => (x < 0 ? -Math.round(-x) : Math.round(x));

/** How every screen writes a distance (decision 129): "2,000 m". */
export const metresText = (metres: number): string => `${Math.trunc(metres).toLocaleString("en-GB")} m`;

/** Metres as kilometres to one decimal, with a trailing ".0" dropped: "42.5 km", "60 km", "0 km". */
export const kmText = (metres: number): string => `${roundHalfAway(metres / 100) / 10} km`;
