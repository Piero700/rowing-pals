import type { AnchorHTMLAttributes } from "react";
import { Link, useInRouterContext } from "react-router-dom";

/** A link to another /go page. Inside the router it changes page without a reload; outside it (a screen tested on
 * its own) it is a plain link to the same address. */
export function GoLink({ to, ...rest }: { to: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  if (useInRouterContext()) return <Link to={to} {...rest} />;
  return <a href={`${import.meta.env.BASE_URL}${to.replace(/^\//, "")}`} {...rest} />;
}
