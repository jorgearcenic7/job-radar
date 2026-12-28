import type { NextRequest } from "next/server";

import { calendarEvent } from "@/features/panel/applications/calendar";
import { getNextStep } from "@/features/panel/applications/repository";
import { requireUser } from "@/features/panel/auth/session";
import { isUuid } from "@/features/panel/ids";

/** Siguiente paso de una candidatura, para el calendario del dispositivo. */
export async function GET(request: NextRequest): Promise<Response> {
  const user = await requireUser();
  const id = request.nextUrl.searchParams.get("id");
  const step = isUuid(id) ? await getNextStep(user.id, id) : null;
  if (!step) return new Response(null, { status: 404 });

  return new Response(calendarEvent(step, step.nextStepOn, new Date()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="siguiente-paso.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
