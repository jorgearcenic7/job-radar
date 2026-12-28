# ADR 0011: Ficha de empresa con sus ofertas y Wikidata

## Status

Accepted.

## Context

Antes de presentarse, una persona quiere saber qué es la empresa, cuánta gente
trabaja en ella, qué paga, qué ofrece y qué opinan sus empleados. Las webs de
opiniones no ofrecen una API gratuita y prohíben copiar su contenido.

## Decision

**Sueldos, beneficios y presentación salen de las ofertas guardadas**, también de
las cerradas. Los beneficios son las viñetas bajo sus títulos («What we offer»,
«Beneficios»), sin reescribir. No se estima ningún sueldo.

**Los datos generales vienen de Wikidata y Wikipedia**, abiertos y sin clave. La
web los pide al abrir la ficha, con solo el nombre de la empresa, y los guarda
siete días. Se descarta copiarlos a mano: caducan.

**Ante la duda, nada.** Se acepta una entidad si se llama igual y su web lleva el
nombre, o si es la única con ese nombre y plantilla conocida. Dos posibles
cuentan como ninguna.

**Las opiniones se enlazan.** No se copian, resumen ni puntúan.

**La página es pública para las empresas del radar.** Con sesión, también para
las de las alertas de LinkedIn. Así nadie sin cuenta puede usarla para consultar
Wikidata con nombres cualesquiera.

## Consequences

Positivas: contexto útil sin coste, con su procedencia a la vista.

Trade-offs:

- las empresas pequeñas no suelen estar en Wikidata y su plantilla puede ser de
  hace años; se muestra el año cuando consta;
- las ofertas sin títulos ni viñetas no aportan beneficios;
- si Wikidata no responde, la ficha se muestra sin esos datos.
