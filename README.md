# Job Radar

Job Radar ayuda a encontrar trabajo en datos, IA y software: reúne las ofertas
directamente de las webs de las empresas, dice qué piden y cuánto encajan con tu
CV, y sigue cada candidatura hasta la respuesta. El CV no sale de tu navegador.

### [Abrir la demo →](https://job-radar-snowy.vercel.app) · [Analizar un CV →](https://job-radar-snowy.vercel.app/ats)

![Resultado del análisis de un CV ficticio en Job Radar, con requisitos y evidencias](web/src/app/opengraph-image.png)

[![Automated Tests](https://github.com/jorgearcenic7/job-radar/actions/workflows/tests.yml/badge.svg)](https://github.com/jorgearcenic7/job-radar/actions/workflows/tests.yml)
[![CodeQL](https://github.com/jorgearcenic7/job-radar/actions/workflows/codeql.yml/badge.svg)](https://github.com/jorgearcenic7/job-radar/actions/workflows/codeql.yml)
[![Licencia: atribución](https://img.shields.io/badge/licencia-atribuci%C3%B3n-blue.svg)](LICENSE)

[Arquitectura](docs/ARCHITECTURE.md) ·
[Conectores](docs/CONNECTORS.md) ·
[Operación](docs/OPERATIONS.md) ·
[Contribuir](CONTRIBUTING.md) ·
[Seguridad](SECURITY.md)

![Ofertas en Job Radar, con filtros por puesto, zona y años](docs/assets/job-radar-dashboard.png)

## Qué hace

**Radar público**

- Consulta empresas y bolsas de empleo remoto cada dos días y retira las ofertas
  que ya no están publicadas.
- Filtra por tipo de puesto, zona, empresa y años pedidos. Una vacante repetida en
  varias ciudades aparece una sola vez.
- Solo muestra el salario y la experiencia que la oferta publica.
- Cada empresa tiene su ficha: qué es, empleados, sueldos y beneficios publicados y
  dónde leer opiniones.

**Análisis de tu CV** ([`/ats`](https://job-radar-snowy.vercel.app/ats))

- Lee un PDF, DOCX o texto en el navegador y lo compara con una oferta, requisito
  a requisito, citando las frases que lo respaldan.
- Un motor determinista calcula el resultado. La IA local
  (`multilingual-e5-small`) propone frases relacionadas y nunca cambia los puntos.
- El porcentaje es orientativo: no reproduce ningún ATS comercial ni predice una
  decisión.

**Panel privado**, opcional y para dos personas

- **Para ti:** ofertas ordenadas según tu perfil y tu CV, y lo que más te piden y
  te falta.
- **Solicitud:** tus datos y respuestas a mano junto a la oferta. Una IA en tu
  equipo, mediante Ollama, resume, redacta y prepara la entrevista.
- **Candidaturas:** estado, notas, recordatorios y resultados. Un script en tu
  Gmail actualiza el estado, trae las ofertas de tus alertas de LinkedIn y te avisa de
  las nuevas.
- Se puede instalar en el móvil como una aplicación.

Cada decisión está razonada en los [ADR](docs/adr/README.md): por ejemplo, por qué
[el CV no sale del navegador](docs/adr/0003-hybrid-ats-review.md),
[el panel tiene cuentas propias](docs/adr/0005-private-panel.md) o
[el correo se sigue con un script](docs/adr/0006-mail-tracking.md).

## Arquitectura y flujo

```mermaid
flowchart LR
    A[Webs de empresas y bolsas remotas] --> B[Conectores Python]
    B --> C[Job normalizado]
    C --> D[Matching, zona, familia y años]
    D --> E[(PostgreSQL)]
    E --> F[Next.js]
    F --> I[CV e IA local en el navegador]
    F <--> J[(Schema personal)]
    K[Script en tu Gmail] <--> F
    E --> G[Correo Resend]
    H[GitHub Actions] --> B
```

`main.py` solo delega en el orquestador. En cada ejecución:

1. `job_radar/connectors/registry.py` entrega los conectores en orden.
2. Cada conector obtiene un snapshot y devuelve objetos `Job`.
3. El orquestador prepara y clasifica cada `Job` una sola vez.
4. Evalúa la salud del snapshot usando ejecuciones anteriores.
5. `save_jobs()` hace el upsert sin ejecutar matching; las ofertas ausentes se
   cierran solo si el snapshot lo permite y un upsert posterior las reactiva.
6. `ingestion_runs` y `source_runs` conservan estado, duración, recuentos y
   errores.
7. Al finalizar se intenta enviar por Resend el listado de coincidencias
   activas.

La explicación completa está en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Fuentes configuradas

<!-- BEGIN GENERATED SOURCE CATALOG -->
Job Radar consulta **116 fuentes empresa/ATS** configuradas en código.
<!-- END GENERATED SOURCE CATALOG -->

`job_radar/connectors/registry.py` es la fuente de verdad. El catálogo detallado
de empresas, tipos y flags se genera en
[docs/CONNECTORS.md](docs/CONNECTORS.md).

## Matching y extracción

Las reglas viven en `job_radar/matching/rules.py` y están orientadas a un
perfil de Data Engineering con aproximadamente un año de experiencia:

- priorizan Data Engineer, Analytics Engineer, Data Platform,
  Data Infrastructure, Data Warehouse, ETL/ELT, DataOps y BI Engineer;
- aceptan como `Stretch` roles técnicos adyacentes si la descripción contiene
  suficientes señales de datos;
- descartan prácticas, graduate/trainee, seniority alto, niveles IV o
  superiores y requisitos mínimos de cuatro o más años;
- aceptan ubicaciones españolas y remoto sin restricción, o remoto abierto a
  Europa/EMEA; rechazan remotos restringidos a otras regiones conocidas;
- conservan la ubicación original y derivan `countries` con
  `geonamescache`; los estados de EE. UU. ("Atlanta, GA", "New Jersey") y los
  códigos regionales junto a un país explícito no se leen como países.

El extractor de salario exige una moneda (`€`, `$`, `£`, EUR, USD o GBP),
acepta moneda antes o después, sufijos `k/K`, rangos y periodos publicados. El
extractor de experiencia reconoce expresiones inglesas y españolas y filtra
menciones que describen la antigüedad de la empresa. Ambos devuelven texto de
la fuente: no calculan ni normalizan una cifra inexistente.

## Lifecycle, snapshots y observabilidad

La clave primaria de `jobs` es `(source, source_job_id)`. Cada oferta mantiene
`first_seen_at`, `last_seen_at`, `active` y `closed_at`; reaparecer en un
snapshot actualiza los datos, marca `active = TRUE` y limpia `closed_at`.

Antes de cerrar ausentes, `job_radar/orchestration/snapshots.py` compara el recuento con
el historial reciente. Los snapshots vacíos siempre suprimen cierres. Una
caída grande respecto a una línea base suficiente se marca `suspicious` y
también suprime cierres hasta que el nuevo nivel se estabiliza. Las ofertas sí
recibidas se actualizan aun cuando los cierres estén suprimidos.

Cada pipeline crea una fila en `ingestion_runs` y una por fuente en
`source_runs`. Se guardan estados, tiempos, ofertas vistas/nuevas/cerradas,
matches, salud del snapshot y errores. Los logs replican esas métricas con
`run_id` y `source_run_id`.

## Web y notificaciones

La aplicación `web/` consulta PostgreSQL desde el servidor y muestra solo ofertas
activas. El radar y `/ats` son públicos y de solo lectura.

El panel existe solo si se define `APP_DATABASE_URL`. Usa otro rol y otro schema,
`personal`, y toda consulta filtra por la cuenta. La puesta en marcha está en
[docs/OPERATIONS.md](docs/OPERATIONS.md).

La web exige `WEB_DATABASE_URL` en Vercel; fuera de Vercel admite
`DATABASE_URL` como alternativa. El código no puede garantizar los privilegios
del rol: usar una credencial con solo `SELECT` para la web es una obligación
operativa, no una propiedad impuesta por la aplicación.

Si `RESEND_API_KEY` está configurada, la ingesta envía un correo HTML y texto
plano a `NOTIFICATION_EMAIL`. Incluye todas las coincidencias activas. Los
fallos de fuentes requeridas marcan el resumen como parcial y
`NOTIFICATION_RUN_ID` se usa como clave de idempotencia cuando existe.

## Ejecución automática

`.github/workflows/job-radar.yml` permite ejecución manual y programa la ingesta
cada dos días, a las 04:23 de Madrid. El workflow construye la imagen Docker,
comprueba los secretos obligatorios y ejecuta el contenedor sin privilegios,
con filesystem de solo lectura y `/tmp` temporal.

Consulta estados, diagnóstico y configuración operativa en
[docs/OPERATIONS.md](docs/OPERATIONS.md).

## Stack verificado

| Capa | Tecnología fijada o usada por el repo |
| --- | --- |
| Pipeline | Python 3.12, Psycopg 3.3.6, geonamescache 3.0.2 |
| Datos | PostgreSQL 17 en Compose y CI; SQL versionado en `sql/` |
| Web | Next.js 16.5.3, React 19.3.0, TypeScript 5.9.3, Tailwind CSS 4.3.3, node-postgres 8.23.1 |
| Análisis de CV | PDF.js, mammoth, ONNX Runtime Web, `multilingual-e5-small`; Ollama opcional |
| Automatización | Docker, GitHub Actions, Dependabot, CodeQL y Dependency Review |
| Despliegue web | Vercel-compatible; la demo enlazada usa un dominio `vercel.app` |

CI y `compose.web.yaml` usan Node.js 24. El repositorio no contiene la
configuración de los recursos externos de Neon, Resend o Vercel; únicamente su
integración mediante variables de entorno.

## Desarrollo local

### Requisitos

- Python 3.12.
- PostgreSQL 17 o una instancia compatible.
- Node.js 24 y npm para `web/`.
- Docker y Docker Compose, opcionales.

### Pipeline y base de datos

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install --require-hashes -r requirements.lock
cp .env.example .env
```

Crea una base, exporta su URL y aplica las migraciones pendientes:

```bash
export DATABASE_URL=postgresql://job_radar:password@localhost:5432/job_radar
python3 scripts/migrate.py
python3 scripts/migrate.py --check
python3 main.py
```

Una base que ya tenga las migraciones históricas necesita el baseline manual
descrito en [docs/OPERATIONS.md](docs/OPERATIONS.md#base-existente-sin-tracking).

Con Docker Compose:

```bash
docker compose up -d db
docker compose run --rm -e DATABASE_URL="host=db" \
  pipeline python scripts/migrate.py
docker compose run --rm pipeline
```

### Aplicación web

```bash
cp web/.env.example web/.env.local
cd web
npm ci
npm run dev
```

Abre <http://localhost:3000>. La guía específica está en
[web/README.md](web/README.md).

## Tests y CI

Validación Python local:

```bash
python3 -m pip install --require-hashes -r requirements-dev.lock
python3 -m pip check
python3 -m pip_audit -r requirements.lock --strict
python3 scripts/update_source_catalog.py --check
python3 -m compileall -q main.py job_radar tests scripts
python3 -m unittest discover -s tests -v
```

Las pruebas PostgreSQL usan `TEST_DATABASE_URL`; si no está configurada se
omiten localmente. CI levanta PostgreSQL 17 y las ejecuta.

Validación web equivalente a los checks obligatorios:

```bash
cd web
npm ci
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high || true
npm run lint
npm test
npm run build
npm run test:e2e
```

Los recorridos completos abren el build con una base desechable y comprueban
también la accesibilidad. El audit npm completo es informativo en CI; el audit de dependencias de
producción es el que bloquea. CI también ejecuta CodeQL para Python y
JavaScript/TypeScript y Dependency Review en pull requests.

## Seguridad

El código usa consultas parametrizadas, restringe enlaces externos a HTTPS,
acota filtros y paginación, aplica timeouts de PostgreSQL y envía una CSP con
nonce desde `web/src/proxy.ts`. `web/next.config.ts` añade cabeceras HSTS,
anti-framing, MIME sniffing, referrer y permissions policy. Los workflows
tienen permisos explícitos mínimos y acciones fijadas por SHA.

Algunos controles dependen de la operación: privilegios del rol de base de
datos, protección de ramas, configuración de Vercel/Neon, rotación de secretos
y opciones de seguridad de GitHub no pueden demostrarse solo desde este repo.
La separación se explica en [SECURITY.md](SECURITY.md).

## Limitaciones reales

- El matching es heurístico y requiere revisión humana.
- Los ATS y career sites son dependencias externas; pueden cambiar contratos,
  bloquear tráfico o estar temporalmente indisponibles.
- Los conectores personalizados dependen de HTML o APIs no siempre estables.
- Las migraciones se ejecutan manualmente antes del despliegue; el pipeline no
  las aplica automáticamente.
- El repositorio no aprovisiona PostgreSQL, Neon, Resend ni Vercel.
- Los locks Python se generan para Python 3.12; otros runtimes pueden requerir
  una resolución distinta.

## Documentación

- [Arquitectura y modelo de ejecución](docs/ARCHITECTURE.md)
- [Decisiones de arquitectura](docs/adr/README.md)
- [Diseño de la interfaz](DESIGN.md)
- [Catálogo y guía de conectores](docs/CONNECTORS.md)
- [Operación y diagnóstico](docs/OPERATIONS.md)
- [Contribución](CONTRIBUTING.md)
- [Política de seguridad](SECURITY.md)
- [Auditoría histórica del 22-09-2026](docs/security-audit-2026-09-22.md)
- [Instrucciones para agentes](AGENTS.md)

## Licencia

La [licencia de atribución de Jorge Arce Nicolás](LICENSE) permite usar, modificar y comercializar su código. Si se usa con fines comerciales o se integra en una aplicación, web, producto o servicio, incluidos los servicios SaaS, debe mostrarse un crédito visible con su nombre y [perfil de GitHub](https://github.com/jorgearcenic7). Consulta la sección 4 para conocer los formatos admitidos.

Consulta [NOTICE](NOTICE) para la atribución del proyecto.
