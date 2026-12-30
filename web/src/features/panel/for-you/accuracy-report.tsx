import { measureAccuracy, MIN_RATINGS, type Rating } from "./accuracy";

/** Cuánto acierta «Para ti» según lo que la persona ha ido marcando. */
export function AccuracyReport({ ratings }: { ratings: Rating[] }) {
  const { total, bands } = measureAccuracy(ratings);
  if (total.rated === 0) return null;

  return (
    <section aria-labelledby="accuracy-heading" className="card">
      <h2 id="accuracy-heading" className="heading">¿Acierta con lo que te gusta?</h2>
      {total.rated < MIN_RATINGS ? (
        <p className="note mt-1">
          Has valorado {total.rated} de {MIN_RATINGS} ofertas. Con {MIN_RATINGS} sabrás si el
          porcentaje de compatibilidad te sirve.
        </p>
      ) : (
        <>
          <p className="note mt-1">
            Te interesaron {total.interested} de las {total.rated} que has valorado
            {bands.length > 0 && ". Según su compatibilidad"}.
          </p>
          <ul className="mt-4 grid gap-3">
            {bands.map(({ label, interested, rated }) => (
              <li key={label} className="text-sm">
                <span className="flex justify-between gap-3">
                  <strong>{label}</strong>
                  <span className="shrink-0 text-slate-600">{interested} de {rated}</span>
                </span>
                <progress aria-hidden="true" className="bar mt-1.5" value={interested} max={rated} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
