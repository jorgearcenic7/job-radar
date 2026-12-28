import Link from "next/link";

import { CompanyLink } from "@/components/company-link";
import { IntentLink } from "@/components/intent-link";
import { JobBoardCredit } from "@/components/job-board-credit";
import { describeYears, OfferFacts } from "@/components/offer-facts";
import { describeDate } from "@/lib/dates";
import type { Job } from "@/lib/jobs";
import { offerHref } from "@/lib/offer-link";

const MATCH_LABELS: Record<string, { label: string; tone: string }> = {
  "Buena coincidencia": { label: "Encaja con el perfil", tone: "tag-good" },
  Stretch: { label: "Encaja en parte", tone: "tag-warn" },
};

function MatchTag({ status }: { status: string | null }) {
  const { label, tone } = MATCH_LABELS[status ?? ""] ?? { label: "Coincidencia", tone: "tag-good" };
  return <span className={`tag ${tone}`}>{label}</span>;
}

function OfferRow({ job, now }: { job: Job; now: Date }) {
  return (
    <li className="offer-row">
      <div className="grid min-w-0 gap-1.5">
        <h3 className="offer-title">
          <IntentLink href={offerHref({ source: job.source, job: job.source_job_id })} className="offer-link">
            {job.title}
          </IntentLink>
        </h3>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
          <CompanyLink name={job.company} />
          <JobBoardCredit source={job.source} />
          {job.openings > 1 && <span className="tag">{job.openings} vacantes</span>}
        </p>
        <OfferFacts locations={job.locations} years={describeYears(job.min_years)} salary={job.salary_text} />
      </div>
      <p className="flex items-center gap-3 text-sm text-muted sm:flex-col sm:items-end sm:gap-2">
        {job.selected && <MatchTag status={job.match_status} />}
        {describeDate(job.first_seen_at, now)}
      </p>
    </li>
  );
}

export function OfferList({ jobs }: { jobs: Job[] }) {
  if (jobs.length === 0) {
    return (
      <div className="empty">
        <h2 className="heading">No hay ofertas con esos filtros</h2>
        <p className="note mx-auto mt-1 mb-5">Prueba con otra zona o con menos filtros.</p>
        <Link href="/" className="btn">Quitar los filtros</Link>
      </div>
    );
  }
  const now = new Date();

  return (
    <ul className="offer-list">
      {jobs.map((job) => <OfferRow key={`${job.source}:${job.source_job_id}`} job={job} now={now} />)}
    </ul>
  );
}
