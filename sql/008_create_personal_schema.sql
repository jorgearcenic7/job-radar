-- Datos privados de las personas que usan el panel (ADR 0005). Viven en su
-- propio schema para que el rol de solo lectura del radar público no los vea.
CREATE SCHEMA personal;

REVOKE ALL ON SCHEMA personal FROM PUBLIC;

CREATE TABLE personal.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username TEXT NOT NULL UNIQUE
        CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,31}$'),
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Solo se guarda el hash del token: leer la tabla no permite suplantar.
CREATE TABLE personal.sessions (
    token_hash BYTEA PRIMARY KEY CHECK (octet_length(token_hash) = 32),
    user_id UUID NOT NULL REFERENCES personal.users (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_sessions_user_id ON personal.sessions (user_id);

-- Intentos de acceso, por hash de usuario y de red. Se purgan al insertar.
CREATE TABLE personal.login_attempts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subject TEXT NOT NULL,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_login_attempts_subject
ON personal.login_attempts (subject, attempted_at DESC);

CREATE TABLE personal.profiles (
    user_id UUID PRIMARY KEY REFERENCES personal.users (id) ON DELETE CASCADE,
    full_name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    linkedin_url TEXT NOT NULL DEFAULT '',
    github_url TEXT NOT NULL DEFAULT '',
    website_url TEXT NOT NULL DEFAULT '',
    headline TEXT NOT NULL DEFAULT '',
    salary_expectation TEXT NOT NULL DEFAULT '',
    notice_period TEXT NOT NULL DEFAULT '',
    work_permit TEXT NOT NULL DEFAULT '',
    target_titles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    target_families TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    zones TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    max_years SMALLINT NOT NULL DEFAULT 3 CHECK (max_years BETWEEN 0 AND 20),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Respuestas propias a preguntas habituales de los formularios.
CREATE TABLE personal.saved_answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES personal.users (id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_saved_answers_user_id ON personal.saved_answers (user_id);
