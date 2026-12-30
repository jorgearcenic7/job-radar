# Architecture Decision Records

Un ADR registra una decisión arquitectónica significativa de Job Radar: el
contexto en que se tomó, la decisión y sus consecuencias. Describe por qué el
sistema es como es; el comportamiento detallado sigue en
[ARCHITECTURE.md](../ARCHITECTURE.md) y en el código.

Un ADR `Accepted` no se reescribe para reflejar una decisión nueva. Si la
decisión cambia, se crea otro ADR que la sustituya y el anterior pasa a
`Superseded by ADR XXXX`. Solo se admiten correcciones menores, como enlaces o
erratas.

| ADR | Decisión | Status |
| --- | --- | --- |
| [0001](0001-versioned-sql-migrations.md) | Migraciones SQL versionadas sin Alembic/SQLAlchemy | Accepted |
| [0002](0002-versioned-matching-and-preparation.md) | Matching versionado y separación entre clasificación y persistencia | Accepted |
| [0003](0003-hybrid-ats-review.md) | Revisión ATS híbrida con revisores locales intercambiables | Accepted |
| [0004](0004-loopback-ollama-ats-review.md) | Revisión ATS con Ollama en loopback | Accepted |
| [0005](0005-private-panel.md) | Panel privado con cuentas propias y schema separado | Accepted |
| [0006](0006-mail-tracking.md) | Seguimiento de candidaturas con un script propio en Gmail | Accepted |
| [0007](0007-remote-job-boards.md) | Bolsas de empleo remoto con lectura parcial | Accepted |
| [0008](0008-local-assistant.md) | Asistente local con el modelo que elija la persona | Accepted |
| [0009](0009-new-offer-alerts.md) | Aviso de ofertas nuevas desde el script de Gmail | Accepted |
| [0010](0010-linkedin-alerts.md) | Ofertas de LinkedIn desde sus alertas por correo | Accepted |
| [0011](0011-company-pages.md) | Ficha de empresa con sus ofertas y Wikidata | Accepted |
| [0012](0012-recommendation-accuracy.md) | Medir los aciertos de «Para ti» | Accepted |

## Añadir un ADR

1. Crea `NNNN-titulo-en-kebab-case.md` con el siguiente número libre; el
   próximo es `0013-...md`.
2. Usa las secciones `Status`, `Context`, `Decision` y `Consequences`.
3. Describe el estado real del repositorio y separa consecuencias positivas y
   trade-offs.
4. Añádelo a la tabla de este índice en el mismo PR que la decisión.
