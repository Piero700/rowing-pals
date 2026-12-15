import { RPIcon } from "../../icons/RPIcon";

/** The app's `Tokens.Icon.verifiedStroke`: heavier, so the small shield reads at a glance. */
const VERIFIED_STROKE = 2.4;

/** The verified tag (VerifiedBadge, decision 98): a shield with a tick in `--accent-verified`, beside a club's name. */
export function VerifiedBadge() {
  return <RPIcon name="verified" className="cd-verified" weight={VERIFIED_STROKE} label="Verified club" />;
}
