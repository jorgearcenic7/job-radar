import { CompanyLink } from "@/components/company-link";
import { describeDate } from "@/lib/dates";

import { decideAlert } from "./actions";
import { linkedinUrl, type AlertOffer } from "./alert-offer";

const VISIBLE = 5;

export function AlertList({ offers }: { offers: AlertOffer[] }) {
  if (offers.length === 0) return null;

  const rest = offers.slice(VISIBLE);
  return (
    <section aria-labelledby="alerts-heading">
      <h2 id="alerts-heading" className="heading">De tus alertas de LinkedIn</h2>
      <p className="note mt-1 mb-4">
        LinkedIn no incluye la descripción en el correo, así que no se comparan con tu CV.
      </p>
      <Offers items={offers.slice(0, VISIBLE)} />
      {rest.length > 0 && (
        <details className="mt-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-slate-600">
            {rest.length === 1 ? "Ver otra" : `Ver otras ${rest.length}`}
          </summary>
          <Offers items={rest} />
        </details>
      )}
    </section>
  );
}

function Offers({ items }: { items: AlertOffer[] }) {
  const now = new Date();
  return (
    <ul className="offer-list">
      {items.map(({ id, title, company, location, receivedAt }) => (
        <li key={id} className="offer-row">
          <div className="grid min-w-0 gap-1.5">
            <h3 className="offer-title">
              <a href={linkedinUrl(id)} target="_blank" rel="noopener noreferrer" className="offer-link">
                {title}
                <span className="sr-only"> (se abre en LinkedIn)</span>
              </a>
            </h3>
            <p className="text-sm font-medium break-words"><CompanyLink name={company} /></p>
            <p className="flex flex-wrap gap-x-4 text-sm text-muted">
              <span>{location}</span>
              <span>{describeDate(new Date(receivedAt), now)}</span>
            </p>
          </div>
          <form action={decideAlert} className="flex items-center gap-4 sm:flex-col sm:gap-0">
            <input type="hidden" name="id" value={id} />
            <button name="decision" value="save" className="btn" aria-label={`Guardar ${title} en ${company}`}>
              Guardar
            </button>
            <button name="decision" value="hide" className="btn-quiet" aria-label={`No me interesa ${title} en ${company}`}>
              No me interesa
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
