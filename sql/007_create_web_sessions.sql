-- Sesiones de la web privada. Solo se guarda el SHA-256 del token de la
-- cookie: una copia de esta tabla no permite suplantar una sesión.
-- El pipeline Python no lee ni escribe esta tabla.
CREATE TABLE web_sessions (
    token_hash TEXT PRIMARY KEY
        CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    github_user_id BIGINT NOT NULL
        CHECK (github_user_id > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    CHECK (expires_at > created_at)
);

CREATE INDEX idx_web_sessions_expires_at ON web_sessions (expires_at);

REVOKE ALL ON TABLE web_sessions FROM PUBLIC;
