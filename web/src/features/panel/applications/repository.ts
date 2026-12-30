import "server-only";
import type { PoolClient } from "pg";

import { db } from "@/lib/db";

import { panelDb } from "../db";
import type { Application, NewApplication, Status } from "./application";

const MAX_APPLICATIONS = 1_000;

export type RadarJob = NewApplication & {
  source: string;
  job: string;
  location: string;
};

export async function getApplications(userId: string): Promise<Application[]> {
  const { rows } = await panelDb().query<Application>(
    `SELECT
      a.id, a.company, a.title,
      CASE WHEN a.source IS NOT NULL THEN
        json_build_object('source', a.source, 'job', a.source_job_id)
      END AS offer,
      a.location, a.url, a.status, a.notes,
      a.next_step AS "nextStep",
      a.next_step_on::text AS "nextStepOn",
      a.updated_at AS "updatedAt",
      COALESCE(e.events, '[]') AS events
    FROM personal.applications AS a
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object(
        'status', status, 'origin', origin,
        'evidence', evidence, 'occurredAt', occurred_at
      ) ORDER BY occurred_at DESC, id DESC) AS events
      FROM personal.application_events
      WHERE application_id = a.id
    ) AS e ON TRUE
    WHERE a.user_id = $1
    ORDER BY a.updated_at DESC, a.id
    LIMIT $2`,
    [userId, MAX_APPLICATIONS],
  );
  return rows;
}

export async function findStatus(
  userId: string,
  source: string,
  job: string,
): Promise<Status | null> {
  const { rows } = await panelDb().query<{ status: Status }>(
    `SELECT status FROM personal.applications
    WHERE user_id = $1 AND source = $2 AND source_job_id = $3`,
    [userId, source, job],
  );
  return rows[0]?.status ?? null;
}

/** El estado y su historial cambian juntos o no cambian. */
async function transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await panelDb().connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const recordEvent = (client: PoolClient, applicationId: string, status: Status) =>
  client.query(
    `INSERT INTO personal.application_events (application_id, status, origin)
    VALUES ($1, $2, 'manual')`,
    [applicationId, status],
  );

/** Guarda la oferta del radar o cambia su estado si ya estaba. */
export async function trackJob(
  userId: string,
  job: RadarJob,
  status: Status,
): Promise<void> {
  await transaction(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO personal.applications AS a
        (user_id, source, source_job_id, company, title, location, url, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (user_id, source, source_job_id) DO UPDATE
      SET status = EXCLUDED.status, updated_at = CURRENT_TIMESTAMP
      WHERE a.status <> EXCLUDED.status
      RETURNING id`,
      [userId, job.source, job.job, job.company, job.title, job.location, job.url, status],
    );
    if (rows[0]) await recordEvent(client, rows[0].id, status);
  });
}

/** Deshace «Me interesa»: solo borra la candidatura si sigue como guardada. */
export async function untrackSaved(
  userId: string,
  { source, job }: Pick<RadarJob, "source" | "job">,
): Promise<void> {
  await panelDb().query(
    `DELETE FROM personal.applications
    WHERE user_id = $1 AND source = $2 AND source_job_id = $3 AND status = 'saved'`,
    [userId, source, job],
  );
}

export async function addApplication(
  userId: string,
  { company, title, url }: NewApplication,
  status: Status,
): Promise<void> {
  await transaction(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO personal.applications (user_id, company, title, url, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id`,
      [userId, company, title, url, status],
    );
    await recordEvent(client, rows[0].id, status);
  });
}

export async function changeStatus(
  userId: string,
  id: string,
  status: Status,
): Promise<void> {
  await transaction(async (client) => {
    const { rowCount } = await client.query(
      `UPDATE personal.applications
      SET status = $3, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $1 AND id = $2 AND status <> $3`,
      [userId, id, status],
    );
    if (rowCount) await recordEvent(client, id, status);
  });
}

export async function markSilent(userId: string, ids: string[]): Promise<void> {
  await panelDb().query(
    `WITH changed AS (
      UPDATE personal.applications
      SET status = 'silent', updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $1 AND id = ANY($2::uuid[]) AND status = 'applied'
      RETURNING id
    )
    INSERT INTO personal.application_events (application_id, status, origin)
    SELECT id, 'silent', 'manual' FROM changed`,
    [userId, ids],
  );
}

export async function saveNotes(
  userId: string,
  id: string,
  { nextStep, nextStepOn, notes }: Pick<Application, "nextStep" | "nextStepOn" | "notes">,
): Promise<void> {
  await panelDb().query(
    `UPDATE personal.applications
    SET next_step = $3, next_step_on = $4, notes = $5
    WHERE user_id = $1 AND id = $2`,
    [userId, id, nextStep, nextStepOn, notes],
  );
}

export async function postpone(userId: string, id: string, day: string): Promise<void> {
  await panelDb().query(
    `UPDATE personal.applications
    SET next_step_on = $3
    WHERE user_id = $1 AND id = $2`,
    [userId, id, day],
  );
}

export async function getNextStep(
  userId: string,
  id: string,
): Promise<(Pick<Application, "id" | "company" | "title" | "nextStep"> & { nextStepOn: string }) | null> {
  const { rows } = await panelDb().query(
    `SELECT id, company, title,
      next_step AS "nextStep",
      next_step_on::text AS "nextStepOn"
    FROM personal.applications
    WHERE user_id = $1 AND id = $2 AND next_step_on IS NOT NULL`,
    [userId, id],
  );
  return rows[0] ?? null;
}

export async function clearNextStep(userId: string, id: string): Promise<void> {
  await panelDb().query(
    `UPDATE personal.applications
    SET next_step = '', next_step_on = NULL
    WHERE user_id = $1 AND id = $2`,
    [userId, id],
  );
}

/**
 * Candidaturas guardadas cuya oferta cerró el radar. Son dos consultas porque
 * el rol del panel no puede leer `jobs` ni el de la web, el schema privado.
 */
export async function findClosedOffers(userId: string): Promise<Set<string>> {
  const { rows: saved } = await panelDb().query<{ id: string; source: string; job: string }>(
    `SELECT id, source, source_job_id AS job
    FROM personal.applications
    WHERE user_id = $1 AND status = 'saved' AND source IS NOT NULL`,
    [userId],
  );
  if (saved.length === 0) return new Set();

  const { rows: closed } = await db.query<{ id: string }>(
    `SELECT wanted.id
    FROM unnest($1::text[], $2::text[], $3::text[]) AS wanted(id, source, source_job_id)
    JOIN jobs USING (source, source_job_id)
    WHERE NOT jobs.active`,
    [saved.map(({ id }) => id), saved.map(({ source }) => source), saved.map(({ job }) => job)],
  );
  return new Set(closed.map(({ id }) => id));
}

export async function deleteApplication(userId: string, id: string): Promise<void> {
  await panelDb().query(
    "DELETE FROM personal.applications WHERE user_id = $1 AND id = $2",
    [userId, id],
  );
}
