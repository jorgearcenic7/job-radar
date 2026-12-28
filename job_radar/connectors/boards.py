"""Bolsas de empleo remoto con API pública y gratuita.

A diferencia del resto de conectores, una bolsa publica ofertas de muchas
empresas y aquí solo se lee la parte que interesa. Que una oferta no aparezca
no demuestra que se haya cerrado, así que estas fuentes se registran con
``job_board=True`` y su cierre va por antigüedad (ver ``save_board_jobs``).

Condiciones de ambas: enlazar su página de solicitud sin cambiarla, citar la
bolsa con un enlace visible y no pasar las ofertas a terceros.
"""

import logging
import re
import time
from collections.abc import Collection, Iterator
from urllib.parse import urlencode

from job_radar.domain import Job
from job_radar.matching import level, normalize, role_family

from .common import (
    RECOVERABLE_FETCH_ERRORS,
    fetch_json,
    plain_text,
    rich_text,
    source_context,
    text_fields,
)


LOGGER = logging.getLogger(__name__)

PAUSE_SECONDS = 1.0

HIMALAYAS_URL = "https://himalayas.app/jobs/api/search"
HIMALAYAS_SITE = "https://himalayas.app/"
HIMALAYAS_QUERIES = (
    "data engineer",
    "analytics engineer",
    "data analyst",
    "data scientist",
    "machine learning engineer",
    "ai engineer",
    "software engineer",
    "backend engineer",
    "forward deployed engineer",
)
# 20 ofertas por página, de la más reciente a la más antigua.
HIMALAYAS_PAGES = 4
# Horario de España, con una hora de margen a cada lado.
WORKABLE_UTC_OFFSETS = range(0, 4)

JOBICY_URL = "https://jobicy.com/api/jobs"
JOBICY_INDUSTRIES = ("data-science", "engineering")
JOBICY_PAGE_SIZE = 200
JOBICY_PAGES = 3
_JOBICY_REGIONS = {
    "anywhere": "Worldwide",
    "worldwide": "Worldwide",
    "europe": "Europe",
    "emea": "EMEA",
    "spain": "Spain",
}


def company_keys(name: str) -> set[str]:
    """Nombres comparables: «Perk (TravelPerk)» vale por «perk» y «travelperk»."""
    pieces = re.split(r"[/()]", name)
    keys = (re.sub(r"[^a-z0-9]+", "", normalize(piece)) for piece in pieces)
    return {key for key in keys if key}


def _is_wanted(title: str, company: str, followed: Collection[str]) -> bool:
    # Las ofertas de una empresa que el radar ya sigue vienen de su propia web:
    # la copia de la bolsa solo sería un duplicado.
    return (
        role_family(title) is not None
        and level(title) != "senior"
        and not company_keys(company) & set(followed)
    )


def _salary(minimum, maximum, currency, period) -> str | None:
    amounts = list(dict.fromkeys(
        f"{amount:g}" if amount < 1000 else f"{amount:,.0f}"
        for amount in (minimum, maximum)
        if isinstance(amount, (int, float)) and amount > 0
    ))

    if not amounts or not currency:
        return None

    unit = {"annual": "year", "yearly": "year"}.get(str(period), str(period))
    return f"{' – '.join(amounts)} {currency} / {unit}"


def _collect(company: str, source: str, pages: Iterator[list[Job]]) -> list[Job]:
    """Reúne las páginas sin repetir ofertas.

    Un fallo a mitad conserva lo leído: el resultado ya es parcial por
    definición y no provoca cierres. Sin ninguna oferta, el fallo se propaga.
    """
    jobs: dict[str, Job] = {}

    try:
        for page in pages:
            for job in page:
                jobs.setdefault(job.source_job_id, job)
    except RECOVERABLE_FETCH_ERRORS as error:
        if not jobs:
            raise
        LOGGER.warning(
            "board_listing_partial company=%r source=%s jobs=%s "
            "error_type=%s error_message=%r",
            company,
            source,
            len(jobs),
            type(error).__name__,
            str(error),
        )

    return list(jobs.values())


# =========================================================
# HIMALAYAS
# =========================================================

def _himalayas_location(job) -> str | None:
    """Ubicación si se puede trabajar desde España; ``None`` si no."""
    offsets = job.get("timezoneRestrictions") or []

    if offsets and not any(offset in WORKABLE_UTC_OFFSETS for offset in offsets):
        return None

    # La API devuelve nombres; su especificación, objetos con ``name``.
    countries = [
        country.get("name") if isinstance(country, dict) else country
        for country in job.get("locationRestrictions") or []
    ]

    if not countries:
        return "Remote - Worldwide"

    return "Remote - Spain" if "Spain" in countries else None


_MILLISECONDS = 10**11


def _himalayas_job(item, followed: Collection[str], now: float) -> Job | None:
    title = item["title"].strip()
    company = item["companyName"].strip()
    location = _himalayas_location(item)
    expires_at = item.get("expiryDate") or 0

    # La API la da en segundos; su especificación, en milisegundos.
    if expires_at > _MILLISECONDS:
        expires_at /= 1000

    if (
        location is None
        or (expires_at and expires_at <= now)
        or not _is_wanted(title, company, followed)
    ):
        return None

    return Job.from_mapping({
        "source": "himalayas",
        "source_job_id": item["guid"].removeprefix(HIMALAYAS_SITE),
        "company": company,
        "title": title,
        "location": location,
        "url": item["applicationLink"],
        **text_fields(
            rich_text(item.get("description")),
            salary_text=_salary(
                item.get("minSalary"),
                item.get("maxSalary"),
                item.get("currency"),
                item.get("salaryPeriod"),
            ),
        ),
    })


def _himalayas_pages(followed: Collection[str]) -> Iterator[list[Job]]:
    now = time.time()

    for query in HIMALAYAS_QUERIES:
        for page in range(1, HIMALAYAS_PAGES + 1):
            parameters = urlencode({
                "q": query,
                "country": "ES",
                "seniority": "Entry-level,Mid-level",
                "ai_training": "hide",
                "sort": "recent",
                "page": page,
            })
            items = fetch_json(
                f"{HIMALAYAS_URL}?{parameters}",
                context=source_context("Himalayas", "himalayas"),
            )["jobs"]

            if not items:
                break

            jobs = (_himalayas_job(item, followed, now) for item in items)
            yield [job for job in jobs if job is not None]
            time.sleep(PAUSE_SECONDS)


def fetch_himalayas(followed: Collection[str] = ()) -> list[Job]:
    return _collect("Himalayas", "himalayas", _himalayas_pages(followed))


# =========================================================
# JOBICY
# =========================================================

def _jobicy_location(value: str | None) -> str | None:
    places = [normalize(place) for place in re.split(r"[,;|/]", value or "")]
    regions = [_JOBICY_REGIONS[place] for place in places if place in _JOBICY_REGIONS]
    return "; ".join(f"Remote - {region}" for region in dict.fromkeys(regions)) or None


def _jobicy_job(item, followed: Collection[str]) -> Job | None:
    title = plain_text(item["jobTitle"])
    company = plain_text(item["companyName"])
    location = _jobicy_location(item.get("jobGeo"))

    if location is None or not _is_wanted(title, company, followed):
        return None

    return Job.from_mapping({
        "source": "jobicy",
        "source_job_id": str(item["id"]),
        "company": company,
        "title": title,
        "location": location,
        "url": item["url"],
        **text_fields(
            rich_text(item.get("jobDescription")),
            salary_text=_salary(
                item.get("salaryMin"),
                item.get("salaryMax"),
                item.get("salaryCurrency"),
                item.get("salaryPeriod"),
            ),
        ),
    })


def _jobicy_pages(followed: Collection[str]) -> Iterator[list[Job]]:
    for industry in JOBICY_INDUSTRIES:
        parameters = {"count": JOBICY_PAGE_SIZE, "industry": industry}

        for _ in range(JOBICY_PAGES):
            data = fetch_json(
                f"{JOBICY_URL}?{urlencode(parameters)}",
                context=source_context("Jobicy", "jobicy"),
            )
            jobs = (_jobicy_job(item, followed) for item in data["jobs"])
            yield [job for job in jobs if job is not None]

            if not data.get("hasMore") or not data.get("nextCursor"):
                break

            parameters["cursor"] = data["nextCursor"]
            time.sleep(PAUSE_SECONDS)


def fetch_jobicy(followed: Collection[str] = ()) -> list[Job]:
    return _collect("Jobicy", "jobicy", _jobicy_pages(followed))
