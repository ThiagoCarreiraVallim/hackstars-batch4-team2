-- R4: audit_log é append-only. Qualquer UPDATE, DELETE ou TRUNCATE falha no próprio banco.
CREATE OR REPLACE FUNCTION audit_log_bloquear_alteracao() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log é append-only: % não é permitido', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER audit_log_sem_update_delete
  BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION audit_log_bloquear_alteracao();
--> statement-breakpoint
CREATE TRIGGER audit_log_sem_truncate
  BEFORE TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_bloquear_alteracao();
