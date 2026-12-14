-- A gravação do autor e a do vínculo pertencem à mesma transação.
-- Aplique antes de atualizar o servidor. Clientes antigos ainda podem enviar professor_id.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- Campo de entrada consumido pelo trigger. O nome fica salvo somente em professores.
ALTER TABLE public.atividades ADD COLUMN autor_entrada text;
ALTER TABLE public.drives ADD COLUMN autor_entrada text;
ALTER TABLE public.grade_aulas ADD COLUMN autor_entrada text;

CREATE FUNCTION quadro_interno.chave_autor(text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SECURITY INVOKER SET search_path = pg_catalog AS $func$
  SELECT lower(regexp_replace(normalize(btrim(regexp_replace($1, '[[:space:]]+', ' ', 'g')), NFD),
                              U&'[\0300-\036f]', '', 'g'));
$func$;

CREATE FUNCTION quadro_interno.vincular_autor() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $func$
DECLARE
  nome_limpo text;
  chave text;
BEGIN
  -- No upsert de horário, o INSERT já resolveu o id que chega por EXCLUDED.
  IF NEW.autor_entrada IS NULL THEN RETURN NEW; END IF;
  nome_limpo := normalize(btrim(regexp_replace(NEW.autor_entrada, '[[:space:]]+', ' ', 'g')), NFC);
  chave := quadro_interno.chave_autor(nome_limpo);
  IF chave = '' THEN
    RAISE EXCEPTION 'Informe um nome em De.' USING ERRCODE = '22023';
  END IF;

  -- Duas turmas podem enviar grafias equivalentes ao mesmo tempo.
  PERFORM pg_advisory_xact_lock(hashtext('quadro.autor'), hashtext(chave));
  SELECT p.id INTO NEW.professor_id
    FROM public.professores p
   WHERE quadro_interno.chave_autor(p.nome) = chave
   ORDER BY (p.nome = nome_limpo) DESC, p.id
   LIMIT 1 FOR KEY SHARE;
  IF NOT FOUND THEN
    IF char_length(nome_limpo) > 20 THEN
      RAISE EXCEPTION 'O campo De aceita até 20 caracteres.' USING ERRCODE = '22001';
    END IF;
    INSERT INTO public.professores(nome) VALUES (nome_limpo)
    RETURNING id INTO NEW.professor_id;
  END IF;
  NEW.autor_entrada := NULL;
  RETURN NEW;
END;
$func$;

CREATE FUNCTION quadro_interno.autor_em_uso(bigint) RETURNS boolean
LANGUAGE sql STABLE STRICT SECURITY INVOKER SET search_path = pg_catalog AS $func$
  SELECT EXISTS (SELECT FROM public.atividades WHERE professor_id = $1)
      OR EXISTS (SELECT FROM public.drives WHERE professor_id = $1)
      OR EXISTS (SELECT FROM public.grade_aulas WHERE professor_id = $1);
$func$;

-- Conferir ao final da transação também cobre uma troca entre registros e
-- impede que uma inserção avulsa ou um INSERT ignorado deixe um nome órfão.
CREATE FUNCTION quadro_interno.limpar_autor_sem_uso() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $func$
DECLARE
  autor bigint;
BEGIN
  IF TG_OP = 'INSERT' THEN
    autor := NEW.id;
  ELSE
    autor := OLD.professor_id;
    IF autor IS NULL OR (TG_OP = 'UPDATE' AND autor IS NOT DISTINCT FROM NEW.professor_id) THEN
      RETURN NULL;
    END IF;
  END IF;

  -- O bloqueio espera outros vínculos em andamento antes da consulta às três tabelas.
  PERFORM 1 FROM public.professores WHERE id = autor FOR UPDATE;
  IF FOUND AND NOT quadro_interno.autor_em_uso(autor) THEN
    DELETE FROM public.professores WHERE id = autor;
  END IF;
  RETURN NULL;
END;
$func$;

REVOKE ALL ON FUNCTION quadro_interno.chave_autor(text), quadro_interno.vincular_autor(),
  quadro_interno.autor_em_uso(bigint), quadro_interno.limpar_autor_sem_uso()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION quadro_interno.chave_autor(text), quadro_interno.autor_em_uso(bigint)
  TO service_role;

CREATE TRIGGER vincular_autor BEFORE INSERT OR UPDATE OF autor_entrada ON public.atividades
  FOR EACH ROW EXECUTE FUNCTION quadro_interno.vincular_autor();
CREATE TRIGGER vincular_autor BEFORE INSERT OR UPDATE OF autor_entrada ON public.drives
  FOR EACH ROW EXECUTE FUNCTION quadro_interno.vincular_autor();
CREATE TRIGGER vincular_autor BEFORE INSERT OR UPDATE OF autor_entrada ON public.grade_aulas
  FOR EACH ROW EXECUTE FUNCTION quadro_interno.vincular_autor();

CREATE CONSTRAINT TRIGGER limpar_autor_sem_uso AFTER INSERT ON public.professores
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION quadro_interno.limpar_autor_sem_uso();
CREATE CONSTRAINT TRIGGER limpar_autor_sem_uso AFTER DELETE OR UPDATE OF professor_id, autor_entrada ON public.atividades
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION quadro_interno.limpar_autor_sem_uso();
CREATE CONSTRAINT TRIGGER limpar_autor_sem_uso AFTER DELETE OR UPDATE OF professor_id, autor_entrada ON public.drives
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION quadro_interno.limpar_autor_sem_uso();
CREATE CONSTRAINT TRIGGER limpar_autor_sem_uso AFTER DELETE OR UPDATE OF professor_id, autor_entrada ON public.grade_aulas
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION quadro_interno.limpar_autor_sem_uso();

COMMENT ON TABLE public.professores IS 'Biblioteca compartilhada do campo De. Um nome permanece enquanto houver atividade, drive ou horário vinculado.';
NOTIFY pgrst, 'reload schema';
