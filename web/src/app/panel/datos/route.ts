import { exportData } from "@/features/panel/account/export";
import { requireUser } from "@/features/panel/auth/session";

/** Copia de los datos de la persona, para guardarla o llevársela. */
export async function GET(): Promise<Response> {
  const user = await requireUser();
  return new Response(JSON.stringify(await exportData(user.id), null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="job-radar-mis-datos.json"',
      "Cache-Control": "private, no-store",
    },
  });
}
