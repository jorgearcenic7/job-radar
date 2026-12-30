import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page">
      <div className="empty">
        <h1 className="heading">Aquí no hay nada</h1>
        <p className="note mx-auto mt-1 mb-5">
          El enlace no es correcto o la oferta ya no está en el radar.
        </p>
        <Link href="/" className="btn">Ver las ofertas</Link>
      </div>
    </main>
  );
}
