import unittest
from unittest.mock import Mock, patch

from job_radar.connectors import IncompleteSnapshot, ats, common, custom
from job_radar.domain import Job
from job_radar.orchestration import runner


def paginate(pages, **options):
    fetch_page = Mock(side_effect=pages)
    items = common.fetch_offset_pages(
        fetch_page,
        items_key="items",
        total_key="total",
        item_id=lambda item: item.get("id"),
        **options,
    )
    offsets = [call.args[0] for call in fetch_page.call_args_list]
    return [item["id"] for item in items], offsets


def page(*ids, total):
    return {"items": [{"id": job_id} for job_id in ids], "total": total}


def workday_posting(index):
    return {"externalPath": f"/job/Madrid/sales_R{index}", "title": "Sales"}


class OffsetPaginationTests(unittest.TestCase):
    def test_stops_at_total_without_trailing_request(self):
        self.assertEqual(
            paginate([page(1, 2, total=3), page(3, total=3)]),
            ([1, 2, 3], [0, 2]),
        )

    def test_explicit_zero_is_a_complete_empty_listing(self):
        self.assertEqual(paginate([page(total=0)]), ([], [0]))

    def test_total_reported_only_on_first_page_is_the_reference(self):
        # Workday devuelve total=0 a partir de la segunda página.
        self.assertEqual(
            paginate([page(1, total=2), page(2, total=0)]),
            ([1, 2], [0, 1]),
        )

    def test_id_repeated_after_a_listing_shift_is_ignored(self):
        # Una alta al principio desplaza el listado: el último item de la
        # primera página reaparece en la segunda.
        self.assertEqual(
            paginate([page(1, 2, total=3), page(2, 3, total=3)]),
            ([1, 2, 3], [0, 2]),
        )

    def test_incomplete_or_inconsistent_listings_raise(self):
        cases = {
            "empty page": [page(1, total=2), page(total=2)],
            "changing total": [page(1, total=2), page(2, total=3)],
            "over total": [page(1, 2, total=1)],
            "missing collection": [{"total": 0}],
            "missing total": [{"items": [{"id": 1}]}],
            "boolean total": [{"items": [], "total": False}],
            "negative total": [{"items": [], "total": -1}],
            "item without id": [{"items": [{"name": "x"}], "total": 1}],
            "non dict item": [{"items": [1], "total": 1}],
            "non dict page": [["unexpected"]],
        }

        for name, pages in cases.items():
            with self.subTest(name), self.assertRaises(
                common.IncompleteListingError,
            ):
                paginate(pages)

    def test_short_page_breaks_a_page_index_listing(self):
        with self.assertRaisesRegex(
            common.IncompleteListingError,
            "interrumpido: 1 de 3",
        ):
            paginate([page(1, total=3)], page_size=2)

    def test_extra_pass_completes_an_unstably_ordered_listing(self):
        # Eightfold: el primer recorrido repite el 2 y nunca sirve el 3.
        pages = [
            page(1, 2, total=3),
            page(2, total=3),
            page(1, 3, total=3),
        ]

        alternative = Mock(side_effect=pages[2:])

        with self.assertLogs(common.LOGGER, level="WARNING") as logs:
            self.assertEqual(
                paginate(pages[:2], extra_passes=(alternative,)),
                ([1, 2, 3], [0, 2]),
            )

        alternative.assert_called_once_with(0)

        self.assertIn("listing_pass_incomplete", logs.output[0])

    def test_union_short_of_total_after_every_pass_raises(self):
        pages = [page(1, 2, total=3), page(2, total=3)]
        alternative = Mock(side_effect=list(pages))

        with self.assertLogs(common.LOGGER, level="WARNING"):
            with self.assertRaisesRegex(
                common.IncompleteListingError,
                "2 de 3 tras 2 recorrido",
            ):
                paginate(pages, extra_passes=(alternative,))

        self.assertEqual(alternative.call_count, 2)

    def test_wrapped_first_page_past_the_total_ends_the_pass(self):
        # Workday sirve otra vez la primera página pasado el total: sin IDs
        # nuevos no se siguen pidiendo páginas hasta el límite.
        fetch_page = Mock(side_effect=[
            page(1, 2, total=3),
            page(1, 2, total=0),
        ])

        with self.assertRaises(common.IncompleteListingError):
            common.fetch_offset_pages(
                fetch_page,
                items_key="items",
                total_key="total",
                item_id=lambda item: item.get("id"),
            )

        self.assertEqual(fetch_page.call_count, 2)

    def test_listing_that_never_ends_hits_the_page_limit(self):
        fetch_page = Mock(
            side_effect=lambda offset: page(offset + 1, total=10**6),
        )

        with patch.object(common, "MAX_LISTING_PAGES", 5):
            with self.assertRaisesRegex(
                common.IncompleteListingError,
                "límite de 5 páginas",
            ):
                common.fetch_offset_pages(
                    fetch_page,
                    items_key="items",
                    total_key="total",
                    item_id=lambda item: item.get("id"),
                )

        self.assertEqual(fetch_page.call_count, 5)


@patch.object(ats, "read_browser_json")
class WorkdayCompletenessTests(unittest.TestCase):
    def fetch(self):
        return ats.fetch_workday(
            "Ejemplo",
            "example.invalid",
            "example",
            "Careers",
        )

    def offsets(self, read):
        return [
            call.kwargs["payload"]["offset"] for call in read.call_args_list
        ]

    def test_reaches_first_page_total_without_trailing_request(self, read):
        postings = [workday_posting(index) for index in range(21)]
        read.side_effect = [
            {"jobPostings": postings[:20], "total": 21},
            {"jobPostings": postings[20:], "total": 0},
        ]

        jobs = self.fetch()

        self.assertEqual(len(jobs), 21)
        self.assertEqual(self.offsets(read), [0, 20])

    def test_full_last_page_does_not_request_the_wrapped_listing(self, read):
        # Pasado el total, Workday vuelve a servir la primera página
        # (Amadeus): no hay que pedirla para saber que el listado acabó.
        postings = [workday_posting(index) for index in range(40)]
        read.side_effect = [
            {"jobPostings": postings[:20], "total": 40},
            {"jobPostings": postings[20:], "total": 0},
        ]

        self.assertEqual(len(self.fetch()), 40)
        self.assertEqual(self.offsets(read), [0, 20])

    def test_posting_without_job_path_rejects_the_listing(self, read):
        read.return_value = {
            "jobPostings": [{"externalPath": None, "title": "Sales"}],
            "total": 1,
        }

        with self.assertRaises(common.IncompleteListingError):
            self.fetch()

    @patch.object(runner, "save_jobs")
    def test_short_listing_never_persists_or_closes(self, save, read):
        read.side_effect = [
            {"jobPostings": [workday_posting(1)], "total": 21},
            {"jobPostings": [], "total": 0},
        ]
        connector = Mock(company="Ejemplo", source="workday")
        connector.fetch.side_effect = self.fetch
        repository = Mock()

        with self.assertRaises(common.IncompleteListingError):
            runner.process_connector(
                connector,
                runner.SourceMetrics(),
                repository,
            )

        repository.get_source_snapshot_history.assert_not_called()
        save.assert_not_called()


class EightfoldCompletenessTests(unittest.TestCase):
    @patch.object(ats, "fetch_json")
    def test_default_order_pass_completes_the_distance_pass(self, fetch):
        def respond(url, **_kwargs):
            if "position_details" in url:
                return {"data": {}}

            # Con distance se repite el 2 y falta el 3; el orden por
            # defecto sirve el 3.
            if "sort_by=distance" in url:
                ids = {"start=0": [1, 2], "start=2": [2]}
            else:
                ids = {"start=0": [3, 1], "start=2": [2]}

            start = url.split("&start=")[1].split("&")[0]
            return {"data": {"count": 3, "positions": [
                {"id": job_id, "name": "Sales"}
                for job_id in ids.get(f"start={start}", [])
            ]}}

        fetch.side_effect = respond

        with self.assertLogs(common.LOGGER, level="INFO") as logs:
            jobs = ats.fetch_eightfold("PayPal", "paypal.example", "x.com")

        self.assertEqual(
            sorted(job.source_job_id for job in jobs),
            ["1", "2", "3"],
        )
        self.assertIn("listing_pass_incomplete", "\n".join(logs.output))
        self.assertNotIn("sort_by", fetch.call_args_list[-1].args[0])


@patch.object(custom, "read_browser_json")
class AntGroupCompletenessTests(unittest.TestCase):
    def response(self, ids, total):
        return {
            "success": True,
            "totalCount": total,
            "content": [
                {"id": job_id, "name": f"Engineer {job_id}"} for job_id in ids
            ],
        }

    def test_page_index_follows_full_pages_until_total(self, read):
        read.side_effect = [
            self.response(range(1, 11), 12),
            self.response(range(11, 13), 12),
        ]

        jobs = custom.fetch_ant_group()

        self.assertEqual(len(jobs), 12)
        page_indexes = [
            call.kwargs["payload"]["pageIndex"] for call in read.call_args_list
        ]
        self.assertEqual(page_indexes, [1, 2])

    def test_interrupted_listing_is_rejected(self, read):
        read.side_effect = [
            self.response(range(1, 11), 25),
            self.response([], 25),
        ]

        with self.assertRaises(common.IncompleteListingError):
            custom.fetch_ant_group()


class ListedJobsWithoutDetailTests(unittest.TestCase):
    @patch.object(custom, "fetch_text")
    def test_mambu_keeps_listed_ids_whose_detail_has_no_title(
        self,
        fetch_text,
    ):
        listing = (
            '<a href="/jobs/1/data-engineer/job">1</a>'
            '<a href="/jobs/2/analyst/job">2</a>'
        )
        fetch_text.side_effect = [
            listing,
            "<h1>Data Engineer</h1><p>Job Location ES-Madrid Job ID 1</p>",
            "<html>Temporarily unavailable</html>",
        ]

        with self.assertLogs(custom.LOGGER, level="WARNING") as logs:
            jobs = custom.fetch_mambu()

        self.assertIsInstance(jobs, IncompleteSnapshot)
        self.assertEqual([job.source_job_id for job in jobs], ["1"])
        self.assertEqual(jobs.failed_ids, frozenset({"2"}))
        self.assertIn("job_pages_failed company='Mambu'", logs.output[0])

    @patch.object(custom, "fetch_text")
    def test_visma_pagination_is_not_a_complete_listing(self, fetch_text):
        fetch_text.return_value = (
            '<div role="listitem" class="openposition-list-item w-dyn-item">'
            '<div data-job-title="Data Engineer">'
            '<a href="https://jobs.example.com/1">Data Engineer</a>'
            '</div></div>'
            '<div class="w-pagination-wrapper">'
            '<a href="?page=2" class="w-pagination-next">Next</a></div>'
        )

        with self.assertRaises(common.IncompleteListingError):
            custom.fetch_visma()


class DuplicateIdentityTests(unittest.TestCase):
    @patch.object(ats, "fetch_json")
    def test_workable_merges_a_posting_repeated_per_location(self, fetch_json):
        # El widget de Booksy repite el shortcode una vez por país.
        fetch_json.return_value = {"jobs": [
            {
                "shortcode": "BB2",
                "title": "Content Designer",
                "url": "https://apply.workable.com/j/BB2",
                "locations": [{"city": "", "country": "Poland"}],
            },
            {
                "shortcode": "BB2",
                "title": "Content Designer",
                "url": "https://apply.workable.com/j/BB2",
                "telecommuting": True,
                "locations": [{"city": "", "country": "United Kingdom"}],
            },
        ]}

        job, = ats.fetch_workable("Booksy", "booksy-1")

        self.assertEqual(job.source_job_id, "BB2")
        self.assertEqual(job.location, "Poland; United Kingdom; Remote")

    @patch.object(runner, "save_jobs")
    def test_repeated_identity_in_a_snapshot_never_reaches_storage(
        self,
        save,
    ):
        job = Job(
            source="greenhouse",
            source_job_id="1",
            company="Ejemplo",
            title="Data Engineer",
            location=None,
            url="https://example.com/1",
            description="",
            salary_text=None,
            experience_text=None,
        )
        connector = Mock(company="Ejemplo", source="greenhouse")
        connector.fetch.return_value = [job, job]
        metrics = runner.SourceMetrics()

        with self.assertRaisesRegex(ValueError, "greenhouse:1"):
            runner.process_connector(connector, metrics, Mock())

        self.assertEqual(metrics.jobs_seen, 0)
        save.assert_not_called()


if __name__ == "__main__":
    unittest.main()
