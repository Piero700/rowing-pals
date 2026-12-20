import { type WaterFlag as Flag, waterText } from "./clubService";

/** The club's water flag, set by the coaches or safety officer. */
export function WaterFlag({ water }: { water: Flag }) {
  return (
    <p className="go-flag" role="note">
      <span className={`go-flag-dot go-flag-${water.flag}`} aria-hidden="true" />
      {waterText(water)}
    </p>
  );
}
