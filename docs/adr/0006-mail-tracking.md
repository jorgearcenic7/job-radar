# ADR 0006: Seguimiento de candidaturas con un script propio en Gmail

## Status

Accepted

## Context

El estado de una candidatura llega por correo. Anotarlo a mano deja el panel
anticuado en pocos días. Leer el correo exige acceso a un buzón personal, con el
mismo límite de 0 € y sin convertir el panel en custodio de esos mensajes.

## Decision

**Google Apps Script en la cuenta de cada persona.** Busca cada hora correos con
términos de candidatura y los envía a `POST /panel/correo`. Se descartan:

- la API de Gmail con OAuth: el permiso de lectura es restringido; sin verificar
  la aplicación, la autorización caduca a los siete días, y el servidor guardaría
  una llave del buzón;
- IMAP con contraseña de aplicación: da acceso completo al buzón;
- reenviar correos a un dominio propio: necesita dominio y servicio de entrada.

**Un token por persona.** El servidor guarda su hash. Solo permite añadir avisos a
esa cuenta: no lee el panel ni el buzón. Crear otro invalida el anterior. Es la
única ruta del panel que no usa `requireUser()`.

**Prueba mínima.** Se reciben como máximo los primeros 3000 caracteres de cada
mensaje, se clasifican en memoria y se guardan fecha, asunto, empresa, puesto y
resultado. El texto no se almacena ni se registra en los logs.

**Reglas explícitas, no un modelo.** `classify.ts` busca frases conocidas y
descarta las condicionales («si avanzas, habrá una entrevista»). El servidor no
tiene un modelo gratuito y el de Ollama vive en el equipo de la persona.

**Ante la duda, decide la persona.** Un correo solo cambia una candidatura si
identifica una única posible, y solo la hace avanzar. Un rechazo sin puesto con
dos procesos vivos en la misma empresa queda en «Correos por revisar».

## Consequences

Positivas:

- el buzón no sale de Google y no hay credencial suya en el servidor;
- cada cambio conserva la fecha y el asunto que lo justifican;
- repetir un envío no duplica nada: el identificador del mensaje es la clave.

Trade-offs:

- el script pide un permiso de Gmail más amplio del que usa y Google avisa de que
  no está verificado;
- hay que instalarlo una vez por persona y solo sirve para Gmail;
- una redacción nueva puede no detectarse o acabar en revisión; se corrige
  añadiendo la frase y su prueba.
