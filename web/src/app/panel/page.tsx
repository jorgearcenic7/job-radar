import Link from "next/link";

import { requireUser } from "@/features/panel/auth/session";
import { canSearch } from "@/features/panel/profile/profile";
import { getProfile } from "@/features/panel/profile/repository";

export default async function PanelPage() {
  const user = await requireUser();
  const ready = canSearch(await getProfile(user.id));

  return (
    <main className="panel-card">
      <h1 className="panel-heading">Ofertas para ti</h1>
      <p className="panel-note mt-2">
        {ready
          ? "Tu perfil ya tiene lo necesario para ordenar las ofertas."
          : "Indica en tu perfil qué puestos buscas y desde dónde quieres trabajar."}
      </p>
      <Link href="/panel/perfil" className="primary-button mt-5 inline-flex">
        {ready ? "Revisar mi perfil" : "Completar mi perfil"}
      </Link>
    </main>
  );
}
