# Conectores y fuentes

`job_radar/connectors/registry.py` es la fuente de verdad para empresas,
parámetros, orden y flags.

## Catálogo

<!-- BEGIN GENERATED SOURCE CATALOG -->
El registro actual contiene **116 fuentes**.

| Empresa | Tipo / `source` | Modo | `catch_all` |
| --- | --- | --- | --- |
| Typeform | `greenhouse` | required | no |
| N26 | `greenhouse` | required | no |
| Stripe | `greenhouse` | required | no |
| Adyen | `greenhouse` | required | no |
| Block (incl. Afterpay) | `greenhouse` | required | no |
| Chime | `greenhouse` | required | no |
| Robinhood | `greenhouse` | required | no |
| SoFi | `greenhouse` | required | no |
| Coinbase | `greenhouse` | required | no |
| Datadog | `greenhouse` | required | no |
| Fever | `greenhouse` | required | no |
| Cabify | `greenhouse` | required | no |
| Aircall | `greenhouse` | required | no |
| ShipStation Global | `greenhouse` | required | no |
| Celonis | `greenhouse` | required | no |
| Taxbit | `greenhouse` | required | no |
| Ebury | `greenhouse` | required | no |
| Lynx | `greenhouse` | required | no |
| Monzo | `greenhouse` | required | no |
| Make | `greenhouse` | required | no |
| Awin | `greenhouse` | required | no |
| Blip Global | `greenhouse` | required | no |
| OneTrust | `greenhouse` | required | no |
| nCino | `greenhouse` | required | no |
| Affirm | `greenhouse` | required | no |
| Raisin | `greenhouse` | required | no |
| Wallapop | `greenhouse` | required | no |
| Databricks | `greenhouse` | required | no |
| Fivetran | `greenhouse` | required | no |
| SumUp | `greenhouse` | required | no |
| Bitpanda | `greenhouse` | required | no |
| Elastic | `greenhouse` | required | no |
| GitLab | `greenhouse` | required | no |
| Grafana Labs | `greenhouse` | required | no |
| TheFork | `greenhouse` | required | no |
| Payhawk | `greenhouse` | required | no |
| G-P | `greenhouse` | required | no |
| Pleo | `ashby` | required | no |
| Plaid | `ashby` | required | no |
| Qonto | `ashby` | required | no |
| Mollie | `ashby` | required | no |
| Capchase | `ashby` | required | no |
| Invopop | `ashby` | required | no |
| Airwallex | `ashby` | required | no |
| Checkout.com | `ashby` | required | no |
| Rain | `ashby` | required | no |
| Lovable | `ashby` | required | no |
| n8n | `ashby` | required | no |
| ClickHouse | `ashby` | required | no |
| Ashby | `ashby` | required | no |
| StackAI | `ashby` | required | no |
| Camunda | `ashby` | required | no |
| Supabase | `ashby` | required | no |
| Preply | `ashby` | required | no |
| Perk (TravelPerk) | `ashby` | required | no |
| Docplanner (Doctoralia) | `ashby` | required | no |
| Pennylane | `ashby` | required | no |
| Kraken | `ashby` | required | no |
| Alan | `ashby` | required | no |
| Satispay | `ashby` | required | no |
| ElevenLabs | `ashby` | required | no |
| Oyster HR | `ashby` | required | no |
| Amenitiz | `ashby` | required | no |
| Pliant | `ashby` | required | no |
| Mistral AI | `ashby` | required | no |
| Prefect | `ashby` | required | no |
| PostHog | `ashby` | required | no |
| Primer | `ashby` | required | no |
| Nubank | `ashby` | required | no |
| HappyRobot | `ashby` | required | no |
| Mastercard | `workday` | opcional | no |
| BBVA | `workday` | opcional | no |
| Santander | `workday` | opcional | no |
| Amadeus | `workday` | opcional | no |
| AVEVA | `workday` | opcional | no |
| IFS | `smartrecruiters` | required | no |
| Wise | `smartrecruiters` | required | no |
| Grab / Grab Financial Group | `smartrecruiters` | required | no |
| Paytm | `lever` | required | no |
| Jobandtalent | `lever` | required | no |
| Metabase | `lever` | required | no |
| Tinybird | `lever` | required | no |
| Klarna | `deel` | required | no |
| Flutterwave | `bamboohr` | required | no |
| PayPal | `eightfold` | opcional | no |
| SAP | `successfactors` | required | no |
| SeQura | `recruitee` | required | no |
| Holded | `recruitee` | required | no |
| Indexa Capital | `personio` | required | no |
| CARTO | `pinpoint` | required | no |
| Kantox | `workable` | required | no |
| Yapily | `workable` | required | no |
| Booksy | `workable` | required | no |
| Freepik | `teamtailor` | required | no |
| PayFit | `teamtailor` | required | no |
| Civitatis | `teamtailor` | required | no |
| idealista | `teamtailor` | required | no |
| Ironhack | `teamtailor` | required | no |
| CONVOTIS Iberia | `teamtailor` | required | no |
| knowmad mood | `teamtailor` | required | no |
| Ant Group / Ant International | `portal propio` | required | sí |
| Spendesk | `teamtailor` | required | sí |
| ThetaRay | `comeet` | required | sí |
| Deel | `portal propio` | required | sí |
| Seedtag | `teamtailor` | required | sí |
| Lingokids | `teamtailor` | required | sí |
| CaixaBank Tech | `portal propio` | required | sí |
| Okticket | `portal propio` | required | sí |
| TaxDown | `portal propio` | required | sí |
| Dassault Systèmes | `portal propio` | required | sí |
| Visma | `portal propio` | required | sí |
| Sage | `sagepeople` | required | sí |
| Tucuvi | `factorial` | required | sí |
| Embat | `factorial` | required | sí |
| Himalayas | `himalayas` | opcional | sí |
| Jobicy | `jobicy` | opcional | sí |
<!-- END GENERATED SOURCE CATALOG -->

Las fuentes configuradas mediante diccionarios y `_configured` reutilizan los
fetchers de ATS. El bloque final de `CONNECTORS` llama funciones de
`job_radar/connectors/custom.py`; algunas reutilizan internamente patrones del
proveedor, pero no comparten un registro genérico.

## Cuándo reutilizar y cuándo crear custom

Reutiliza un conector de `job_radar/connectors/ats.py` cuando el career site exponga el mismo
contrato y solo cambien slug, tenant, host o plantilla de URL. Añadir una
empresa suele requerir una entrada en el diccionario correspondiente y un test
de configuración.

Conectores reutilizables disponibles: Greenhouse, Ashby, Lever (host de EE.
UU.), Workday, SmartRecruiters, SuccessFactors, BambooHR, Eightfold, Deel,
Recruitee, Personio (feed XML), Pinpoint, Workable (widget público más
detalle de los títulos relevantes) y Teamtailor (`fetch_teamtailor_company`).
Factorial no expone API ni JSON-LD: `fetch_factorial` lee las tarjetas HTML
de la página de empleo y cada empresa se registra con `catch_all=True`.

Un conector custom solo se justifica cuando ningún conector reutilizable puede
obtener el listado y los detalles necesarios. Antes de crearlo, documenta por
qué el ATS no encaja. No uses scraping HTML si existe una API pública estable.

## Bolsas de empleo remoto

Himalayas y Jobicy publican una API gratuita, sin clave, que permite mostrar sus
ofertas en una aplicación propia. Viven en `job_radar/connectors/boards.py` y se
diferencian de una empresa en tres cosas ([ADR 0007](adr/0007-remote-job-boards.md)):

- `job_board=True`: `company` es el nombre de la bolsa en `source_runs`, pero
  cada oferta lleva el de su empresa.
- Solo se guardan ofertas de las familias del radar, sin sénior y que se puedan
  hacer desde España. Las de una empresa que ya se sigue se descartan.
- Faltar en una lectura no cierra una oferta: se cierra tras siete días sin verse.

Al mostrarlas hay que citar la bolsa con un enlace y no cambiar la URL de
solicitud. No las envíes a otros servicios ni las publiques como datos
estructurados `JobPosting`.

## Contrato de mapping

Cada fetcher debe devolver `list[Job]` con:

- `source`: proveedor estable, no el nombre de una ejecución;
- `source_job_id`: identificador estable dentro de `source`;
- `company`, `title`, `location`, `url` y `description` publicados;
- `description` con su estructura: `rich_text()` deja un renglón por párrafo o título
  y `- ` en cada elemento de una lista. La ficha y el análisis de CV la usan para
  saber qué es un requisito. Para un título, `plain_text()`;
- `salary_text` y `experience_text`, publicados por el ATS o extraídos del
  texto sin inventar datos.

Si el ATS pagina, el conector debe recorrer todas las páginas previstas. Si
ofrece listado y detalle por separado, evita descargar detalles para títulos
claramente irrelevantes cuando el conector ya sigue ese patrón. Conserva el
modelo y la semántica existentes al corregir una fuente.

## Proceso para añadir una empresa

1. **Identifica el proveedor.** Comprueba la URL pública y las peticiones del
   career site; no asumas el ATS por apariencia.
2. **Valida el endpoint desde terminal.** Registra status HTTP, content type,
   estructura, número de ofertas y campos requeridos por el fetcher.
3. **Confirma el slug oficial.** Un 200 con lista vacía no demuestra por sí
   solo que un slug sea correcto si el proveedor acepta identificadores
   inexistentes.
4. **Comprueba relevancia geográfica.** Revisa los campos de ubicación para
   Madrid, España, remoto España o regiones abiertas a Europa/EMEA.
5. **Reutiliza el fetcher.** Añade la configuración mínima a `job_radar/connectors/registry.py`.
6. **Prueba el mapping.** Los tests deben mockear red y verificar URL, campos e
   identidad. No hacen llamadas reales a Internet.
7. **Revisa lifecycle.** Un identificador inestable genera duplicados; un
   snapshot incompleto puede cerrar ofertas si snapshot protection no lo
   detecta.
8. **Ejecuta la suite completa.** Verifica también el incremento exacto de
   `CONNECTORS` cuando se añaden fuentes.

## Retirar o mover una fuente

- **Retirar una empresa:** basta con quitarla de `registry.py`. En la siguiente
  ingesta sus ofertas activas se cierran (`retired_company_jobs_closed`).
  Regenera el catálogo y ajusta los tests de recuento.
- **Cambiar de ATS:** sustituye la entrada manteniendo exactamente el mismo
  nombre de empresa. El primer snapshot sano de la nueva fuente cierra las
  ofertas de la anterior; uno vacío o sospechoso no cierra nada.
- **Cambiar de nombre:** registra el nombre nuevo y declara el anterior en
  `PREVIOUS_COMPANY_NAMES` (Auctane, hoy ShipStation Global). Las ofertas que
  reaparecen con la misma identidad pasan al nombre nuevo y conservan
  `first_seen_at`; las ausentes se cierran con snapshot protection y el nombre
  anterior no se trata como empresa retirada.
- **No registres dos conectores con el mismo nombre de empresa** (actual o
  anterior): el cierre es por empresa y cada uno cerraría las ofertas del
  otro. Un test lo impide.

## HTTP y errores

`job_radar/connectors/common.py` centraliza `urllib` para JSON y texto con User-Agent,
timeouts y reintentos. Hace un máximo de tres intentos ante timeouts, fallos de
conexión y HTTP 408/429/500/502/503/504. Un 400, 401, 403 o 404 se propaga sin
reintento. Un 200 con cuerpo JSON vacío (visto en Workday) también se
reintenta; un JSON malformado se propaga. Las respuestas mayores de
`MAX_RESPONSE_BYTES` (50 MB) fallan para no agotar memoria.

Dos respuestas no se reintentan aunque su estado sea transitorio:

- Un `Retry-After` mayor que el presupuesto local (10 s): insistir antes de
  tiempo solo prolonga la limitación (`http_retry_deferred`).
- Un desafío anti-bot, marcado por Cloudflare con `cf-mitigated: challenge`:
  lanza `SourceBlockedError` (subclase de `HTTPError`, así que el runner lo
  registra como fallo de la fuente), deja log `http_blocked` y el
  enriquecimiento cancela las fichas pendientes (`enrichment_aborted`). Es una
  decisión del proveedor: no la eludas con User-Agent de navegador, proxies ni
  otras técnicas de evasión.

Greenhouse devuelve todas las ofertas de un tablón en una respuesta con
`meta.total`; si no coincide con los IDs únicos recibidos, el conector lanza
`IncompleteListingError` en lugar de cerrar con una respuesta truncada.

Si el listado se leyó completo pero falla el detalle de algunos IDs (error de
red o página sin datos), no los descartes en silencio: devuelve
`IncompleteSnapshot(jobs, failed_ids=...)` para que el runner no cierre esos
IDs, y registra los IDs y tipos de error.

Un listado paginado solo se devuelve completo. `fetch_offset_pages()` toma
como referencia el total de la primera página (Workday solo lo informa ahí y
devuelve 0 en las siguientes), cuenta IDs únicos y no pide páginas más allá
del total. Lanza `IncompleteListingError` si llega una página vacía antes del
total, si el total falta, cambia o se supera, o si un item no tiene ID; el
runner registra el fallo y no guarda ni cierra nada de esa fuente. Un total
explícito de cero es un listado vacío válido y snapshot protection impide que
cierre. En APIs por número de página (Ant) pasa `page_size`: una página corta
antes del total desalinearía el índice siguiente. Si el proveedor no ordena de
forma estable y sus páginas se solapan (Eightfold), `extra_passes` añade
recorridos con otro orden y une los IDs; el listado solo se acepta si la unión
alcanza exactamente el total (log `listing_pass_incomplete` por recorrido
insuficiente).

Cada identidad `(source, source_job_id)` aparece una sola vez por snapshot; el
runner rechaza la fuente si se repite. Si el proveedor repite una oferta por
ubicación (el widget de Workable), agrúpala en el conector.

No conviertas indisponibilidad en un snapshot vacío. Si un proveedor responde
con una estructura incompatible, el conector debe fallar de forma visible para
que `source_runs` registre el error y no se ejecuten cierres para esa fuente.

## `required` y `catch_all`

- Las fuentes creadas por `_configured` son requeridas y no usan `catch_all`.
  Errores HTTP/red y errores de datos esperados se registran y permiten seguir;
  una excepción inesperada detiene el pipeline.
- `catch_all=True` hace que cualquier `Exception` se registre por fuente y que
  el pipeline continúe.
- `required=False` deja el run `partial` ante un fallo, pero no activa salida
  bloqueante ni el aviso parcial del correo.
- `OPTIONAL_COMPANIES` en `registry.py` declara las fuentes que siguen
  habilitadas pero cuyo fallo es externo y conocido (desafíos anti-bot de
  Workday desde GitHub Actions, límite de peticiones y paginación inestable de
  Eightfold). Su error se registra en `source_runs`, en
  `scripts/source_health.py` y en un aviso del correo separado de la alerta
  crítica de fuentes `required`. Revisa la lista si una fuente se recupera de
  forma estable.

Consulta la tabla completa de resultados en
[ARCHITECTURE.md](ARCHITECTURE.md#observabilidad-y-semántica-de-errores).

## Checklist de revisión

- [ ] Endpoint y slug verificados en vivo.
- [ ] Payload compatible y con ofertas reales.
- [ ] Identidad `(source, source_job_id)` estable.
- [ ] URL de oferta original y HTTPS.
- [ ] HTML convertido a texto cuando corresponde.
- [ ] Salario y experiencia preservan el fragmento publicado.
- [ ] Paginación/listado-detalle cubiertos.
- [ ] Tests de URL, mapping, errores relevantes y registro.
- [ ] Suite completa, compilación y `git diff --check` correctos.
