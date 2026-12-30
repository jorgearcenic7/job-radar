import Link from "next/link";
import { redirect } from "next/navigation";

import { FilterForm } from "@/components/filter-form";
import { OfferList } from "@/components/offer-list";
import { Pagination } from "@/components/pagination";
import { UpdateStatus } from "@/components/update-status";
import {
  PAGE_SIZE,
  hasActiveFilters,
  jobSearchHref,
  parseFilters,
  parsePage,
} from "@/lib/job-search";
import { getJobBoard } from "@/lib/jobs";

export const dynamic = "force-dynamic";

const number = new Intl.NumberFormat("es");

export default async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const page = parsePage(params.page);
  const offset = (page - 1) * PAGE_SIZE;

  const board = await getJobBoard(filters, offset);
  const { totalResults, jobs } = board;
  const totalPages = Math.max(1, Math.ceil(totalResults / PAGE_SIZE));

  if (page > totalPages) {
    redirect(jobSearchHref(filters, totalPages));
  }

  return (
    <main className="page">
      <header className="mb-5">
        <h1 className="page-title">Ofertas de datos, IA y software</h1>
        <div className="mt-1.5 flex flex-wrap gap-x-5 text-sm text-muted">
          <p>
            {number.format(board.totalJobs)} ofertas activas de {number.format(board.companies.length)}{" "}
            empresas
          </p>
          <UpdateStatus secondsSinceUpdate={board.secondsSinceUpdate} />
        </div>
      </header>

      <FilterForm
        filters={filters}
        companies={board.companies}
        countries={board.countries}
        hasFacets={board.hasFacets}
      />

      <section className="mt-7" aria-labelledby="results-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="results-heading" className="text-sm font-semibold" aria-live="polite">
            {totalResults === 1 ? "1 oferta" : `${number.format(totalResults)} ofertas`}
            {page > 1 && <span className="font-normal text-muted">, página {page} de {totalPages}</span>}
          </h2>
          {hasActiveFilters(filters) && (
            <Link href="/" scroll={false} className="btn-quiet">Quitar los filtros</Link>
          )}
        </div>
        <OfferList jobs={jobs} />
        <Pagination filters={filters} page={page} totalPages={totalPages} />
      </section>
    </main>
  );
}
