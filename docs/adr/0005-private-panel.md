# ADR 0005: Panel privado con cuentas propias y schema separado

## Status

Accepted

## Context

Job Radar era un monitor público y de solo lectura para un único perfil escrito
en el código. El propietario quiere buscar con su propio perfil, guardar los
datos que repite en las solicitudes y seguir sus candidaturas. Otra persona, con
una profesión distinta, podría usarlo también.

Eso introduce datos personales y escritura desde la web. Hay tres restricciones:
coste de 0 €, que la web pública siga funcionando igual y que el CV no salga del
dispositivo ([ADR 0003](0003-hybrid-ats-review.md)).

## Decision

**Schema `personal` y rol aparte.** Los datos privados no comparten tablas ni
credencial con el radar. `WEB_DATABASE_URL` sigue siendo de solo lectura y no ve
el schema. El panel usa `APP_DATABASE_URL`; sin esa variable no existe: ni enlace
ni rutas.

**Cuentas propias, dos como máximo.** Usuario y contraseña con `scrypt`. El alta
exige `PANEL_SETUP_CODE` y se cierra al retirarlo. Se descartan OAuth y los
servicios de identidad: añaden un proveedor, su consola y sus secretos para dos
personas. No hay recuperación de contraseña por correo.

**Sesiones en base de datos.** La cookie `__Host-` lleva un token aleatorio y la
tabla solo su hash. Salir la invalida de inmediato.

**Límite de intentos.** Por red y por usuario, con ventana de 15 minutos. Se
guardan hashes, no direcciones IP.

**El CV sigue en el navegador.** El servidor guarda el perfil: datos de contacto,
puestos, zonas y respuestas escritas por la persona. No se piden documentos de
identidad ni datos bancarios.

**Autorización en cada entrada.** Páginas, acciones y rutas empiezan por
`requireUser()`, y toda consulta filtra por ese `user_id`.

## Consequences

Positivas:

- un fallo en la web pública no da acceso a datos personales;
- el perfil deja de estar en el código y sirve para cualquier profesión;
- se puede desactivar retirando una variable.

Trade-offs:

- el proyecto pasa a custodiar datos personales: copias, borrado y rotación de la
  credencial son responsabilidad del propietario;
- olvidar la contraseña exige actuar en la base de datos;
- el CV hay que importarlo una vez en cada dispositivo.
