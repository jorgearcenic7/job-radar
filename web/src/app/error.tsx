"use client";

import { useEffect } from "react";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="page">
      <div className="empty">
        <h1 className="heading">No se pudo cargar esta página</h1>
        <p className="note mx-auto mt-1">
          Si la base de datos estaba en reposo, suele resolverse al reintentar
          en unos segundos.
        </p>
        {error.digest && <p className="note mx-auto">Referencia: {error.digest}</p>}
        <button className="btn btn-primary mt-5" onClick={() => retry()}>
          Reintentar
        </button>
      </div>
    </main>
  );
}
