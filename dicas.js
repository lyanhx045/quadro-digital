(() => {
  // Só os controles marcados têm dica. O rótulo acessível pode ser mais detalhado.
  const titulos = '.card-atividade .card-titulo, .confirmacao-link-atividade .texto-acessar-confirmacao > h2';
  const diaCalendario = '.grade-dias-mes > li[data-data-completa]:not(.inativo)';
  const seletor = [titulos, diaCalendario, '[data-dica]', '[data-dica-corte]', '.editor-cal-btn[aria-label]', '[data-cfg-idx]', '#indicator'].join(', ');
  const placa = document.createElement('div');
  placa.id = 'dica-quadro';
  placa.setAttribute('aria-hidden', 'true');
  const legenda = document.createElement('span');
  placa.append(legenda);
  const camadaNativa = typeof placa.showPopover === 'function';
  if (camadaNativa) placa.popover = 'manual';

  let origem = null;
  let espera = null;
  let relogio = null;
  let x, y;

  function alvo(elemento) {
    return elemento instanceof Element ? elemento.closest(seletor) : null;
  }

  function atualizarHora() {
    const agora = new Date();
    const hoje = formatarDataParaComparacao(agora.getDate(), agora.getMonth(), agora.getFullYear());
    // a grade pode continuar aberta depois da meia-noite.
    if (!origem?.isConnected || origem.dataset.dataCompleta !== hoje || !origem.matches(':hover')) {
      sair();
      return false;
    }
    legenda.textContent = agora.toTimeString().slice(0, 8);
    relogio = setTimeout(atualizarHora, 1000 - agora.getMilliseconds());
    return true;
  }

  function textoDica(el) {
    if (el.hasAttribute('data-dica-corte')) {
      if (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight) return '';
      return el.textContent.trim();
    }
    // Os valores de atividades, arquivos e cargos conservam a grafia de origem.
    if (el.matches(titulos)) return el.textContent.trim();
    return el.dataset.dica || el.getAttribute('aria-label')?.toLocaleLowerCase('pt-BR');
  }

  function aplicarCores(el) {
    // Alguns rótulos usam o próprio fundo como tinta, inclusive em degradê.
    const amostra = el.closest('.area-drive, .baner-plataforma, .aula-span, .confirmacao-link-atividade .texto-acessar-confirmacao > h2');
    const estilo = getComputedStyle(amostra || el);
    const cor = amostra ? estilo.backgroundColor : estilo.getPropertyValue('--tinta-dica');
    const faixa = amostra ? estilo.backgroundImage : estilo.getPropertyValue('--faixa-dica').trim();
    placa.style.color = cor.trim();
    legenda.style.backgroundImage = faixa;
    placa.toggleAttribute('data-faixa', !!faixa && faixa !== 'none');
    placa.toggleAttribute('data-ativo', el.matches('.active, .ativo, .senha-aberta, [aria-pressed="true"]'));
  }

  // acompanha o ciclo da própria célula, mesmo quando a dica abre no meio dele.
  const acompanharTipo = new MutationObserver(() => {
    if (origem?.isConnected) aplicarCores(origem);
  });

  function posicionar() {
    const { width, height } = placa.getBoundingClientRect();
    const topo = y + 15 + height > innerHeight ? y - height : y + 15;
    placa.style.left = Math.max(0, Math.min(x + 10, innerWidth - width)) + 'px';
    placa.style.top = Math.max(0, topo) + 'px';
  }

  function mostrar() {
    espera = null;
    if (document.hidden || !origem?.isConnected || alvo(document.elementFromPoint(x, y)) !== origem) return;
    const el = origem.id === 'indicator' ? document.querySelector('.nav-btn.active') : origem;
    if (!el || el.matches(':disabled, [aria-disabled="true"]') || el.closest('[inert], #guia-sala')) return;
    const mostrarHora = el.matches(diaCalendario);
    if (mostrarHora) {
      if (!atualizarHora()) return;
      acompanharTipo.observe(el, { attributeFilter: ['class'] });
    } else {
      const texto = textoDica(el);
      if (!texto) return;
      legenda.textContent = texto;
    }
    placa.toggleAttribute('data-relogio', mostrarHora);
    aplicarCores(el);
    // O popover manual fica acima dos diálogos sem interferir no foco ou nos cliques.
    const raiz = camadaNativa ? document.body : origem.closest('dialog[open]') || document.body;
    raiz.append(placa);
    if (camadaNativa) placa.showPopover();
    posicionar();
  }

  function dispensar() {
    clearTimeout(espera);
    clearTimeout(relogio);
    acompanharTipo.disconnect();
    espera = relogio = null;
    placa.remove();
  }

  function sair() {
    dispensar();
    origem = null;
  }

  // A entrada identifica o alvo. Só o movimento real de mouse inicia a espera.
  document.addEventListener('pointerover', e => {
    const proximo = e.pointerType === 'mouse' && !e.buttons ? alvo(e.target) : null;
    if (origem === proximo) return;
    sair();
    origem = proximo;
    if (origem) x = y = undefined;
  }, true);

  document.addEventListener('pointermove', e => {
    if (!origem || e.pointerType !== 'mouse' || e.buttons) return;
    // Depois de aparecer ou ser dispensada, fica fixa até sair do controle.
    if (x !== undefined && (espera === null || (x === e.clientX && y === e.clientY))) return;
    x = e.clientX;
    y = e.clientY;
    clearTimeout(espera);
    espera = setTimeout(mostrar, 500);
  }, { capture: true, passive: true });

  document.addEventListener('pointerout', e => {
    if (origem && !origem.contains(e.relatedTarget)) sair();
  }, true);
  document.addEventListener('pointercancel', sair, true);
  document.addEventListener('pointerdown', dispensar, true);
  document.addEventListener('keydown', dispensar, true);
  document.addEventListener('wheel', dispensar, { capture: true, passive: true });
  document.addEventListener('scroll', dispensar, true);
  document.addEventListener('visibilitychange', sair);
  window.addEventListener('blur', sair);
  window.addEventListener('resize', sair);
})();
