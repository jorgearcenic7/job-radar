import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from job_radar.connectors import boards, registry


NOW = 1_798_000_000


def himalayas_item(**changes):
    return {
        "title": "Data Engineer",
        "companyName": "Faro Labs",
        "locationRestrictions": ["Portugal", "Spain"],
        "timezoneRestrictions": [],
        "minSalary": 45000,
        "maxSalary": 60000,
        "currency": "EUR",
        "salaryPeriod": "annual",
        "description": "<p>Python and SQL. 2+ years of experience.</p>",
        "expiryDate": NOW + 1000,
        "applicationLink": (
            "https://himalayas.app/companies/faro-labs/jobs/de?utm_source=api"
        ),
        "guid": "https://himalayas.app/companies/faro-labs/jobs/de",
        **changes,
    }


def jobicy_item(**changes):
    return {
        "id": 7,
        "jobTitle": "Backend &amp; Data Engineer",
        "companyName": "Orbital",
        "jobGeo": "Europe",
        "jobDescription": "<p>Python</p>",
        "url": "https://jobicy.com/jobs/7-data-engineer",
        **changes,
    }


class HimalayasMappingTests(unittest.TestCase):
    def job(self, followed=(), **changes):
        return boards._himalayas_job(himalayas_item(**changes), followed, NOW)

    def test_maps_a_job_and_keeps_the_application_link_unchanged(self):
        job = self.job()

        self.assertEqual(job.source, "himalayas")
        self.assertEqual(job.source_job_id, "companies/faro-labs/jobs/de")
        self.assertEqual(job.company, "Faro Labs")
        self.assertEqual(job.location, "Remote - Spain")
        self.assertEqual(
            job.url,
            "https://himalayas.app/companies/faro-labs/jobs/de?utm_source=api",
        )
        self.assertEqual(job.salary_text, "45,000 – 60,000 EUR / year")
        self.assertEqual(job.description, "Python and SQL. 2+ years of experience.")

    def test_only_keeps_jobs_that_can_be_done_from_spain(self):
        cases = (
            ({"locationRestrictions": []}, "Remote - Worldwide"),
            ({"locationRestrictions": None}, "Remote - Worldwide"),
            ({"locationRestrictions": [{"name": "Spain"}]}, "Remote - Spain"),
            ({"timezoneRestrictions": [-5, 1]}, "Remote - Spain"),
        )
        for changes, location in cases:
            with self.subTest(changes=changes):
                self.assertEqual(self.job(**changes).location, location)

        for changes in (
            {"locationRestrictions": ["Germany"]},
            {"locationRestrictions": [], "timezoneRestrictions": [-8, -7]},
        ):
            with self.subTest(changes=changes):
                self.assertIsNone(self.job(**changes))

    def test_drops_expired_senior_and_unrelated_jobs(self):
        for changes in (
            {"expiryDate": NOW},
            {"expiryDate": (NOW - 5) * 1000},
            {"title": "Senior Data Engineer"},
            {"title": "Account Executive"},
        ):
            with self.subTest(changes=changes):
                self.assertIsNone(self.job(**changes))

        self.assertIsNotNone(self.job(expiryDate=(NOW + 5) * 1000))

    def test_drops_companies_the_radar_already_follows(self):
        self.assertIsNone(self.job(followed={"farolabs"}))
        self.assertEqual(
            boards.company_keys("Perk (TravelPerk)"),
            {"perk", "travelperk"},
        )
        self.assertIn("doctoralia", registry.FOLLOWED_COMPANIES)


class HimalayasListingTests(unittest.TestCase):
    def setUp(self):
        for target in (
            patch.object(boards.time, "sleep"),
            patch.object(boards.time, "time", return_value=NOW),
            patch.object(boards, "HIMALAYAS_QUERIES", ("one", "two")),
        ):
            target.start()
            self.addCleanup(target.stop)

    @patch.object(boards, "fetch_json")
    def test_reads_until_an_empty_page_and_removes_duplicates(self, fetch_json):
        first = himalayas_item()
        second = himalayas_item(guid="https://himalayas.app/b")
        fetch_json.side_effect = [
            {"jobs": [first]},
            {"jobs": []},
            {"jobs": [first, second]},
            {"jobs": []},
        ]

        jobs = boards.fetch_himalayas()

        self.assertEqual(
            [job.source_job_id for job in jobs],
            ["companies/faro-labs/jobs/de", "b"],
        )
        query = parse_qs(urlsplit(fetch_json.call_args_list[1].args[0]).query)
        self.assertEqual(query["country"], ["ES"])
        self.assertEqual(query["page"], ["2"])

    @patch.object(boards, "fetch_json")
    def test_a_failure_halfway_keeps_what_was_read(self, fetch_json):
        fetch_json.side_effect = [{"jobs": [himalayas_item()]}, TimeoutError()]

        with self.assertLogs(boards.LOGGER, level="WARNING") as logs:
            jobs = boards.fetch_himalayas()

        self.assertEqual(len(jobs), 1)
        self.assertIn("board_listing_partial", logs.output[0])

    @patch.object(boards, "fetch_json", side_effect=TimeoutError())
    def test_a_failure_without_jobs_is_a_failed_source(self, _fetch_json):
        with self.assertRaises(TimeoutError):
            boards.fetch_himalayas()


class JobicyTests(unittest.TestCase):
    def test_maps_the_published_region(self):
        for value, location in (
            ("Europe", "Remote - Europe"),
            ("Anywhere", "Remote - Worldwide"),
            ("Germany, Spain, EMEA", "Remote - Spain; Remote - EMEA"),
            ("USA", None),
            ("", None),
            (None, None),
        ):
            with self.subTest(value=value):
                self.assertEqual(boards._jobicy_location(value), location)

    @patch.object(boards.time, "sleep")
    @patch.object(boards, "JOBICY_INDUSTRIES", ("engineering",))
    @patch.object(boards, "fetch_json")
    def test_follows_the_cursor_until_there_is_no_more(self, fetch_json, _sleep):
        fetch_json.side_effect = [
            {"jobs": [jobicy_item()], "hasMore": True, "nextCursor": "abc"},
            {
                "jobs": [jobicy_item(id=8), jobicy_item(id=9, jobGeo="USA")],
                "hasMore": False,
                "nextCursor": None,
            },
        ]

        jobs = boards.fetch_jobicy()

        self.assertEqual([job.source_job_id for job in jobs], ["7", "8"])
        self.assertEqual(jobs[0].title, "Backend & Data Engineer")
        self.assertIsNone(jobs[0].salary_text)
        self.assertIn("cursor=abc", fetch_json.call_args.args[0])


class BoardSalaryTests(unittest.TestCase):
    def test_formats_only_published_amounts(self):
        for values, expected in (
            ((45000, 45000, "EUR", "yearly"), "45,000 EUR / year"),
            ((None, 60000, "USD", "annual"), "60,000 USD / year"),
            ((25, 37.5, "USD", "hourly"), "25 – 37.5 USD / hourly"),
            ((None, None, "EUR", "annual"), None),
            ((45000, 60000, None, "annual"), None),
        ):
            with self.subTest(values=values):
                self.assertEqual(boards._salary(*values), expected)


if __name__ == "__main__":
    unittest.main()
