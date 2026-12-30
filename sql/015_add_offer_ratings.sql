-- «Me interesa» o «No me interesa» en «Para ti», con el porcentaje que se
-- mostraba en ese momento: mide si las recomendaciones aciertan.
CREATE TABLE personal.offer_ratings (
    user_id UUID NOT NULL REFERENCES personal.users (id) ON DELETE CASCADE,
    company TEXT NOT NULL,
    title TEXT NOT NULL,
    interested BOOLEAN NOT NULL,
    fit SMALLINT CHECK (fit BETWEEN 0 AND 100),
    rated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, company, title)
);
