-- A função pertence ao registro. Apenas a sugestão acompanha o nome na biblioteca.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- Os registros anteriores já exibiam "Prof.". Novos registros começam sem função.
ALTER TABLE public.atividades ADD COLUMN prefixo_autor text NOT NULL DEFAULT 'Prof.' CHECK (char_length(prefixo_autor) <= 20);
ALTER TABLE public.drives ADD COLUMN prefixo_autor text NOT NULL DEFAULT 'Prof.' CHECK (char_length(prefixo_autor) <= 20);
ALTER TABLE public.grade_aulas ADD COLUMN prefixo_autor text NOT NULL DEFAULT 'Prof.' CHECK (char_length(prefixo_autor) <= 20);
ALTER TABLE public.professores ADD COLUMN ultimo_prefixo text NOT NULL DEFAULT 'Prof.' CHECK (char_length(ultimo_prefixo) <= 20);

ALTER TABLE public.atividades ALTER COLUMN prefixo_autor SET DEFAULT '';
ALTER TABLE public.drives ALTER COLUMN prefixo_autor SET DEFAULT '';
ALTER TABLE public.grade_aulas ALTER COLUMN prefixo_autor SET DEFAULT '';
ALTER TABLE public.professores ALTER COLUMN ultimo_prefixo SET DEFAULT '';

-- Só lembrar escolhas efetivamente gravadas, inclusive em upserts de horários.
CREATE FUNCTION quadro_interno.lembrar_prefixo_autor() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $func$
BEGIN
  IF NEW.professor_id IS NULL OR NEW.prefixo_autor = '' THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.professor_id IS NOT DISTINCT FROM OLD.professor_id
     AND NEW.prefixo_autor = OLD.prefixo_autor THEN RETURN NULL; END IF;
  UPDATE public.professores SET ultimo_prefixo = NEW.prefixo_autor
   WHERE id = NEW.professor_id AND ultimo_prefixo <> NEW.prefixo_autor;
  RETURN NULL;
END;
$func$;

REVOKE ALL ON FUNCTION quadro_interno.lembrar_prefixo_autor() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER lembrar_prefixo_autor AFTER INSERT OR UPDATE OF professor_id, autor_entrada, prefixo_autor ON public.atividades
  FOR EACH ROW EXECUTE FUNCTION quadro_interno.lembrar_prefixo_autor();
CREATE TRIGGER lembrar_prefixo_autor AFTER INSERT OR UPDATE OF professor_id, autor_entrada, prefixo_autor ON public.drives
  FOR EACH ROW EXECUTE FUNCTION quadro_interno.lembrar_prefixo_autor();
CREATE TRIGGER lembrar_prefixo_autor AFTER INSERT OR UPDATE OF professor_id, autor_entrada, prefixo_autor ON public.grade_aulas
  FOR EACH ROW EXECUTE FUNCTION quadro_interno.lembrar_prefixo_autor();

NOTIFY pgrst, 'reload schema';
