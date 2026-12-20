import { WeekSkeleton } from "../week/WeekSkeleton";

export function Loading() {
  return (
    <div aria-busy="true">
      <WeekSkeleton />
    </div>
  );
}

export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <>
      <p className="form-error">{`Couldn’t load ${what}. Check your connection and try again.`}</p>
      <button className="form-link" type="button" onClick={onRetry}>Try again</button>
    </>
  );
}
