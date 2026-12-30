import { LocationIcon } from "@/components/icons";

const MAX_LOCATIONS = 3;

function describeLocations(locations: string[]): string {
  if (locations.length === 0) return "Ubicación no indicada";
  const shown = locations.slice(0, MAX_LOCATIONS).join(", ");
  const hidden = locations.length - MAX_LOCATIONS;
  return hidden > 0 ? `${shown} y ${hidden} más` : shown;
}

export function describeYears(years: number | null): string | null {
  if (years === null) return null;
  if (years === 0) return "Sin experiencia mínima";
  return `${years} ${years === 1 ? "año" : "años"} de experiencia`;
}

export function OfferFacts({ locations, years, salary }: {
  locations: string[];
  years: string | null;
  salary: string | null;
}) {
  return (
    <p className="offer-facts">
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <LocationIcon />
        {describeLocations(locations)}
      </span>
      {years && <span>{years}</span>}
      {salary && <span className="font-medium text-ink">{salary}</span>}
    </p>
  );
}
