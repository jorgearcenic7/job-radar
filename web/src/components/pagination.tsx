import Link from "next/link";
import type { ReactNode } from "react";

import { jobSearchHref, type JobFilters } from "@/lib/job-search";

type PageLinkProps = {
  href: string | null;
  children: ReactNode;
};

function PageLink({ href, children }: PageLinkProps) {
  if (href === null) {
    return (
      <span className="btn text-slate-400" aria-disabled="true">
        {children}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className="btn"
    >
      {children}
    </Link>
  );
}

type PaginationProps = {
  filters: JobFilters;
  page: number;
  totalPages: number;
};

export function Pagination({ filters, page, totalPages }: PaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  const previousHref = page > 1 ? jobSearchHref(filters, page - 1) : null;
  const nextHref =
    page < totalPages ? jobSearchHref(filters, page + 1) : null;

  return (
    <nav
      className="mt-6 flex items-center justify-between gap-3 sm:justify-center sm:gap-5"
      aria-label="Paginación de ofertas"
    >
      <PageLink href={previousHref}>Anterior</PageLink>

      <span className="text-sm text-muted">
        {page} de {totalPages}
      </span>

      <PageLink href={nextHref}>Siguiente</PageLink>
    </nav>
  );
}
