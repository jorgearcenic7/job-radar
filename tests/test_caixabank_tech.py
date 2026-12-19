import unittest
from unittest.mock import patch

from job_radar.connectors import common, custom


def offer(slug, title="Data Engineer", cities="Barcelona | Madrid"):
    return {
        "cfId": f"/content/dam/caixabanktech/es/cfs/job-offer/2026/11/{slug}",
        "title": title,
        "citiesDisplay": cities,
        "link": "",
    }


def search_page(page, offers, total, page_size=8):
    return {
        "count": len(offers),
        "page": page,
        "pageSize": page_size,
        "totalItems": total,
        "items": offers,
    }


DETAIL = (
    "<title>Data Engineer</title>"
    "<p>Ubicación: Barcelona Madrid</p>"
    "<p>Buscamos personas curiosas.</p>"
    "<p>2 years of experience building data pipelines.</p>"
)


@patch.object(custom, "fetch_text", return_value=DETAIL)
@patch.object(custom, "fetch_json")
class CaixaBankTechTests(unittest.TestCase):
    def fetch(self):
        with self.assertLogs(common.LOGGER, level="INFO"):
            return custom.fetch_caixabank_tech()

    def test_listing_pages_and_details(self, fetch_json, fetch_text):
        first = [offer(f"job-{index}") for index in range(1, 9)]
        fetch_json.side_effect = [
            search_page(1, first, 9),
            search_page(2, [offer("data-engineer", cities="Madrid")], 9),
        ]

        jobs = self.fetch()

        self.assertEqual(len(jobs), 9)
        queries = [
            call.args[0].rsplit("?", 1)[-1] for call in fetch_json.mock_calls
        ]
        self.assertEqual(queries, ["page=1", "page=2"])
        job = jobs[-1]
        self.assertEqual(job.source, "caixabank-tech:careers")
        self.assertEqual(job.source_job_id, "data-engineer")
        self.assertEqual(
            job.url,
            "https://www.caixabanktech.com/es/jobs/data-engineer",
        )
        self.assertEqual(job.location, "Madrid")
        self.assertEqual(jobs[0].location, "Barcelona; Madrid")
        self.assertTrue(job.description.startswith("Buscamos personas"))
        self.assertEqual(job.experience_text, "2 years of experience")
        self.assertEqual(fetch_text.call_count, 9)

    def test_failed_detail_keeps_listing_data(self, fetch_json, fetch_text):
        fetch_json.return_value = search_page(1, [offer("data-engineer")], 1)
        fetch_text.side_effect = TimeoutError("detail timed out")

        job, = self.fetch()

        self.assertEqual(job.title, "Data Engineer")
        self.assertEqual(job.description, "")

    def test_interrupted_listing_never_returns_partial_jobs(
        self,
        fetch_json,
        fetch_text,
    ):
        first = [offer(f"job-{index}") for index in range(1, 9)]
        fetch_json.side_effect = [
            search_page(1, first, 17),
            search_page(2, [], 17),
        ]

        with self.assertRaises(common.IncompleteListingError):
            custom.fetch_caixabank_tech()

        fetch_text.assert_not_called()

    def test_unexpected_page_size_is_rejected(self, fetch_json, fetch_text):
        fetch_json.return_value = search_page(
            1,
            [offer("data-engineer")],
            1,
            page_size=10,
        )

        with self.assertRaisesRegex(
            common.IncompleteListingError,
            "tamaño de página",
        ):
            custom.fetch_caixabank_tech()

    def test_offer_without_valid_slug_is_rejected(self, fetch_json, _text):
        fetch_json.return_value = search_page(
            1,
            [{"cfId": "", "title": "Data Engineer"}],
            1,
        )

        with self.assertRaises(common.IncompleteListingError):
            custom.fetch_caixabank_tech()


if __name__ == "__main__":
    unittest.main()
