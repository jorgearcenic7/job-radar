const ROWS = [0, 1, 2, 3, 4];

export default function Loading() {
  return (
    <main className="page">
      <p role="status" className="sr-only">Cargando…</p>
      <div aria-hidden="true" className="grid gap-3">
        <div className="skeleton h-8 w-64 max-w-full" />
        <div className="skeleton h-11 w-full" />
        <div className="offer-list mt-4">
          {ROWS.map((row) => (
            <div key={row} className="grid gap-2.5 border-b border-line p-5 last:border-b-0">
              <div className="skeleton h-5 w-2/5" />
              <div className="skeleton h-4 w-1/4" />
              <div className="skeleton h-4 w-3/5" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
