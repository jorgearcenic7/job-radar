import { cleanOfferText } from "../ats/cv-match/domain/offer-cleanup.ts";
import { extractOfferRequirements } from "../ats/cv-match/domain/offer-requirements.ts";

export type Requested = { needed: string[]; preferred: string[] };

/**
 * Conocimientos e idiomas que nombra la oferta, con el mismo motor que el
 * análisis de CV. Lo que no declara como deseable cuenta como necesario.
 */
export function requestedSkills(description: string): Requested {
  const needed = new Set<string>();
  const preferred = new Set<string>();
  for (const requirement of extractOfferRequirements(cleanOfferText(description).text)) {
    if (!["concept", "language", "any-of"].includes(requirement.kind)) continue;
    (requirement.importance === "preferred" ? preferred : needed).add(requirement.label);
  }
  return {
    needed: [...needed],
    preferred: [...preferred].filter((label) => !needed.has(label)),
  };
}
