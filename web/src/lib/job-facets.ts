// Valores que escribe job_radar/matching/facets.py. Mantener sincronizados.
export const ZONES = {
  madrid: "Madrid",
  asturias: "Asturias",
  remote: "Remoto desde España",
  remote_unconfirmed: "Remoto por confirmar",
} as const;

export const ROLE_FAMILIES = {
  data_engineering: "Ingeniería de datos",
  data_analytics: "Análisis de datos",
  ai_ml: "IA y machine learning",
  software: "Software y backend",
  forward_deployed: "Forward deployed",
  frontend: "Frontend",
  design_engineering: "Design engineer",
  platform: "Plataforma y DevOps",
} as const;

export type Zone = keyof typeof ZONES;
export type RoleFamily = keyof typeof ROLE_FAMILIES;

/** Máximo de años exigidos que se considera alcanzable. */
export const REACHABLE_YEARS = 3;

export function isZone(value: string): value is Zone {
  return Object.hasOwn(ZONES, value);
}

export function isRoleFamily(value: string): value is RoleFamily {
  return Object.hasOwn(ROLE_FAMILIES, value);
}
