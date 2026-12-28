-- Empresas o palabras del título que la persona no quiere ver en «Para ti».
ALTER TABLE personal.profiles
ADD COLUMN excluded_terms TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
