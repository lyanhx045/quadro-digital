-- Reverter depois do servidor. Exportar as funções personalizadas antes de remover as colunas.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

DROP TRIGGER lembrar_prefixo_autor ON public.atividades;
DROP TRIGGER lembrar_prefixo_autor ON public.drives;
DROP TRIGGER lembrar_prefixo_autor ON public.grade_aulas;
DROP FUNCTION quadro_interno.lembrar_prefixo_autor();
ALTER TABLE public.atividades DROP COLUMN prefixo_autor;
ALTER TABLE public.drives DROP COLUMN prefixo_autor;
ALTER TABLE public.grade_aulas DROP COLUMN prefixo_autor;
ALTER TABLE public.professores DROP COLUMN ultimo_prefixo;
NOTIFY pgrst, 'reload schema';
