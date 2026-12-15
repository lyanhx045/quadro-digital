SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- Usar com o servidor anterior. O nome completo e os vínculos permanecem.
ALTER TABLE public.tipos_atividade DROP COLUMN nome_curto;

NOTIFY pgrst, 'reload schema';
