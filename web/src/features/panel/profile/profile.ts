import {
  isRoleFamily,
  isZone,
  REACHABLE_YEARS,
  type RoleFamily,
  type Zone,
} from "../../../lib/job-facets.ts";
import { safeExternalUrl } from "../../../lib/urls.ts";

export type Profile = {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  linkedinUrl: string;
  githubUrl: string;
  websiteUrl: string;
  headline: string;
  salaryExpectation: string;
  noticePeriod: string;
  workPermit: string;
  /** Puestos en palabras propias: sirven para cualquier profesión. */
  targetTitles: string[];
  targetFamilies: RoleFamily[];
  /** Empresas o palabras del título que no interesan. */
  excludedTerms: string[];
  zones: Zone[];
  maxYears: number;
};

export type SavedAnswer = { id: string; question: string; answer: string };

export const emptyProfile: Profile = {
  fullName: "",
  email: "",
  phone: "",
  city: "",
  linkedinUrl: "",
  githubUrl: "",
  websiteUrl: "",
  headline: "",
  salaryExpectation: "",
  noticePeriod: "",
  workPermit: "",
  targetTitles: [],
  targetFamilies: [],
  excludedTerms: [],
  zones: [],
  maxYears: REACHABLE_YEARS,
};

const MAX_TEXT = 200;
const MAX_TITLES = 15;
export const MAX_EXCLUDED = 40;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ProfileResult =
  | { ok: true; profile: Profile }
  | { ok: false; error: string };

/** Valida el formulario del perfil. Los campos vacíos son válidos. */
export function parseProfile(form: FormData): ProfileResult {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim().slice(0, MAX_TEXT) : "";
  };
  const lines = (name: string, limit: number) => {
    const value = form.get(name);
    const found = (typeof value === "string" ? value : "")
      .split(/[\n,;]/)
      .map((line) => line.trim().slice(0, 80))
      .filter(Boolean);
    return [...new Set(found)].slice(0, limit);
  };
  const list = (name: string) =>
    form.getAll(name).filter((value) => typeof value === "string");

  const email = text("email");
  if (email && !EMAIL.test(email)) {
    return { ok: false, error: "Revisa el correo: no tiene un formato válido." };
  }

  const urls = { linkedinUrl: "", githubUrl: "", websiteUrl: "" };
  for (const name of Object.keys(urls) as (keyof typeof urls)[]) {
    const value = text(name);
    if (!value) continue;
    const url = safeExternalUrl(
      /^[a-z]+:/i.test(value) ? value : `https://${value}`,
    );
    if (!url) {
      return { ok: false, error: `Revisa este enlace: ${value}` };
    }
    urls[name] = url;
  }

  const maxYears = Number(text("maxYears") || REACHABLE_YEARS);
  if (!Number.isInteger(maxYears) || maxYears < 0 || maxYears > 20) {
    return { ok: false, error: "Los años de experiencia van de 0 a 20." };
  }

  return {
    ok: true,
    profile: {
      fullName: text("fullName"),
      email,
      phone: text("phone"),
      city: text("city"),
      ...urls,
      headline: text("headline"),
      salaryExpectation: text("salaryExpectation"),
      noticePeriod: text("noticePeriod"),
      workPermit: text("workPermit"),
      targetTitles: lines("targetTitles", MAX_TITLES),
      targetFamilies: list("targetFamilies").filter(isRoleFamily),
      excludedTerms: lines("excludedTerms", MAX_EXCLUDED),
      zones: list("zones").filter(isZone),
      maxYears,
    },
  };
}

/** Mínimo para poder buscar: qué puestos y desde dónde. */
export function canSearch(profile: Profile): boolean {
  return (
    profile.zones.length > 0 &&
    profile.targetTitles.length + profile.targetFamilies.length > 0
  );
}
