-- Datos de la oferta independientes de cualquier perfil. NULL en
-- facets_version indica que la oferta aún no se ha vuelto a ingerir.
ALTER TABLE jobs
ADD COLUMN role_family TEXT,
ADD COLUMN zones TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN level TEXT
    CHECK (level IN ('early', 'mid', 'senior', 'unspecified')),
ADD COLUMN min_years SMALLINT CHECK (min_years >= 0),
ADD COLUMN facets_version INTEGER CHECK (facets_version > 0);
