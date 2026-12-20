# Job Radar Web

Aplicación server-side que publica las ofertas activas almacenadas por el
pipeline Python. No ingiere fuentes ni ejecuta matching: consume el resultado
persistido en la tabla `jobs`.

## Stack

- Next.js 16.5.3 con App Router y Turbopack por defecto.
- React y React DOM 19.3.0.
- TypeScript 5.9.3 en modo estricto.
- Tailwind CSS 4.3.3 mediante PostCSS.
- `pg` 8.23.1 para PostgreSQL.
- `pdfjs-dist` 6.4.299 y `mammoth` 1.13.0 para leer CV en PDF y DOCX en el
  navegador, fijadas a la versión exacta.
- `onnxruntime-web` 1.31.1 y `@huggingface/tokenizers` 0.2.0 para ejecutar
  `multilingual-e5-small` en un Web Worker, fijadas a la versión exacta.
- Node.js 24 en CI y `compose.web.yaml`.

Las versiones exactas resueltas están en `package-lock.json`.

## Estructura

| Ruta | Responsabilidad |
| --- | --- |
| `src/app/page.tsx` | Server Component que compone el dashboard y redirige páginas fuera de rango. |
| `src/app/ats/page.tsx` | Página del ATS: carga la oferta elegida en el radar y monta el análisis local del CV. |
| `src/app/layout.tsx` | Metadata, idioma y fuente Geist. |
| `src/app/globals.css` | Estilos globales y componentes visuales. |
| `src/components/` | Componentes de presentación: hero, métricas, filtros, ofertas y paginación. |
| `src/lib/jobs.ts` | Consultas parametrizadas server-only del dashboard. |
| `src/lib/job-search.ts` | Filtros, paginación y URLs a partir de `searchParams`. |
| `src/lib/urls.ts` | Validación HTTPS de los enlaces externos de las ofertas. |
| `src/lib/*.test.ts` | Tests unitarios con `node:test`, sin dependencias (`npm test`). |
| `src/lib/db.ts` | Pool PostgreSQL server-only y selección de credenciales. |
| `src/lib/auth/` | Acceso privado: login con GitHub, sesiones en PostgreSQL y `requireOwner()`. |
| `src/app/login/`, `src/app/auth/` | Pantalla de acceso y rutas del login con GitHub y del cierre de sesión. |
| `src/features/ats/cv-match/` | Motor de análisis CV-oferta migrado de JobRadar ATS. |
| `src/features/ats/cv-import/` | Lectura local de CV en PDF/DOCX; su API pública es `index.ts`. |
| `src/features/ats/cv-match/infrastructure/` | Motor semántico del navegador: worker, tokenizer compacto y caché del modelo. |
| `src/features/ats/review/` | Revisión híbrida con revisores intercambiables; su API pública es `index.ts`. |
| `src/features/ats/presentation/` | Interfaz cliente del ATS: entrada del CV, progreso de e5/Qwen y resultados. |
| `src/features/ats/testing/` | Fixtures y utilidades de las pruebas ATS. |
| `scripts/` | Preparación del modelo semántico y benchmark de calidad y tiempos. |
| `src/proxy.ts` | Control de sesión, CSP de páginas y cabeceras de `/semantic/`. |
| `next.config.ts` | Cabeceras HTTP defensivas generales. |

Para cambios de Next.js, lee `AGENTS.md` antes de editar: la versión instalada
incluye documentación local bajo `node_modules/next/dist/docs/`.

## Acceso privado

Solo entra la cuenta de GitHub configurada por ID numérico. Cada sesión dura
siete días y vincula una cookie `__Host-jr_session` con su hash en
`web_sessions` (migración `007`).

- El proxy redirige al login las páginas privadas sin cookie. Para `/api` y
  `/semantic` verifica la sesión en PostgreSQL y responde 401 si es inválida.
- `requireOwner()` valida la sesión en PostgreSQL y la cuenta permitida en cada
  página y dentro de las funciones de `src/lib/jobs.ts`, antes de leer ofertas.
  Las nuevas API deben comprobar `currentOwner()` antes de acceder a datos y
  devolver 401 si falta la sesión. Las operaciones que cambien estado deben
  validar también el origen de la petición.

Configuración, activación y recuperación en
[`../docs/AUTH.md`](../docs/AUTH.md).

## Acceso a datos

El radar y el ATS usan render dinámico y consultan PostgreSQL desde el
servidor. Las rutas de autenticación viven en `/auth`.

`/ats?source=…&job=…` lee en el servidor solo el título, la empresa y la
descripción de esa oferta, con la misma vigencia que el radar. La URL nunca
lleva datos del CV, y el CV nunca llega al servidor: ver
[Privacidad de los CV](#privacidad-de-los-cv).

Las consultas:

- muestran solo `jobs.active = TRUE`;
- buscan por título y filtran por empresa, país y `selected`;
- seleccionan España por defecto;
- ordenan primero las coincidencias;
- paginan 20 filas, limitan filtros a 120 caracteres y página a 500;
- usan placeholders de `pg` para todos los valores externos.

El pool de ofertas admite hasta cinco conexiones y el de sesiones hasta dos.
Ambos tienen timeouts de conexión y consulta. Los permisos se conceden en
PostgreSQL. [Configuración de roles](../docs/AUTH.md#activar-en-producción)

## Variables de entorno

Copia el ejemplo:

```bash
cp .env.example .env.local
```

| Variable | Uso |
| --- | --- |
| `WEB_DATABASE_URL` | Conexión server-side preferida y obligatoria en Vercel. |
| `DATABASE_URL` | Fallback local cuando `VERCEL` no es `1`. |
| `GITHUB_CLIENT_ID` | Client ID de la GitHub OAuth App. |
| `GITHUB_CLIENT_SECRET` | Secreto de esa OAuth App. |
| `AUTH_GITHUB_USER_ID` | ID numérico de la única cuenta de GitHub que puede entrar. |
| `AUTH_ORIGIN` | Origen exacto sin barra final. HTTP solo en loopback. |
| `AUTH_SESSION_DATABASE_URL` | Conexión PostgreSQL dedicada a las sesiones. |

El acceso requiere las cinco variables de autenticación.

Nunca uses `NEXT_PUBLIC_` para una credencial. En Vercel, `web/src/lib/db.ts` rechaza el
fallback a `DATABASE_URL` para reducir el riesgo de reutilizar la credencial de
escritura creada por una integración.

## Desarrollo local

La base debe tener aplicados los SQL de `../sql/` y datos en `jobs`.

```bash
npm ci
npm run dev
```

Abre <http://localhost:3000>. Para entrar necesitas las variables de acceso en
`.env.local` y la migración 007 aplicada; los pasos están en
[`../docs/AUTH.md`](../docs/AUTH.md#desarrollo-local).

También puedes usar `compose.web.yaml` junto al servicio `db` de
`compose.yaml`; monta este directorio y expone el dev server en
`127.0.0.1:3000`.

```bash
docker compose -f ../compose.yaml -f ../compose.web.yaml up db web
```

## Modelo semántico

`npm run build` ejecuta antes `npm run semantic:prepare`, que descarga una
revisión fija de `Xenova/multilingual-e5-small` desde Hugging Face, comprueba
el tamaño y el SHA-256 de cada archivo y genera `public/semantic/` (ignorado
por git): el modelo en partes de 20 MiB, el tokenizer, ONNX Runtime y el
worker. Las descargas se guardan en `.next/cache/job-radar-semantic/`, que CI
reutiliza; sin esa caché el build descarga unos 135 MB. Para `npm run dev`,
ejecuta `npm run semantic:prepare` una vez.

`npm run semantic:benchmark` mide en Node la calidad del modelo sobre el corpus
ficticio, los tiempos de carga y por CV y la memoria. Al cambiar de modelo o de
umbrales, recalibra con él antes de tocar `defaultSemanticRules`.

La revisión semántica nunca cambia estados, puntos ni cobertura del motor
determinista: propone frases literales del CV para requisitos sin acreditar.
Su diseño está en el [ADR 0003](../docs/adr/0003-hybrid-ats-review.md). La
[guía de Ollama](../docs/ATS-OLLAMA.md) detalla la revisión generativa
opcional, su instalación en Windows y el benchmark.

## Validación

Comandos equivalentes al job web de CI:

```bash
npm ci
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high || true
npm run lint
npm test
npm run build
```

El audit de producción bloquea y el audit completo es informativo en CI. El
build usa `next/font/google`, por lo que el entorno de compilación necesita
acceso a Google Fonts salvo que las fuentes ya estén disponibles en caché.

Las pruebas con PostgreSQL usan `TEST_DATABASE_URL` apuntando a una base
desechable con las migraciones aplicadas. Para las pruebas HTTP define también
`TEST_AUTH_ORIGIN` con el origen de una instancia local en ejecución. Esa
instancia debe usar la misma base, `AUTH_GITHUB_USER_ID=900000` y una
configuración de OAuth de prueba. Los tests HTTP verifican el arranque y el
rechazo del callback sin conectarse a GitHub.

## Seguridad HTTP

`src/proxy.ts` genera un nonce por petición, lo pasa como cabecera interna y
envía una CSP para scripts y estilos, con `worker-src 'self'`. En desarrollo
permite `unsafe-eval` para las herramientas de Next.js. `/semantic/` conserva
su CSP propia para compilar ONNX Runtime y usa caché HTTP privada.
`web/next.config.ts` también configura estas cabeceras:

- `Strict-Transport-Security`;
- `X-Frame-Options: DENY`;
- `X-Content-Type-Options: nosniff`;
- `Referrer-Policy`;
- `Permissions-Policy`;
- `Cross-Origin-Opener-Policy`.

Las URLs de ofertas se enlazan únicamente si son HTTPS y se abren con
`noopener noreferrer`.

## Privacidad de los CV

El CV se lee en el navegador con PDF.js y mammoth, que se descargan de la
propia web solo al abrir el primer documento. Ni el archivo ni su texto se
envían a un servidor ni se guardan: los bytes se descartan tras la lectura y
solo el texto extraído queda en memoria. PDF.js se abre sin URLs de recursos,
sin peticiones propias ni WebAssembly. La CSP solo permite conexiones al propio
origen y a `http://127.0.0.1:11434` (Ollama, ver abajo).
`cv-import/privacy.test.ts` falla si el código de importación empieza a usar
red, almacenamiento o la consola.

Al leer un DOCX, la consola muestra una violación de CSP `script-src eval`:
la provoca una detección de capacidades del polyfill de `util` que usan
dependencias de mammoth, y no afecta al texto leído. No se debe añadir
`'unsafe-eval'` para silenciarla.

Hay dos ámbitos de procesamiento distintos:

- **En el navegador (siempre).** La lectura del archivo, el análisis
  determinista y la revisión con e5 se ejecutan en la página y en sus Web
  Workers. El CV, la oferta y sus embeddings no salen del navegador ni se
  guardan. Solo se guardan en la Cache API (`job-radar-semantic`) los archivos
  públicos del modelo, que se descargan del propio dominio.
- **En Ollama local (solo si se activa Qwen).** Al marcar «Revisión avanzada
  con Qwen», el navegador envía por HTTP a `127.0.0.1:11434` el texto de los
  requisitos pendientes y hasta cinco fragmentos de experiencia o proyectos del
  CV por requisito. Esos datos salen del navegador hacia otro proceso del mismo
  equipo, pero no hacia el servidor de Job Radar ni hacia internet. Su
  tratamiento depende entonces de la configuración de Ollama (por ejemplo,
  registros de depuración). La [guía de Ollama](../docs/ATS-OLLAMA.md) mantiene
  el servicio en loopback y sin modelos en la nube.

En ambos casos, lo único que el ATS envía al servidor son `source` y `job` de la
oferta elegida.

## Despliegue en Vercel

El proyecto es desplegable como aplicación Next.js con root directory `web`.
El repositorio no contiene `vercel.json` ni aprovisiona el proyecto.

Configura estas opciones en Vercel y Neon:

1. `WEB_DATABASE_URL` con `job_radar_web_ro` para leer ofertas;
2. las variables de acceso de Production y el rol PostgreSQL exclusivo de
   sesiones. [Activación](../docs/AUTH.md#activar-en-producción)
3. la versión de Node compatible con CI (24);
4. checks de build antes de promoción.

TLS, protección de despliegues, WAF, límites y logs son configuración de
Vercel y no se pueden verificar desde este directorio.

## Relación con el pipeline

El pipeline raíz escribe y actualiza `jobs`, incluida la selección, países y
lifecycle. La web gestiona sus sesiones y consulta ofertas en modo lectura. Consulta
[`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md) para el flujo completo y
[`../docs/OPERATIONS.md`](../docs/OPERATIONS.md) para operación.
