"use client";

import Form from "next/form";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";

import { FilterIcon, SearchIcon } from "@/components/icons";
import { REACHABLE_YEARS, ROLE_FAMILIES, ZONES } from "@/lib/job-facets";
import {
  DEFAULT_COUNTRY,
  jobSearchHref,
  parseFilters,
  placeValue,
  type JobFilters,
} from "@/lib/job-search";

type FilterFormProps = {
  filters: JobFilters;
  companies: string[];
  countries: string[];
  hasFacets: boolean;
};

/**
 * Los cambios se aplican al momento; el texto, al pulsar Intro. Sin JavaScript
 * sigue siendo un formulario GET con su botón.
 */
export function FilterForm({ filters, companies, countries, hasFacets }: FilterFormProps) {
  const router = useRouter();
  const query = useRef<HTMLInputElement>(null);
  const [searching, startTransition] = useTransition();
  // Lo elegido se ve sin esperar al servidor. Si la URL cambia por otra vía
  // (atrás, «Quitar los filtros»), manda la URL.
  const url = JSON.stringify(filters);
  const [draft, setDraft] = useState({ url, filters });
  if (draft.url !== url) setDraft({ url, filters });
  const current = draft.filters;

  const search = (next: JobFilters) => {
    setDraft({ url, filters: next });
    startTransition(() => router.push(jobSearchHref(next, 1), { scroll: false }));
  };
  const change = (changes: Partial<JobFilters>) =>
    search({ ...current, q: query.current?.value.trim() ?? "", ...changes });
  const changePlace = (value: string) => {
    const { zone, country } = parseFilters({ country: value });
    change({ zone, country });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    change({});
  };

  const places = {
    [DEFAULT_COUNTRY]: "España",
    ...(hasFacets
      ? Object.fromEntries(Object.entries(ZONES).map(([zone, label]) => [`zone:${zone}`, label]))
      : {}),
    "": "Todo el mundo",
  };
  const place = placeValue(current);
  const [showMore, setShowMore] = useState(false);
  const active = [
    current.reachable,
    current.selected,
    current.family,
    current.company,
    !(place in places),
  ].filter(Boolean).length;

  return (
    <Form action="/" onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-busy={searching}>
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Buscar por puesto, empresa o ciudad</span>
          <SearchIcon className="pointer-events-none absolute top-3 left-3 h-5 w-5 text-slate-400" />
          <input
            ref={query}
            key={filters.q}
            name="q"
            type="search"
            enterKeyHint="search"
            defaultValue={filters.q}
            placeholder="Puesto, empresa o ciudad"
            className="input pl-10"
          />
        </label>
        {/* En el móvil busca la tecla del teclado: el sitio es para «Filtros». */}
        <button className="btn btn-primary max-sm:sr-only">{searching ? "Buscando…" : "Buscar"}</button>
        <button type="button" className="btn" aria-expanded={showMore} aria-controls="more-filters" onClick={() => setShowMore(!showMore)}>
          <FilterIcon />
          Filtros{active > 0 && ` (${active})`}
        </button>
      </div>

      <fieldset className="-mx-5 flex min-w-0 gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <legend className="sr-only">Dónde</legend>
        {Object.entries(places).map(([value, label]) => (
          <label key={value} className="chip">
            <input type="radio" name="country" value={value} checked={place === value} onChange={() => changePlace(value)} className="sr-only" />
            {label}
          </label>
        ))}
      </fieldset>

      <div id="more-filters" hidden={!showMore} className="card gap-4 sm:grid-cols-3 [&:not([hidden])]:grid">
        <div className="flex flex-wrap gap-2 sm:col-span-3">
          {hasFacets && (
            <label className="chip">
              <input type="checkbox" name="reachable" value="1" checked={current.reachable} onChange={(event) => change({ reachable: event.target.checked })} />
              Hasta {REACHABLE_YEARS} años de experiencia
            </label>
          )}
          <label className="chip">
            <input type="checkbox" name="selected" value="1" checked={current.selected} onChange={(event) => change({ selected: event.target.checked })} />
            Solo las que encajan
          </label>
        </div>
        {hasFacets && (
          <label className="field">
            Tipo de puesto
            <select name="family" value={current.family} onChange={(event) => change({ family: event.target.value as JobFilters["family"] })} className="input">
              <option value="">Todos</option>
              {Object.entries(ROLE_FAMILIES).map(([family, label]) => (
                <option key={family} value={family}>{label}</option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          Empresa
          <select name="company" value={current.company} onChange={(event) => change({ company: event.target.value })} className="input">
            <option value="">Todas</option>
            {companies.map((company) => <option key={company} value={company}>{company}</option>)}
          </select>
        </label>
        <label className="field">
          Otro país
          <select value={place in places ? "" : place} onChange={(event) => changePlace(event.target.value || DEFAULT_COUNTRY)} className="input">
            <option value="">Ninguno</option>
            {countries.filter((country) => country !== DEFAULT_COUNTRY).map((country) => (
              <option key={country} value={country}>{country}</option>
            ))}
          </select>
        </label>
        {!(place in places) && <input type="hidden" name="country" value={place} />}
      </div>
    </Form>
  );
}
