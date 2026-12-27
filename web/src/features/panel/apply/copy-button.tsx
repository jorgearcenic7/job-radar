"use client";

import { useEffect, useState } from "react";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  useEffect(() => {
    if (!result) return;
    const timeout = setTimeout(() => setResult(null), 2_000);
    return () => clearTimeout(timeout);
  }, [result]);

  return (
    <button
      type="button"
      className="panel-quiet shrink-0 px-2"
      aria-label={`Copiar ${label}`}
      onClick={() => navigator.clipboard.writeText(value).then(() => setResult("copied"), () => setResult("failed"))}
    >
      <span aria-live="polite">
        {result === "copied" ? "Copiado" : result === "failed" ? "No se pudo" : "Copiar"}
      </span>
    </button>
  );
}
