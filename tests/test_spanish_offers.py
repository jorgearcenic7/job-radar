import unittest

from job_radar.domain import Job
from job_radar.matching import classify, job_facets, level, role_family
from job_radar.matching.rules import (
    extract_experience,
    required_experience_years,
)


class SpanishTitleTests(unittest.TestCase):
    def test_translates_role_families(self):
        for title, family in (
            ("Ingeniero/a de Datos - AWS", "data_engineering"),
            ("Ingenier@ Big Data", "data_engineering"),
            ("Ingeniera de Inteligencia Artificial", "ai_ml"),
            ("Científico/a de Datos", "ai_ml"),
            ("Analista de Datos", "data_analytics"),
            ("Desarrollador/a Frontend", "frontend"),
            ("Ingeniero DevOps", "platform"),
            ("Programador Java | (Híbrido Tres Cantos)", "software"),
            ("Desarrollador de Negocio", None),
            ("Ingeniero Eléctrico", None),
        ):
            with self.subTest(title=title):
                self.assertEqual(role_family(title), family)

    def test_translates_seniority(self):
        for title, expected in (
            ("Arquitecto/a de Datos", "senior"),
            ("Responsable de Datos", "senior"),
            ("Líder técnica de datos", "senior"),
            ("Ingeniero de Datos en prácticas", "early"),
            ("Becaria de Datos", "early"),
            ("Data Engineer Semi Senior", "mid"),
            ("Data Engineer Middle (dbt)", "mid"),
        ):
            with self.subTest(title=title):
                self.assertEqual(level(title), expected)


class SpanishExperienceTests(unittest.TestCase):
    def test_reads_the_minimum(self):
        for text, years in (
            ("Entre 3 y 5 años de experiencia en datos.", 3),
            ("Más de 7 años de experiencia en Java.", 7),
            ("+3 años de experiencia", 3),
            ("Tener experiencia de +3 años", 3),
            ("Experiencia mínima de 2 años en Python", 2),
            ("Mínimo 1 año de experiencia profesional", 1),
            ("3 o más años de sólida experiencia", 3),
            ("5+ años de experiencia", 5),
        ):
            with self.subTest(text=text):
                self.assertEqual(
                    required_experience_years(extract_experience(text)), years
                )

    def test_ignores_the_age_of_the_company(self):
        for text in (
            "Con nuestros más de 12 años de experiencia ayudamos a empresas",
            "Llevamos 10 años de experiencia en el sector",
        ):
            with self.subTest(text=text):
                self.assertIsNone(extract_experience(text))


class SpanishOfferTests(unittest.TestCase):
    def job(self, title, description):
        return Job(
            source="prueba",
            source_job_id="1",
            company="Empresa Ficticia",
            title=title,
            location="Madrid, España, ES; Remote - Spain",
            url="https://example.com/1",
            description=description,
            salary_text=None,
            experience_text=None,
        )

    def test_recommends_a_compatible_offer(self):
        job = self.job(
            "Ingeniero/a de Datos",
            "Mínimo 2 años de experiencia con Databricks y dbt.",
        )
        self.assertEqual(classify(job).status, "Buena coincidencia")
        facets = job_facets(job)
        self.assertEqual(facets.zones, ("madrid", "remote"))
        self.assertEqual(facets.min_years, 2)

    def test_rejects_too_much_experience_or_seniority(self):
        self.assertIsNone(classify(self.job(
            "Ingeniero de Datos", "Entre 5 y 8 años de experiencia."
        )))
        self.assertIsNone(classify(self.job("Arquitecto de Datos", "Spark")))


if __name__ == "__main__":
    unittest.main()
