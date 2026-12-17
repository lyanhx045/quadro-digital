SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- Cada turma pode personalizar os cinco tipos sem mudar as atividades antigas.
ALTER TABLE public.tipos_atividade
  ADD COLUMN tipo_base text CHECK (
    tipo_base IS NULL OR (sala_id IS NOT NULL AND nome_curto IS NOT NULL AND tipo_base IN ('Tarefa','Projeto','Teste','Prova','Evento'))
  ),
  ADD CONSTRAINT tipos_atividade_base_turma UNIQUE (sala_id,tipo_base),
  DROP CONSTRAINT tipos_atividade_check,
  ADD CONSTRAINT tipos_atividade_tag CHECK (
    nome_curto IS NULL OR (
      nome_curto = btrim(nome_curto) AND nome_curto ~ '[^[:space:]]'
      AND char_length(nome_curto) <= 8
      AND (char_length(nome) <= 20 OR tipo_base IS NOT NULL)
    )
  );

-- Continua proibido editar o catálogo compartilhado ou transferir um tipo entre turmas.
CREATE OR REPLACE FUNCTION quadro_interno.preparar_tipo()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $func$
BEGIN
  IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.sala_id IS DISTINCT FROM OLD.sala_id
    OR NEW.tipo_base IS DISTINCT FROM OLD.tipo_base) THEN
    RAISE EXCEPTION 'O código, a origem e a turma do tipo são permanentes' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND OLD.sala_id IS NULL AND current_user='service_role' THEN
    RAISE EXCEPTION 'A edição está disponível apenas para tipos da turma' USING ERRCODE='42501';
  END IF;
  NEW.nome:=btrim(regexp_replace(NEW.nome,'[[:space:]]+',' ','g'));
  NEW.cor:=upper(NEW.cor);
  -- A categoria original pode continuar intacta mesmo se ultrapassar o limite atual.
  IF NEW.tipo_base IS NOT NULL AND char_length(NEW.nome)>20 AND NOT EXISTS (
    SELECT FROM public.tipos_atividade t WHERE t.id=NEW.tipo_base AND t.nome=NEW.nome
  ) THEN RAISE EXCEPTION 'Categoria longa demais' USING ERRCODE='23514'; END IF;
  IF NEW.sala_id IS NOT NULL AND EXISTS (
    SELECT FROM public.tipos_atividade t WHERE t.sala_id IS NULL AND lower(t.nome)=lower(NEW.nome)
      AND t.id IS DISTINCT FROM NEW.tipo_base
      AND NOT EXISTS (SELECT FROM public.tipos_atividade s WHERE s.tipo_base=t.id AND s.sala_id=NEW.sala_id)
  ) THEN RAISE EXCEPTION 'Já existe um tipo com este nome' USING ERRCODE='23505'; END IF;
  RETURN NEW;
END;
$func$;

-- A referência das atividades continua sendo o código inicial. A linha de
-- personalização pertence ao catálogo e não é outro tipo selecionável.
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
    SELECT FROM public.tipos_atividade t WHERE t.id=NEW.tipo AND t.sala_id=NEW.sala_id AND t.tipo_base IS NULL
  ) THEN
    RAISE EXCEPTION 'Tipo personalizado indisponível para esta turma' USING ERRCODE='23503';
  END IF;
  RETURN NEW;
END;
$func$;

COMMENT ON COLUMN public.tipos_atividade.tipo_base IS 'Código estável de um tipo inicial personalizado para esta turma.';
NOTIFY pgrst, 'reload schema';
