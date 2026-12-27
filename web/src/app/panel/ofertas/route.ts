import { currentUser } from "@/features/panel/auth/session";
import { getDescriptions, type OfferKey } from "@/features/panel/for-you/repository";

const MAX_OFFERS = 40;

function isOfferKey(value: unknown): value is OfferKey {
  if (typeof value !== "object" || value === null) return false;
  const { source, job } = value as Record<string, unknown>;
  return (
    typeof source === "string" && source.length <= 256 &&
    typeof job === "string" && job.length <= 1024
  );
}

/** Descripciones para compararlas con el CV en el navegador. */
export async function POST(request: Request): Promise<Response> {
  if (!(await currentUser())) return new Response(null, { status: 401 });

  const keys: unknown = await request.json().catch(() => null);
  if (!Array.isArray(keys) || keys.length > MAX_OFFERS || !keys.every(isOfferKey)) {
    return new Response(null, { status: 400 });
  }
  return Response.json(await getDescriptions(keys), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
