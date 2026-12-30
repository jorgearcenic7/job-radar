# ADR 0012: Medir los aciertos de «Para ti»

## Status

Accepted.

## Context

`job_feedback` mide las reglas públicas de matching y solo se escribe con tooling
operativo. «Para ti» ordena con el perfil y el CV de cada persona, y nadie
comprobaba si ese orden acierta.

## Decision

**Cada oferta se decide con «Me interesa» o «No me interesa».** La primera la guarda
en Candidaturas y la segunda la oculta. Ambas se pueden deshacer.

**Se guarda la decisión con el porcentaje que se veía** en `personal.offer_ratings`,
privada y separada de `job_feedback`. No se guarda la descripción ni el CV.

**Los aciertos se enseñan a partir de 20 valoraciones**, en total y por tramos de
compatibilidad con al menos cinco cada uno. Con menos no dicen nada.

**No cambia el orden por su cuenta.** Los datos sirven para decidir qué regla ajustar.

## Consequences

- Se sabe si un porcentaje alto interesa más que uno bajo.
- Mide solo lo que se enseñó: no detecta ofertas buenas que faltaron.
- Quien valora ve antes las ofertas mejor puntuadas, así que esos tramos tendrán más
  datos.
