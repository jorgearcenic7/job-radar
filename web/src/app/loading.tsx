import { OfferListSkeleton } from "@/components/offer-list-skeleton";

export default function Loading() {
  return (
    <main className="page">
      <p role="status" className="sr-only">Cargando…</p>
      <div aria-hidden="true" className="grid gap-3">
        <div className="skeleton h-8 w-64 max-w-full" />
        <div className="skeleton h-11 w-full" />
        <OfferListSkeleton />
      </div>
    </main>
  );
}
