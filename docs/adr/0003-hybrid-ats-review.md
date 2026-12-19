# ADR 0003: Revisión ATS híbrida con revisores locales intercambiables

## Status

Accepted

## Context

La web incorpora el analizador de JobRadar ATS. Su motor determinista
(`web/src/features/ats/cv-match/domain/`) decide el estado de cada requisito,
los puntos y la cobertura con reglas explícitas y probadas. Es explicable y
estable, pero no reconoce relaciones expresadas con otras palabras: «Capacidad
para gestionar proveedores» frente a «Coordiné a tres proveedores externos».

JobRadar ATS ya resolvía parte de ese hueco con `multilingual-e5-small`
ejecutado en el navegador, y evaluó un LLM local en un experimento aislado:
Qwen 3.5 4B solo mejoró la calidad cuando una capa determinista verificaba sus
citas, y tardaba unos 4 minutos por análisis con una GPU de 4 GB. Se quiere
poder añadir más adelante Qwen3 4B mediante Ollama, o sustituirlo por otro LLM,
sin reescribir el motor.

Restricciones:

- **Privacidad.** El CV no debe salir del equipo del usuario. La web se
  despliega en Vercel, que no puede alcanzar servicios del equipo del usuario.
- **Coste de 0 €/mes**, sin APIs de pago ni servidores de inferencia.
- **Equipo de referencia**: 7,4 GB de RAM en WSL y una NVIDIA GTX 1650 con
  4 GB de VRAM. Qwen3 4B en Q4_K_M pesa unos 2,5 GB y con contexto ocupa casi
  toda esa VRAM.
- **CSP estricta** con nonce y `'strict-dynamic'` en las páginas.

## Decision

**El motor determinista es la única fuente de verdad.** Ninguna IA cambia
estados, puntos, pesos ni cobertura. La revisión híbrida
(`web/src/features/ats/review/`) recibe el análisis ya calculado, de solo
lectura, y devuelve aparte propuestas atribuidas a su revisor.

**Un puerto para todos los revisores.** `Reviewer` (`review/domain/types.ts`)
tiene un `id` estable, un tipo (`embedding` o `generative`), un tiempo máximo
opcional y `review({ analysis, cvText, signal })`, que devuelve propuestas
`{ requirementId, quote, section?, rationale? }`. `runHybridReview`
(`review/domain/hybrid-review.ts`) aplica las mismas garantías a cualquier
revisor:

- solo acepta requisitos que existen y que el motor no acredita;
- exige que la cita aparezca literalmente en el CV, con los espacios
  normalizados, de modo que un LLM no puede inventar evidencias;
- descarta duplicados entre revisores;
- ejecuta los revisores en secuencia, cada uno con su tiempo máximo y su
  cancelación, para no sumar la memoria de un modelo de embeddings y un LLM;
- aísla los fallos: un revisor que falla o se agota queda en su informe y los
  demás siguen.

**Primer revisor: embeddings en el navegador.** `createSemanticReviewer`
reutiliza las reglas de `semantic-candidates.ts` (nunca tecnologías, años,
idiomas ni titulaciones) sobre el puerto `EmbeddingModel`, que separa
consultas y pasajes para que cada modelo aplique sus prefijos. El adaptador
`e5EmbeddingModel` usa el motor del navegador
(`cv-match/infrastructure/semantic-engine.ts`): un Web Worker con ONNX Runtime
WebAssembly en un solo hilo de CPU, que deja la GPU libre para un LLM.

**Pesos servidos desde el propio dominio.** `scripts/prepare-semantic-model.mjs`
descarga en el build una revisión fija de Hugging Face, comprueba tamaño y
SHA-256, trocea el modelo en partes de 20 MiB (Vercel admite hasta 100 MB por
archivo estático) y escribe `public/semantic/<versión>/` y un manifiesto. El
worker verifica cada SHA-256 antes de usarlo y guarda los archivos en la Cache
API. Nada se descarga hasta que el usuario activa la función.

**CSP acotada.** `/semantic/*` queda fuera del proxy y tiene su propia política:
`default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'`.
Es el único lugar donde se puede compilar WebAssembly; las páginas siguen sin
`'unsafe-eval'` ni `'wasm-unsafe-eval'` y añaden `worker-src 'self'`.

**Plan para un LLM local (no implementado).** Un revisor generativo
implementará `Reviewer` sobre un puerto propio de modelo conversacional, con un
adaptador por proveedor. El primero será Ollama con `qwen3:4b`:

- Ollama nativo en Windows, para usar la GTX 1650 sin consumir la RAM de WSL;
- `POST /api/chat` con `stream: false`, salida restringida con `format` (JSON
  Schema), `temperature: 0`, `num_ctx` de unos 4096 tokens para caber en 4 GB
  y un `keep_alive` corto que libere la VRAM;
- llamado desde el navegador a `http://localhost:11434`, nunca desde el
  servidor de Next: Vercel no alcanza el equipo del usuario y el CV no debe
  pasar por él. Exigirá añadir ese origen a `connect-src` y configurar
  `OLLAMA_ORIGINS`;
- su tiempo máximo será propio (varios minutos), y el motor y la revisión
  semántica muestran su resultado sin esperarlo.

Sustituir Qwen por otro LLM (llama.cpp, LM Studio u otra API compatible con
OpenAI) consistirá en escribir otro adaptador, sin tocar el motor, el
orquestador ni el revisor generativo.

## Consequences

### Positivas

- **Explicabilidad intacta.** La cobertura y los estados se pueden reproducir
  sin ningún modelo; la IA solo añade propuestas que el usuario revisa.
- **Proveedores intercambiables.** Añadir o cambiar un modelo es implementar
  `Reviewer`, `EmbeddingModel` o un adaptador conversacional; las garantías de
  verificación son comunes y están probadas una vez.
- **Privacidad.** El CV y la oferta solo viajan entre la página y su worker.
  Las únicas descargas son archivos estáticos del propio dominio.
- **Calidad medida.** Con `npm run semantic:benchmark`, en el corpus ficticio,
  e5 encuentra 14 de 28 relaciones (50 %) sin ningún falso positivo; el motor
  solo no encuentra ninguna. La revisión híbrida acepta las mismas 14 y no
  descarta ninguna cita.
- **Rendimiento.** En Edge, la primera activación descarga 143,4 MiB e inicia
  el modelo en unos 5,5 s desde un servidor local; con la caché, en unos
  2,5 s. Revisar un CV tarda entre 0,3 y 0,4 s. Frente a una página en
  blanco, Edge usa unos 220 MiB más con el modelo cargado desde la caché y
  unos 600 MiB durante la primera descarga.
- **Coste 0.** Sin servicios de inferencia; el modelo es MIT y las librerías,
  MIT y Apache-2.0.

### Trade-offs

- **Descarga inicial.** 143,4 MiB por navegador la primera vez, que consumen
  transferencia de Vercel y pueden ser lentos en redes móviles.
- **Build dependiente de Hugging Face.** Sin caché, `npm run build` descarga
  unos 135 MB; si la descarga falla o cambia, el build se detiene. CI y Vercel
  reutilizan `.next/cache/job-radar-semantic/`.
- **Exhaustividad limitada.** Los umbrales priorizan no proponer relaciones
  falsas: la mitad de las relaciones del corpus quedan sin proponer. Otro
  modelo de embeddings necesita su propia calibración.
- **Un solo hilo.** Con 4 hilos la inferencia es 2,2 veces más rápida en Node,
  pero el multihilo exige aislar la web entre orígenes (COOP y COEP) y
  condicionaría integraciones futuras. Con 0,3–0,4 s por CV no compensa.
- **`'wasm-unsafe-eval'` en `/semantic/`.** Se limita a esos archivos
  estáticos, que solo cargan scripts y datos del propio origen.
- **LLM pendiente de verificar.** Las llamadas desde una web pública a
  `localhost` pueden requerir el permiso de acceso a la red local de los
  navegadores Chromium, y el tiempo de Qwen3 4B en una GPU de 4 GB está por
  medir. Se validarán al implementar el revisor generativo.
