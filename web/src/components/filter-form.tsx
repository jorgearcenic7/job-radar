import Link from "next/link";

import { SearchIcon } from "@/components/icons";
import { REACHABLE_YEARS, ROLE_FAMILIES, ZONES } from "@/lib/job-facets";
import {
  hasActiveFilters,
  placeValue,
  type JobFilters,
} from "@/lib/job-search";

type FilterFormProps = {
  filters: JobFilters;
  companies: string[];
  countries: string[];
  hasFacets: boolean;
};

export function FilterForm({
  filters,
  companies,
  countries,
  hasFacets,
}: FilterFormProps) {
  // Los campos no están controlados: cambiar la key cuando cambian los filtros
  // remonta el formulario para que los defaultValue reflejen la URL actual.
  return (
    <form key={JSON.stringify(filters)} className="filter-panel">
      <div className="search-field">
        <SearchIcon className="h-5 w-5 shrink-0" strokeWidth="1.8" />

        <input
          name="q"
          defaultValue={filters.q}
          placeholder="Buscar por puesto..."
          aria-label="Buscar por título"
        />
      </div>

      <select
        name="company"
        defaultValue={filters.company}
        aria-label="Filtrar por empresa"
        className="company-select"
      >
        <option value="">Todas las empresas</option>
        {companies.map((company) => (
          <option key={company} value={company}>
            {company}
          </option>
        ))}
      </select>

      <select
        name="country"
        defaultValue={placeValue(filters)}
        aria-label="Filtrar por lugar"
        className="company-select"
      >
        <option value="">Todos los países</option>
        {hasFacets && (
          <optgroup label="Zonas">
            {Object.entries(ZONES).map(([zone, label]) => (
              <option key={zone} value={`zone:${zone}`}>
                {label}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Países">
          {countries.map((country) => (
            <option key={country} value={country}>
              {country}
            </option>
          ))}
        </optgroup>
      </select>

      {hasFacets && (
        <select
          name="family"
          defaultValue={filters.family}
          aria-label="Filtrar por tipo de puesto"
          className="company-select"
        >
          <option value="">Todos los puestos</option>
          {Object.entries(ROLE_FAMILIES).map(([family, label]) => (
            <option key={family} value={family}>
              {label}
            </option>
          ))}
        </select>
      )}

      {hasFacets && (
        <label className="match-toggle">
          <input
            type="checkbox"
            name="reachable"
            value="1"
            defaultChecked={filters.reachable}
          />
          <span>Hasta {REACHABLE_YEARS} años</span>
        </label>
      )}

      <label className="match-toggle">
        <input
          type="checkbox"
          name="selected"
          value="1"
          defaultChecked={filters.selected}
        />
        <span>Solo coincidencias</span>
      </label>

      <button className="primary-button">Aplicar filtros</button>

      {hasActiveFilters(filters) && (
        <Link href="/" className="clear-link">
          Limpiar
        </Link>
      )}
    </form>
  );
}
