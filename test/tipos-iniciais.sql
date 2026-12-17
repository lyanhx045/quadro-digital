-- Usar em ambiente de teste depois da migração 12. A turma precisa de uma atividade do tipo Projeto sem personalização.
BEGIN;
SET LOCAL ROLE service_role;
DO $teste$
DECLARE
  atividade public.atividades%ROWTYPE;
  chave text := 'tp-' || left(replace(gen_random_uuid()::text,'-',''), 16);
  nome_antigo text;
BEGIN
  SELECT a.* INTO STRICT atividade FROM public.atividades a
    WHERE a.tipo='Projeto' AND NOT EXISTS (
      SELECT FROM public.tipos_atividade t WHERE t.tipo_base=a.tipo AND t.sala_id=a.sala_id
    ) LIMIT 1;
  SELECT nome INTO STRICT nome_antigo FROM public.tipos_atividade WHERE id=atividade.tipo;
  INSERT INTO public.tipos_atividade(id,sala_id,nome,nome_curto,cor,tipo_base)
    VALUES (chave,atividade.sala_id,nome_antigo,'Projeto','#1D8B56',atividade.tipo);

  UPDATE public.tipos_atividade SET nome='Oficina de teste',nome_curto='Oficina',cor='#DF7348'
    WHERE sala_id=atividade.sala_id AND tipo_base=atividade.tipo;
  IF NOT EXISTS (SELECT FROM public.tipos_atividade WHERE id=chave AND nome_curto='Oficina') OR
     NOT EXISTS (SELECT FROM public.tipos_atividade WHERE id=atividade.tipo AND nome=nome_antigo) OR
     NOT EXISTS (SELECT FROM public.atividades WHERE id=atividade.id AND tipo=atividade.tipo) THEN
    RAISE EXCEPTION 'Edição perdida ou referência original alterada.';
  END IF;

  BEGIN
    INSERT INTO public.tipos_atividade(id,sala_id,nome,nome_curto,cor,tipo_base)
      VALUES ('tp-' || left(replace(gen_random_uuid()::text,'-',''),16),atividade.sala_id,'Outra edição','Outra','#386FDA',atividade.tipo);
    RAISE EXCEPTION 'Uma turma não pode ter duas edições do mesmo tipo inicial.';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;

  BEGIN
    UPDATE public.atividades SET tipo=chave WHERE id=atividade.id;
    RAISE EXCEPTION 'O código da personalização não pode substituir o tipo inicial.';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.tipos_atividade SET nome=repeat('x',21) WHERE id=chave;
    RAISE EXCEPTION 'O limite da categoria nova não foi aplicado.';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.tipos_atividade SET nome_curto=repeat('x',9) WHERE id=chave;
    RAISE EXCEPTION 'O limite da tag não foi aplicado.';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END;
$teste$;
ROLLBACK;
