import Link from "next/link";
import { JobBoardCredit } from "@/components/job-board-credit";
import { LocationIcon, SearchIcon } from "@/components/icons";
import { radarOfferHref } from "@/features/ats/presentation/radar-offer";
import type { Job } from "@/lib/jobs";
import { safeExternalUrl } from "@/lib/urls";

function JobLink({ url }: { url: string }) {
  const safeUrl = safeExternalUrl(url);

  if (!safeUrl) {
    return (
      <span className="job-link cursor-not-allowed opacity-50">
        Enlace no disponible
      </span>
    );
  }

  return (
    <a
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="job-link"
    >
      Ver oferta
      <span aria-hidden="true">↗</span>
    </a>
  );
}

function MatchBadge({ status }: { status: string | null }) {
  return (
    <span
      className={`match-badge ${
        status === "Stretch" ? "match-badge-stretch" : ""
      }`}
    >
      <span />
      {status ?? "Coincidencia"}
    </span>
  );
}

const MAX_LOCATIONS = 3;

function describeLocations({ locations }: Job): string {
  if (locations.length === 0) return "Ubicación no indicada";
  const shown = locations.slice(0, MAX_LOCATIONS).join(" · ");
  const hidden = locations.length - MAX_LOCATIONS;
  return hidden > 0 ? `${shown} y ${hidden} más` : shown;
}

function JobCard({ job }: { job: Job }) {
  return (
    <article className={`job-card ${job.selected ? "job-card-selected" : ""}`}>
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="company-name">{job.company}</span>
          {job.selected && <MatchBadge status={job.match_status} />}
          {job.is_new && <span className="new-badge">Nueva</span>}
          {job.openings > 1 && (
            <span className="openings-badge">{job.openings} vacantes</span>
          )}
          <JobBoardCredit source={job.source} />
        </div>

        <h3 className="job-title">{job.title}</h3>

        <div className="job-meta">
          <LocationIcon />
          <span>{describeLocations(job)}</span>
        </div>

        {(job.salary_text || job.experience_text) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {job.salary_text && (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
                {job.salary_text}
              </span>
            )}
            {job.experience_text && (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                {job.experience_text}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-3 sm:flex-col sm:items-end lg:flex-row lg:items-center">
        <Link
          href={radarOfferHref(job.source, job.source_job_id)}
          prefetch={false}
          aria-label={`Analizar mi CV para ${job.title} en ${job.company}`}
          className="ats-quiet-button"
        >
          Analizar mi CV
        </Link>
        <JobLink url={job.url} />
      </div>
    </article>
  );
}

function EmptyState() {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <SearchIcon className="h-6 w-6" strokeWidth="1.6" />
      </div>
      <h3>Sin resultados</h3>
      <p>Prueba con otra búsqueda o elimina alguno de los filtros.</p>
    </div>
  );
}

export function JobList({ jobs }: { jobs: Job[] }) {
  if (jobs.length === 0) {
    return <EmptyState />;
  }

  return (
    <div className="job-list">
      {jobs.map((job) => (
        <JobCard key={`${job.source}:${job.source_job_id}`} job={job} />
      ))}
    </div>
  );
}
