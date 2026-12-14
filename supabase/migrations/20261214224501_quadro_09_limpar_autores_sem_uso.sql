-- Após o passo 08. São removidos somente os nomes sem uso em nenhuma turma.
-- A limpeza dos nomes não tem reversão sem um backup anterior à migração.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- Esperar vínculos em gravação e conferir de novo antes de remover cada candidato.
DO $limpar$
DECLARE
  autor bigint;
BEGIN
  FOR autor IN SELECT id FROM public.professores
                WHERE NOT quadro_interno.autor_em_uso(id) ORDER BY id FOR UPDATE
  LOOP
    IF NOT quadro_interno.autor_em_uso(autor) THEN
      DELETE FROM public.professores WHERE id = autor;
    END IF;
  END LOOP;
END;
$limpar$;
