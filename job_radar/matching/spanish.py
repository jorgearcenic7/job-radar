"""Títulos de puesto en castellano, con las palabras de las reglas.

Las reglas de familia y nivel están escritas en inglés porque así se publica la
mayoría de ofertas. En lugar de duplicarlas, se traducen los términos de puesto
que usan las empresas españolas. El título que se guarda no cambia.
"""

import re


# "Ingeniero", "Ingeniera", "Ingeniero/a", "Ingeniero(a)", "Ingenier@".
_GENDER = r"(?:o/a|a/o|o\(a\)|[oax@])"
_ENGINEER = rf"\bingenier{_GENDER}"
_DEVELOPER = r"\b(?:desarrollador|programador)(?:/a|\(a\)|[ax@])?(?!\w)"
_AI = r"(?:ia|inteligencia artificial)"

# En orden: lo concreto antes que lo general.
_TRANSLATIONS = tuple(
    (re.compile(pattern), english)
    for pattern, english in (
        (r"\bsemi[ -]?senior\b|\bssr\b", "mid"),
        (rf"\barquitect{_GENDER}", "architect"),
        (rf"{_ENGINEER}\s+(?:de\s+)?(?:big\s+)?dat(?:os|a)\b", "data engineer"),
        (rf"{_ENGINEER}\s+(?:de\s+|en\s+)?{_AI}\b", "ai engineer"),
        (rf"{_ENGINEER}\s+(?:de\s+|en\s+)?machine learning\b",
         "machine learning engineer"),
        (rf"{_ENGINEER}\s+(?:de\s+)?(?:software|desarrollo)\b",
         "software engineer"),
        (rf"{_ENGINEER}\s+(?:de\s+)?(devops|cloud|platform|plataforma)\b",
         "platform engineer"),
        (rf"\bcient[íi]fic{_GENDER}\s+de\s+datos\b", "data scientist"),
        (r"\banalista\s+(?:de\s+)?(?:dat(?:os|a)|bi|business intelligence)\b",
         "data analyst"),
        (rf"{_DEVELOPER}(?!\s+de\s+negocio)", "software developer"),
        (rf"\b{_AI}\b", "ai"),
        (r"\b(?:responsable|jef[ea]|gerente|coordinador[a]?)\b", "manager"),
        (r"\bl[íi]der\b", "lead"),
        (rf"\bexpert{_GENDER}", "expert"),
        (r"\b(?:becari[oa]|pr[áa]cticas)\b", "intern"),
    )
)


def translate_title(title: str) -> str:
    """Traduce los términos de puesto de un título ya normalizado."""
    for pattern, english in _TRANSLATIONS:
        title = pattern.sub(english, title)

    return title
