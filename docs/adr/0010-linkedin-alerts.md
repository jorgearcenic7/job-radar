# ADR 0010: Ofertas de LinkedIn desde sus alertas por correo

## Status

Accepted. Amplía lo que permite el token del [ADR 0006](0006-mail-tracking.md).

## Context

LinkedIn publica ofertas de empresas que el radar no sigue. No ofrece una API
pública para leerlas y sus condiciones prohíben extraerlas de la web. Sí envía
por correo las alertas que cada persona configura, con puesto, empresa y
ubicación, pero sin descripción.

## Decision

**Se leen las alertas que la persona ya recibe.** El script de Gmail envía las
ofertas a `/panel/correo/alertas`. Nada consulta LinkedIn.

**Los enlaces no salen del correo.** Llevan claves que abren la sesión de quien
los recibe. El script envía solo el número de la oferta y el panel reconstruye
la dirección pública.

**Quedan en la cuenta, no en el radar.** Son alertas privadas y no se sabe cuándo
se cierra la vacante, así que no pasan por el lifecycle de `jobs`. Se borran a
los 21 días.

**No se comparan con el CV.** Sin descripción, un porcentaje sería inventado. Se
muestran aparte, primero las de los puestos buscados.

## Consequences

Positivas: más ofertas, sin coste, sin extraer datos de LinkedIn y para cualquier
profesión.

Trade-offs:

- depende del formato del correo; si cambia, la sección se queda vacía;
- la zona y los años no se comprueban: manda lo que se configure en LinkedIn;
- solo llegan las ofertas que incluye cada correo, unas seis.
