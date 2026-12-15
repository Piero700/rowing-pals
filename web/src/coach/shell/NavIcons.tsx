import type { ReactNode } from "react";
import { IconFrame } from "../../icons/RPIcon";
import { RP_ICONS, type RPIconName } from "../../icons/rpIcons";

/** Destinations the iPhone app has no icon for, drawn to match its set (decision 129). */
const WEB_ONLY = {
  needs: (<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" /></>),
  overview: (<><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="8" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /><rect x="13" y="13" width="8" height="8" rx="1.5" /></>),
  menu: (<><path d="M4 7h16M4 12h16M4 17h16" /></>),
  club: (<><path d="M4 20V9l8-5 8 5v11" /><path d="M9 20v-6h6v6" /></>),
} satisfies Record<string, ReactNode>;

type WebOnly = keyof typeof WEB_ONLY;
export type NavIconName = RPIconName | WebOnly;

const isWebOnly = (name: NavIconName): name is WebOnly => name in WEB_ONLY;

/** One outline icon per destination: the app's own drawing wherever the app has that destination. Size comes from
 * --coach-icon-size. */
export function NavIcon({ name }: { name: NavIconName }) {
  return <IconFrame className="coach-nav-icon">{isWebOnly(name) ? WEB_ONLY[name] : RP_ICONS[name]}</IconFrame>;
}
