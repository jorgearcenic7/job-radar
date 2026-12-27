-- Fecha del siguiente paso, para recordar qué toca y cuándo.
ALTER TABLE personal.applications ADD COLUMN next_step_on DATE;

-- Ofertas que la persona no quiere volver a ver. Se guardan por empresa y
-- puesto, no por ID: una vacante repetida en otra ciudad es la misma decisión.
CREATE TABLE personal.hidden_offers (
    user_id UUID NOT NULL REFERENCES personal.users (id) ON DELETE CASCADE,
    company TEXT NOT NULL,
    title TEXT NOT NULL,
    hidden_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, company, title)
);
