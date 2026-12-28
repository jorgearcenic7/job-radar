import "server-only";

import { panelDb } from "../db";
import { MAX_EXCLUDED, type Profile, type SavedAnswer } from "./profile";

// Columna de cada campo, en el orden de los parámetros de escritura.
const COLUMNS = {
  fullName: "full_name",
  email: "email",
  phone: "phone",
  city: "city",
  linkedinUrl: "linkedin_url",
  githubUrl: "github_url",
  websiteUrl: "website_url",
  headline: "headline",
  salaryExpectation: "salary_expectation",
  noticePeriod: "notice_period",
  workPermit: "work_permit",
  targetTitles: "target_titles",
  targetFamilies: "target_families",
  excludedTerms: "excluded_terms",
  zones: "zones",
  maxYears: "max_years",
} satisfies Record<keyof Profile, string>;

const FIELDS = Object.keys(COLUMNS) as (keyof Profile)[];

export async function getProfile(userId: string): Promise<Profile> {
  const { rows } = await panelDb().query<Profile>(
    `SELECT ${FIELDS.map((field) => `${COLUMNS[field]} AS "${field}"`).join(", ")}
    FROM personal.profiles
    WHERE user_id = $1`,
    [userId],
  );
  if (!rows[0]) throw new Error("panel user without profile");
  return rows[0];
}

export async function saveProfile(
  userId: string,
  profile: Profile,
): Promise<void> {
  await panelDb().query(
    `UPDATE personal.profiles
    SET ${FIELDS.map((field, index) => `${COLUMNS[field]} = $${index + 2}`).join(", ")},
      updated_at = CURRENT_TIMESTAMP
    WHERE user_id = $1`,
    [userId, ...FIELDS.map((field) => profile[field])],
  );
}

export async function excludeTerm(userId: string, term: string): Promise<void> {
  await panelDb().query(
    `UPDATE personal.profiles
    SET excluded_terms = array_append(excluded_terms, $2),
      updated_at = CURRENT_TIMESTAMP
    WHERE user_id = $1
      AND $2 <> ALL(excluded_terms)
      AND cardinality(excluded_terms) < $3`,
    [userId, term, MAX_EXCLUDED],
  );
}

const MAX_ANSWERS = 50;

export async function getAnswers(userId: string): Promise<SavedAnswer[]> {
  const { rows } = await panelDb().query<SavedAnswer>(
    `SELECT id, question, answer
    FROM personal.saved_answers
    WHERE user_id = $1
    ORDER BY question, id`,
    [userId],
  );
  return rows;
}

export async function addAnswer(
  userId: string,
  { question, answer }: Omit<SavedAnswer, "id">,
): Promise<boolean> {
  const { rowCount } = await panelDb().query(
    `INSERT INTO personal.saved_answers (user_id, question, answer)
    SELECT $1, $2, $3
    WHERE (
      SELECT COUNT(*) FROM personal.saved_answers WHERE user_id = $1
    ) < $4`,
    [userId, question, answer, MAX_ANSWERS],
  );
  return rowCount === 1;
}

export async function deleteAnswer(userId: string, id: string): Promise<void> {
  await panelDb().query(
    "DELETE FROM personal.saved_answers WHERE user_id = $1 AND id = $2",
    [userId, id],
  );
}
