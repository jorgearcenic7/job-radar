import unittest
from unittest.mock import Mock, patch

from job_radar.connectors import ats, common, registry
from job_radar.orchestration import runner


class ShipStationMigrationTests(unittest.TestCase):
    def setUp(self):
        self.connector, = [
            connector
            for connector in registry.CONNECTORS
            if connector.company == "ShipStation Global"
        ]

    def test_auctane_is_only_a_previous_name_of_shipstation(self):
        companies = [connector.company for connector in registry.CONNECTORS]

        self.assertNotIn("Auctane", companies)
        self.assertEqual(self.connector.previous_companies, ("Auctane",))
        self.assertEqual(self.connector.source, "greenhouse")

    def test_previous_names_belong_to_a_single_connector(self):
        # Dos conectores con el mismo nombre (actual o anterior) cerrarían
        # mutuamente sus ofertas.
        names = [
            name
            for connector in registry.CONNECTORS
            for name in (connector.company, *connector.previous_companies)
        ]

        self.assertEqual(len(names), len(set(names)))

    @patch.object(ats, "fetch_json")
    def test_group_board_preserves_the_greenhouse_identity(self, fetch):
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

        self.assertIn(
            "/boards/shipstationglobal/jobs?content=true",
            fetch.call_args.args[0],
        )
        self.assertEqual(
            (job.source, job.source_job_id, job.company),
            ("greenhouse", "123", "ShipStation Global"),
        )

    @patch.object(runner, "save_jobs")
    @patch.object(ats, "fetch_json")
    def test_incomplete_group_listing_does_not_reach_persistence(
        self,
        fetch,
        save,
    ):
        fetch.return_value = {"meta": {"total": 2}, "jobs": [{"id": 123}]}

        with self.assertRaises(common.IncompleteListingError):
            runner.process_connector(
                self.connector,
                runner.SourceMetrics(),
                Mock(),
            )

        save.assert_not_called()

    @patch.object(runner, "save_jobs", return_value=(0, 0))
    @patch.object(ats, "fetch_json")
    def test_previous_name_shares_the_closure_scope(self, fetch, save):
        fetch.return_value = {
            "meta": {"total": 1},
            "jobs": [{
                "id": 123,
                "title": "Data Engineer",
                "absolute_url": "https://example.invalid/jobs/123",
            }],
        }
        repository = Mock()
        repository.get_source_snapshot_history.return_value = []

        runner.process_connector(
            self.connector,
            runner.SourceMetrics(),
            repository,
        )

        self.assertEqual(
            save.call_args.kwargs["previous_companies"],
            ("Auctane",),
        )

    @patch.object(runner, "close_retired_companies")
    @patch.object(runner, "send_match_notification")
    @patch.object(runner, "process_connector")
    def test_previous_name_is_not_closed_as_a_retired_company(
        self,
        _process,
        _notify,
        close,
    ):
        repository = Mock()
        repository.get_recent_source_runs.return_value = {}

        with patch.object(runner, "CONNECTORS", (self.connector,)):
            self.assertEqual(runner.run(repository), 0)

        self.assertEqual(
            list(close.call_args.args[0]),
            ["ShipStation Global", "Auctane"],
        )


if __name__ == "__main__":
    unittest.main()
