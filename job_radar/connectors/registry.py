from collections.abc import Callable
from dataclasses import dataclass
from functools import partial

from job_radar.domain import Job

from .ats import (
    fetch_ashby,
    fetch_bamboohr,
    fetch_eightfold,
    fetch_factorial,
    fetch_greenhouse,
    fetch_lever,
    fetch_personio,
    fetch_pinpoint,
    fetch_recruitee,
    fetch_smartrecruiters,
    fetch_successfactors,
    fetch_workable,
    fetch_workday,
)
from .boards import company_keys, fetch_himalayas, fetch_jobicy
from .custom import (
    fetch_ant_group,
    fetch_caixabank_tech,
    fetch_dassault_systemes,
    fetch_deel,
    fetch_deel_company,
    fetch_okticket,
    fetch_sage,
    fetch_taxdown,
    fetch_teamtailor_company,
    fetch_thetaray,
    fetch_visma,
)


GREENHOUSE_COMPANIES = {
    "Typeform": "typeform",
    "N26": "n26",
    "Stripe": "stripe",
    "Adyen": "adyen",
    "Block (incl. Afterpay)": "block",
    "Chime": "chime",
    "Robinhood": "robinhood",
    "SoFi": "sofi",
    "Coinbase": "coinbase",
    "Datadog": "datadog",
    "Fever": "feverup",
    "Cabify": "cabify",
    "Aircall": "aircallioinc",
    "ShipStation Global": "shipstationglobal",
    "Celonis": "celonis",
    "Taxbit": "taxbit",
    "Ebury": "ebury",
    "Lynx": "lynxtech",
    "Monzo": "monzo",
    "Make": "make",
    "Awin": "awin",
    "Blip Global": "blip-global",
    "OneTrust": "onetrust",
    "nCino": "ncinoinc",
    "Affirm": "affirm",
    "Raisin": "raisin",
    "Wallapop": "wallapop",
    "Databricks": "databricks",
    "Fivetran": "fivetran",
    "SumUp": "sumup",
    "Bitpanda": "bitpanda",
    "Elastic": "elastic",
    "GitLab": "gitlab",
    "Grafana Labs": "grafanalabs",
    "TheFork": "thefork",
    "Payhawk": "payhawkio",
    "G-P": "globalizationpartners",
}

# Nombres anteriores cuyas ofertas hereda el conector actual. El tablón
# Greenhouse "auctane" se retiró (404) y el portal de Auctane redirige al de
# ShipStation Global, fruto de su fusión con WWEX: las ofertas que siguen
# publicadas conservan su ID de Greenhouse y el resto se cierran solo con la
# protección de snapshot habitual, nunca por retirada de empresa.
PREVIOUS_COMPANY_NAMES = {"ShipStation Global": ("Auctane",)}

# Fuentes opcionales: se ejecutan y su fallo se registra en source_runs y en
# la salud de fuentes, pero no hace fallar la ingesta. Fallan por bloqueos o
# límites externos: Cloudflare desafía a Workday (cf-mitigated: challenge)
# desde los runners de GitHub, y a Mastercard también desde otras redes.
# Amadeus, en otro clúster, se libró hasta dic-2026 y ahora falla en tres de
# cada cuatro ingestas. Eightfold (PayPal) limita peticiones y pagina de forma
# inestable: si ni uniendo dos órdenes alcanza su total, falla sin cerrar nada.
OPTIONAL_COMPANIES = frozenset({
    "Mastercard",
    "BBVA",
    "Santander",
    "Amadeus",
    "AVEVA",
    "PayPal",
})

ASHBY_COMPANIES = {
    "Pleo": "pleo",
    "Plaid": "plaid",
    "Qonto": "qonto",
    "Mollie": "mollie",
    "Capchase": "capchase",
    "Invopop": "invopop",
    "Airwallex": "airwallex",
    "Checkout.com": "checkout.com",
    "Rain": "rain",
    "Lovable": "lovable",
    "n8n": "n8n",
    "ClickHouse": "clickhouse",
    "Ashby": "ashby",
    "StackAI": "stack-ai",
    "Camunda": "camunda",
    "Supabase": "supabase",
    "Preply": "preply",
    "Perk (TravelPerk)": "perk",
    "Docplanner (Doctoralia)": "docplanner",
    "Pennylane": "pennylane",
    "Kraken": "kraken.com",
    "Alan": "alan",
    "Satispay": "satispay",
    "ElevenLabs": "elevenlabs",
    "Oyster HR": "oyster",
    "Amenitiz": "amenitiz",
    "Pliant": "pliant",
    "Mistral AI": "mistral.ai",
    "Prefect": "prefect",
    "PostHog": "posthog",
    "Primer": "primer",
    "Nubank": "nubank",
    "HappyRobot": "happyrobot.ai",
}

WORKDAY_COMPANIES = {
    "Mastercard": (
        "mastercard.wd1.myworkdayjobs.com",
        "mastercard",
        "CorporateCareers",
    ),
    "BBVA": ("bbva.wd3.myworkdayjobs.com", "bbva", "BBVA"),
    "Santander": (
        "santander.wd3.myworkdayjobs.com",
        "santander",
        "SantanderCareers",
    ),
    "Amadeus": ("amadeus.wd502.myworkdayjobs.com", "amadeus", "jobs"),
    "AVEVA": ("aveva.wd3.myworkdayjobs.com", "aveva", "AVEVA_careers"),
}

SMARTRECRUITERS_COMPANIES = {
    "IFS": "IFS1",
    "Wise": "Wise",
    "Grab / Grab Financial Group": "Grab",
}

LEVER_COMPANIES = {
    "Paytm": "paytm",
    "Jobandtalent": "jobandtalent",
    "Metabase": "metabase",
    "Tinybird": "tinybird",
}
DEEL_COMPANIES = {"Klarna": "klarna"}
BAMBOOHR_COMPANIES = {"Flutterwave": "flutterwavego"}
EIGHTFOLD_COMPANIES = {"PayPal": ("paypal.eightfold.ai", "paypal.com")}
# Hexagon se retiró (dic-2026): su feed XML de SuccessFactors devuelve una
# página de error, el portal consulta /services/ (prohibido en robots.txt) y
# su sitemap no acredita el total ni conserva el ID ReqId.
SUCCESSFACTORS_COMPANIES = {
    "SAP": (
        "career5.successfactors.eu",
        "SAP",
        "https://jobs.sap.com/search/?q={job_id}",
    ),
}

RECRUITEE_COMPANIES = {"SeQura": "sequra", "Holded": "holded"}
PERSONIO_COMPANIES = {
    "Indexa Capital": "talento-indexa-capital.jobs.personio.com",
}
PINPOINT_COMPANIES = {"CARTO": "carto"}
WORKABLE_COMPANIES = {
    "Kantox": "kantox",
    "Yapily": "yapily",
    "Booksy": "booksy-1",
}
TEAMTAILOR_COMPANIES = {
    "Freepik": ("https://careers.freepik.com", "teamtailor:freepik"),
    "PayFit": ("https://careers.payfit.com", "teamtailor:payfit"),
    "Civitatis": ("https://civitatis.teamtailor.com", "teamtailor:civitatis"),
    "idealista": ("https://careers.idealista.com", "teamtailor:idealista"),
    "Ironhack": ("https://ironhackers.teamtailor.com", "teamtailor:ironhack"),
    "CONVOTIS Iberia": (
        "https://convotisiberia.teamtailor.com",
        "teamtailor:convotisiberia",
    ),
    "knowmad mood": (
        "https://knowmadmood.teamtailor.com",
        "teamtailor:knowmadmood",
    ),
}


@dataclass(frozen=True, slots=True)
class FunctionConnector:
    company: str
    source: str
    fetcher: Callable[[], list[Job]]
    required: bool = True
    catch_all: bool = False
    previous_companies: tuple[str, ...] = ()
    # Bolsa con ofertas de muchas empresas: `company` es el nombre de la bolsa.
    job_board: bool = False

    def fetch(self) -> list[Job]:
        return self.fetcher()


def _configured(
    source: str,
    companies: dict[str, object],
    fetcher: Callable[..., list[Job]],
) -> list[FunctionConnector]:
    connectors = []

    for company, config in companies.items():
        args = config if isinstance(config, tuple) else (config,)
        connectors.append(
            FunctionConnector(
                company=company,
                source=source,
                fetcher=partial(fetcher, company, *args),
                required=company not in OPTIONAL_COMPANIES,
                previous_companies=PREVIOUS_COMPANY_NAMES.get(company, ()),
            )
        )

    return connectors


def _catch_all(
    company: str,
    source: str,
    fetcher: Callable[[], list[Job]],
) -> FunctionConnector:
    return FunctionConnector(
        company,
        source,
        fetcher,
        required=company not in OPTIONAL_COMPANIES,
        catch_all=True,
    )


def _teamtailor(company: str, base_url: str, source: str) -> FunctionConnector:
    return _catch_all(
        company,
        "teamtailor",
        partial(fetch_teamtailor_company, company, base_url, source),
    )


CONFIGURED_SOURCES = (
    ("greenhouse", GREENHOUSE_COMPANIES, fetch_greenhouse),
    ("ashby", ASHBY_COMPANIES, fetch_ashby),
    ("workday", WORKDAY_COMPANIES, fetch_workday),
    ("smartrecruiters", SMARTRECRUITERS_COMPANIES, fetch_smartrecruiters),
    ("lever", LEVER_COMPANIES, fetch_lever),
    ("deel", DEEL_COMPANIES, fetch_deel_company),
    ("bamboohr", BAMBOOHR_COMPANIES, fetch_bamboohr),
    ("eightfold", EIGHTFOLD_COMPANIES, fetch_eightfold),
    ("successfactors", SUCCESSFACTORS_COMPANIES, fetch_successfactors),
    ("recruitee", RECRUITEE_COMPANIES, fetch_recruitee),
    ("personio", PERSONIO_COMPANIES, fetch_personio),
    ("pinpoint", PINPOINT_COMPANIES, fetch_pinpoint),
    ("workable", WORKABLE_COMPANIES, fetch_workable),
    ("teamtailor", TEAMTAILOR_COMPANIES, fetch_teamtailor_company),
)

# Portales propios o ATS con una sola empresa: un fallo se aísla por fuente.
CATCH_ALL_CONNECTORS = (
    _catch_all(
        "Ant Group / Ant International",
        "portal propio",
        fetch_ant_group,
    ),
    _teamtailor(
        "Spendesk",
        "https://career.spendesk.com",
        "teamtailor:spendesk",
    ),
    _catch_all("ThetaRay", "comeet", fetch_thetaray),
    _catch_all("Deel", "portal propio", fetch_deel),
    _teamtailor("Seedtag", "https://jobs.seedtag.com", "teamtailor:seedtag"),
    _teamtailor(
        "Lingokids",
        "https://jobs.lingokids.com",
        "teamtailor:lingokids",
    ),
    _catch_all("CaixaBank Tech", "portal propio", fetch_caixabank_tech),
    _catch_all("Okticket", "portal propio", fetch_okticket),
    _catch_all("TaxDown", "portal propio", fetch_taxdown),
    _catch_all("Dassault Systèmes", "portal propio", fetch_dassault_systemes),
    _catch_all("Visma", "portal propio", fetch_visma),
    _catch_all("Sage", "sagepeople", fetch_sage),
    # Factorial no expone API ni datos estructurados: se lee el HTML de
    # la página de empleo, así que cualquier cambio de maqueta se aísla.
    _catch_all(
        "Tucuvi",
        "factorial",
        partial(fetch_factorial, "Tucuvi", "tucuvipeople.factorial.com"),
    ),
    _catch_all(
        "Embat",
        "factorial",
        partial(fetch_factorial, "Embat", "embat.factorialhr.com"),
    ),
)

COMPANY_CONNECTORS = (
    *(
        connector
        for source, companies, fetcher in CONFIGURED_SOURCES
        for connector in _configured(source, companies, fetcher)
    ),
    *CATCH_ALL_CONNECTORS,
)

FOLLOWED_COMPANIES = frozenset(
    key
    for connector in COMPANY_CONNECTORS
    for name in (connector.company, *connector.previous_companies)
    for key in company_keys(name)
)

JOB_BOARDS = tuple(
    FunctionConnector(
        company=name,
        source=source,
        fetcher=partial(fetcher, FOLLOWED_COMPANIES),
        required=False,
        catch_all=True,
        job_board=True,
    )
    for name, source, fetcher in (
        ("Himalayas", "himalayas", fetch_himalayas),
        ("Jobicy", "jobicy", fetch_jobicy),
    )
)

CONNECTORS = (*COMPANY_CONNECTORS, *JOB_BOARDS)
