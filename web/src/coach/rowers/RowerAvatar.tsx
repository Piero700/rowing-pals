import { initials } from "../rules/names";

/** A round avatar with the rower's initials; the name is always written beside it, so it is hidden from readers. */
export function RowerAvatar({ name, large = false }: { name: string; large?: boolean }) {
  return <span className={large ? "rc-avatar rc-avatar-large" : "rc-avatar"} aria-hidden="true">{initials(name)}</span>;
}
