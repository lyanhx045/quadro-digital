-- Executar em uma base de teste com as migrações 08 e 09 e um horário de exemplo.
-- Antecipar os gatilhos de fim de transação permite verificar a limpeza antes do rollback.
BEGIN;
SET LOCAL ROLE service_role;

DO $teste$
DECLARE
  aula public.grade_aulas%ROWTYPE;
  atividade uuid;
  drive uuid;
  autor bigint;
  autor_drive bigint;
  nome_teste text := 'João ' || left(gen_random_uuid()::text, 15);
BEGIN
  SELECT * INTO STRICT aula FROM public.grade_aulas LIMIT 1;

  INSERT INTO public.atividades (sala_id, area, tipo, data, prioridade, autor_entrada)
    VALUES (aula.sala_id, 'HUMANAS', 'Tarefa', current_date, 'baixa', nome_teste)
    RETURNING id, professor_id INTO atividade, autor;
  INSERT INTO public.drives (sala_id, area, link, autor_entrada)
    VALUES (aula.sala_id, 'HUMANAS', 'https://example.org/', '  ' || translate(upper(nome_teste), 'Ã', 'A') || ' ')
    RETURNING id, professor_id INTO drive, autor_drive;
  IF autor IS NULL OR autor IS DISTINCT FROM autor_drive THEN
    RAISE EXCEPTION 'As variantes do mesmo nome não compartilharam o id.';
  END IF;

  INSERT INTO public.grade_aulas (sala_id, dia_semana, posicao, area, professor_id, autor_entrada)
    VALUES (aula.sala_id, aula.dia_semana, aula.posicao, 'HUMANAS', NULL, nome_teste)
    ON CONFLICT (sala_id, dia_semana, posicao) DO UPDATE
      SET professor_id = excluded.professor_id, autor_entrada = excluded.autor_entrada;
  SET CONSTRAINTS ALL IMMEDIATE;
  IF NOT EXISTS (SELECT FROM public.grade_aulas WHERE id = aula.id AND professor_id = autor AND autor_entrada IS NULL) THEN
    RAISE EXCEPTION 'O horário não reutilizou o autor da atividade.';
  END IF;

  BEGIN
    UPDATE public.atividades SET autor_entrada = nome_teste || 'a' WHERE id = atividade;
    RAISE EXCEPTION 'O banco aceitou um nome novo com 21 caracteres.';
  EXCEPTION WHEN string_data_right_truncation THEN
    NULL;
  END;

  DELETE FROM public.atividades WHERE id = atividade;
  DELETE FROM public.drives WHERE id = drive;
  IF NOT EXISTS (SELECT FROM public.professores WHERE id = autor AND nome = nome_teste) THEN
    RAISE EXCEPTION 'Um nome com horário foi removido ou alterado.';
  END IF;

  SET CONSTRAINTS ALL DEFERRED;
  UPDATE public.grade_aulas SET autor_entrada = 'Outro ' || left(gen_random_uuid()::text, 8)
    WHERE id = aula.id;
  SET CONSTRAINTS ALL IMMEDIATE;
  IF EXISTS (SELECT FROM public.professores WHERE id = autor) THEN
    RAISE EXCEPTION 'O nome permaneceu sem nenhum vínculo.';
  END IF;
END;
$teste$;
ROLLBACK;
