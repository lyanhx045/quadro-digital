-- Reverter apenas depois de retirar a versão do servidor que envia autor_entrada.
-- Preserva os vínculos e nomes atuais. Não restaura nomes apagados no passo 09.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

DROP TRIGGER limpar_autor_sem_uso ON public.professores;
DROP TRIGGER limpar_autor_sem_uso ON public.atividades;
DROP TRIGGER limpar_autor_sem_uso ON public.drives;
DROP TRIGGER limpar_autor_sem_uso ON public.grade_aulas;
DROP TRIGGER vincular_autor ON public.atividades;
DROP TRIGGER vincular_autor ON public.drives;
DROP TRIGGER vincular_autor ON public.grade_aulas;
DROP FUNCTION quadro_interno.limpar_autor_sem_uso();
DROP FUNCTION quadro_interno.autor_em_uso(bigint);
DROP FUNCTION quadro_interno.vincular_autor();
DROP FUNCTION quadro_interno.chave_autor(text);
ALTER TABLE public.atividades DROP COLUMN autor_entrada;
ALTER TABLE public.drives DROP COLUMN autor_entrada;
ALTER TABLE public.grade_aulas DROP COLUMN autor_entrada;
COMMENT ON TABLE public.professores IS 'Professores compartilhados. Ativo controla a oferta em novos cadastros.';
NOTIFY pgrst, 'reload schema';
