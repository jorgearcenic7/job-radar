import json
import unittest
from unittest.mock import patch

from job_radar.connectors import custom, registry


URL = "https://joboapp.es/jobs/8cba37ac-0ef9-412f-b066-0a26e0faa68d"
URL_2 = "https://joboapp.es/jobs/5baca3cf-5703-4ae3-a875-c44bc08275cd"


def detail(url, *, company="Okticket", city="Gijón"):
    data = {
        "@type": "JobPosting",
        "@id": url + "#jobposting",
        "hiringOrganization": {"name": company},
        "title": "Data Engineer",
        "description": "<p>Build reliable pipelines.</p>",
        "jobLocation": {
            "address": {"addressLocality": city, "addressCountry": "ES"},
        },
    }
    return (
        '<script type="application/ld+json">'
        + json.dumps(data)
        + "</script>"
    )


class OkticketTests(unittest.TestCase):
    @patch("job_radar.connectors.custom.fetch_text")
    def test_registered_source_maps_and_deduplicates_verified_company(
        self,
        fetch,
    ):
        listing = (
            f'<a href="{URL}?a=1">Uno</a><a href="{URL}">Duplicado</a>'
            f'<a href="{URL_2}">Dos</a>'
            f'<a href="{URL.replace("joboapp.es", "joboapp.es.example")}">'
            "Ajeno</a>"
        )
        fetch.side_effect = [
            listing,
            detail(URL),
            detail(URL_2, city="Oviedo"),
        ]
        source, = [c for c in registry.CONNECTORS if c.company == "Okticket"]
        jobs = source.fetch()
        self.assertEqual(fetch.call_count, 3)
        self.assertEqual(
            [j.source_job_id for j in jobs],
            [URL.rsplit("/", 1)[-1], URL_2.rsplit("/", 1)[-1]],
        )
        self.assertEqual(
            [j.location for j in jobs],
            ["Gijón, ES", "Oviedo, ES"],
        )
        self.assertEqual(jobs[0].source, "jobo:okticket")
        self.assertIsNone(jobs[0].salary_text)

    @patch("job_radar.connectors.custom.fetch_text")
    def test_missing_listing_is_not_a_complete_empty_result(self, fetch):
        fetch.return_value = "<html>Plantilla sin enlaces</html>"
        with self.assertRaisesRegex(ValueError, "listado no verificable"):
            custom.fetch_okticket()

    @patch("job_radar.connectors.custom.fetch_text")
    def test_invalid_second_detail_rejects_the_whole_snapshot(self, fetch):
        fetch.side_effect = [
            f'<a href="{URL}">Uno</a><a href="{URL_2}">Dos</a>',
            detail(URL),
            detail(URL_2, company="Otra empresa"),
        ]
        with self.assertRaisesRegex(ValueError, "ficha no verificable"):
            custom.fetch_okticket()

    @patch("job_radar.connectors.custom.fetch_text")
    def test_over_budget_does_not_fetch_any_detail(self, fetch):
        fetch.return_value = "".join(
            f'<a href="https://joboapp.es/jobs/{index:08x}'
            '-0000-0000-0000-000000000000">Oferta</a>'
            for index in range(custom.MAX_PORTAL_DETAIL_PAGES + 1)
        )
        with self.assertRaisesRegex(
            ValueError,
            f"{custom.MAX_PORTAL_DETAIL_PAGES + 1} IDs",
        ):
            custom.fetch_okticket()
        fetch.assert_called_once()
