"""Datos objetivos de una oferta, sin decidir si encaja con nadie.

`classify()` responde «¿le sirve al perfil del radar?». Aquí solo se describe
la oferta (familia, zona, nivel y años) para que cada perfil filtre después.
"""

import re

from job_radar.domain import Job, JobFacets

from .rules import (
    extract_experience,
    infer_countries,
    matches_target_location,
    normalize,
    required_experience_years,
)


# Incrementar con cada cambio que altere los valores calculados.
FACETS_VERSION = 2

# Gana la primera familia que aparece en el título: "AI Software Engineer" es
# IA y "Data Platform Engineer" es ingeniería de datos.
_ROLE_FAMILIES = tuple(
    (family, re.compile(pattern))
    for family, pattern in (
        (
            "forward_deployed",
            r"\bforward[ -]deployed\b|\bdeployment strategist\b",
        ),
        (
            "data_engineering",
            r"\b(?:data|analytics|etl|elt|dataops|bi|business intelligence|"
            r"data (?:platform|infrastructure|warehouse|ops))\s+engineer"
            r"(?:ing)?\b|\bdata platform\b|\bingenier[oa] de datos\b",
        ),
        (
            "ai_ml",
            r"\b(?:ai|ml|mlops|llm|genai|machine learning|"
            r"artificial intelligence|deep learning|nlp|computer vision)\b"
            r".*\b(?:engineer|engineering|developer|scientist|researcher)\b|"
            r"\bdata scien(?:tist|ce)\b|\bcient[íi]fic[oa] de datos\b",
        ),
        (
            "data_analytics",
            r"\b(?:data|analytics|product|business intelligence|bi|insights?)"
            r"(?:\s+\w+)?\s+analyst\b|\banalista de datos\b",
        ),
        (
            "design_engineering",
            r"\b(?:design|ux|ui) engineer\b|\bcreative (?:technologist|"
            r"developer)\b",
        ),
        (
            "frontend",
            r"\bfront[ -]?end\b.*\b(?:engineer|developer)\b|"
            r"\b(?:engineer|developer|desarrollador[a]?)\b.*\bfront[ -]?end\b",
        ),
        (
            "platform",
            r"\b(?:platform|cloud|devops|site reliability|infrastructure|"
            r"reliability) engineer\b|\bsre\b",
        ),
        (
            "software",
            r"\b(?:software|back[ -]?end|full[ -]?stack|product|web|python|"
            r"java|integrations?)\b.*\b(?:engineer|developer)\b|"
            r"\b(?:engineer|developer)\b.*\b(?:back[ -]?end|full[ -]?stack|"
            r"software|python|java)\b|"
            r"\bdesarrollador[a]?\b|\bingenier[oa] de software\b",
        ),
    )
)
# "Sales Engineer" o "Data Center Engineer" comparten palabras con las
# familias, pero son otro trabajo.
_OTHER_JOB = re.compile(
    r"\b(?:sales|account|marketing|customer success|support|recruit\w*|"
    r"talent|legal|counsel|data cent(?:er|re)|hardware|electrical|"
    r"mechanical|manufacturing|field|product owner)\b"
)

_SENIOR = re.compile(
    r"\b(?:senior|sr|staff|principal|lead|leader|head|manager|director|"
    r"architect|distinguished|fellow|expert|vice president|vp|chief|cto|iv|"
    r"v|vi)\b|\b(?:engineer|level|l)\s*[4-9]\b"
)
_EARLY = re.compile(
    r"\b(?:junior|jr|graduate|new grad|entry|associate|early career|"
    r"intern|internship|trainee|apprentice\w*|working student|becari[oa]|"
    r"pr[áa]cticas)\b|\bengineer\s+(?:i|1)\b"
)
_MID = re.compile(
    r"\b(?:mid|mid-level|intermediate|ii|iii)\b|\bengineer\s+[23]\b"
)

_MADRID = re.compile(
    r"\b(?:madrid|alcobendas|pozuelo|las rozas|tres cantos|getafe|"
    r"legan[eé]s|alcal[áa] de henares|san sebasti[áa]n de los reyes|"
    r"boadilla)\b"
)
_ASTURIAS = re.compile(
    r"\b(?:asturias|gij[óo]n|xix[óo]n|oviedo|uvi[ée]u|avil[ée]s|llanera|"
    r"siero|langreo|mieres|noreña|corvera)\b"
)
_REMOTE = re.compile(
    r"\b(?:remote|remotely|remoto|remota|teletrabajo|distributed|anywhere|"
    r"work from (?:anywhere|home)|home[ -]based)\b"
)
_EUROPE = re.compile(r"\b(?:europe|europa|european union|eu|eea|emea)\b")
# Sin restricción de país: España entra, no hace falta confirmarlo.
_WORLDWIDE = re.compile(r"\bworld[ -]?wide\b|\banywhere in the world\b")
# Localidades españolas fuera de las zonas buscadas: sin remoto, no sirven.
_SPAIN_ONLY = re.compile(
    r"^(?:spain|españa|es|esp)(?:\s*[-,/(].*\b(?:spain|españa)\b.*)?$"
)


def role_family(title: str) -> str | None:
    value = normalize(title)

    if _OTHER_JOB.search(value):
        return None

    return next(
        (family for family, pattern in _ROLE_FAMILIES if pattern.search(value)),
        None,
    )


def level(title: str) -> str:
    value = normalize(title)

    for name, pattern in (
        ("senior", _SENIOR),
        ("early", _EARLY),
        ("mid", _MID),
    ):
        if pattern.search(value):
            return name

    return "unspecified"


def zones(location: str | None, title: str = "") -> tuple[str, ...]:
    """Zonas desde las que se puede hacer el trabajo.

    - ``madrid`` y ``asturias``: presencial o híbrido en esa zona.
    - ``remote``: remoto que nombra España, una región que la incluye o todo
      el mundo.
    - ``remote_unconfirmed``: remoto sin países; hay que preguntar.
    - ``spain``: España sin ciudad ni modalidad.

    Vacío si no se puede trabajar desde ninguna. Barcelona u otra ciudad sin
    remoto quedan fuera; "Remote - Germany" también.
    """
    found = []
    remote_title = bool(_REMOTE.search(normalize(title)))

    for raw_segment in re.split(r"[;|]", str(location or "")):
        segment = normalize(raw_segment)

        if not segment:
            continue

        if _MADRID.search(segment) and _in_spain(raw_segment):
            found.append("madrid")
        if _ASTURIAS.search(segment) and _in_spain(raw_segment):
            found.append("asturias")

        if _REMOTE.search(segment) or remote_title:
            if (
                _in_spain(raw_segment)
                or _EUROPE.search(segment)
                or _WORLDWIDE.search(segment)
            ):
                found.append("remote")
            elif matches_target_location(raw_segment):
                found.append("remote_unconfirmed")
        elif _SPAIN_ONLY.search(segment):
            found.append("spain")

    return tuple(dict.fromkeys(found))


def _in_spain(segment: str) -> bool:
    return "Spain" in infer_countries(segment)


def job_facets(job: Job) -> JobFacets:
    experience = job.experience_text or extract_experience(job.description)

    return JobFacets(
        role_family=role_family(job.title),
        zones=zones(job.location, job.title),
        level=level(job.title),
        min_years=required_experience_years(experience),
        version=FACETS_VERSION,
    )
