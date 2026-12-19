// CV y oferta ficticios para las pruebas de la revisión híbrida. El motor real da cuatro
// requisitos con estados distintos: React acreditado, trabajo en equipo y Kubernetes ausentes, y
// la gestión de proveedores sin reconocer.
import { analyzeMatch } from "../cv-match/domain/analyze-match.ts";

export const reviewCv = `Lucía Ficticia Ortega

EXPERIENCIA
Desarrolladora web · Tienda Ficticia · 2021 – 2024
- Desarrollé el catálogo de la tienda con React y TypeScript.
- Coordiné a tres proveedores externos de logística para cumplir los plazos de entrega.
- Colaboré a diario con diseño y producto para priorizar las mejoras de la web.

FORMACIÓN
Grado en Ingeniería Informática - Universidad Ficticia`;

export const reviewOffer = `Requisitos
- Experiencia con React.
- Trabajo en equipo.
- Capacidad para gestionar proveedores.
- Experiencia con Kubernetes.`;

export const reviewAnalysis = () => analyzeMatch(reviewCv, reviewOffer);

/** Congela un valor y todo lo que contiene, para comprobar que nadie lo modifica. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
