import type { MatchRequest, MatchResponse } from "./match-worker.ts";

export async function analyzeInBrowser(
  input: MatchRequest,
  signal: AbortSignal,
): Promise<Extract<MatchResponse, { ok: true }>> {
  signal.throwIfAborted();
  if (typeof Worker === "undefined") {
    const [{ analyzeMatch }, { cleanOfferText }] = await Promise.all([
      import("../domain/analyze-match.ts"),
      import("../domain/offer-cleanup.ts"),
    ]);
    signal.throwIfAborted();
    const offer = cleanOfferText(input.offerText);
    return {
      ok: true,
      analysis: analyzeMatch(input.cvText, offer.text),
      offerHadNavigation: offer.source !== null,
    };
  }

  const worker = new Worker(new URL("./match-worker.ts", import.meta.url), {
    type: "module",
  });
  let abort: (() => void) | undefined;
  try {
    return await new Promise((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      worker.onmessage = ({ data }: MessageEvent<MatchResponse>) => {
        if (data.ok) resolve(data);
        else reject(new Error("ats-match-failed"));
      };
      const failed = () => reject(new Error("ats-worker-failed"));
      worker.onerror = failed;
      worker.onmessageerror = failed;
      worker.postMessage(input);
    });
  } finally {
    if (abort) signal.removeEventListener("abort", abort);
    worker.terminate();
  }
}
