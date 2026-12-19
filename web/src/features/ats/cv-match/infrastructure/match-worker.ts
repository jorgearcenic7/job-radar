import { analyzeMatch } from "../domain/analyze-match.ts";
import { cleanOfferText } from "../domain/offer-cleanup.ts";
import type { AnalysisResult } from "../domain/types.ts";

export type MatchRequest = { cvText: string; offerText: string };
export type MatchResponse =
  | { ok: true; analysis: AnalysisResult; offerHadNavigation: boolean }
  | { ok: false };

self.onmessage = (event: MessageEvent<MatchRequest>) => {
  if (event.origin !== "" && event.origin !== self.location.origin) return;
  const { cvText, offerText } = event.data;
  let response: MatchResponse;
  try {
    const offer = cleanOfferText(offerText);
    response = {
      ok: true,
      analysis: analyzeMatch(cvText, offer.text),
      offerHadNavigation: offer.source !== null,
    };
  } catch {
    response = { ok: false };
  }
  self.postMessage(response);
};
