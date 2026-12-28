-- Una empresa que no responde no ha rechazado ni ha cerrado la vacante.
ALTER TABLE personal.applications DROP CONSTRAINT applications_status_check;
ALTER TABLE personal.applications ADD CONSTRAINT applications_status_check
CHECK (status IN (
    'saved', 'applied', 'interview', 'offer', 'accepted',
    'rejected', 'silent', 'discarded', 'closed'
));
