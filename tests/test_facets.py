import unittest

from job_radar.domain import Job
from job_radar.matching import (
    FACETS_VERSION,
    job_facets,
    level,
    prepare_job,
    role_family,
    zones,
)


def make_job(**changes):
    values = {
        "source": "test:facets",
        "source_job_id": "job-1",
        "company": "Example",
        "title": "Data Engineer",
        "location": "Madrid, Spain",
        "url": "https://example.com/jobs/job-1",
        "description": "You have 2+ years of experience with Python.",
        "salary_text": None,
        "experience_text": None,
    }
    return Job(**(values | changes))


class FacetTestCase(unittest.TestCase):
    def assert_cases(self, function, cases):
        for value, expected in cases:
            with self.subTest(value=value):
                self.assertEqual(function(value), expected)


class RoleFamilyTests(FacetTestCase):
    def test_role_family(self):
        self.assert_cases(role_family, [
            ("Data Engineer II", "data_engineering"),
            ("Senior Analytics Engineer", "data_engineering"),
            ("Data Platform Engineer", "data_engineering"),
            ("Software Engineer, Data Platform", "data_engineering"),
            ("BI Engineer", "data_engineering"),
            ("Ingeniero de Datos", "data_engineering"),
            ("AI Engineer I", "ai_ml"),
            ("Applied AI Engineer", "ai_ml"),
            ("Machine Learning Engineer", "ai_ml"),
            ("Data Scientist IA BCN", "ai_ml"),
            ("Forward Deployed Engineer", "forward_deployed"),
            ("Forward-Deployed AI Engineer", "forward_deployed"),
            ("Data Analyst", "data_analytics"),
            ("Product Data Analyst", "data_analytics"),
            ("Backend Engineer (Python)", "software"),
            ("Software Engineer, Payments", "software"),
            ("Full Stack Developer", "software"),
            ("Product Engineer", "software"),
            ("Frontend Engineer", "frontend"),
            ("Software Engineer - Frontend", "frontend"),
            ("Design Engineer", "design_engineering"),
            ("DevOps Engineer", "platform"),
        ])

    def test_other_jobs_have_no_family(self):
        self.assert_cases(role_family, [
            ("Sales Engineer", None),
            ("Data Center Engineer", None),
            ("Account Executive", None),
            ("Technical Support Engineer", None),
            ("Product Manager", None),
            ("", None),
        ])


class LevelTests(FacetTestCase):
    def test_level(self):
        self.assert_cases(level, [
            ("Senior Data Engineer", "senior"),
            ("Sr. Backend Engineer", "senior"),
            ("Staff Software Engineer", "senior"),
            ("Software Engineer IV", "senior"),
            ("Software Engineer, Tech Lead", "senior"),
            ("Junior Data Engineer", "early"),
            ("Graduate Software Engineer", "early"),
            ("Data Engineer I", "early"),
            ("Data Engineer II", "mid"),
            ("Software Engineer 2", "mid"),
            ("Data Engineer", "unspecified"),
        ])


class ZoneTests(FacetTestCase):
    def test_zones(self):
        self.assert_cases(zones, [
            ("Madrid, Spain", ("madrid",)),
            ("Madrid", ("madrid",)),
            ("Alcobendas, Madrid, Spain", ("madrid",)),
            ("Gijón, Asturias, Spain", ("asturias",)),
            ("Oviedo", ("asturias",)),
            ("Remote - Spain", ("remote",)),
            ("Barcelona, Spain (Remote)", ("remote",)),
            ("Remote, Europe", ("remote",)),
            ("Remote - EMEA", ("remote",)),
            ("Remote", ("remote_unconfirmed",)),
            ("Remote - Worldwide", ("remote",)),
            ("Madrid, Spain; Remote - US", ("madrid",)),
            ("Madrid / Remote Spain", ("madrid", "remote")),
            ("Spain", ("spain",)),
        ])

    def test_unreachable_locations_have_no_zone(self):
        self.assert_cases(zones, [
            ("Barcelona, Spain", ()),
            ("Barcelona", ()),
            ("Valencia, Spain; Barcelona, Spain", ()),
            ("Remote - Germany", ()),
            ("Remote - US", ()),
            ("London, UK", ()),
            ("New Madrid, MO, United States", ()),
            (None, ()),
        ])

    def test_remote_can_come_from_the_title(self):
        self.assertEqual(
            zones("Barcelona, Spain", "Data Engineer (Remote)"),
            ("remote",),
        )


class JobFacetsTests(unittest.TestCase):
    def test_collects_every_fact(self):
        facets = job_facets(make_job(title="Data Engineer II"))

        self.assertEqual(facets.role_family, "data_engineering")
        self.assertEqual(facets.zones, ("madrid",))
        self.assertEqual(facets.level, "mid")
        self.assertEqual(facets.min_years, 2)
        self.assertEqual(facets.version, FACETS_VERSION)

    def test_describes_jobs_that_the_radar_profile_rejects(self):
        prepared = prepare_job(make_job(title="Frontend Engineer"))

        self.assertFalse(prepared.selected)
        self.assertEqual(prepared.facets.role_family, "frontend")


if __name__ == "__main__":
    unittest.main()
