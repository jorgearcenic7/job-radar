import { analyzeMatch } from "../../ats/cv-match/domain/analyze-match.ts";
import { cleanOfferText } from "../../ats/cv-match/domain/offer-cleanup.ts";
import type { Fit } from "./ranking.ts";

export type FitRequest = {
  cvText: string;
  offers: { key: string; description: string }[];
};
export type FitResponse = { key: string; fit: Fit | null } | { done: true };

const MAX_LABELS = 4;

function fitOf(cvText: string, description: string): Fit {
  const { coverage, requirements } = analyzeMatch(
    cvText,
    cleanOfferText(description).text,
  );
  const labels = (statuses: string[]) =>
    requirements
      .filter(
        ({ requirement, status }) =>
          requirement.kind !== "unrecognized" &&
          requirement.kind !== "review" &&
          statuses.includes(status),
      )
      .map(({ requirement }) => requirement.label)
      .slice(0, MAX_LABELS);

  return {
    percentage: coverage.percentage,
    representative: coverage.representativeness === "sufficient",
    supported: labels(["supported", "mentioned"]),
    missing: labels(["missing"]),
    gaps: [
      ...new Set(
        requirements
          .filter(
            ({ requirement, status }) =>
              status === "missing" &&
              (requirement.kind === "concept" || requirement.kind === "language"),
          )
          .map(({ requirement }) => requirement.label),
      ),
    ],
  };
}

self.onmessage = ({ data }: MessageEvent<FitRequest>) => {
  for (const { key, description } of data.offers) {
    let fit: Fit | null = null;
    try {
      fit = fitOf(data.cvText, description);
    } catch {
      // Una oferta ilegible no detiene el resto.
    }
    self.postMessage({ key, fit } satisfies FitResponse);
  }
  self.postMessage({ done: true } satisfies FitResponse);
};
