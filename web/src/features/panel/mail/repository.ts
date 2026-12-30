import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";

import type { Status } from "../applications/application";
import { panelDb } from "../db";
import { readMail, type Mail, type MailStatus } from "./classify";
import { linkMail, NEW_APPLICATION, type Tracked } from "./link";

export type IncomingMail = Mail & { id: string; date: string };

export type PendingMail = {
  id: string;
  receivedAt: string;
  subject: string;
  company: string;
  title: string;
  status: MailStatus;
};

const MAX_PENDING = 50;
const BEARER = /^Bearer ([\w-]{43})$/;
const hashToken = (token: string) => createHash("sha256").update(token).digest();

/** Sustituye la conexión anterior. El token solo se muestra esta vez. */
export async function connectMail(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await panelDb().query(
    `INSERT INTO personal.mail_connections (user_id, token_hash)
    VALUES ($1, $2)
    ON CONFLICT (user_id) DO UPDATE
    SET token_hash = EXCLUDED.token_hash,
      created_at = CURRENT_TIMESTAMP,
      last_used_at = NULL`,
    [userId, hashToken(token)],
  );
  return token;
}

export async function disconnectMail(userId: string): Promise<void> {
  await panelDb().query(
    "DELETE FROM personal.mail_connections WHERE user_id = $1",
    [userId],
  );
}

export type MailConnection = { lastUsedAt: Date | null };

export async function getMailConnection(userId: string): Promise<MailConnection | null> {
  const { rows } = await panelDb().query<MailConnection>(
    `SELECT last_used_at AS "lastUsedAt"
    FROM personal.mail_connections WHERE user_id = $1`,
    [userId],
  );
  return rows[0] ?? null;
}

export function bearerToken(request: Request): string | undefined {
  return BEARER.exec(request.headers.get("authorization") ?? "")?.[1];
}

export async function userOfToken(token: string): Promise<string | null> {
  const { rows } = await panelDb().query<{ user_id: string }>(
    `UPDATE personal.mail_connections
    SET last_used_at = CURRENT_TIMESTAMP
    WHERE token_hash = $1
    RETURNING user_id`,
    [hashToken(token)],
  );
  return rows[0]?.user_id ?? null;
}

async function createFromMail(
  client: PoolClient,
  userId: string,
  { company, title }: { company: string; title: string },
): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO personal.applications (user_id, company, title, status)
    VALUES ($1, $2, $3, 'applied')
    RETURNING id`,
    [userId, company, title || "Puesto sin identificar"],
  );
  return rows[0].id;
}

async function advance(
  client: PoolClient,
  applicationId: string,
  status: Status,
  { subject, date }: Pick<IncomingMail, "subject" | "date">,
) {
  await client.query(
    `UPDATE personal.applications
    SET status = $2, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1`,
    [applicationId, status],
  );
  await client.query(
    `INSERT INTO personal.application_events
      (application_id, status, origin, evidence, occurred_at)
    VALUES ($1, $2, 'email', $3, $4)`,
    [applicationId, status, subject, date],
  );
}

/** Los mensajes deben llegar del más antiguo al más reciente. */
export async function processMail(
  userId: string,
  messages: IncomingMail[],
): Promise<{ recorded: number }> {
  const relevant = messages.flatMap((mail) => {
    const reading = readMail(mail);
    return reading ? [{ mail, reading }] : [];
  });
  if (relevant.length === 0) return { recorded: 0 };

  const client = await panelDb().connect();
  let recorded = 0;
  try {
    await client.query("BEGIN");
    // Dos envíos a la vez crearían dos veces la misma candidatura.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]);

    for (const { mail, reading } of relevant) {
      const inserted = await client.query(
        `INSERT INTO personal.mail_messages
          (user_id, message_id, received_at, subject, company, title, status, resolved)
        VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)
        ON CONFLICT DO NOTHING`,
        [userId, mail.id, mail.date, mail.subject, reading.company, reading.title, reading.status],
      );
      if (!inserted.rowCount) continue;
      recorded += 1;

      const { rows: tracked } = await client.query<Tracked>(
        "SELECT id, company, title, status FROM personal.applications WHERE user_id = $1",
        [userId],
      );
      const link = linkMail(mail, reading, tracked);
      if (link.kind === "review") continue;

      let applicationId: string;
      if (link.kind === "new") {
        applicationId = await createFromMail(client, userId, reading);
        await advance(client, applicationId, "applied", mail);
      } else {
        applicationId = link.id;
        if (link.status) await advance(client, applicationId, link.status, mail);
      }
      await client.query(
        `UPDATE personal.mail_messages
        SET application_id = $3, resolved = TRUE
        WHERE user_id = $1 AND message_id = $2`,
        [userId, mail.id, applicationId],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return { recorded };
}

export async function getPendingMail(userId: string): Promise<PendingMail[]> {
  const { rows } = await panelDb().query<PendingMail>(
    `SELECT message_id AS id, received_at AS "receivedAt", subject, company, title, status
    FROM personal.mail_messages
    WHERE user_id = $1 AND NOT resolved
    ORDER BY received_at DESC
    LIMIT $2`,
    [userId, MAX_PENDING],
  );
  return rows;
}

/** Decisión de la persona. Null descarta el aviso. */
export async function resolveMail(
  userId: string,
  messageId: string,
  decision: { applicationId: string; status: Status } | null,
): Promise<void> {
  const client = await panelDb().connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{
      subject: string;
      date: string;
      company: string;
      title: string;
    }>(
      `UPDATE personal.mail_messages
      SET resolved = TRUE
      WHERE user_id = $1 AND message_id = $2 AND NOT resolved
      RETURNING subject, received_at AS date, company, title`,
      [userId, messageId],
    );
    const mail = rows[0];
    if (mail && decision) {
      const applicationId = await ownApplication(client, userId, decision.applicationId, mail);
      if (!applicationId) {
        await client.query("ROLLBACK");
        return;
      }
      await client.query(
        `UPDATE personal.mail_messages
        SET application_id = $3
        WHERE user_id = $1 AND message_id = $2`,
        [userId, messageId, applicationId],
      );
      await advance(client, applicationId, decision.status, mail);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Impide asociar el correo a una candidatura de otra cuenta. */
async function ownApplication(
  client: PoolClient,
  userId: string,
  choice: string,
  mail: { company: string; title: string },
): Promise<string | null> {
  if (choice === NEW_APPLICATION) {
    return mail.company ? createFromMail(client, userId, mail) : null;
  }
  const { rows } = await client.query<{ id: string }>(
    "SELECT id FROM personal.applications WHERE user_id = $1 AND id = $2",
    [userId, choice],
  );
  return rows[0]?.id ?? null;
}
