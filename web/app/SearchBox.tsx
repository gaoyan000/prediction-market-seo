export function SearchBox({ q = "" }: { q?: string }) {
  return (
    <form className="search" action="/search" method="get" role="search">
      <input name="q" defaultValue={q} placeholder="e.g. Will the Fed cut rates at the next meeting?" aria-label="Search events" />
      <button type="submit">Search</button>
    </form>
  );
}
