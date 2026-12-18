// catálogo por sala compartilhado pelos cards, menções e links diretos.
window.plataformas = (() => {
  let catalogo;
  const listar = () => catalogo?.sala === window._salaAtual?.id ? catalogo?.itens || [] : [];
  const buscar = id => listar().find(item => item.id === id);

  async function carregar(atualizar = false) {
    const sala = window._salaAtual?.id;
    if (!sala) return [];
    if (catalogo?.sala !== sala) catalogo = {sala};
    const atual = catalogo;
    if (atual.pendente) return atual.pendente;
    if (!atualizar && atual.itens) return atual.itens;
    atual.pendente = fetch('/api/plataformas?sala_id=' + encodeURIComponent(sala))
      .then(resposta => {
        if (!resposta.ok) throw Error('falha ao carregar as plataformas');
        return resposta.json();
      })
      .then(itens => {
        if (catalogo !== atual || sala !== window._salaAtual?.id) return [];
        atual.itens = itens;
        return itens;
      })
      .catch(() => null)
      .finally(() => { atual.pendente = null; });
    return atual.pendente;
  }

  function acessar(item) {
    if (item && linkDriveValido(item.link)) _exibirConfirmacaoAcessarPlataforma(item.link, item.nome, item.id);
  }

  function criarCard(item) {
    const card = document.createElement('div');
    card.className = 'card-plataforma ' + normalizarTexto(item.area);
    card.id = item.id;
    if (item.arquivado) {
      card.classList.add('material-arquivado');
      card.setAttribute('aria-description', 'arquivada');
    }
    habilitarBotao(card, item.nome);
    card.innerHTML = '<div class="baner-plataforma"><h2 data-dica-corte></h2></div>' +
      '<div class="dados-plataforma"><h2 data-dica-corte></h2><div class="pontos-material" aria-hidden="true"><span></span><span></span><span></span><span></span></div></div>';
    card.querySelector('.dados-plataforma h2').textContent = item.descricao || new URL(item.link).hostname;
    window.areaAtividade.rotularMaterial(card, item);
    card.addEventListener('click', e => {
      e.stopPropagation();
      const modo = sessao ? modoEditorMaterialDrive : 'nenhum';
      if (modo === 'nenhum') return acessar(item);
      _ativarModoEditorMaterial('plataforma', modo);
      if (modo === 'editar') _abrirModalDrive(item, false, true);
      if (modo === 'apagar') _exibirConfirmacaoApagarDrive(item.id, item.nome, card, true);
    });
    return card;
  }

  function renderizar(lista, itens) {
    if (!lista?.isConnected) return;
    if (!itens?.length) {
      const aviso = document.createElement(itens ? 'p' : 'button');
      aviso.className = 'mensagem-vazia-drive';
      aviso.textContent = itens ? 'nenhuma plataforma' : 'tentar carregar de novo';
      if (!itens) aviso.addEventListener('click', () => abrir(lista));
      lista.replaceChildren(aviso);
      return;
    }
    lista.replaceChildren(...ordenarMateriais(itens).map(criarCard));
  }

  async function abrir(lista = document.getElementById('lista-plataformas')) {
    if (!lista) return;
    const sala = window._salaAtual?.id;
    lista.setAttribute('aria-busy', 'true');
    if (!lista.childElementCount) lista.innerHTML = _criarIconeCarregandoHTML();
    const itens = await carregar(true);
    lista.removeAttribute('aria-busy');
    if (sala === window._salaAtual?.id) renderizar(lista, itens);
  }

  // aplicar a resposta da própria gravação evita recarregar a lista inteira.
  function aplicar(item, remover = false) {
    const lista = document.getElementById('lista-plataformas');
    if (catalogo?.sala !== window._salaAtual?.id || !catalogo?.itens) {
      if (lista) abrir(lista);
      return;
    }
    const itens = catalogo.itens;
    const posicao = itens.findIndex(p => p.id === item.id);
    const anterior = document.getElementById(item.id);
    if (remover) {
      if (posicao !== -1) itens.splice(posicao, 1);
      anterior?.remove();
      if (!itens.length) renderizar(lista, itens);
      return;
    }
    if (posicao === -1) itens.push(item);
    else itens[posicao] = item;
    if (!lista) return;
    if (itens.length === 1 || !lista.querySelector('.card-plataforma')) {
      renderizar(lista, itens);
      return;
    }
    // Atualiza só o card salvo, inclusive quando muda de grupo.
    const ordem = ordenarMateriais(itens);
    const seguinte = ordem[ordem.indexOf(item) + 1];
    const novo = criarCard(item);
    anterior?.remove();
    lista.insertBefore(novo, seguinte ? document.getElementById(seguinte.id) : null);
    mostrarMaterialSalvo(novo);
  }
  return {listar, buscar, carregar, abrir, aplicar, acessar};
})();
