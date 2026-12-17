SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- Aplicar em nova migração somente se ainda não houver personalizações.
-- Com edições existentes, manter o esquema e restaurar o servidor compatível.
LOCK TABLE public.tipos_atividade IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
  IF EXISTS (SELECT FROM public.tipos_atividade WHERE tipo_base IS NOT NULL) THEN
    RAISE EXCEPTION 'Reversão interrompida para preservar as edições dos tipos iniciais.';
  END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION quadro_interno.preparar_atividade()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $func$
BEGIN
  IF NEW.prioridade IS NULL OR (TG_OP='UPDATE' AND NEW.local IS DISTINCT FROM OLD.local
                             AND NEW.prioridade IS NOT DISTINCT FROM OLD.prioridade) THEN
    NEW.prioridade := CASE NEW.local WHEN 'casa' THEN 'alta' WHEN 'sala' THEN 'baixa' END;
  END IF;
  -- O campo legado fica coerente inclusive quando a nova interface envia só a prioridade.
  IF NEW.local IS NULL OR (NEW.prioridade IS NOT NULL AND (
       TG_OP='INSERT' OR NEW.prioridade IS DISTINCT FROM OLD.prioridade)) THEN
    NEW.local := CASE NEW.prioridade WHEN 'alta' THEN 'casa' WHEN 'baixa' THEN 'sala' END;
  END IF;

  -- A data final passa a depender somente do campo de período.
  IF NEW.data_fim=NEW.data THEN NEW.data_fim := NULL; END IF;

  IF NEW.tipo LIKE 'tp-%' AND NOT EXISTS (
    SELECT FROM public.tipos_atividade t WHERE t.id=NEW.tipo AND t.sala_id=NEW.sala_id
  ) THEN
    RAISE EXCEPTION 'Tipo personalizado indisponível para esta turma' USING ERRCODE='23503';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE OR REPLACE FUNCTION quadro_interno.preparar_tipo()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $func$
BEGIN
  IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.sala_id IS DISTINCT FROM OLD.sala_id) THEN
    RAISE EXCEPTION 'O código e a turma do tipo são permanentes' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND OLD.sala_id IS NULL AND current_user='service_role' THEN
    RAISE EXCEPTION 'A edição está disponível apenas para tipos da turma' USING ERRCODE='42501';
  END IF;
  NEW.nome:=btrim(regexp_replace(NEW.nome,'[[:space:]]+',' ','g'));
  NEW.cor:=upper(NEW.cor);
  IF NEW.sala_id IS NOT NULL AND EXISTS (
    SELECT FROM public.tipos_atividade t WHERE t.sala_id IS NULL AND lower(t.nome)=lower(NEW.nome)
  ) THEN RAISE EXCEPTION 'Já existe um tipo geral com este nome' USING ERRCODE='23505'; END IF;
  RETURN NEW;
END;
$func$;

ALTER TABLE public.tipos_atividade
  DROP CONSTRAINT tipos_atividade_tag,
  DROP COLUMN tipo_base,
  ADD CONSTRAINT tipos_atividade_check CHECK (
    nome_curto IS NULL OR (
      nome_curto = btrim(nome_curto) AND nome_curto ~ '[^[:space:]]'
      AND char_length(nome_curto) <= 8 AND char_length(nome) <= 20
    )
  );

NOTIFY pgrst, 'reload schema';
