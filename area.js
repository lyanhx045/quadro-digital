// Atividades, horários e drives conservam a área original mesmo quando ela recebe outro nome.
(() => {
  'use strict';

  const nomes = ['INTEGRADO', 'MATEMÁTICA', 'ITINERÁRIO', 'LINGUAGENS', 'HUMANAS', 'NATUREZA', 'EXTRA'];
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

  function pintar(el, cores) {
    const [principal, ...outras] = cores.filter(Boolean);
    if (principal) {
      const canais = seletorCor.canais(principal);
      el.style.setProperty('--cor-extra', canais ? canais.join(',') : 'var(' + variavelTom(principal) + ')');
    } else el.style.removeProperty('--cor-extra');
    el.toggleAttribute('data-cores-extra', outras.length > 0);
    if (outras.length) el.style.setProperty('--faixa-extra', 'linear-gradient(90deg, rgb(var(--cor-extra)), ' + outras.join(', ') + ')');
    else el.style.removeProperty('--faixa-extra');
  }

  function valores(campo) {
    return {nome_area: campo?.dataset.nomeArea || '', cor_area: campo?.dataset.corArea || ''};
  }

  function criarBuscaAreas(atividades) {
    const usos = new Map();
    const sala = Number(window._salaAtual?.id);
    for (const item of atividades) {
      if (Number(item.sala_id) !== sala || item.rascunho || String(item.id).startsWith('guia-')) continue;
      const nome = maiusculas(item.nome_area?.trim() || item.area || '').trim().replace(/\s+/g, ' ').normalize('NFC');
      if (!nome) continue;
      const chave = normalizarTexto(nome);
      const area = usos.get(chave) || {nome, chave, total: 0};
      area.total++;
      usos.set(chave, area);
    }
    const opcoes = [...usos.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
    // Um nome já completo tem precedência sobre outros que começam com ele.
    return busca => usos.has(busca) ? '' : opcoes.find(area => area.chave.startsWith(busca))?.nome;
  }

  function sugerirArea(campo) {
    const editor = campo.parentElement;
    const dica = editor.querySelector('.texto-sugestao');
    let dados, buscar, sugestao = '', digitando = false;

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
      if (dados !== todosDados) {
        dados = todosDados;
        buscar = criarBuscaAreas(dados);
      } else if (editor.dataset.trecho === valor) return;
      const trecho = valor.trimStart().replace(/\s+/g, ' ').normalize('NFC');
      const busca = normalizarTexto(trecho) + (trecho.endsWith(' ') ? ' ' : '');
      const nome = busca && buscar(busca);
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
    seletorCor.escolherArea(origem, {
      inicial: seletorCor.canais(cor) || getComputedStyle(origem).getPropertyValue(variavelTom(cor)).split(',').map(Number),
      adicionais,
      antes: '<input id="area-nome" type="text" aria-label="Nome da área extra" placeholder="EXTRA" autocomplete="off" spellcheck="false" autocapitalize="characters" enterkeyhint="done">',
      preparar(dlg) {
        const nome = dlg.querySelector('#area-nome');
        nome.value = valoresAtuais.nome_area;
        editarNome(nome);
        nome.addEventListener('keydown', e => {
          if (e.isComposing || e.key !== 'Enter') return;
          e.preventDefault();
          dlg.querySelector('.dt-aplicar').click();
        });
      },
      visualizar(cores, dlg) {
        pintar(dlg, cores);
      },
      aplicar(cores, dlg) {
        salvar(maiusculas(dlg.querySelector('#area-nome').value).trim(), serializar(cores));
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
      trocarPalavraEditor(campo, campo.value, seletor.valueAsNumber);
    }
    function posicionar() {
      const indice = seletor.valueAsNumber;
      const fracao = indice / Number(seletor.max);
      const integrado = areaSelecionada === 'INTEGRADO';
      const cor = 'var(--cor-' + normalizarTexto(areaSelecionada) + ')';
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
      trocarPalavraEditor(campo, campo.dataset.nomeArea || areaSelecionada, indice);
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
        seletor.title = 'Personalizar área extra';
      } else {
        seletor.removeAttribute('aria-haspopup');
        seletor.removeAttribute('aria-description');
        seletor.removeAttribute('title');
      }
    }
    function abrirExtra() {
      if (padrao() !== 'EXTRA') return;
      escolherExtra(seletor, valores(campo), (nome, cor) => {
        pararAnimacao();
        configurarCor(cor);
        mostrar(nome);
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
    campo.addEventListener('focus', () => {
      pararAnimacao();
      anterior = campo.dataset.nomeArea;
      mostrar(anterior);
    });
    editarNome(campo, nome => { campo.dataset.nomeArea = nome === padrao() ? '' : nome; });
    if (!material) sugerirArea(campo);
    campo.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') mostrar(anterior);
      campo.blur();
    });
    campo.addEventListener('blur', () => mostrar(campo.dataset.nomeArea));
  }

  function rotular(card, item) {
    pintar(card, item.cor_area ? lerCores(item.cor_area) : []);
    if (!item.nome_area) return;
    const texto = document.createElement('span');
    texto.className = 'nome-area-personalizado';
    texto.textContent = texto.title = maiusculas(item.nome_area);
    texto.style.setProperty('--letras-area', texto.textContent.length);
    card.querySelector('.card-materia')?.replaceChildren(texto);
  }

  function rotularMaterial(elemento, item) {
    const nome = maiusculas(item.nome_area || item.area || '—');
    const titulo = elemento.querySelector('.area-drive h2');
    if (titulo) titulo.textContent = titulo.title = nome;
    else elemento.title = nome;
    if (normalizarTexto(item.area) === 'extra') pintar(elemento, lerCores(item.cor_area));
  }

  function lerCatalogo(codigos) {
    // A posição pode mudar no catálogo, mas o código salvo é permanente.
    if (codigos.length === nomes.length && nomes.every(nome => codigos.includes(nome))) {
      nomes.splice(0, nomes.length, ...codigos);
    }
  }
  window.areaAtividade = {nomes, lerCatalogo, instalar, valores, rotular, rotularMaterial};
})();
