/** Una oferta valorada y el porcentaje que se mostraba, si lo había. */
export type Rating = { interested: boolean; fit: number | null };

export type Band = { label: string; rated: number; interested: number };

/** Con menos valoraciones, un porcentaje de aciertos no dice nada. */
export const MIN_RATINGS = 20;
const MIN_PER_BAND = 5;

const BANDS = [
  { label: "70 % o más", from: 70 },
  { label: "Entre 40 y 69 %", from: 40 },
  { label: "Menos de 40 %", from: 0 },
];

/**
 * Cuántas de las ofertas valoradas interesaban, en total y según el porcentaje
 * de compatibilidad. Solo mide lo que se enseñó: no sabe lo que faltó.
 */
export function measureAccuracy(ratings: Rating[]) {
  const count = (label: string, some: Rating[]): Band => ({
    label,
    rated: some.length,
    interested: some.filter(({ interested }) => interested).length,
  });
  const bands = BANDS.map(({ label, from }, index) => {
    const below = BANDS[index - 1]?.from ?? 101;
    return count(label, ratings.filter(({ fit }) => fit !== null && fit >= from && fit < below));
  }).filter(({ rated }) => rated >= MIN_PER_BAND);

  return {
    total: count("Todas", ratings),
    /** Uno solo no permite comparar. */
    bands: bands.length > 1 ? bands : [],
  };
}
