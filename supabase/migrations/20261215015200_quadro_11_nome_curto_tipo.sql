SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- Os tipos anteriores usam o nome completo até a primeira edição.
ALTER TABLE public.tipos_atividade
  ADD COLUMN nome_curto text CHECK (
    nome_curto IS NULL OR (
      nome_curto = btrim(nome_curto) AND nome_curto ~ '[^[:space:]]'
      AND char_length(nome_curto) <= 8 AND char_length(nome) <= 20
    )
  );
GRANT UPDATE (nome_curto) ON public.tipos_atividade TO service_role;
COMMENT ON COLUMN public.tipos_atividade.nome_curto IS
  'Etiqueta dos cards e notificações. Se nulo, mantém o nome original do tipo.';

NOTIFY pgrst, 'reload schema';
