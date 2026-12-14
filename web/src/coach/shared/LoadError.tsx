/** A page that fails to load says what failed and offers Try again, inside the page so the side bar stays. */
export function LoadError({ what, detail, onRetry }: { what: string; detail?: string; onRetry: () => void }) {
  const text = `Couldn’t load ${what}. ${detail ?? ""}`.trim();
  return (
    <div className="cal-error-row">
      <p className="cal-error" role="alert">{text}</p>
      <button type="button" className="cal-text-button" onClick={onRetry}>Try again</button>
    </div>
  );
}
