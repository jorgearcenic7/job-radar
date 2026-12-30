import json
import logging
import random
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from html.parser import HTMLParser
from http.client import HTTPException
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from job_radar.domain import Job
from job_radar.matching import extract_experience, extract_salary, normalize


LOGGER = logging.getLogger(__name__)

MAX_HTTP_ATTEMPTS = 3
BASE_BACKOFF_SECONDS = 0.5
MAX_RETRY_DELAY_SECONDS = 10.0
MAX_JITTER_SECONDS = 0.25
DEFAULT_HTTP_TIMEOUT_SECONDS = 40
JSON_TIMEOUT_SECONDS = 30
TRANSIENT_HTTP_STATUS_CODES = frozenset({408, 429, 500, 502, 503, 504})
# El mayor payload real (Greenhouse con content=true) ronda pocos MB; el
# límite solo evita que una respuesta anómala agote la memoria del runner.
MAX_RESPONSE_BYTES = 50 * 1024 * 1024

BROWSER_USER_AGENT = "Mozilla/5.0 Job-Radar/1.0"
ENRICHMENT_WORKERS = 8
# Fallos de red, HTTP o de payload que afectan a una sola petición.
RECOVERABLE_FETCH_ERRORS = (OSError, HTTPException, ValueError)

RELEVANT_TITLE_PATTERNS = (
    r"\bdata (?:engineer|engineering|platform|infrastructure"
    r"|warehouse|scientist|analyst)\b",
    r"\b(?:engineer|engineering|platform).*?\bdata\b",
    r"\banalytics engineer\b",
    r"\bbusiness intelligence (?:engineer|developer|analyst)\b",
    r"\b(?:etl|elt)(?: engineer| developer)?\b",
    r"\b(?:machine learning|mlops|artificial intelligence)\b",
    r"\b(?:software|platform|backend) engineer\b",
)


class ResponseTooLargeError(ValueError):
    pass


class SourceBlockedError(HTTPError):
    """La fuente respondió con un desafío anti-bot en lugar de datos.

    Cloudflare lo marca con ``cf-mitigated: challenge``. No se resuelve en
    segundos: reintentar solo refuerza el bloqueo. Hereda de ``HTTPError``
    para que el runner lo registre como fallo recuperable de la fuente.
    """


class IncompleteSnapshot(list):
    """Jobs de un listado leído entero cuyo detalle falló para algunos IDs.

    Se comporta como ``list[Job]``. ``failed_ids`` siguen publicados en la
    fuente: cuentan como vistos y el runner no los cierra.
    """

    def __init__(self, jobs, *, failed_ids):
        super().__init__(jobs)
        self.failed_ids = frozenset(failed_ids)

    def __eq__(self, other):
        if not isinstance(other, IncompleteSnapshot):
            return NotImplemented
        return list.__eq__(self, other) and self.failed_ids == other.failed_ids

    def __ne__(self, other):
        result = self.__eq__(other)
        if result is NotImplemented:
            return NotImplemented
        return not result


def as_jobs(values):
    return [
        value if isinstance(value, Job) else Job.from_mapping(value)
        for value in values
    ]


def source_context(company, source):
    """Contexto ``company=... source=...`` de los logs de reintento HTTP."""
    return f"company={company!r} source={source}"


def text_fields(description, *, salary_text=None, experience_fallback=None):
    """Campos de texto de un job derivados de su descripción.

    El salario estructurado del ATS prevalece sobre el extraído del texto;
    la experiencia estructurada solo se usa si el texto no la menciona.
    """
    text = _flat(description)
    return {
        "description": description,
        "salary_text": salary_text or extract_salary(text),
        "experience_text": extract_experience(text) or experience_fallback,
    }


def join_unique(values, separator="; "):
    """Une los valores no vacíos sin repetir, o ``None`` si no queda nada."""
    unique = dict.fromkeys(value for value in values if value)
    return separator.join(unique) or None


class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def plain_text(html):
    parser = TextExtractor()
    parser.feed(unescape(html or ""))
    return re.sub(r"\s+", " ", " ".join(parser.parts)).strip()


_BLOCK_TAGS = frozenset({
    "address", "article", "blockquote", "br", "div", "dd", "dl", "dt",
    "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li",
    "ol", "p", "pre", "section", "table", "tr", "ul",
})
_HIDDEN_TAGS = frozenset({"script", "style"})
BULLET = "- "


class _RichTextExtractor(HTMLParser):
    """Texto con un renglón por bloque y ``- `` delante de cada elemento."""

    def __init__(self):
        super().__init__()
        self.lines = []
        self._line = []
        self._bullet = False
        self._hidden = 0

    def _end_line(self):
        text = " ".join("".join(self._line).split())
        self._line = []

        # «<li><p>…» abre dos bloques seguidos: la viñeta espera a su texto.
        if text:
            self.lines.append(f"{BULLET}{text}" if self._bullet else text)
            self._bullet = False

    def handle_starttag(self, tag, attrs):
        if tag in _HIDDEN_TAGS:
            self._hidden += 1
        elif tag in _BLOCK_TAGS:
            self._end_line()
            if tag == "li":
                self._bullet = True
        elif tag in {"td", "th"}:
            self._line.append(" ")

    def handle_endtag(self, tag):
        if tag in _HIDDEN_TAGS:
            self._hidden = max(0, self._hidden - 1)
        elif tag in _BLOCK_TAGS:
            self._end_line()
            if tag == "li":
                self._bullet = False

    def handle_data(self, data):
        if not self._hidden:
            self._line.append(data)

    def close(self):
        super().close()
        self._end_line()


def rich_text(*fragments):
    """Descripción en texto que conserva párrafos, títulos y listas.

    ``plain_text`` lo une todo en un renglón: sirve para un título, pero en una
    descripción borra dónde empiezan los requisitos, y tanto la persona como el
    análisis de CV lo necesitan. Cada fragmento empieza en un renglón nuevo.
    """
    lines = []

    for fragment in fragments:
        parser = _RichTextExtractor()
        parser.feed(unescape(fragment or ""))
        parser.close()
        lines.extend(parser.lines)

    return "\n".join(lines)


def plain_lines(text):
    """Texto que ya venía sin HTML, sin renglones vacíos ni espacios de más."""
    lines = (" ".join(line.split()) for line in (text or "").splitlines())
    return "\n".join(line for line in lines if line)


def _flat(description):
    # Una viñeta entre dos cifras parecería un rango: «50.000 - 25 días».
    return " ".join(
        line.removeprefix(BULLET) for line in (description or "").splitlines()
    )


def is_relevant_title(title):
    """Filtro de títulos que justifican descargar el detalle de una oferta."""
    title = normalize(title)
    return any(
        re.search(pattern, title) for pattern in RELEVANT_TITLE_PATTERNS
    )


def _error_status(error: Exception) -> int | None:
    return error.code if isinstance(error, HTTPError) else None


def _retry_after_seconds(error: Exception) -> float | None:
    headers = getattr(error, "headers", None)
    value = headers.get("Retry-After") if headers else None

    if not value:
        return None

    try:
        return max(0.0, float(value))
    except (TypeError, ValueError):
        pass

    try:
        retry_at = parsedate_to_datetime(value)

        if retry_at.tzinfo is None:
            retry_at = retry_at.replace(tzinfo=timezone.utc)

        return max(
            0.0,
            (retry_at - datetime.now(timezone.utc)).total_seconds(),
        )
    except (IndexError, TypeError, ValueError, OverflowError):
        return None


def _is_bot_challenge(error: Exception) -> bool:
    headers = getattr(error, "headers", None)
    mitigation = headers.get("cf-mitigated") if headers else None
    return isinstance(error, HTTPError) and mitigation == "challenge"


def _blocked_error(error: HTTPError, context: str) -> SourceBlockedError:
    LOGGER.warning(
        "http_blocked context=%r status=%s mitigation=challenge",
        context,
        error.code,
    )
    blocked = SourceBlockedError(
        error.url,
        error.code,
        "desafío anti-bot (cf-mitigated: challenge)",
        error.headers,
        None,
    )
    error.close()
    return blocked


def _is_transient_error(error: Exception, extra_transient_error=None) -> bool:
    status = _error_status(error)

    if status is not None:
        return status in TRANSIENT_HTTP_STATUS_CODES

    if isinstance(error, (TimeoutError, URLError, ConnectionError)):
        return True

    return bool(extra_transient_error and extra_transient_error(error))


def request_with_retry(
    operation,
    *,
    context: str = "http",
    extra_transient_error=None,
):
    for attempt in range(1, MAX_HTTP_ATTEMPTS + 1):
        try:
            return operation()
        except Exception as error:
            if _is_bot_challenge(error):
                raise _blocked_error(error, context) from None

            if (
                attempt >= MAX_HTTP_ATTEMPTS
                or not _is_transient_error(error, extra_transient_error)
            ):
                raise

            exponential_delay = min(
                MAX_RETRY_DELAY_SECONDS,
                BASE_BACKOFF_SECONDS * (2 ** (attempt - 1)),
            )
            retry_after = _retry_after_seconds(error)

            if (
                retry_after is not None
                and retry_after > MAX_RETRY_DELAY_SECONDS
            ):
                # El servidor pide más espera que el presupuesto local:
                # reintentar antes de tiempo solo prolonga la limitación.
                LOGGER.warning(
                    "http_retry_deferred context=%r status=%s "
                    "retry_after_seconds=%.3f",
                    context,
                    _error_status(error),
                    retry_after,
                )
                raise

            base_delay = max(
                exponential_delay,
                retry_after if retry_after is not None else 0.0,
            )
            delay = min(
                MAX_RETRY_DELAY_SECONDS,
                base_delay + random.uniform(0.0, MAX_JITTER_SECONDS),
            )

            if isinstance(error, HTTPError):
                error.close()

            LOGGER.warning(
                "http_retry context=%r attempt=%s max_attempts=%s "
                "status=%s error_type=%s delay_seconds=%.3f",
                context,
                attempt,
                MAX_HTTP_ATTEMPTS,
                _error_status(error),
                type(error).__name__,
                delay,
            )
            time.sleep(delay)

    raise RuntimeError("unreachable")


def _read_bounded(open_request, request, timeout):
    with open_request(request, timeout=timeout) as response:
        body = response.read(MAX_RESPONSE_BYTES + 1)

    if len(body) > MAX_RESPONSE_BYTES:
        raise ResponseTooLargeError(
            f"respuesta mayor de {MAX_RESPONSE_BYTES} bytes"
        )

    return body


def read_url(request, *, timeout: float, context: str = "urllib", opener=None):
    open_request = opener.open if opener is not None else urlopen

    return request_with_retry(
        lambda: _read_bounded(open_request, request, timeout),
        context=context,
    )


def _is_empty_json_body(error: Exception) -> bool:
    return isinstance(error, json.JSONDecodeError) and not error.doc.strip()


def read_json(request, *, timeout: float, context: str = "json"):
    """Lee y decodifica JSON reintentando solo cuerpos vacíos.

    Algunos ATS (Workday) devuelven ocasionalmente un 200 sin cuerpo; se
    trata como transitorio igual que un 503. Un JSON malformado es un
    cambio de contrato y falla sin reintentos.
    """
    return request_with_retry(
        lambda: json.loads(_read_bounded(urlopen, request, timeout)),
        context=context,
        extra_transient_error=_is_empty_json_body,
    )


def fetch_json(url, *, context: str = "json"):
    request = Request(
        url,
        headers={
            "User-Agent": "Job-Radar/1.0",
            "Accept": "application/json",
        },
    )

    return read_json(request, timeout=JSON_TIMEOUT_SECONDS, context=context)


def read_browser_json(url, *, context, payload=None, headers=None):
    """GET (o POST si hay ``payload``) de JSON con User-Agent de navegador.

    Lo usan las APIs de portal (Workday, Ant) que rechazan clientes sin
    User-Agent de navegador.
    """
    request_headers = {
        "User-Agent": BROWSER_USER_AGENT,
        "Accept": "application/json",
    }
    data = None

    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        request_headers["Content-Type"] = "application/json"

    request_headers.update(headers or {})

    return read_json(
        Request(url, data=data, headers=request_headers),
        timeout=DEFAULT_HTTP_TIMEOUT_SECONDS,
        context=context,
    )


def fetch_text(url, *, context: str = "text"):
    request = Request(
        url,
        headers={
            "User-Agent": BROWSER_USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/json",
        },
    )

    body = read_url(
        request,
        timeout=DEFAULT_HTTP_TIMEOUT_SECONDS,
        context=context,
    )
    return body.decode("utf-8", errors="ignore")


class IncompleteListingError(ValueError):
    """El listado no acredita que se hayan leído todos sus resultados.

    El runner registra el fallo de la fuente sin guardar ni cerrar nada: un
    listado parcial nunca se convierte en cierres.
    """


MAX_LISTING_PAGES = 250


def fetch_offset_pages(
    fetch_page,
    *,
    items_key,
    total_key,
    item_id,
    page_size=None,
    extra_passes=(),
    context="listing",
):
    """Recorre un listado paginado por offset y solo lo devuelve completo.

    ``fetch_page(offset)`` devuelve el dict de la página e ``item_id(item)``
    la identidad estable de cada item. La referencia es el total de la
    primera página: Workday solo lo informa ahí y devuelve 0 en las
    siguientes. El listado está completo cuando reúne tantos IDs únicos
    como ese total, sin pedir páginas posteriores (Workday vuelve a servir
    la primera). Un ID repetido entre páginas, porque el portal desplazó el
    listado al publicar una oferta, se descarta.

    El offset es la posición real ya leída, así que una página corta no deja
    huecos. ``page_size`` solo hace falta en APIs por número de página, donde
    una página corta antes del total desalinearía el índice siguiente.

    Lanza ``IncompleteListingError`` si falta el total o la colección, si un
    item no tiene ID, si otra página anuncia un total distinto, si el
    listado supera el total o si llega una página vacía (o corta, con
    ``page_size``) antes del total.

    Un recorrido termina con una página vacía o corta, o con una página
    que, pasado el total, no aporta IDs nuevos. Si el portal no ordena de
    forma estable (Eightfold), ``extra_passes`` son funciones de página
    alternativas (otro orden) para recorridos adicionales cuyos IDs se unen:
    el listado solo se acepta cuando la unión alcanza el total.

    Límite: una retirada a mitad de recorrido se detecta (faltará un ID),
    pero una alta en una posición aún no leída puede completar el total
    dejando fuera la última oferta; el siguiente upsert la reactiva.
    """
    fetchers = (fetch_page, *extra_passes)
    items = {}
    position = 0
    expected_total = None
    current_pass = 1

    for _ in range(MAX_LISTING_PAGES):
        data = fetchers[current_pass - 1](position)
        page = data.get(items_key) if isinstance(data, dict) else None

        if not isinstance(page, list):
            raise IncompleteListingError(
                f"listado sin colección válida {items_key!r}"
            )

        total = data.get(total_key)

        if expected_total is None:
            if type(total) is not int or total < 0:
                raise IncompleteListingError(
                    f"listado sin total válido {total_key!r}"
                )

            expected_total = total
        elif type(total) is int and total > 0 and total != expected_total:
            raise IncompleteListingError(
                f"el total cambió durante la paginación: "
                f"{expected_total} -> {total}"
            )

        known = len(items)

        for item in page:
            key = item_id(item) if isinstance(item, dict) else None

            if not key:
                raise IncompleteListingError(
                    "item del listado sin identificador"
                )

            items.setdefault(key, item)

        position += len(page)

        if len(items) > expected_total:
            raise IncompleteListingError(
                f"el listado supera su total: {len(items)} de "
                f"{expected_total}"
            )

        if len(items) == expected_total:
            return list(items.values())

        pass_ended = (
            not page
            or (page_size is not None and len(page) < page_size)
            # Workday vuelve a servir la primera página pasado el total.
            or (position >= expected_total and len(items) == known)
        )

        if not pass_ended:
            continue

        if current_pass >= len(fetchers):
            raise IncompleteListingError(
                f"listado interrumpido: {len(items)} de {expected_total}"
                f" tras {current_pass} recorrido(s)"
            )

        LOGGER.warning(
            "listing_pass_incomplete context=%r pass=%s unique=%s total=%s",
            context,
            current_pass,
            len(items),
            expected_total,
        )
        current_pass += 1
        position = 0

    raise IncompleteListingError(
        f"límite de {MAX_LISTING_PAGES} páginas: {len(items)} de "
        f"{expected_total}"
    )


def enrich_jobs(targets, fetch_detail, *, company, source, recoverable):
    """Descarga en paralelo el detalle de las ofertas candidatas.

    ``fetch_detail(target)`` devuelve ``(job, valores)`` y los valores se
    aplican sobre el dict del job. Un error de tipo ``recoverable`` deja el
    job con los datos del listado y se registra; cualquier otro se propaga.
    """
    LOGGER.info(
        "enrichment_started company=%r source=%s candidates=%s",
        company,
        source,
        len(targets),
    )
    enriched = 0
    failures = 0
    blocked = False

    with ThreadPoolExecutor(max_workers=ENRICHMENT_WORKERS) as executor:
        futures = [executor.submit(fetch_detail, target) for target in targets]

        for future in as_completed(futures):
            if future.cancelled():
                failures += 1
                continue

            try:
                job, values = future.result()
            except recoverable as error:
                failures += 1

                if isinstance(error, SourceBlockedError) and not blocked:
                    # El resto de fichas recibiría el mismo desafío: se
                    # cancelan para no insistir contra un host que bloquea.
                    blocked = True

                    for pending in futures:
                        pending.cancel()

                    LOGGER.warning(
                        "enrichment_aborted company=%r source=%s "
                        "reason=blocked status=%s",
                        company,
                        source,
                        error.code,
                    )
                    continue

                LOGGER.warning(
                    "enrichment_detail_failed company=%r source=%s "
                    "error_type=%s error_message=%r",
                    company,
                    source,
                    type(error).__name__,
                    str(error),
                )
                continue

            job.update(values)
            enriched += 1

    LOGGER.info(
        "enrichment_finished company=%r source=%s enriched=%s failures=%s",
        company,
        source,
        enriched,
        failures,
    )
