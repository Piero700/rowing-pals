/** The New version's header breadcrumb (spec: "the page title and a breadcrumb on the left"): a faint "/ <context>" after the
 * page title, naming what the page has open (the week or month on the Calendar, the open rower, workout, boat or Club
 * section). Plain text; a long context ends in an ellipsis, with the whole of it as the tooltip. Nothing when there is none. */
export function Breadcrumb({ context }: { context: string | null | undefined }) {
  if (!context) return null;
  return (
    <span className="d-crumb num" title={context}>
      / {context}
    </span>
  );
}
