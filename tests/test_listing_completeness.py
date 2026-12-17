import unittest
from unittest.mock import Mock, patch

from job_radar.connectors import ats, common
from job_radar.orchestration import runner


class ListingCompletenessTests(unittest.TestCase):
    def test_explicit_zero_is_complete(self):
        page = Mock(return_value={"items": [], "total": 0})
        self.assertEqual(common.fetch_offset_pages(page, items_key="items", total_key="total"), [])
        page.assert_called_once_with(0)

    def test_bad_pages_never_become_a_successful_partial_listing(self):
        cases = (
            [{"items": [1], "total": 2}, {"items": [], "total": 2}],
            [{"items": [1], "total": 2}, {"items": [1], "total": 2}],
            [{"items": [1], "total": 2}, {"items": [2], "total": 3}],
            [{"items": [1, 2], "total": 1}],
            [{"total": 0}],
            [{"items": [1]}],
            [{"items": [], "total": False}],
        )
        for pages in cases:
            with self.subTest(pages=pages), self.assertRaises(common.IncompleteListingError):
                common.fetch_offset_pages(Mock(side_effect=pages), items_key="items", total_key="total")

    @patch.object(ats, "read_browser_json")
    def test_workday_reaches_claimed_total_without_trailing_request(self, fetch):
        postings = [
            {"externalPath": f"/job/Madrid/sales-{index}", "title": "Sales"}
            for index in range(21)
        ]
        fetch.side_effect = [
            {"jobPostings": postings[:20], "total": 21},
            {"jobPostings": postings[20:], "total": 21},
        ]
        jobs = ats.fetch_workday("Ejemplo", "example.invalid", "example", "Careers")
        self.assertEqual(len(jobs), 21)
        self.assertEqual([x.kwargs["payload"]["offset"] for x in fetch.call_args_list], [0, 20])

    @patch.object(runner, "save_jobs")
    @patch.object(ats, "read_browser_json")
    def test_workday_short_listing_never_persists_or_closes(self, fetch, save):
        fetch.return_value = {
            "jobPostings": [{"externalPath": "/job/Madrid/first", "title": "Sales"}],
            "total": 21,
        }
        connector = Mock()
        connector.fetch.side_effect = lambda: ats.fetch_workday("Ejemplo", "example.invalid", "example", "Careers")
        repository = Mock()
        with self.assertRaises(common.IncompleteListingError):
            runner.process_connector(connector, runner.SourceMetrics(), repository)
        repository.get_source_snapshot_history.assert_not_called()
        save.assert_not_called()
