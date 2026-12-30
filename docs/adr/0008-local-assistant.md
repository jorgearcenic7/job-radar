# ADR 0008: Asistente local con el modelo que elija la persona

## Status

Accepted

## Context

El panel solo usaba Ollama para contestar una pregunta de formulario. Presentar una
candidatura pide más: entender la oferta, escribir un mensaje, ajustar el CV y
preparar la entrevista. Las restricciones no cambian: 0 € y el CV en el equipo.

El [ADR 0004](0004-loopback-ollama-ats-review.md) fija `qwen3:4b-instruct` porque la
revisión ATS está evaluada con ese modelo. Los modelos pequeños mejoran cada pocos
meses y cada equipo admite uno distinto.

## Decision

**Cinco tareas cerradas**, no un chat: resumen, respuesta, mensaje, ajuste del CV y
entrevista. Cada una tiene sus instrucciones y su límite de texto.

**Cualquier modelo instalado.** El asistente lee `/api/tags` y deja elegir. Excluye los
de Ollama en la nube, que sacarían el CV del equipo, y los de embeddings. La revisión
ATS conserva su modelo fijo.

**Comprobación sin IA.** Un modelo pequeño inventa. Lo que se puede contrastar, se
contrasta con reglas:

- cifras que no salen del CV ni de la oferta, y tecnologías que el CV no respalda: se
  avisa junto al borrador;
- en los ajustes del CV, la frase original debe existir literalmente y la propuesta no
  puede añadir cifras ni tecnologías: si no cumple, se descarta;
- en la entrevista, el apoyo debe ser una frase literal del CV.

**La respuesta se escribe según llega.** En un portátil puede tardar medio minuto.

**Nada se guarda ni se envía.** El resultado vive en la página.

## Consequences

Positivas:

- mejora al instalar un modelo mejor, sin cambiar código;
- las invenciones más dañinas se detectan sin otro modelo.

Trade-offs:

- las reglas no detectan una exageración sin cifras ni tecnologías: la persona revisa;
- la calidad con cada modelo no está medida;
- no funciona en el móvil, donde no hay Ollama.
