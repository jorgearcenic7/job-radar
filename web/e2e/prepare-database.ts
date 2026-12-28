import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

import { databaseUrl } from "./environment.ts";

const migrations = path.resolve(import.meta.dirname, "../../sql");

type Offer = {
  company: string;
  title: string;
  location: string;
  zones: string[];
  family: string | null;
  years?: number;
  level?: string;
  daysOld?: number;
  selected?: boolean;
  source?: string;
  salary?: string;
  description: string;
};

// Empresas y ofertas inventadas.
const OFFERS: Offer[] = [
  {
    company: "Faro Pagos",
    title: "Data Engineer",
    location: "Madrid, Spain",
    zones: ["madrid"],
    family: "data_engineering",
    years: 2,
    selected: true,
    salary: "32.000 € - 40.000 €",
    description:
      "Sobre el equipo\nMovemos pagos de comercios.\nRequirements\n- Python and SQL\n- Experience with Airflow\nNice to have\n- Kubernetes\nWhat we offer\n- 25 días de vacaciones\n- Seguro médico",
  },
  {
    company: "Faro Pagos",
    title: "Data Engineer",
    location: "Remote - Spain",
    zones: ["remote"],
    family: "data_engineering",
    years: 2,
    daysOld: 2,
    description: "Requirements\n- Python and SQL",
  },
  {
    company: "Costa Norte",
    title: "Software Engineer",
    location: "Gijón, Asturias, Spain",
    zones: ["asturias"],
    family: "software",
    years: 1,
    daysOld: 1,
    description: "Requirements\n- Python, PostgreSQL and Docker",
  },
  {
    company: "Orbital",
    title: "AI Engineer",
    location: "Remote - Spain",
    zones: ["remote"],
    family: "ai_ml",
    source: "himalayas",
    description: "Requirements\n- Python\n- Kubernetes",
  },
  {
    company: "Orbital",
    title: "Senior Data Engineer",
    location: "Madrid, Spain",
    zones: ["madrid"],
    family: "data_engineering",
    years: 6,
    level: "senior",
    description: "Requirements\n- Spark",
  },
];

export default async function prepareDatabase() {
  // Borra todo lo que haya: una base remota nunca es la de pruebas.
  const { hostname, pathname } = new URL(databaseUrl);
  if (!["localhost", "127.0.0.1"].includes(hostname) || !pathname.endsWith("_e2e")) {
    throw new Error("E2E_DATABASE_URL debe ser una base local cuyo nombre acabe en _e2e");
  }

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query("DROP SCHEMA IF EXISTS personal CASCADE");
  await client.query("DROP SCHEMA public CASCADE");
  await client.query("CREATE SCHEMA public");
  for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) {
    await client.query(readFileSync(path.join(migrations, file), "utf8"));
  }
  for (const [index, offer] of OFFERS.entries()) {
    await client.query(
      `INSERT INTO jobs (
        source, source_job_id, company, title, location, countries, url, description,
        selected, match_status, match_reason, match_rules_version, match_reason_codes,
        role_family, zones, level, min_years, facets_version, active,
        first_seen_at, last_seen_at, salary_text
      ) VALUES (
        $1, $2, $3, $4, $5, '{Spain}', $6, $7,
        $8, $9, $10, $11, $12,
        $13, $14, $15, $16, 1, TRUE,
        now() - make_interval(days => $17), now(), $18
      )`,
      [
        offer.source ?? "prueba",
        String(index + 1),
        offer.company,
        offer.title,
        offer.location,
        `https://example.com/ofertas/${index + 1}`,
        offer.description,
        offer.selected ?? false,
        offer.selected ? "Buena coincidencia" : null,
        offer.selected ? "Prueba" : null,
        offer.selected ? 2 : null,
        offer.selected ? ["CORE_DATA_ROLE"] : null,
        offer.family,
        offer.zones,
        offer.level ?? "unspecified",
        offer.years ?? null,
        offer.daysOld ?? 0,
        offer.salary ?? null,
      ],
    );
  }
  await client.end();
}
