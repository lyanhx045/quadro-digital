SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- Sessões por dispositivo e sala. Somente o servidor pode consultar ou revogar.
CREATE TABLE public.sessoes_admin (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  sala_id bigint NOT NULL REFERENCES public.salas(id) ON DELETE CASCADE CHECK (sala_id > 0),
  expira_em timestamptz NOT NULL
);
ALTER TABLE public.sessoes_admin ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sessoes_admin FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, DELETE, UPDATE (expira_em) ON public.sessoes_admin TO service_role;
CREATE INDEX sessoes_admin_usuario ON public.sessoes_admin (usuario_id);
CREATE INDEX sessoes_admin_sala ON public.sessoes_admin (sala_id);
CREATE INDEX sessoes_admin_validade ON public.sessoes_admin (expira_em);

CREATE FUNCTION quadro_interno.revogar_sessoes_admin() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  DELETE FROM public.sessoes_admin WHERE usuario_id = OLD.id;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION quadro_interno.revogar_sessoes_admin() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER revogar_sessoes_admin
AFTER UPDATE OF senha_hash, username, role, sala_id ON public.usuarios
FOR EACH ROW WHEN (
  (OLD.senha_hash, OLD.username, OLD.role, OLD.sala_id) IS DISTINCT FROM
  (NEW.senha_hash, NEW.username, NEW.role, NEW.sala_id)
) EXECUTE FUNCTION quadro_interno.revogar_sessoes_admin();

CREATE FUNCTION quadro_interno.limpar_sessoes_expiradas() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  DELETE FROM public.sessoes_admin WHERE expira_em <= now();
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION quadro_interno.limpar_sessoes_expiradas() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER limpar_sessoes_expiradas AFTER INSERT ON public.sessoes_admin
FOR EACH STATEMENT EXECUTE FUNCTION quadro_interno.limpar_sessoes_expiradas();
