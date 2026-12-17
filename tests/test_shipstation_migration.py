import unittest
from unittest.mock import Mock, patch

from job_radar.connectors import ats, registry
from job_radar.orchestration import runner


class ShipStationMigrationTests(unittest.TestCase):
    def setUp(self):
        names = [connector.company for connector in registry.CONNECTORS]
        self.assertNotIn("Auctane", names)
        self.connector, = [
            c for c in registry.CONNECTORS if c.company == "ShipStation Global"
        ]

    @patch.object(ats, "fetch_json")
    def test_verified_greenhouse_board_preserves_the_greenhouse_identity(self, fetch):
        fetch.return_value = {
            "meta": {"total": 1},
            "jobs": [{
                "id": 123,
                "title": "Data Engineer",
                "location": {"name": "Madrid, Spain"},
                "absolute_url": "https://example.invalid/jobs/123",
            }],
        }
        job, = self.connector.fetch()
        self.assertIn("/shipstationglobal/jobs?content=true", fetch.call_args.args[0])
        self.assertEqual((job.source, job.source_job_id), ("greenhouse", "123"))
        self.assertEqual(job.company, "ShipStation Global")

    @patch.object(ats, "fetch_json")
    def test_incomplete_group_listing_does_not_reach_persistence(self, fetch):
        fetch.return_value = {"meta": {"total": 2}, "jobs": [{"id": 123}]}
        with patch.object(runner, "save_jobs") as save:
            with self.assertRaisesRegex(ValueError, "listado Greenhouse incompleto"):
                runner.process_connector(self.connector, runner.SourceMetrics(), Mock())
        save.assert_not_called()

    @patch.object(runner, "close_retired_companies")
    @patch.object(runner, "send_match_notification")
    @patch.object(runner, "process_connector")
    def test_legacy_company_is_not_closed_by_cleanup(self, _process, _notify, close):
        repository = Mock()
        repository.get_recent_source_runs.return_value = {}
        with patch.object(runner, "CONNECTORS", (self.connector,)):
            self.assertEqual(runner.run(repository), 0)
        self.assertEqual(tuple(close.call_args.args[0]), ("ShipStation Global", "Auctane"))
