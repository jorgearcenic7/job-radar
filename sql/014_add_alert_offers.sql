-- Ofertas de las alertas de LinkedIn que cada persona recibe en su correo
-- (ADR 0010). Son de una cuenta, no del radar: no entran en public.jobs.
CREATE TABLE personal.alert_offers (
    user_id UUID NOT NULL REFERENCES personal.users (id) ON DELETE CASCADE,
    linkedin_id TEXT NOT NULL CHECK (linkedin_id ~ '^[0-9]{1,20}$'),
    company TEXT NOT NULL,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    received_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, linkedin_id)
);
