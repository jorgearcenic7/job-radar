/** Hueco de la lista mientras llega, con la altura aproximada de una oferta. */
export function OfferListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="offer-list" aria-hidden="true">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="grid gap-2.5 border-b border-line p-5 last:border-b-0">
          <div className="skeleton h-5 w-2/5" />
          <div className="skeleton h-4 w-1/4" />
          <div className="skeleton h-4 w-3/5" />
        </div>
      ))}
    </div>
  );
}
