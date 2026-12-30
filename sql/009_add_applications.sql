-- Candidaturas de cada persona y su historial. La oferta se copia: así la
-- ficha se conserva aunque el radar la cierre o venga de fuera.
CREATE TABLE personal.applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES personal.users (id) ON DELETE CASCADE,
    source TEXT,
    source_job_id TEXT,
    company TEXT NOT NULL,
    title TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN (
        'saved', 'applied', 'interview', 'offer', 'accepted',
        'rejected', 'discarded', 'closed'
    )),
    next_step TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((source IS NULL) = (source_job_id IS NULL)),
    UNIQUE (user_id, source, source_job_id)
);

CREATE TABLE personal.application_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    application_id UUID NOT NULL
        REFERENCES personal.applications (id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    origin TEXT NOT NULL CHECK (origin IN ('manual', 'email')),
    -- Fecha y asunto del correo; nunca su contenido.
    evidence TEXT NOT NULL DEFAULT '',
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_application_events_application_id
ON personal.application_events (application_id, occurred_at DESC);
