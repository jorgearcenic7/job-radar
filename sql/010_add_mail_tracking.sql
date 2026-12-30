-- Seguimiento de candidaturas desde el correo (ADR 0006). Se guarda la prueba
-- mínima, fecha y asunto; el texto del mensaje no se almacena.
CREATE TABLE personal.mail_connections (
    user_id UUID PRIMARY KEY REFERENCES personal.users (id) ON DELETE CASCADE,
    token_hash BYTEA NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMPTZ
);

CREATE TABLE personal.mail_messages (
    user_id UUID NOT NULL REFERENCES personal.users (id) ON DELETE CASCADE,
    message_id TEXT NOT NULL,
    received_at TIMESTAMPTZ NOT NULL,
    subject TEXT NOT NULL,
    company TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN (
        'applied', 'interview', 'rejected', 'unclear'
    )),
    -- Sin candidatura y sin resolver: la persona decide a cuál corresponde.
    application_id UUID
        REFERENCES personal.applications (id) ON DELETE SET NULL,
    resolved BOOLEAN NOT NULL,
    PRIMARY KEY (user_id, message_id)
);

CREATE INDEX idx_mail_messages_pending
ON personal.mail_messages (user_id, received_at DESC)
WHERE NOT resolved;
