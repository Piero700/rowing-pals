/** Stands in for a screen until its phase replaces it. */
export function Placeholder({ title }: { title: string }) {
  return (
    <section className="coach-page">
      <h1>{title}</h1>
    </section>
  );
}
