import unittest
from unittest.mock import patch

from job_radar.connectors import custom, registry


URL = "https://taxdown.es/ofertas-de-empleo/data-engineer"
LISTING = (
    '<div fs-cmsfilter-element="list">'
    '<a href="/ofertas-de-empleo/data-engineer" '
    'class="list-element-empleo w-inline-block">Datos</a>'
    '</div>'
)
DETAIL = (
    '<title>Data &amp; Platform Engineer</title>'
    f'<link href="{URL}" rel="canonical"/>'
    '<div class="robre-el-rol-rich-txt w-richtext">'
    '<p>Responsabilidades de datos.</p>'
    '<p>Convenio colectivo: Comunidad de Madrid.</p></div>'
)


class TaxDownTests(unittest.TestCase):
    @patch("job_radar.connectors.custom.fetch_text")
    def test_registered_source_normalizes_canonical_detail(self, fetch):
        fetch.side_effect = [LISTING, DETAIL]
        source, = [c for c in registry.CONNECTORS if c.company == "TaxDown"]
        job, = source.fetch()
        self.assertEqual(fetch.call_args.args[0], URL)
        self.assertEqual(job.source_job_id, "data-engineer")
        self.assertEqual(job.title, "Data & Platform Engineer")
        self.assertIn("Responsabilidades de datos", job.description)
        self.assertIsNone(job.location)
        self.assertIsNone(job.salary_text)

    @patch("job_radar.connectors.custom.fetch_text")
    def test_unverified_pagination_never_yields_a_partial_snapshot(
        self,
        fetch,
    ):
        fetch.return_value = (
            LISTING + '<a class="w-pagination-next">Siguiente</a>'
        )
        with self.assertRaisesRegex(ValueError, "colección.*no verificable"):
            custom.fetch_taxdown()
        fetch.assert_called_once()

    @patch("job_radar.connectors.custom.fetch_text")
    def test_mismatched_canonical_detail_rejects_snapshot(self, fetch):
        fetch.side_effect = [LISTING, DETAIL.replace(URL, URL + '-2')]
        with self.assertRaisesRegex(ValueError, "ficha no verificable"):
            custom.fetch_taxdown()
