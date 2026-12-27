import hashlib
import io
import os
import tempfile
import unittest
import uuid
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

try:
    import psycopg
    from psycopg import sql
    from psycopg.conninfo import make_conninfo
except ModuleNotFoundError:
    psycopg = None

from job_radar.storage import migrations


TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")
PROJECT_MIGRATIONS = Path("sql")


@unittest.skipUnless(
    TEST_DATABASE_URL and psycopg is not None,
    "PostgreSQL de pruebas no configurado",
)
class MigrationTests(unittest.TestCase):
    def setUp(self):
        self.schema = f"migration_test_{uuid.uuid4().hex}"

        with psycopg.connect(TEST_DATABASE_URL) as connection:
            with connection.cursor() as cursor:
                # `personal` tiene nombre fijo: el search_path no lo aísla.
                cursor.execute("DROP SCHEMA IF EXISTS personal CASCADE")
                cursor.execute(
                    sql.SQL("CREATE SCHEMA {}").format(
                        sql.Identifier(self.schema)
                    )
                )

        self.database_url = make_conninfo(
            TEST_DATABASE_URL,
            options=f"-c search_path={self.schema}",
        )
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary_directory.cleanup)
        self.migrations_directory = Path(self.temporary_directory.name)

        for source in sorted(PROJECT_MIGRATIONS.glob("*.sql")):
            destination = self.migrations_directory / source.name
            destination.write_bytes(source.read_bytes())

    def tearDown(self):
        with psycopg.connect(TEST_DATABASE_URL) as connection:
            with connection.cursor() as cursor:
                # `personal` tiene nombre fijo: el search_path no lo aísla.
                cursor.execute("DROP SCHEMA IF EXISTS personal CASCADE")
                cursor.execute(
                    sql.SQL("DROP SCHEMA IF EXISTS {} CASCADE").format(
                        sql.Identifier(self.schema)
                    )
                )

    def fetchall(self, query, parameters=None):
        with psycopg.connect(self.database_url) as connection:
            with connection.cursor() as cursor:
                cursor.execute(query, parameters)
                return cursor.fetchall()

    def relation_exists(self, name):
        return self.fetchall(
            "SELECT to_regclass(%s) IS NOT NULL",
            (name,),
        )[0][0]

    def test_empty_database_applies_all_migrations(self):
        expected = migrations.discover_migrations(self.migrations_directory)
        applied = migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )

        self.assertEqual(
            [migration.filename for migration in applied],
            [migration.filename for migration in expected],
        )
        self.assertTrue(self.relation_exists("jobs"))
        self.assertTrue(self.relation_exists("ingestion_runs"))
        self.assertTrue(self.relation_exists("source_runs"))
        self.assertEqual(
            self.fetchall(
                "SELECT version, filename, length(checksum) "
                "FROM schema_migrations ORDER BY version"
            ),
            [
                (migration.version, migration.filename, 64)
                for migration in expected
            ],
        )

    def test_second_execution_does_nothing(self):
        migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )
        before = self.fetchall(
            "SELECT version, applied_at FROM schema_migrations "
            "ORDER BY version"
        )

        applied = migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )

        self.assertEqual(applied, ())
        self.assertEqual(
            self.fetchall(
                "SELECT version, applied_at FROM schema_migrations "
                "ORDER BY version"
            ),
            before,
        )

    def test_only_new_migration_is_applied(self):
        migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )
        next_version = max(
            migration.version
            for migration in migrations.discover_migrations(
                self.migrations_directory
            )
        ) + 1
        filename = f"{next_version:03d}_create_fixture.sql"
        fixture = self.migrations_directory / filename
        fixture.write_text(
            "CREATE TABLE migration_fixture (id INTEGER PRIMARY KEY);\n",
            encoding="utf-8",
        )

        applied = migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )

        self.assertEqual(
            [migration.filename for migration in applied],
            [filename],
        )
        self.assertTrue(self.relation_exists("migration_fixture"))
        self.assertEqual(
            self.fetchall(
                "SELECT filename FROM schema_migrations ORDER BY version"
            )[-1][0],
            filename,
        )

    def test_failed_migration_rolls_back_and_is_not_registered(self):
        migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )
        next_version = max(
            migration.version
            for migration in migrations.discover_migrations(
                self.migrations_directory
            )
        ) + 1
        fixture = (
            self.migrations_directory / f"{next_version:03d}_broken.sql"
        )
        fixture.write_text(
            "CREATE TABLE migration_will_rollback (id INTEGER);\n"
            "SELECT 1 / 0;\n",
            encoding="utf-8",
        )

        with self.assertRaises(psycopg.Error):
            migrations.apply_pending(
                self.database_url,
                self.migrations_directory,
            )

        self.assertFalse(self.relation_exists("migration_will_rollback"))
        self.assertEqual(
            self.fetchall(
                "SELECT COUNT(*) FROM schema_migrations WHERE version = %s",
                (next_version,),
            )[0][0],
            0,
        )

    def test_modified_applied_migration_is_drift(self):
        migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )
        migration = self.migrations_directory / "004_add_snapshot_health.sql"
        migration.write_text(
            migration.read_text(encoding="utf-8") + "\n-- modified\n",
            encoding="utf-8",
        )

        with self.assertRaises(migrations.MigrationDriftError):
            migrations.inspect_database(
                self.database_url,
                self.migrations_directory,
            )

        with redirect_stderr(io.StringIO()):
            result = migrations.main(
                ["--check"],
                database_url=self.database_url,
                migrations_directory=self.migrations_directory,
            )

        self.assertEqual(result, 1)

    def test_status_and_check_are_read_only(self):
        migration_count = len(
            migrations.discover_migrations(self.migrations_directory)
        )
        status_output = io.StringIO()

        with redirect_stdout(status_output):
            status_result = migrations.main(
                ["--status"],
                database_url=self.database_url,
                migrations_directory=self.migrations_directory,
            )

        with redirect_stderr(io.StringIO()):
            check_result = migrations.main(
                ["--check"],
                database_url=self.database_url,
                migrations_directory=self.migrations_directory,
            )

        self.assertEqual(status_result, 0)
        self.assertEqual(
            status_output.getvalue().count("PENDING "),
            migration_count,
        )
        self.assertEqual(check_result, 1)
        self.assertFalse(self.relation_exists("schema_migrations"))

        migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )
        status_output = io.StringIO()

        with redirect_stdout(status_output):
            status_result = migrations.main(
                ["--status"],
                database_url=self.database_url,
                migrations_directory=self.migrations_directory,
            )
            check_result = migrations.main(
                ["--check"],
                database_url=self.database_url,
                migrations_directory=self.migrations_directory,
            )

        self.assertEqual(status_result, 0)
        self.assertEqual(
            status_output.getvalue().count("APPLIED "),
            migration_count,
        )
        self.assertEqual(check_result, 0)

    def test_explicit_baseline_records_existing_database(self):
        with self.assertRaises(migrations.UntrackedDatabaseError):
            migrations.baseline(
                self.database_url,
                "004",
                confirmed=True,
                migrations_directory=self.migrations_directory,
            )

        discovered = migrations.discover_migrations(
            self.migrations_directory
        )
        baseline_migrations = tuple(
            migration
            for migration in discovered
            if migration.version <= 4
        )

        for migration in baseline_migrations:
            with psycopg.connect(self.database_url) as connection:
                with connection.cursor() as cursor:
                    cursor.execute(migration.sql)

        with self.assertRaises(migrations.UntrackedDatabaseError):
            migrations.apply_pending(
                self.database_url,
                self.migrations_directory,
            )

        output = io.StringIO()

        with redirect_stdout(output), redirect_stderr(io.StringIO()):
            result = migrations.main(
                ["--baseline", "004"],
                database_url=self.database_url,
                migrations_directory=self.migrations_directory,
            )

        self.assertEqual(result, 2)
        self.assertEqual(
            output.getvalue().count("BASELINE "),
            len(baseline_migrations),
        )
        self.assertFalse(self.relation_exists("schema_migrations"))

        with redirect_stdout(io.StringIO()):
            result = migrations.main(
                ["--baseline", "004", "--confirm-baseline"],
                database_url=self.database_url,
                migrations_directory=self.migrations_directory,
            )

        self.assertEqual(result, 0)
        self.assertEqual(
            self.fetchall("SELECT COUNT(*) FROM schema_migrations")[0][0],
            len(baseline_migrations),
        )
        migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )
        with redirect_stdout(io.StringIO()):
            result = migrations.main(
                ["--check"],
                database_url=self.database_url,
                migrations_directory=self.migrations_directory,
            )

        self.assertEqual(result, 0)

    def test_feedback_migration_upgrades_existing_jobs_schema(self):
        feedback_migration = (
            self.migrations_directory / "006_add_matching_feedback.sql"
        )
        feedback_sql = feedback_migration.read_bytes()
        # El migrador exige un historial sin huecos: se retira también lo
        # posterior a la 006.
        for path in self.migrations_directory.glob("*.sql"):
            if path.name >= feedback_migration.name:
                path.unlink()
        migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )
        self.fetchall(
            """
            INSERT INTO jobs (
                source,
                source_job_id,
                company,
                title,
                url,
                selected,
                match_status,
                match_rules_version,
                match_reason_codes
            )
            VALUES (
                'greenhouse', '1', 'Example', 'Data Engineer',
                'https://example.com/jobs/1', TRUE, 'Stretch', 1,
                ARRAY['CORE_DATA_ROLE']
            )
            RETURNING source_job_id
            """
        )
        feedback_migration.write_bytes(feedback_sql)

        applied = migrations.apply_pending(
            self.database_url,
            self.migrations_directory,
        )

        self.assertEqual(
            [migration.filename for migration in applied],
            ["006_add_matching_feedback.sql"],
        )
        self.assertTrue(self.relation_exists("job_feedback"))
        self.assertEqual(
            self.fetchall("SELECT COUNT(*) FROM job_feedback"),
            [(0,)],
        )
        self.assertEqual(
            self.fetchall("SELECT source_job_id FROM jobs"),
            [("1",)],
        )

        with redirect_stdout(io.StringIO()):
            result = migrations.main(
                ["--check"],
                database_url=self.database_url,
                migrations_directory=self.migrations_directory,
            )

        self.assertEqual(result, 0)

    def test_advisory_lock_prevents_concurrent_migrator(self):
        with psycopg.connect(
            self.database_url,
            autocommit=True,
        ) as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT pg_advisory_lock(%s, %s)",
                    migrations.ADVISORY_LOCK_KEY,
                )

            with self.assertRaises(migrations.MigrationLockError):
                migrations.apply_pending(
                    self.database_url,
                    self.migrations_directory,
                )


class MigrationDiscoveryTests(unittest.TestCase):
    def setUp(self):
        temporary_directory = tempfile.TemporaryDirectory()
        self.addCleanup(temporary_directory.cleanup)
        self.directory = Path(temporary_directory.name)

    def write(self, name, contents):
        (self.directory / name).write_bytes(contents)

    def test_checksum_is_sha256_of_file_bytes_in_numeric_order(self):
        self.write("010_later.sql", b"SELECT 10;\r\n")
        self.write("002_second.sql", "-- ñ\nSELECT 2;\n".encode())

        discovered = migrations.discover_migrations(self.directory)

        self.assertEqual(
            [migration.filename for migration in discovered],
            ["002_second.sql", "010_later.sql"],
        )
        self.assertEqual(
            [migration.version_label for migration in discovered],
            ["002", "010"],
        )
        self.assertEqual(
            discovered[1].checksum,
            hashlib.sha256(b"SELECT 10;\r\n").hexdigest(),
        )
        self.assertEqual(discovered[1].sql, "SELECT 10;\r\n")

    def test_invalid_migration_sets_are_rejected(self):
        cases = {
            "no se encontraron": {},
            "nombre de migración inválido": {"1-bad.sql": b"SELECT 1;"},
            "duplicada": {"001_a.sql": b"SELECT 1;", "01_b.sql": b"SELECT 1;"},
            "no es UTF-8": {"001_a.sql": b"\xff\xfe"},
        }

        for expected, files in cases.items():
            with self.subTest(expected=expected):
                for path in self.directory.glob("*.sql"):
                    path.unlink()
                for name, contents in files.items():
                    self.write(name, contents)

                with self.assertRaisesRegex(
                    migrations.MigrationDefinitionError,
                    expected,
                ):
                    migrations.discover_migrations(self.directory)

    def test_project_migrations_form_a_contiguous_sequence(self):
        discovered = migrations.discover_migrations(PROJECT_MIGRATIONS)

        self.assertEqual(
            [migration.version for migration in discovered],
            list(range(1, len(discovered) + 1)),
        )


class MigrationCommandWithoutDatabaseTests(unittest.TestCase):
    def run_main(self, argv, database_url="postgresql://test"):
        output = io.StringIO()
        errors = io.StringIO()
        with redirect_stdout(output), redirect_stderr(errors):
            result = migrations.main(
                argv,
                database_url=database_url,
                migrations_directory=PROJECT_MIGRATIONS,
            )
        return result, output.getvalue(), errors.getvalue()

    def test_requires_database_url(self):
        with patch.dict(os.environ, {"DATABASE_URL": ""}):
            result, _output, errors = self.run_main([], database_url=None)

        self.assertEqual(result, 2)
        self.assertIn("DATABASE_URL no está configurada", errors)

    def test_confirm_requires_baseline(self):
        with self.assertRaises(SystemExit) as raised:
            self.run_main(["--confirm-baseline"])

        self.assertEqual(raised.exception.code, 2)

    @unittest.skipIf(psycopg is None, "psycopg no instalado")
    def test_unconfirmed_baseline_only_prints_plan(self):
        with patch("psycopg.connect") as connect:
            result, output, errors = self.run_main(["--baseline", "002"])

        self.assertEqual(result, 2)
        connect.assert_not_called()
        self.assertEqual(
            output.splitlines(),
            [
                "El baseline registrará sin ejecutar SQL:",
                "BASELINE 001_create_jobs.sql",
                "BASELINE 002_add_job_lifecycle.sql",
            ],
        )
        self.assertIn("--confirm-baseline", errors)

    @unittest.skipIf(psycopg is None, "psycopg no instalado")
    def test_unknown_baseline_is_rejected_before_printing_plan(self):
        with patch("psycopg.connect") as connect:
            result, output, errors = self.run_main(["--baseline", "999"])

        self.assertEqual(result, 1)
        connect.assert_not_called()
        self.assertEqual(output, "")
        self.assertIn("no corresponde a una migración local", errors)


if __name__ == "__main__":
    unittest.main()
