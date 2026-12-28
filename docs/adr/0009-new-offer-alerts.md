# ADR 0009: Aviso de ofertas nuevas desde el script de Gmail

## Status

Accepted. Amplía lo que permite el token del [ADR 0006](0006-mail-tracking.md).

## Context

El correo de cada ingesta usa las reglas de Data Engineering escritas en el
código. El perfil del panel admite otros puestos y zonas, y puede haber dos
personas. Resend, sin dominio propio, solo entrega al titular de la cuenta.

## Decision

**Lo envía el script que ya vive en el Gmail de cada persona.** Cada hora pide
`GET /panel/correo/novedades` y, si hay ofertas, se escribe a sí misma. Se
descartan:

- que la ingesta lea el schema `personal`: rompería la separación del
  [ADR 0005](0005-private-panel.md) y sus logs son públicos;
- las notificaciones push: exigen guardar suscripciones y otro emisor.

**Sin estado en el servidor.** El script guarda hasta cuándo ha avisado. Solo lo
adelanta después de enviar, así que un fallo repite el aviso en vez de perderlo.

**El token también lee las ofertas nuevas del perfil.** Son ofertas públicas,
filtradas por puesto y zona. No da acceso a candidaturas, datos ni respuestas.

**El servidor redacta el mensaje.** Cambiar su contenido no obliga a reinstalar
el script. Los textos externos se escapan.

## Consequences

Positivas: cada persona recibe lo que busca, sin servicio, coste ni migración.

Trade-offs:

- quien obtenga el token puede deducir qué puestos busca esa persona;
- quien ya tuviera el script debe crear un código nuevo;
- el aviso llega hasta hora y media después de la ingesta;
- el orden por CV sigue en el navegador: el correo no incluye el porcentaje.
