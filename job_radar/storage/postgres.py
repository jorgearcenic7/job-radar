import logging
from collections import Counter
from collections.abc import Collection, Iterable
from typing import Any

from job_radar.domain import PreparedJob

from .connection import open_cursor


LOGGER = logging.getLogger(__name__)

# Una oferta activa que lleva este tiempo sin verse respecto a la última
# ingesta pertenece a una fuente que falla en varias ejecuciones seguidas
# (cron cada 2 días): su enlace ya no está verificado. Sigue activa en el
# lifecycle, pero no se recomienda. Medirlo contra la última ingesta, y no
# contra el reloj, evita vaciar el listado si se detiene todo el pipeline.
# Mantener sincronizado con STALE_AFTER_DAYS en web/src/lib/jobs.ts.
STALE_AFTER_DAYS = 7

_UPSERT_JOB = """
    INSERT INTO jobs (
        source,
        source_job_id,
        company,
        title,
        location,
        countries,
        url,
        description,
        salary_text,
        experience_text,
        selected,
        match_status,
        match_reason,
        match_rules_version,
        match_reason_codes,
        role_family,
        zones,
        level,
        min_years,
        facets_version,
        active,
        closed_at
    )
    VALUES (
        %s, %s, %s, %s, %s, %s,
        %s, %s, %s, %s, %s, %s, %s,
        %s, %s,
        %s, %s, %s, %s, %s,
        TRUE, NULL
    )
    ON CONFLICT (source, source_job_id) DO UPDATE SET
        company = EXCLUDED.company,
        title = EXCLUDED.title,
        location = EXCLUDED.location,
        countries = EXCLUDED.countries,
        url = EXCLUDED.url,
        description = EXCLUDED.description,
        salary_text = EXCLUDED.salary_text,
        experience_text = EXCLUDED.experience_text,
        selected = EXCLUDED.selected,
        match_status = EXCLUDED.match_status,
        match_reason = EXCLUDED.match_reason,
        match_rules_version = EXCLUDED.match_rules_version,
        match_reason_codes = EXCLUDED.match_reason_codes,
        role_family = EXCLUDED.role_family,
        zones = EXCLUDED.zones,
        level = EXCLUDED.level,
        min_years = EXCLUDED.min_years,
        facets_version = EXCLUDED.facets_version,
        active = TRUE,
        closed_at = NULL,
        last_seen_at = CURRENT_TIMESTAMP
"""


def get_active_matches() -> list[dict[str, Any]]:
    with open_cursor() as cursor:
        cursor.execute(
            """
            SELECT
                company,
                title,
                location,
                url,
                salary_text,
                experience_text,
                match_status,
                first_seen_at,
                last_seen_at >= (
                    SELECT MAX(last_seen_at) FROM jobs WHERE active
                ) - make_interval(days => %s) AS fresh
            FROM jobs
            WHERE active = TRUE
              AND selected = TRUE
            ORDER BY
                CASE
                    WHEN match_status = 'Buena coincidencia' THEN 0
                    ELSE 1
                END,
                company,
                title,
                source_job_id
            """,
            (STALE_AFTER_DAYS,),
        )
        fields = [column.name for column in cursor.description]
        rows = [dict(zip(fields, row, strict=True)) for row in cursor.fetchall()]

    matches = [row for row in rows if row.pop("fresh")]
    hidden = len(rows) - len(matches)

    if hidden:
        LOGGER.warning(
            "stale_matches_hidden count=%s stale_after_days=%s",
            hidden,
            STALE_AFTER_DAYS,
        )

    return matches


def _job_row(prepared: PreparedJob) -> tuple[Any, ...]:
    job = prepared.job
    reason_codes = prepared.match_reason_codes
    facets = prepared.facets

    return (
        job.source,
        job.source_job_id,
        job.company,
        job.title,
        job.location,
        list(prepared.countries),
        job.url,
        job.description,
        job.salary_text,
        job.experience_text,
        prepared.selected,
        prepared.match_status,
        prepared.match_reason,
        prepared.match_rules_version,
        list(reason_codes) if reason_codes is not None else None,
        facets.role_family if facets else None,
        list(facets.zones) if facets else [],
        facets.level if facets else None,
        facets.min_years if facets else None,
        facets.version if facets else None,
    )


def _upsert_jobs(cursor, source: str, prepared_jobs: list[PreparedJob]) -> int:
    """Guarda las ofertas y devuelve cuántas no se conocían.

    La identidad es ``(source, source_job_id)``: una oferta ya guardada con un
    nombre anterior de la empresa no es nueva.
    """
    current_ids = {prepared.job.source_job_id for prepared in prepared_jobs}
    cursor.execute(
        """
        SELECT source_job_id
        FROM jobs
        WHERE source = %s
          AND source_job_id = ANY(%s)
        """,
        (source, list(current_ids)),
    )
    existing_ids = {row[0] for row in cursor.fetchall()}
    cursor.executemany(
        _UPSERT_JOB,
        [_job_row(prepared) for prepared in prepared_jobs],
    )
    return len(current_ids - existing_ids)


def save_board_jobs(
    prepared_jobs: list[PreparedJob],
    source: str,
) -> tuple[int, int]:
    """Guarda ofertas de una bolsa y devuelve ``(nuevas, cerradas)``.

    La bolsa solo se lee en parte, así que faltar en una lectura no cierra
    nada. Una oferta se cierra tras ``STALE_AFTER_DAYS`` sin verse, justo
    cuando la web deja de mostrarla.
    """
    if not prepared_jobs:
        return 0, 0

    if any(prepared.job.source != source for prepared in prepared_jobs):
        raise ValueError(f"{source}: la lectura contiene otra fuente")

    with open_cursor() as cursor:
        new_count = _upsert_jobs(cursor, source, prepared_jobs)
        cursor.execute(
            """
            UPDATE jobs
            SET active = FALSE,
                closed_at = CURRENT_TIMESTAMP
            WHERE source = %s
              AND active = TRUE
              AND last_seen_at < CURRENT_TIMESTAMP - make_interval(days => %s)
            """,
            (source, STALE_AFTER_DAYS),
        )
        return new_count, cursor.rowcount


def save_jobs(
    prepared_jobs: list[PreparedJob],
    company: str,
    *,
    close_missing: bool = True,
    keep_ids: Collection[str] = (),
    previous_companies: Collection[str] = (),
) -> tuple[int, int]:
    """Upsert a source snapshot and return ``(new_count, closed_count)``.

    ``previous_companies`` son nombres anteriores de la misma empresa: sus
    ofertas vuelven a verse con el nombre actual (el upsert lo actualiza) y
    las ausentes se cierran con el mismo criterio que las propias.
    """
    # Segunda defensa tras snapshot protection: un snapshot vacío nunca cierra.
    if not prepared_jobs:
        LOGGER.warning(
            "empty_snapshot_protected company=%r jobs_closed=0",
            company,
        )
        return 0, 0

    sources = {prepared.job.source for prepared in prepared_jobs}

    if len(sources) != 1:
        raise ValueError(
            f"{company}: el snapshot contiene varias fuentes"
        )

    (source,) = sources

    # Los cierres (por empresa y de empresas retiradas) comparan con el
    # nombre del registry: una oferta con otro nombre se cerraría sola.
    if any(prepared.job.company != company for prepared in prepared_jobs):
        raise ValueError(
            f"{company}: el snapshot contiene ofertas de otra empresa"
        )

    current_ids = {prepared.job.source_job_id for prepared in prepared_jobs}
    companies = sorted({company, *previous_companies})
    closed_count = 0

    with open_cursor() as cursor:
        new_count = _upsert_jobs(cursor, source, prepared_jobs)

        # El cierre abarca toda la empresa y no solo esta fuente: si la
        # empresa cambió de ATS (Nubank pasó de Greenhouse a Ashby) o de
        # nombre (Auctane, hoy ShipStation Global), sus ofertas anteriores ya
        # no las verá ningún otro conector. Es seguro porque cada empresa y
        # cada nombre anterior pertenecen a un único conector del registry.
        if close_missing:
            cursor.execute(
                """
                UPDATE jobs
                SET active = FALSE,
                    closed_at = CURRENT_TIMESTAMP
                WHERE company = ANY(%s)
                  AND active = TRUE
                  AND NOT (source = %s AND source_job_id = ANY(%s))
                """,
                (
                    companies,
                    source,
                    list(current_ids | set(keep_ids)),
                ),
            )
            closed_count = cursor.rowcount

    return new_count, closed_count


def close_retired_companies(
    configured_companies: Iterable[str],
    board_sources: Collection[str] = (),
) -> int:
    """Cierra las ofertas activas de empresas que ya no están en el registry.

    Sin esto, las ofertas de una fuente retirada (Revolut) seguirían activas
    para siempre, porque ningún conector vuelve a verlas ni a cerrarlas. Si la
    empresa vuelve al registry, el siguiente upsert las reactiva. Las ofertas
    de una bolsa vigente llevan el nombre de su empresa, que no está en el
    registry: se conservan por su fuente.
    """
    companies = sorted(set(configured_companies))

    # Un registry vacío cerraría todas las ofertas: nunca es una retirada.
    if not companies:
        raise ValueError("Registry sin empresas: no se cierra ninguna oferta")

    with open_cursor() as cursor:
        cursor.execute(
            """
            UPDATE jobs
            SET active = FALSE,
                closed_at = CURRENT_TIMESTAMP
            WHERE active = TRUE
              AND NOT (company = ANY(%s))
              AND NOT (source = ANY(%s))
            RETURNING company
            """,
            (companies, list(board_sources)),
        )
        closed = Counter(row[0] for row in cursor.fetchall())

    for company, count in sorted(closed.items()):
        LOGGER.warning(
            "retired_company_jobs_closed company=%r jobs_closed=%s",
            company,
            count,
        )

    return sum(closed.values())
