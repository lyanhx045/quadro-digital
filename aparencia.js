// Seletor compartilhado. Só Aparência salva uma cor nas configurações do tema.
window.corPersonalizada = (() => {
  'use strict';

  const raiz = document.documentElement;
  const chave = 'cfg-cor-personalizada';
  const linear = Array.from({length: 256}, (_, i) => {
    const c = i/255;
    return c <= .04045 ? c/12.92 : ((c+.055)/1.055) ** 2.4;
  });
  const limitar = n => Math.min(1, Math.max(0, n));
  const hex = rgb => '#' + rgb.map(n => Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
  const rgb = codigo => codigo.match(/[\da-f]{2}/ig).map(par => parseInt(par,16));
  const valido = codigo => /^#[\da-f]{6}$/i.test(codigo);
  let salvo = '';
  let segundaSalva = '';
  let tons;

  function mediaAtual() {
    const estilo = getComputedStyle(raiz);
    const ler = tom => estilo.getPropertyValue('--cor-principal-' + tom).split(',').map(Number);
    const escuro = ler('escuro'), claro = ler('claro');
    return claro.map((v, i) => Math.round((v + escuro[i]) / 2));
  }

  // Os mesmos desvios usados no tema também definem a borda superior do mapa.
  const desvio = v => Math.ceil(v / 8);
  const maisClaro = v => v + desvio(v);
  const maisEscuro = v => v - desvio(v);
  // Tema e tipo compartilham a faixa que limita o mais claro dos dois tons do tema.
  const limitesTema = {min:115, max:204, luminancia:.25, projetar:maisClaro};
  // Os tons escolhidos separadamente já são as cores finais, sem desvio adicional.
  const limitesDupla = {...limitesTema, min:maisEscuro(limitesTema.min), projetar:v => v};
  const limitesArea = {min:60, max:250, luminancia:.55, projetar:v => v};

  function brilhoMaximo(h, s, faixa = limitesTema) {
    let inicio = faixa.min, fim = faixa.max;
    while (inicio < fim) {
      const meio = Math.ceil((inicio + fim) / 2);
      const [r,g,b] = paraRGB({h,s,v:meio/255}).map(faixa.projetar);
      const luminancia = .2126*linear[r] + .7152*linear[g] + .0722*linear[b];
      if (Math.max(r,g,b) <= faixa.max && luminancia <= faixa.luminancia) inicio = meio;
      else fim = meio - 1;
    }
    return inicio/255;
  }

  function definir(codigo, segunda = '') {
    const faixa = segunda ? limitesDupla : limitesTema;
    const base = paraRGB(paraHSV(rgb(codigo), 0, faixa));
    const claro = segunda ? base : base.map(maisClaro);
    const escuro = segunda ? paraRGB(paraHSV(rgb(segunda), 0, faixa)) : base.map(maisEscuro);
    const media = claro.map((v,i) => (v + escuro[i])/2);
    salvo = hex(base);
    segundaSalva = segunda ? hex(escuro) : '';
    tons = [escuro.join(','), claro.join(',')];
    raiz.style.setProperty('--tom-personalizado-escuro', tons[0]);
    raiz.style.setProperty('--tom-personalizado-claro', tons[1]);
    raiz.style.setProperty('--mais-personalizado', media[0]*.299 + media[1]*.587 + media[2]*.114 > 155 ? '#172431' : '#fff');
  }
  try {
    const anterior = localStorage.getItem(chave);
    if (valido(anterior)) definir(anterior);
    else if (anterior) {
      const par = JSON.parse(anterior);
      if (Array.isArray(par) && par.length === 2 && par.every(valido)) definir(...par);
    }
  } catch {}

  function paraHSV(canais, matiz = 0, faixa = limitesTema) {
    const [r,g,b] = canais.map(x => x/255);
    const maior = Math.max(r,g,b), delta = maior - Math.min(r,g,b);
    let h = matiz;
    if (delta) {
      const setor = maior === r ? (g-b)/delta : maior === g ? (b-r)/delta + 2 : (r-g)/delta + 4;
      h = (setor*60+360)%360;
    }
    const s = maior ? delta/maior : 0;
    const v = Math.max(faixa.min/255, Math.min(brilhoMaximo(h,s,faixa), maior));
    return {h,s,v};
  }

  function paraRGB({h,s,v}) {
    return [5,3,1].map(n => {
      const k = (n + h/60)%6;
      return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k,4-k,1))));
    });
  }

  function duracaoToque(e, superficie, vertical) {
    if (!e.isPrimary || e.button !== 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
    const r = superficie.querySelector('.cor-bola').getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width/2);
    const dy = vertical ? e.clientY - (r.top + r.height/2) : 0;
    const distancia = Math.hypot(dx,dy);
    return distancia < r.width ? 0 : Math.min(300,150 + distancia * .6);
  }

  const ordens = ['Primeira','Segunda','Terceira','Quarta'];
  function campoHex(i) {
    const ordem = ordens[i];
    const id = i === 0 ? 'cor-hex' : 'cor-hex-' + (i+1);
    const descricao = ordem + ' cor hexadecimal' + (i ? ' (opcional)' : '');
    const alvo = 'Ajustar ' + ordem.toLowerCase() + ' cor';
    return '<div class="cor-amostra">'+
      '<button type="button" class="cor-alvo" aria-label="' + alvo + '" aria-controls="' + id + '" data-dica="ajustar cor"></button>'+
      '<input id="' + id + '" type="text" aria-label="' + descricao + '" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="7" enterkeyhint="done"></div>';
  }

  function escolher(origem, {chavePainel, titulo, faixa, inicial, manterInicial = false, adicionais = [], antes = '', preparar, validar, visualizar, aplicar}) {
    if (document.querySelector('dialog.painel-atividade')) return;
    const tema = chavePainel === 'cor';
    let ativo = 0;
    const quantidade = {tipo: 1, cor: 2, area: 4}[chavePainel];
    const cores = Array.from({length: quantidade}, (_,i) => i && valido(adicionais[i-1]) ? adicionais[i-1] : '');
    const faixaAtual = () => tema && (ativo === 1 || cores[1]) ? limitesDupla : faixa;
    const minimo = () => faixaAtual().min/255;
    const teto = (h,s) => brilhoMaximo(h,s,faixaAtual());
    const camposHex = cores.map((_,i) => campoHex(i)).join('');
    const conteudo = antes +
      '<div class="cor-mapa" tabindex="0" role="group" aria-label="Saturação e brilho. Ajuste com as setas.">'+
      '<div id="cor-mapa-trilha" aria-hidden="true"></div>'+
      '<div class="cor-limites" aria-hidden="true"><div class="cor-bola"></div></div></div>'+
      '<div class="cor-trilho">'+
      '<div id="cor-matiz-trilha" aria-hidden="true"></div>'+
      '<div class="cor-bola" aria-hidden="true"></div>'+
      '<input id="cor-matiz" type="range" min="0" max="360" step="1" aria-label="Matiz"></div>'+
      '<div class="dt-rodape">'+camposHex+
      '<button type="button" class="dt-aplicar">Aplicar</button></div>';
    let hsv = paraHSV(inicial, 0, faixaAtual());
    const {dlg, abrir, fechar} = window.criarPainelAtividade(chavePainel,titulo,origem,conteudo,confirmar => {
      pararDeslizes(confirmar);
      if (!confirmar) return;
      const resultado = aplicar(cores, dlg);
      if (resultado instanceof Promise) {
        dlg.setAttribute('aria-busy', 'true');
        const painel = dlg.querySelector('.dt-painel');
        painel.inert = true;
        resultado.catch(erro => {
          console.error('Falha ao aplicar a cor', erro);
          return false;
        }).then(ok => {
          dlg.removeAttribute('aria-busy');
          painel.inert = false;
          if (ok) fechar();
        });
        return false;
      }
    });
    const mapa = dlg.querySelector('.cor-mapa');
    const limites = mapa.querySelector('.cor-limites');
    const matiz = dlg.querySelector('#cor-matiz');
    const campos = [...dlg.querySelectorAll('.cor-amostra input')];
    const alvos = dlg.querySelectorAll('.cor-alvo');
    const iconeFechar = dlg.querySelector('.dt-fechar .icone-fechar');
    const confirmar = dlg.querySelector('.dt-aplicar');
    let exibida;
    function pintarMapa(h, peso) {
      if (h === exibida?.h && peso === exibida.peso) return;
      // Ao entrar ou sair do cálculo automático, o intervalo de brilho também muda.
      const canalMin = faixa.min + (limitesDupla.min - faixa.min)*peso;
      const topo = Array.from({length:33}, (_,i) => {
        const s = i/32;
        const v = peso === 0 || peso === 1 ? teto(h,s)
          : (1-peso)*brilhoMaximo(h,s,faixa) + peso*brilhoMaximo(h,s,limitesDupla);
        return hex(paraRGB({h,s,v}));
      });
      topo[0] += ' var(--recuo-mapa)';
      topo[topo.length-1] += ' calc(100% - var(--recuo-mapa))';
      mapa.style.setProperty('--topo-cor', 'linear-gradient(to right,' + topo.join(',') + ')');
      mapa.style.setProperty('--base-cinza', hex([canalMin,canalMin,canalMin]));
      mapa.style.setProperty('--base-cor', hex(paraRGB({h,s:1,v:canalMin/255})));
    }

    const altura = () => (hsv.v - minimo()) / (teto(hsv.h,hsv.s) - minimo());
    const coordenadas = () => ({h:hsv.h, s:hsv.s, y:altura(), peso:Number(faixaAtual() === limitesDupla)});
    function mover({h = hsv.h, s = hsv.s, y = altura()}) {
      hsv = { h, s, v:minimo() + limitar(y)*(teto(h,s)-minimo()) };
      desenhar();
    }

    // O brilho permitido varia ao longo do mapa. Interpolamos a posição das
    // bolinhas e calculamos uma única cor nessa posição a cada quadro.
    const deslizes = new Map();
    const troca = 'troca-de-campo';
    let quadro = 0;
    function avancar(agora) {
      quadro = 0;
      if (!deslizes.size) return;
      const trocando = deslizes.has(troca);
      const posicao = {};
      for (const [controle, {de, para, inicio, duracao}] of deslizes) {
        const t = limitar((agora - inicio) / duracao);
        const progresso = trocando ? t*t*(3-2*t) : 1 - (1 - t) ** 3;
        for (const eixo in para) {
          posicao[eixo] = t === 1 ? para[eixo] : de[eixo] + (para[eixo] - de[eixo]) * progresso;
        }
        if (t === 1) deslizes.delete(controle);
      }
      // Trocar o alvo move apenas os seletores, sem gravar as cores intermediárias.
      if (trocando) exibirPosicao(posicao);
      else mover(posicao);
      if (deslizes.size) quadro = requestAnimationFrame(avancar);
    }
    function pararDeslizes(concluir) {
      cancelAnimationFrame(quadro);
      quadro = 0;
      if (concluir) avancar(Infinity);
      else deslizes.clear();
    }
    function deslocar(controle, para, duracao = 0, de = exibida) {
      deslizes.delete(troca);
      if (!duracao) {
        deslizes.delete(controle);
        if (controle === troca) exibirPosicao(para);
        else mover(para);
        return;
      }
      deslizes.set(controle, {de, para, inicio:performance.now(), duracao});
      if (!quadro) quadro = requestAnimationFrame(avancar);
    }

    function validarCampos() {
      confirmar.disabled = validar?.(dlg) === false || campos.some(campo => campo.hasAttribute('aria-invalid'));
      atualizarAcao(ativo);
    }
    function proximaCor() {
      return cores.findIndex((cor,i) => i > 0 && cor && !campos[i].hasAttribute('aria-invalid'));
    }
    function atualizarAcao(i) {
      const alvo = alvos[i];
      const remover = ativo === i && (i === 0 ? proximaCor() > 0 : Boolean(campos[i].value));
      if (alvo.hasAttribute('data-desativar') !== remover) {
        alvo.toggleAttribute('data-desativar', remover);
        const acao = remover ? 'Desativar ' : 'Ajustar ';
        alvo.setAttribute('aria-label', acao + ordens[i].toLowerCase() + ' cor');
        alvo.dataset.dica = remover ? 'desativar cor' : 'ajustar cor';
      }
    }
    // Uma posição vazia da área só passa a fazer parte do degradê ao ser editada.
    const corVisivel = i => cores[i] || (tema ? hex(rgb(cores[0]).map(maisEscuro)) : cores[0]);
    function atualizarAmostras() {
      dlg.style.setProperty('--cor-escolhida', corVisivel(ativo));
      campos.forEach((campo,i) => {
        campo.parentElement.style.setProperty('--cor-escolhida', corVisivel(i));
        campo.parentElement.classList.toggle('cor-vazia', !tema && !cores[i]);
      });
      visualizar?.(cores, dlg);
    }
    function exibirPosicao(posicao) {
      const {h,s,y,peso} = posicao;
      pintarMapa(h,peso);
      exibida = posicao;
      mapa.style.setProperty('--sat', s*100+'%');
      mapa.style.setProperty('--brilho', (1-y)*100+'%');
      matiz.value = h;
      matiz.parentNode.style.setProperty('--posicao-cor', h/360);
    }
    function desenhar(digitando = false, codigo = hex(paraRGB(hsv))) {
      cores[ativo] = codigo;
      const campo = campos[ativo];
      if (!digitando) campo.value = cores[ativo];
      campo.removeAttribute('aria-invalid');
      atualizarAmostras();
      exibirPosicao(coordenadas());
      validarCampos();
    }
    function apontar(e, duracao) {
      const r = limites.getBoundingClientRect();
      const s = limitar((e.clientX-r.left)/r.width);
      const y = limitar((r.bottom-e.clientY)/r.height);
      deslocar(mapa, {s,y}, duracao);
    }
    let toqueMapa;
    mapa.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !e.isPrimary) return;
      mapa.setPointerCapture(e.pointerId);
      toqueMapa = {x:e.clientX, y:e.clientY};
      apontar(e, duracaoToque(e, mapa, true));
    });
    mapa.addEventListener('pointermove', e => {
      if (!mapa.hasPointerCapture(e.pointerId)) return;
      if (deslizes.has(mapa) && Math.hypot(e.clientX-toqueMapa.x,e.clientY-toqueMapa.y) <= 2) return;
      apontar(e);
    });
    mapa.addEventListener('keydown', e => {
      const passo = e.shiftKey ? .1 : .01;
      if (e.key === 'ArrowLeft') deslocar(mapa, {s:limitar(hsv.s-passo)});
      else if (e.key === 'ArrowRight') deslocar(mapa, {s:limitar(hsv.s+passo)});
      else if (e.key === 'ArrowUp') deslocar(mapa, {y:altura()+passo});
      else if (e.key === 'ArrowDown') deslocar(mapa, {y:altura()-passo});
      else return;
      e.preventDefault();
    });
    // Só o primeiro evento do toque desliza. O arraste e as teclas são diretos.
    let tempoMatiz = 0;
    matiz.addEventListener('pointerdown', e => {
      tempoMatiz = duracaoToque(e, matiz.parentElement, false);
    });
    matiz.addEventListener('input', () => {
      deslocar(matiz, {h:matiz.valueAsNumber}, tempoMatiz);
      tempoMatiz = 0;
    });
    matiz.addEventListener('pointercancel', () => { tempoMatiz = 0; });
    matiz.addEventListener('keydown', () => { tempoMatiz = 0; });
    const posicoes = [];
    function marcarCampo() {
      alvos.forEach((alvo,i) => {
        const aberto = ativo === i || (tema && i === 0);
        alvo.setAttribute('aria-pressed', String(ativo === i));
        if (!tema || i !== 0) alvo.setAttribute('aria-expanded', String(aberto));
        campos[i].disabled = !aberto;
        atualizarAcao(i);
      });
    }
    function deslizarAteCampo(de) {
      atualizarAmostras();
      const para = coordenadas();
      const distancia = Math.max(Math.abs(de.h-para.h)/360, Math.hypot(de.s-para.s, de.y-para.y), Math.abs(de.peso-para.peso)*.4);
      const imediato = distancia < .002 || matchMedia('(prefers-reduced-motion: reduce)').matches;
      deslocar(troca, para, imediato ? 0 : Math.min(320, 180 + 150*distancia), de);
    }
    function posicaoCampo(i) {
      const anterior = posicoes[i];
      const cor = corVisivel(i);
      return anterior && hex(paraRGB(anterior)) === cor ? anterior : paraHSV(rgb(cor), 0, faixaAtual());
    }
    function selecionarCampo(i) {
      if (ativo === i && deslizes.has(troca)) return;
      const de = exibida;
      pararDeslizes(!deslizes.has(troca));
      if (ativo === i) {
        exibirPosicao(coordenadas());
        return;
      }
      // Conservar a matiz do cinza e a posição exata, inclusive no extremo 360°.
      posicoes[ativo] = hsv;
      ativo = i;
      marcarCampo();
      hsv = posicaoCampo(i);
      deslizarAteCampo(de);
    }
    function substituirPaleta(paleta) {
      pararDeslizes(false);
      posicoes.length = 0;
      campos.forEach((campo, i) => {
        cores[i] = paleta[i] || '';
        campo.value = cores[i];
        campo.removeAttribute('aria-invalid');
      });
      ativo = 0;
      marcarCampo();
      hsv = posicaoCampo(ativo);
      deslizarAteCampo(exibida);
      validarCampos();
    }
    function desativarCor(recolher = false) {
      const liberar = ativo === 0 ? proximaCor() : ativo;
      if (liberar < 1) return;
      pararDeslizes(false);
      // A próxima cor válida assume a primeira posição sem mover as demais.
      if (ativo === 0) {
        cores[0] = cores[liberar];
        posicoes[0] = posicoes[liberar];
        campos[0].removeAttribute('aria-invalid');
        campos[0].value = cores[0];
      }
      cores[liberar] = '';
      campos[liberar].value = '';
      campos[liberar].removeAttribute('aria-invalid');
      posicoes[liberar] = undefined;
      if (tema) {
        cores[0] = hex(paraRGB(paraHSV(rgb(cores[0]), 0, faixa)));
        if (!campos[0].hasAttribute('aria-invalid')) campos[0].value = cores[0];
      }
      if (recolher && ativo !== 0) selecionarCampo(0);
      else {
        hsv = ativo === 0 ? posicaoCampo(0) : paraHSV(rgb(corVisivel(ativo)), hsv.h, faixaAtual());
        deslizarAteCampo(exibida);
      }
      validarCampos();
    }
    marcarCampo();
    campos.forEach((codigo,i) => {
      // Tocar na amostra permite mudar de cor sem abrir o teclado do celular.
      alvos[i].append(iconeFechar.cloneNode(true));
      alvos[i].addEventListener('click', () => {
        if (alvos[i].hasAttribute('data-desativar')) desativarCor(true);
        else selecionarCampo(i);
      });
      if (i > 0) {
        codigo.value = cores[i];
        codigo.placeholder = tema ? 'Automática' : 'Opcional';
        codigo.dataset.dica = 'ajustar cor';
      }
      codigo.addEventListener('focus', () => {
        selecionarCampo(i);
        codigo.select();
      });
      codigo.addEventListener('input', () => {
        if (i > 0 && !codigo.value.trim()) return desativarCor();
        pararDeslizes(false);
        let valor = codigo.value.trim().replace(/^#/,'');
        if (valor.length === 3) valor = valor.replace(/./g,'$&$&');
        if (!valido('#'+valor)) {
          codigo.setAttribute('aria-invalid','true');
          validarCampos();
          return;
        }
        const canais = rgb(valor);
        hsv = paraHSV(canais, hsv.h, faixaAtual());
        const completo = codigo.value.replace(/^#/,'').length === 6;
        desenhar(!completo || Math.max(...canais)/255 === hsv.v);
      });
      codigo.addEventListener('blur', () => {
        if (!codigo.hasAttribute('aria-invalid')) codigo.value = cores[i];
      });
      codigo.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !confirmar.disabled) fechar(true);
      });
    });
    confirmar.addEventListener('click', () => fechar(true));
    preparar?.(dlg, validarCampos, substituirPaleta);
    // Um tom antigo fora da faixa só muda se a pessoa mexer na cor.
    desenhar(false, manterInicial ? hex(inicial) : undefined);
    abrir();
  }

  function instalar(el, selecionar) {
    el.classList.add('cor-mais');
    el.classList.toggle('cor-definida', Boolean(salvo));
    el.setAttribute('aria-haspopup','dialog');
    el.setAttribute('aria-label','Escolher cor personalizada');
    el.dataset.dica = 'cor personalizada';
    el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>';
    el.addEventListener('click', e => {
      e.stopPropagation();
      escolher(el, {
        chavePainel: 'cor', titulo: 'Cor personalizada', faixa: limitesTema,
        inicial: salvo ? rgb(salvo) : mediaAtual(),
        adicionais: [segundaSalva],
        aplicar([cor, outra]) {
          definir(cor, outra);
          try { localStorage.setItem(chave, segundaSalva ? JSON.stringify([salvo,segundaSalva]) : salvo); } catch {}
          el.classList.add('cor-definida');
          window._sincronizarTrocaCor();
          selecionar();
          el.dispatchEvent(new CustomEvent('cor-aplicada',{bubbles:true}));
        }
      });
    });
  }
  return {
    instalar,
    hex,
    canais: cor => valido(cor) ? rgb(cor) : null,
    escolherArea(origem, opcoes) {
      escolher(origem, {...opcoes, chavePainel:'area', titulo:'Área extra', faixa:limitesArea});
    },
    escolherTipo(origem, opcoes) {
      escolher(origem, {...opcoes, chavePainel:'tipo', faixa:limitesTema});
    },
    nome: tom => tom === 'cinza' && salvo ? 'personalizado' : tom,
    favicon: (tom, padrao) => tom === 'cinza' && salvo ? [...tons,...tons] : padrao
  };
})();
