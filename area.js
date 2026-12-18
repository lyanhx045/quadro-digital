// Atividades, horários e drives conservam a área original mesmo quando ela recebe outro nome.
(() => {
  'use strict';

  const materias = ['MATEMÁTICA', 'ITINERÁRIO', 'LINGUAGENS', 'HUMANAS', 'NATUREZA'];
  const bases = ['INTEGRADO', ...materias];
  const nomes = [...bases, 'EXTRA'];
  const maiusculas = texto => texto.toLocaleUpperCase('pt-BR');
  const seletorCor = window.corPersonalizada;
  // A primeira posição também aceita os nomes da paleta das atividades antigas.
  function lerCores(valor) {
    const [primeira, ...outras] = String(valor || '').split(',',4);
    const principal = nomesTons.includes(primeira) || seletorCor.canais(primeira) ? primeira : 'cinza';
    return [principal, ...outras.map(cor => seletorCor.canais(cor) ? cor : '')];
  }
  // Guarda as posições vazias entre cores, mantendo o formato antigo para uma só.
  const serializar = cores => cores.join(',').replace(/,+$/, '');
  const variavelTom = cor => '--tom-' + cor + '-claro';
  const variavelArea = area => '--cor-' + normalizarTexto(area);

  function coresDaBase(area, origem) {
    const estilo = getComputedStyle(origem);
    const cores = area === 'INTEGRADO' ? materias : [area];
    return cores.map(nome => seletorCor.hex(estilo.getPropertyValue(variavelArea(nome)).split(',').map(Number)));
  }

  function canaisDaCor(cor) {
    return seletorCor.canais(cor)?.join(',') || 'var(' + variavelTom(cor) + ')';
  }

  function canaisDaPaleta(valor) {
    return lerCores(valor).filter(Boolean).map(canaisDaCor);
  }

  function pintar(el, cores) {
    const [principal, ...outras] = cores.filter(Boolean);
    if (principal) el.style.setProperty('--cor-extra', canaisDaCor(principal));
    else el.style.removeProperty('--cor-extra');
    el.toggleAttribute('data-cores-extra', outras.length > 0);
    if (outras.length) el.style.setProperty('--faixa-extra', 'linear-gradient(90deg, rgb(var(--cor-extra)), ' + outras.join(', ') + ')');
    else el.style.removeProperty('--faixa-extra');
    return outras.length ? ['rgb(var(--cor-extra))', ...outras] : [];
  }

  function valores(campo) {
    return {nome_area: campo?.dataset.nomeArea || '', cor_area: campo?.dataset.corArea || ''};
  }

  const nomeArea = texto => maiusculas(texto).trim().replace(/\s+/g, ' ').normalize('NFC');
  let catalogo;
  function areasDaTurma() {
    const sala = Number(window._salaAtual?.id);
    if (catalogo?.sala === sala && catalogo.dados === todosDados) return catalogo;
    const armazenamento = 'areas-extras-v1-' + sala;
    const usos = new Map();
    const locais = new Map();
    let opcoes;

    function registrar(nome, cor, instante, tipo) {
      if (!nome) return;
      const chave = normalizarTexto(nome);
      const area = usos.get(chave) || {nome, chave, total: 0, porTipo: Object.create(null)};
      // Cada atividade publicada conta uma vez, inclusive períodos e recorrências.
      if (tipo) {
        const id = normalizarTexto(tipo);
        area.total++;
        area.porTipo[id] = (area.porTipo[id] || 0) + 1;
      }
      if (cor && (!area.cor || instante >= area.instante)) {
        area.nome = nome;
        area.cor = cor;
        area.instante = instante;
      }
      usos.set(chave, area);
      opcoes = null;
    }
    // A matéria padrão guarda o código da área, mesmo quando recebe um apelido.
    // Só Extra traz cores próprias. As bases também existem em turmas novas.
    for (const base of bases) registrar(base, base, 0);
    for (const item of todosDados) {
      if (Number(item.sala_id) !== sala || item.rascunho || String(item.id).startsWith('guia-')) continue;
      const nome = nomeArea(item.nome_area?.trim() || item.area || '');
      const cor = bases.includes(item.area) ? item.area : item.nome_area && item.cor_area;
      registrar(nome, cor, Date.parse(item.atualizado_em || item.criado_em) || 0, item.tipo);
    }
    // Aplicar também lembra a escolha antes da primeira postagem. Cancelar não grava.
    try {
      const salvas = JSON.parse(localStorage.getItem(armazenamento) || '[]');
      for (const item of salvas) {
        if (typeof item?.nome !== 'string' || typeof item.cor !== 'string' || !Number.isFinite(item.instante)) continue;
        const nome = nomeArea(item.nome);
        locais.set(normalizarTexto(nome), item);
        registrar(nome, item.cor, item.instante);
      }
    } catch { /* O histórico de atividades funciona mesmo sem armazenamento local. */ }
    catalogo = {
      sala, dados: todosDados, armazenamento,
      porTipo: chave => usos.get(chave)?.porTipo,
      sugerir(busca) {
        if (usos.has(busca)) return '';
        opcoes ??= [...usos.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
        return opcoes.find(area => area.chave.startsWith(busca))?.nome;
      },
      paleta(chave) {
        const cor = usos.get(chave)?.cor;
        if (!cor) return '';
        if (bases.includes(cor)) return cor;
        const cores = lerCores(cor);
        return seletorCor.canais(cores[0]) ? serializar(cores) : '';
      },
      lembrar(nome, cor) {
        if (!sala || !nome || nome === 'EXTRA') return;
        const instante = Date.now();
        locais.set(normalizarTexto(nome), {nome, cor, instante});
        registrar(nome, cor, instante);
        try { localStorage.setItem(armazenamento, JSON.stringify([...locais.values()])); } catch {}
      }
    };
    return catalogo;
  }
  window.addEventListener('storage', e => {
    if (!e.key || e.key === catalogo?.armazenamento) catalogo = null;
  });

  function usosPorTipo(formulario) {
    // O nome visível pode estar animando. Use a mesma área que será enviada.
    const nome = valores(formulario.querySelector('#texto-materia')).nome_area
      || nomes[formulario.elements.deslizador.valueAsNumber];
    return areasDaTurma().porTipo(normalizarTexto(nomeArea(nome)));
  }

  // Só troca ao reconhecer um nome completo. Ao continuar digitando, restaura
  // a escolha anterior se a pessoa ainda não ajustou a paleta sugerida.
  function sugerirPaleta(ler, aplicar, resolver = valor => valor) {
    let ultimaChave, original, sugerida;
    return nome => {
      const chave = normalizarTexto(nomeArea(nome));
      if (ultimaChave === chave) return;
      ultimaChave = chave;
      const atual = ler();
      if (atual !== sugerida) sugerida = null;
      const cor = resolver(areasDaTurma().paleta(chave), sugerida ? original : atual);
      if (cor) {
        if (!sugerida) original = atual;
        if (cor !== atual) aplicar(cor);
        sugerida = cor;
      } else if (sugerida) {
        aplicar(original);
        sugerida = null;
      }
    };
  }

  function sugerirArea(campo) {
    const editor = campo.parentElement;
    const dica = editor.querySelector('.texto-sugestao');
    let areas, sugestao = '', digitando = false;

    function limpar() {
      if (!sugestao) return;
      sugestao = '';
      dica.textContent = '';
      editor.removeAttribute('data-trecho');
      editor.style.removeProperty('--letras-area');
      campo.removeAttribute('aria-description');
    }
    function atualizar() {
      const valor = campo.value;
      if (!digitando || !valor.trim() || document.activeElement !== campo || campo.selectionStart !== valor.length) {
        limpar();
        return;
      }
      const atuais = areasDaTurma();
      if (areas === atuais && editor.dataset.trecho === valor) return;
      areas = atuais;
      const trecho = valor.trimStart().replace(/\s+/g, ' ').normalize('NFC');
      const busca = normalizarTexto(trecho) + (trecho.endsWith(' ') ? ' ' : '');
      const nome = busca && areas.sugerir(busca);
      if (!nome) {
        limpar();
        return;
      }
      sugestao = nome;
      dica.textContent = sugestao.slice(trecho.length);
      editor.dataset.trecho = valor;
      editor.style.setProperty('--letras-area', valor.length + dica.textContent.length);
      campo.setAttribute('aria-description', 'Sugestão: ' + sugestao + '. Use Tab ou dois espaços para completar.');
      // Ao estreitar o campo, mantenha o cursor junto ao início da sugestão.
      campo.scrollLeft = campo.scrollWidth;
    }
    instalarAtalhosSugestao(campo, () => sugestao);
    campo.addEventListener('blur', () => {
      digitando = false;
      limpar();
    });
    campo.addEventListener('input', e => {
      digitando = !e.isComposing;
      atualizar();
    });
    campo.addEventListener('compositionend', () => { digitando = true; atualizar(); });
    campo.addEventListener('selectionchange', atualizar);
    campo.addEventListener('keydown', e => {
      if (!sugestao || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        digitando = false;
        limpar();
      }
    });
  }

  function editarNome(campo, aoEditar) {
    function atualizar() {
      const texto = campo.value;
      const valor = maiusculas(texto);
      if (texto !== valor) {
        const inicio = maiusculas(texto.slice(0, campo.selectionStart)).length;
        const fim = maiusculas(texto.slice(0, campo.selectionEnd)).length;
        const direcao = campo.selectionDirection;
        campo.value = valor;
        campo.setSelectionRange(inicio, fim, direcao);
      }
      campo.style.setProperty('--letras-area', valor.length || 1);
      aoEditar?.(valor.trim());
    }
    campo.addEventListener('input', e => { if (!e.isComposing) atualizar(); });
    campo.addEventListener('compositionend', atualizar);
    campo.addEventListener('focus', () => campo.select());
  }

  function escolherExtra(origem, valoresAtuais, salvar) {
    const [cor, ...adicionais] = lerCores(valoresAtuais.cor_area);
    let paletaAtual, baseSugerida;
    function resolverPaleta(valor, anterior) {
      baseSugerida = null;
      if (!bases.includes(valor)) return valor;
      const cores = coresDaBase(valor, origem);
      // A cor de uma matéria não apaga tons adicionais escolhidos neste painel.
      const extras = anterior.split(',').slice(1);
      if (cores.length === 1 && extras.length && serializar(extras) !== serializar(adicionais)) {
        return serializar([...cores, ...extras]);
      }
      // Integrado tem cinco tons. Nos quatro controles, o laranja fica na
      // transição do vermelho ao amarelo. Sem edição, mantemos os cinco tons.
      const editaveis = valor === 'INTEGRADO' ? cores.filter((_, i) => i !== 1) : cores;
      baseSugerida = {area: valor, cores, paleta: serializar(editaveis)};
      return baseSugerida.paleta;
    }
    seletorCor.escolherArea(origem, {
      inicial: seletorCor.canais(cor) || getComputedStyle(origem).getPropertyValue(variavelTom(cor)).split(',').map(Number),
      adicionais,
      antes: `<label class="editor-nome-area">
        <input id="area-nome" type="text" aria-label="Nome da área extra" aria-autocomplete="inline" placeholder="EXTRA" autocomplete="off" spellcheck="false" autocapitalize="characters" enterkeyhint="done">
        <span class="texto-sugestao" aria-hidden="true"></span>
      </label>`,
      preparar(dlg, validar, substituirPaleta) {
        const nome = dlg.querySelector('#area-nome');
        nome.value = valoresAtuais.nome_area;
        editarNome(nome, sugerirPaleta(() => serializar(paletaAtual), valor => substituirPaleta(lerCores(valor)), resolverPaleta));
        sugerirArea(nome);
        nome.addEventListener('keydown', e => {
          if (e.isComposing || e.key !== 'Enter') return;
          e.preventDefault();
          dlg.querySelector('.dt-aplicar').click();
        });
      },
      visualizar(cores, dlg) {
        paletaAtual = cores;
        pintar(dlg, baseSugerida && baseSugerida.paleta === serializar(cores) ? baseSugerida.cores : cores);
      },
      aplicar(cores, dlg) {
        const nome = nomeArea(dlg.querySelector('#area-nome').value);
        const paleta = serializar(cores);
        const base = baseSugerida?.paleta === paleta ? baseSugerida.area : null;
        salvar(nome, paleta, base);
        if (!base) areasDaTurma().lembrar(nome, paleta);
      }
    });
  }

  function instalar(linha, item) {
    const campo = linha.querySelector('input[type="text"]');
    const seletor = linha.querySelector('input[type="range"]');
    const trilha = linha.querySelector('[id$="-trilha"]');
    const bola = linha.querySelector('[id$="-bola"]');
    const material = linha.classList.contains('campo-disciplina');
    if (material) {
      linha.classList.add('seletor-inicializando');
      requestAnimationFrame(() => requestAnimationFrame(() => linha.classList.remove('seletor-inicializando')));
    }
    bola.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>';
    seletor.max = nomes.length - 1;
    const padrao = () => nomes[seletor.valueAsNumber];
    const indiceSalvo = nomes.findIndex(nome => normalizarTexto(nome) === normalizarTexto(item?.area));
    if (indiceSalvo >= 0) seletor.valueAsNumber = indiceSalvo;
    let areaSelecionada = padrao();
    let anterior;

    function pararAnimacao() {
      trocarPalavraEditor(campo, campo.value, seletor.valueAsNumber, false);
    }
    function posicionar(animarNome = true) {
      const indice = seletor.valueAsNumber;
      const fracao = indice / Number(seletor.max);
      const integrado = areaSelecionada === 'INTEGRADO';
      const cor = 'var(' + variavelArea(areaSelecionada) + ')';
      // A bolinha ocupa duas unidades de altura em ambos os controles.
      bola.style.left = 'calc(' + 100 * fracao + '% - ' + 2 * fracao + ' * var(--valor-vh))';
      trilha.style.background = 'rgb(' + cor + ')';
      trilha.style.outline = '3.75px solid rgb(' + cor + ')';
      if (!integrado || !trilha.style.getPropertyValue('--tom-area')) {
        trilha.style.setProperty('--tom-area', 'rgb(' + cor + ')');
        linha.style.setProperty('--tom-area', 'rgb(' + cor + ')');
      }
      linha.classList.toggle(material ? 'disciplina-integrado' : 'area-evento', integrado);
      campo.style.setProperty(material ? '--cor-texto-disciplina' : '--cor-texto-materia', cor);
      seletor.setAttribute('aria-valuetext', areaSelecionada);
      trocarPalavraEditor(campo, campo.dataset.nomeArea || areaSelecionada, indice, animarNome);
    }
    function mostrar(nome) {
      campo.dataset.nomeArea = nome === areaSelecionada ? '' : nome;
      campo.value = nome || areaSelecionada;
      campo.style.setProperty('--letras-area', campo.value.length || 1);
      campo.scrollLeft = 0;
    }
    function configurarCor(cor) {
      const extra = areaSelecionada === 'EXTRA';
      const cores = extra ? lerCores(cor) : [];
      linha.classList.toggle('area-extra', extra);
      campo.dataset.corArea = serializar(cores);
      pintar(linha, cores);
      if (extra) {
        seletor.setAttribute('aria-haspopup', 'dialog');
        seletor.setAttribute('aria-description', 'Toque no sinal de mais ou pressione Enter para editar a área extra.');
        seletor.dataset.dica = 'personalizar área extra';
      } else {
        seletor.removeAttribute('aria-haspopup');
        seletor.removeAttribute('aria-description');
        delete seletor.dataset.dica;
      }
    }
    function abrirExtra() {
      if (padrao() !== 'EXTRA') return;
      escolherExtra(seletor, valores(campo), (nome, cor, base) => {
        trocarArea(nomes.indexOf(base || 'EXTRA'), cor);
        mostrar(nome);
        campo.dispatchEvent(new Event('change', {bubbles:true}));
      });
    }
    configurarCor(item?.cor_area);
    mostrar(maiusculas(item?.nome_area || '').trim());
    posicionar();
    // A edição também dispara input ao carregar a posição que já estava salva.
    seletor.addEventListener('input', () => {
      const area = padrao();
      if (area === areaSelecionada) return;
      areaSelecionada = area;
      campo.dataset.nomeArea = '';
      configurarCor();
      posicionar();
    });
    // Deixa o arraste terminar antes de abrir. O clique também reabre na mesma posição.
    seletor.addEventListener('change', abrirExtra);
    seletor.addEventListener('click', abrirExtra);
    // No celular, tocar no polegar do range sem mudar o valor não gera click nem change.
    seletor.addEventListener('pointerup', e => {
      if (e.pointerType === 'touch' && e.isPrimary) abrirExtra();
    });
    seletor.addEventListener('keydown', e => {
      if (padrao() !== 'EXTRA' || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      abrirExtra();
    });
    function trocarArea(indice, cor) {
      seletor.valueAsNumber = indice;
      areaSelecionada = padrao();
      configurarCor(cor);
      posicionar(false);
    }
    let completarPaleta;
    campo.addEventListener('focus', () => {
      pararAnimacao();
      anterior = {nome: campo.dataset.nomeArea, indice: seletor.valueAsNumber, cor: campo.dataset.corArea};
      mostrar(anterior.nome);
      if (material && padrao() !== 'EXTRA') return;
      completarPaleta = sugerirPaleta(
        () => campo.dataset.corArea || areaSelecionada,
        valor => trocarArea(nomes.indexOf(bases.includes(valor) ? valor : 'EXTRA'), valor)
      );
    });
    editarNome(campo, nome => {
      completarPaleta?.(nome);
      campo.dataset.nomeArea = nome === padrao() ? '' : nome;
    });
    if (!material) sugerirArea(campo);
    campo.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        trocarArea(anterior.indice, anterior.cor);
        mostrar(anterior.nome);
        campo.dispatchEvent(new Event('change', {bubbles:true}));
      }
      campo.blur();
    });
    campo.addEventListener('blur', () => {
      completarPaleta = null;
      mostrar(campo.dataset.nomeArea);
    });
    // Restaurar a paleta escolhida não deve disparar uma nova sugestão de cor.
    return ({area, nome_area, cor_area}) => {
      trocarArea(nomes.indexOf(area), cor_area);
      mostrar(nome_area);
    };
  }

  function rotular(card, item) {
    const cores = pintar(card, item.cor_area ? lerCores(item.cor_area) : []);
    window.paletaCard.aplicar(card, card.classList.contains('integrado') ? window.paletaCard.integrado : cores);
    if (!item.nome_area) return;
    const texto = document.createElement('span');
    texto.className = 'nome-area-personalizado';
    texto.textContent = maiusculas(item.nome_area);
    texto.dataset.dicaCorte = '';
    texto.style.setProperty('--letras-area', texto.textContent.length);
    card.querySelector('.card-materia')?.replaceChildren(texto);
  }

  function rotularMaterial(elemento, item) {
    const nome = maiusculas(item.nome_area || item.area || '—');
    const banner = elemento.querySelector('.area-drive, .baner-plataforma');
    const titulo = banner?.querySelector('h2');
    if (titulo) {
      titulo.textContent = elemento.classList.contains('card-plataforma') ? maiusculas(item.nome) : nome;
      titulo.dataset.dicaCorte = '';
    }
    else elemento.dataset.dica = nome;
    const area = normalizarTexto(item.area);
    const cores = pintar(elemento, area === 'extra' ? lerCores(item.cor_area) : []);
    if (banner) window.paletaCard.aplicarBanner(banner, area === 'integrado' ? window.paletaCard.integrado : cores);
  }

  function lerCatalogo(codigos) {
    // A posição pode mudar no catálogo, mas o código salvo é permanente.
    if (codigos.length === nomes.length && nomes.every(nome => codigos.includes(nome))) {
      nomes.splice(0, nomes.length, ...codigos);
    }
  }
  window.areaAtividade = {nomes, lerCatalogo, instalar, valores, usosPorTipo, rotular, rotularMaterial, canaisDaPaleta};
})();
