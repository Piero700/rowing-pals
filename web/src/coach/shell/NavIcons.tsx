import type { ReactNode } from "react";
import { IconFrame } from "../../icons/RPIcon";
import { RP_ICONS, type RPIconName } from "../../icons/rpIcons";

/** Destinations the iPhone app has no icon for, drawn to match its set (decision 129). */
const WEB_ONLY = {
  menu: (<><path d="M4 7h16M4 12h16M4 17h16" /></>),
  club: (<><path d="M4 20V9l8-5 8 5v11" /><path d="M9 20v-6h6v6" /></>),
  /** Payments (decision 137): a pound sign, as the fees are kept in pounds. */
  payments: (<><path d="M16 7.5a3.5 3.5 0 0 0-6.5 1.5c0 3.5.5 5.5-2 9h10" /><path d="M7.5 13h7" /></>),
} satisfies Record<string, ReactNode>;

type WebOnly = keyof typeof WEB_ONLY;
export type NavIconName = RPIconName | WebOnly;

const isWebOnly = (name: NavIconName): name is WebOnly => name in WEB_ONLY;

/** One outline icon per destination: the app's own drawing wherever the app has that destination. Size comes from
 * --coach-icon-size. */
export function NavIcon({ name }: { name: NavIconName }) {
  return <IconFrame className="coach-nav-icon">{isWebOnly(name) ? WEB_ONLY[name] : RP_ICONS[name]}</IconFrame>;
}
